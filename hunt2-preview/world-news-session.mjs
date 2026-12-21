// Fashion News view-local snapshot. Keep the existing source coverage and
// filters; user-specific read state exists only in this opened view.
import {newsForYou} from "./personal-feed.mjs?v=20261217-1";
import {avoidedSector} from "./member-preferences.mjs?v=20261221-lang";

const GLOBAL_COLUMNS="id,theme,title,summary,url,published_at,detected_at,relevance_score,world_news_sources(publisher,region,language)";
const COMPANY_COLUMNS="id,signal_type,title,summary,source_name,source_url,published_at,detected_at,relevance_score,companies(name)";
const safeResult=async query=>{try{return await query}catch(e){return {data:null,error:{message:String(e?.message||"Connessione non disponibile")}}}};
const rows=result=>Array.isArray(result?.data)?result.data:[];
export const newsReadKey=(kind,id)=>kind+":"+id;
const ownId=id=>typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export async function fetchWorldNewsSnapshot(client,userId,isCurrent=()=>true){
 if(!userId||!isCurrent())return null;
 const [companyRes,globalRes,prefRes,matchRes]=await Promise.all([
  safeResult(client.from("company_signals").select(COMPANY_COLUMNS).order("published_at",{ascending:false,nullsFirst:false}).limit(120)),
  safeResult(client.from("world_news_items").select(GLOBAL_COLUMNS).order("published_at",{ascending:false,nullsFirst:false}).limit(1000)),
  safeResult(client.from("career_preferences").select("preferred_locations,relocation_locations,preferred_brands,preferences").eq("user_id",userId).maybeSingle()),
  safeResult(client.from("user_job_matches").select("jobs(companies(name))").eq("user_id",userId).limit(200))
 ]);
 if(!isCurrent())return null;
 const myCities=[...(prefRes.data?.preferred_locations||[]),...(prefRes.data?.relocation_locations||[])];
 const myBrands=[...(prefRes.data?.preferred_brands||[]),...rows(matchRes).map(m=>m.jobs?.companies?.name).filter(Boolean)];
 const global=rows(globalRes).map(item=>({
  id:item.id,signal_type:item.theme||"industry",title:item.title,summary:item.summary,source_name:item.world_news_sources?.publisher||"Fonte",source_url:item.url,published_at:item.published_at,relevance_score:item.relevance_score,companies:{name:item.world_news_sources?.publisher||"Fonte"},region:item.world_news_sources?.region||"global",kind:"industry"
 }));
 const corporate=rows(companyRes).map(item=>({...item,region:"aziende",kind:"company"}));
 const unique=new Map();
 for(const item of [...global,...corporate])if(item.id&&item.title&&item.source_url&&!unique.has(item.source_url))unique.set(item.source_url,item);
 const all=[...unique.values()].sort((a,b)=>new Date(b.published_at||0)-new Date(a.published_at||0));
 const error=companyRes.error&&globalRes.error?{message:"Fonti aziendali e internazionali non disponibili: "+globalRes.error.message}:null;
 const partialSources=Boolean(!error&&(companyRes.error||globalRes.error));
 const personalError=Boolean(prefRes.error||matchRes.error);
 const readQueries=[];
 // The selected account's state only; no entire read-history download.
 const ids=[...new Set(all.map(x=>x.id).filter(ownId))];
 for(let i=0;i<ids.length;i+=100){
  readQueries.push(safeResult(client.from("user_news_reads").select("source_kind,item_id").eq("user_id",userId).in("item_id",ids.slice(i,i+100))));
 }
 const readResponses=await Promise.all(readQueries);
 if(!isCurrent())return null;
 const readError=readResponses.find(x=>x.error)?.error||null;
 const visibleKeys=new Set(all.map(x=>newsReadKey(x.kind,x.id)));
 const readIds=readError?new Set():new Set(readResponses.flatMap(rows).map(x=>newsReadKey(x.source_kind,x.item_id)).filter(k=>visibleKeys.has(k)));
 return {owner:userId,all,myCities,myBrands,avoidSectors:prefRes.data?.preferences?.avoid_sectors||[],error,partialSources,personalError,readError,readIds,visibleKeys,pending:new Set(),writeError:null,loadedAt:Date.now()};
}

// Pure rendering model. Changing filters never performs a database request.
export function selectWorldNews(snapshot,{showRead=false,forYou=true,signalFilter="all",companyFilter="all"}={}){
 const {all,myCities,myBrands,avoidSectors,readIds,readError}=snapshot;
 const readKnown=!readError;
 const effectiveShowRead=readKnown&&showRead;
 const wasRead=item=>readIds.has(newsReadKey(item.kind,item.id));
 const unread=readKnown?all.filter(item=>!wasRead(item)):[];
 const baseList=readKnown?(effectiveShowRead?all.filter(wasRead):unread):all;
 const personal=newsForYou(baseList,{cities:myCities,brands:myBrands,avoid:item=>avoidedSector({title:item.title+" "+(item.summary||"")},item.companies?.name||"",avoidSectors)});
 const available=forYou&&personal.length?personal:baseList;
 const brands=[...new Set(all.map(s=>s.companies?.name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"it"));
 const types=[...new Set(all.map(s=>s.signal_type||"news"))];
 const shown=available.filter(s=>(signalFilter==="all"||s.signal_type===signalFilter)&&(companyFilter==="all"||s.companies?.name===companyFilter)).slice(0,130);
 return {unread,baseList,personal,brands,types,rows:shown,readKnown,effectiveShowRead};
}

// Only change the local snapshot after the server acknowledges the user's write.
// A delayed response belongs to its original snapshot/owner, never to a later account.
export async function saveWorldNewsRead(client,snapshot,{kind,id,action},currentOwner){
 if(!snapshot||snapshot.owner!==currentOwner||snapshot.readError||!["industry","company"].includes(kind)||!ownId(id)||!["read","unread"].includes(action))return {status:"ignored"};
 const key=newsReadKey(kind,id);
 if(!snapshot.visibleKeys.has(key)||snapshot.pending.has(key)||snapshot.readIds.has(key)===(action==="read"))return {status:"ignored"};
 snapshot.pending.add(key);
 snapshot.writeError=null;
 try{
  const owner=snapshot.owner;
  const result=await safeResult(action==="read"
   ?client.from("user_news_reads").upsert({user_id:owner,source_kind:kind,item_id:id},{onConflict:"user_id,source_kind,item_id",ignoreDuplicates:true})
   :client.from("user_news_reads").delete().eq("user_id",owner).eq("source_kind",kind).eq("item_id",id));
  if(result?.error){snapshot.writeError=result.error.message||"Salvataggio non disponibile";return {status:"error",error:snapshot.writeError}}
  if(action==="read")snapshot.readIds.add(key);else snapshot.readIds.delete(key);
  return {status:"saved"};
 }catch(e){snapshot.writeError=String(e?.message||"Salvataggio non disponibile");return {status:"error",error:snapshot.writeError}}
 finally{snapshot.pending.delete(key)}
}
