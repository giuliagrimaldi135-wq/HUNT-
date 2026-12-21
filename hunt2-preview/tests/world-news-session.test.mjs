import test from "node:test";
import assert from "node:assert/strict";
import {fetchWorldNewsSnapshot,selectWorldNews,saveWorldNewsRead,newsReadKey} from "../world-news-session.mjs";
const id=n=>"00000000-0000-4000-8000-"+n.toString(16).padStart(12,"0");
const owner=id(9000), other=id(9001);
const globals=Array.from({length:1000},(_,i)=>({id:id(i+1),theme:"industry",title:i===0?"Prada a Milano":"Fashion retail "+i,summary:"Fashion business",url:"https://example.org/news/"+i,published_at:"2026-12-20",world_news_sources:{publisher:"Testata",region:"europe"}}));
const corporate=Array.from({length:21},(_,i)=>({id:id(1001+i),signal_type:"news",title:"Brand "+i,source_url:"https://example.org/brand/"+i,published_at:"2026-12-19",companies:{name:"Brand"}}));
function mock({failRead=false,failWrite=false,waitWrite=null,sourceError=false}={}){
 const log=[];const saved=[{user_id:owner,source_kind:"industry",item_id:id(2)}];
 const db={world_news_items:globals,company_signals:corporate,career_preferences:[{user_id:owner,preferred_locations:["Milano"],preferred_brands:["Prada"]}],user_job_matches:[],user_news_reads:saved};
 return {log,saved,from(table){
  const q={table,op:"select",filters:[],ids:null,limit:Infinity,single:false};
  const api={select(){return api},order(){return api},limit(n){q.limit=n;return api},eq(f,v){q.filters.push([f,v]);return api},in(f,values){q.ids=values;return api},maybeSingle(){q.single=true;return api},upsert(payload){q.op="upsert";q.payload=payload;return api},delete(){q.op="delete";return api},then(ok,ko){return Promise.resolve().then(async()=>{
   log.push({...q});
   if(q.op!=="select"){
    if(waitWrite)await waitWrite;
    if(failWrite)return {error:{message:"write failed"}};
    if(q.op==="upsert")saved.push(q.payload);
    else for(let i=saved.length-1;i>=0;i--)if(q.filters.every(([k,v])=>saved[i][k]===v))saved.splice(i,1);
    return {data:null,error:null};
   }
   if((failRead&&table==="user_news_reads")||(sourceError&&table==="company_signals"))return {data:null,error:{message:"read failed"}};
   const data=db[table].filter(r=>q.filters.every(([k,v])=>r[k]===v)&&(!q.ids||q.ids.includes(r.item_id))).slice(0,q.limit);
   return {data:q.single?data[0]||null:data,error:null};
  }).then(ok,ko)}};
  return api;
 }};
}
test("one entry loads the unchanged coverage, with bounded and owner-scoped read chunks; filters do not query",async()=>{
 const client=mock(),s=await fetchWorldNewsSnapshot(client,owner);
 assert.equal(s.all.length,1021);
 const reads=client.log.filter(q=>q.table==="user_news_reads");
 assert.equal(reads.length,11);assert.ok(reads.every(q=>q.ids.length<=100&&q.filters.some(([k,v])=>k==="user_id"&&v===owner)));
 assert.equal(client.log.length,15);
 const full=selectWorldNews(s,{forYou:false});
 assert.equal(full.unread.length,1020);assert.equal(full.rows.length,130);
 assert.equal(selectWorldNews(s,{forYou:false,signalFilter:"news"}).rows.length,21);
 assert.equal(selectWorldNews(s,{forYou:false,companyFilter:"Brand"}).rows.length,21);
 assert.equal(selectWorldNews(s,{showRead:true,forYou:false}).rows[0].id,id(2));
 assert.ok(selectWorldNews(s).rows.some(x=>x.id===id(1)));
 assert.equal(client.log.length,15);
});
test("mark/read and restore update only the acknowledged local snapshot, without re-reading",async()=>{
 const c=mock(),s=await fetchWorldNewsSnapshot(c,owner),key=newsReadKey("industry",id(1)),item={kind:"industry",id:id(1)};
 assert.equal((await saveWorldNewsRead(c,s,{...item,action:"read"},owner)).status,"saved");
 assert.ok(s.readIds.has(key));assert.equal(selectWorldNews(s,{showRead:true,forYou:false}).rows.length,2);
 assert.equal((await saveWorldNewsRead(c,s,{...item,action:"read"},owner)).status,"ignored");
 assert.equal((await saveWorldNewsRead(c,s,{...item,action:"unread"},owner)).status,"saved");
 assert.ok(!s.readIds.has(key));assert.equal(c.log.filter(q=>q.op==="select").length,15);
 assert.equal(c.log.filter(q=>q.op!=="select").length,2);
 assert.equal((await saveWorldNewsRead(c,s,{...item,action:"read"},other)).status,"ignored");
 assert.equal((await saveWorldNewsRead(c,s,{kind:"company",id:id(1),action:"read"},owner)).status,"ignored");
 const next=await fetchWorldNewsSnapshot(c,other);assert.equal(next.readIds.size,0);
});
test("pending and failed writes cannot mark a news item read prematurely",async()=>{
 let release;const c=mock({failWrite:true,waitWrite:new Promise(r=>release=r)});
 const s=await fetchWorldNewsSnapshot(c,owner),item={kind:"industry",id:id(1),action:"read"},key=newsReadKey(item.kind,item.id);
 const write=saveWorldNewsRead(c,s,item,owner);
 assert.ok(s.pending.has(key));assert.ok(!s.readIds.has(key));
 assert.equal((await saveWorldNewsRead(c,s,item,owner)).status,"ignored");
 release();assert.equal((await write).status,"error");
 assert.ok(!s.pending.has(key));assert.ok(!s.readIds.has(key));assert.equal(s.writeError,"write failed");
});
test("a stale view stops before private reads; a failed read-state query is never called an empty archive",async()=>{
 const stale=mock();let checks=0;
 assert.equal(await fetchWorldNewsSnapshot(stale,owner,()=>++checks===1),null);
 assert.equal(stale.log.filter(q=>q.table==="user_news_reads").length,0);
 const c=mock({failRead:true,sourceError:true}),s=await fetchWorldNewsSnapshot(c,owner);
 const m=selectWorldNews(s,{showRead:true,forYou:false});
 assert.equal(m.readKnown,false);assert.equal(m.effectiveShowRead,false);assert.equal(m.baseList.length,1000);assert.equal(s.partialSources,true);
 assert.equal((await saveWorldNewsRead(c,s,{kind:"industry",id:id(1),action:"read"},owner)).status,"ignored");
});
