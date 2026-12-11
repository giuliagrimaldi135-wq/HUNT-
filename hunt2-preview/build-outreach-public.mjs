import {readFile,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
const input=fileURLToPath(new URL("../data/chatgpt_outreach.json",import.meta.url));
const fresh=fileURLToPath(new URL("../data/outreach_fresh_signals.json",import.meta.url));
const output=fileURLToPath(new URL("../data/outreach_signals_public.json",import.meta.url));
const safeUrl=s=>{try{const u=new URL(String(s||""));return ["https:","http:"].includes(u.protocol)?u.href:""}catch{return ""}};
const base=JSON.parse(await readFile(input,"utf8"));
// Recent, dated brand signals curated by HUNT from its daily fashion news.
// Same brand: its new signals join the existing record (newest text wins).
const recent=JSON.parse(await readFile(fresh,"utf8").catch(()=>"[]"));
const values=Array.isArray(base)?[...base]:[];
for(const item of Array.isArray(recent)?recent:[]){
 const at=values.findIndex(x=>x.key===item.key);
 if(at<0){values.push(item);continue}
 const prior=values[at];
 const signals=[...(item.signals||[]),...(prior.signals||[])].filter((s,i,a)=>a.findIndex(o=>o.url===s.url)===i);
 values[at]={...prior,...item,signals};
}
const publicSignals=(Array.isArray(values)?values:[]).map(x=>({
 key:String(x.key||"").slice(0,180),brand:String(x.brand||"").slice(0,180),
 area:String(x.area||"").slice(0,180),priority:String(x.priority||""),
 cities:(Array.isArray(x.cities)?x.cities:[]).map(c=>String(c).slice(0,60)).filter(Boolean).slice(0,8),
 why_now:String(x.why_now||"").slice(0,2200),
 source_url:safeUrl(x.source_url||x.url),
 contact:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(x.contact||""))&&safeUrl(x.contact_source_url)?String(x.contact):"",
 contact_kind:String(x.contact_kind||"").slice(0,150),
 contact_hint:String(x.contact||"").includes("@")?"":String(x.contact||"").slice(0,250),
 contact_source_url:safeUrl(x.contact_source_url),
 careers_url:safeUrl(x.careers_url),
 signals:(Array.isArray(x.signals)?x.signals:[]).map(s=>({
  date:String(s.date||"").slice(0,35),type:String(s.type||"").slice(0,100),
  description:String(s.description||"").slice(0,1500),url:safeUrl(s.url)
 })).filter(s=>s.url&&s.description),
 updated_at:x.updated_at||null
})).filter(x=>x.brand&&x.source_url&&x.signals.length);
const data=JSON.stringify(publicSignals,null,2)+"\n";
if(/email_draft|email_subject|giulia\.grimaldi/i.test(data))throw Error("Personalized content must not enter public signals JSON");
await writeFile(output,data,"utf8");
console.log("Built "+publicSignals.length+" public outreach source records (no personalized draft bodies).");
