// Dates from a confirmed CV describe periods, not exact days or guaranteed outcomes.
const MONTHS_IT=["gennaio","febbraio","marzo","aprile","maggio","giugno","luglio","agosto","settembre","ottobre","novembre","dicembre"];
const MONTHS_EN=["January","February","March","April","May","June","July","August","September","October","November","December"];
const clean=v=>String(v??"").trim().toLowerCase();
export function cvPeriod(value){
 const t=clean(value);
 if(/^(?:in corso|present|presente|oggi|current|ongoing|currently|attuale)$/.test(t))return {kind:"ongoing"};
 let year,month;
 let m=t.match(/^(\d{4})-(\d{1,2})$/);
 if(m){year=Number(m[1]);month=Number(m[2]);}
 else if((m=t.match(/^(\d{1,2})[\/.-](\d{4})$/))){year=Number(m[2]);month=Number(m[1]);}
 else if(/^\d{4}$/.test(t)){year=Number(t);month=null;}
 else return {kind:"unknown"};
 if(year<1900||year>2200||(month!==null&&(month<1||month>12)))return {kind:"unknown"};
 return {kind:"period",year,month,first:Date.UTC(year,month===null?0:month-1,1),after:Date.UTC(month===null?year+1:year,month===null?0:month,1)};
}
export function monthYearLabel(value,lang="it"){
 const p=cvPeriod(value);
 return p.kind==="period"?(p.month===null?String(p.year):(lang==="en"?MONTHS_EN:MONTHS_IT)[p.month-1]+" "+p.year):"";
}
export function dateStatus(value,now=Date.now()){
 const p=cvPeriod(value);
 if(p.kind!=="period")return p.kind;
 return now<p.first?"future":now>=p.after?"past":"current_period";
}
export function workPeriod(record={},now=Date.now(),lang="it"){
 const start=cvPeriod(record.start),end=cvPeriod(record.end);
 const from=monthYearLabel(record.start,lang),to=monthYearLabel(record.end,lang);
 const startStatus=dateStatus(record.start,now),endStatus=dateStatus(record.end,now);
 if(startStatus==="future")return {kind:"future",from,to};
 // Reject reversed dates and avoid claiming either finished or ongoing when the date is ambiguous.
 if(start.kind==="period"&&end.kind==="period"&&end.after<=start.first)return {kind:"unknown",from:"",to:""};
 if(endStatus==="ongoing")return {kind:"ongoing",from,to:""};
 if(endStatus==="past")return {kind:"past",from,to};
 return {kind:"unknown",from,to};
}
