// Radar offers (public file, official sources) compared with the user's own CVs,
// entirely in the browser: no Supabase writes, no AI, no invented skills.
// HUNT never shows a compatibility percentage here: only which confirmed CV fits
// best and the concrete reason (experiences or projects linked to the role).
import {scoreCvForJob} from "./cv-ranking.js?v=20261109-73";

// The radar job seen with the field names the CV ranking already understands.
function asRankedJob(job){
 return {canonical_title:String(job?.title||""),role_family:String(job?.role||"")};
}

function cvLabel(cv){
 return String(cv?.name||"").trim()||"CV principale";
}

// One radar recommendation + the user's CVs -> the best CV and a plain reason.
export function cvFitForRadarJob(cvs,job){
 const usable=(Array.isArray(cvs)?cvs:[]).filter(Boolean);
 if(!usable.length)return null;
 const ranked=usable.map(cv=>({cv,...scoreCvForJob(cv,asRankedJob(job))}))
  .sort((a,b)=>b.score-a.score||Number(Boolean(b.cv.is_default))-Number(Boolean(a.cv.is_default)));
 const best=ranked[0];
 return {
  cvId:best.cv.id||null,
  cvName:cvLabel(best.cv),
  linked:Boolean(best.related),
  confirmed:Boolean(best.verified),
  score:best.score,
  note:best.related
   ?`Il tuo CV «${cvLabel(best.cv)}» contiene esperienze o progetti collegati a questo ruolo`
   :`Nessuna esperienza collegata trovata nei tuoi CV: valuta tu se candidarti`
 };
}

// Keeps the order of the preference ranking, but puts first the offers linked to
// the CV. Recommendations without CVs are returned unchanged.
export function rankRadarWithCvs(recs,cvs){
 const list=Array.isArray(recs)?recs:[];
 if(!(Array.isArray(cvs)&&cvs.length))return list;
 return list.map((rec,index)=>({...rec,cvFit:cvFitForRadarJob(cvs,rec.job),index}))
  .sort((a,b)=>Number(b.cvFit?.linked)-Number(a.cvFit?.linked)
   ||(b.cvFit?.score||0)-(a.cvFit?.score||0)||a.index-b.index)
  .map(({index,...rec})=>rec);
}
