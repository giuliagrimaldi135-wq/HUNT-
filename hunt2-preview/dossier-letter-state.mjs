// Keep the source of a saved letter separate from the CV currently selected.
// Non-cryptographic change indicator only; never use for authorization.
const vacancyFields=job=>[job.id||"",job.canonical_title||"",job.primary_apply_url||"",String(job.description||"").replace(/\s+/g," ").trim()];
const fullVacancyFields=job=>[...vacancyFields(job),job.company_id||"",job.companies?.name||"",job.city||""];
function fingerprint(fields,version){
 const value=JSON.stringify(fields);
 let hash=2166136261;
 for(let i=0;i<value.length;i++){hash=Math.imul(hash^value.charCodeAt(i),16777619)>>>0}
 return version+"-"+hash.toString(16).padStart(8,"0");
}
export function letterJobFingerprint(job={}){return fingerprint(fullVacancyFields(job),"v2")}
export function letterVacancyChanged(opened={},fresh={}){
 return JSON.stringify(fullVacancyFields(opened))!==JSON.stringify(fullVacancyFields(fresh));
}
export function letterCvChanged(opened,fresh){
 return !opened?.id||!fresh?.id||opened.id!==fresh.id||fresh.active!==true||
  !opened.updated_at||!fresh.updated_at||opened.updated_at!==fresh.updated_at;
}
const priorCvId=from=>Object.hasOwn(from,"letter_cv_id")?from.letter_cv_id:from.cv_id||null;
export function letterSourceNotice(from={},cv,job){
 const sourceCv=priorCvId(from);
 if(!sourceCv)return "Questa lettera è salvata, ma il CV usato per scriverla non è identificabile. Verificala prima dell’invio.";
 if(!cv||sourceCv!==cv.id)return "Questa lettera è stata scritta con un altro CV. Il testo salvato non cambia: seleziona il CV originale oppure genera una nuova versione prima dell’invio.";
 if(cv.active===false)return "Il CV usato per scrivere questa lettera è stato disattivato. Verifica il testo e scegli un CV attivo prima dell’invio.";
 if(from.letter_cv_updated_at&&cv.updated_at&&from.letter_cv_updated_at!==cv.updated_at)return "Il CV è stato aggiornato dopo la stesura della lettera. Verifica il testo o genera una nuova versione.";
 const legacy=String(from.letter_job_fingerprint||"").startsWith("v1-");
 const currentFingerprint=legacy?fingerprint(vacancyFields(job||{}),"v1"):letterJobFingerprint(job||{});
 if(from.letter_job_fingerprint&&from.letter_job_fingerprint!==currentFingerprint)return "L’annuncio è cambiato dopo la stesura della lettera. Verifica i requisiti o genera una nuova versione.";
 if(legacy)return "Questa lettera è precedente ai controlli completi di azienda e sede. Verificala prima dell’invio.";
 if(!from.letter_cv_updated_at||!cv.updated_at||!from.letter_job_fingerprint)return "Questa lettera è precedente ai controlli di aggiornamento di CV e annuncio. Verificala prima dell’invio.";
 return "";
}
export function saveLetterMetadata({previous={},cv,job,text,now,generatedText=null,generatedEvidence=null}){
 const from=previous||{};
 const generated=typeof generatedText==="string"&&generatedText.trim().length>0;
 const base=generated?generatedText:from.letter_generated_text||"";
 // Only actual regeneration can change provenance; manual edits to an old
 // letter must retain the original CV and vacancy version.
 const source=generated?{
  letter_source:"hunt_preview_cover_letter_v2",letter_cv_id:cv?.id||null,
  letter_cv_updated_at:cv?.updated_at||null,letter_job_fingerprint:letterJobFingerprint(job),
  letter_evidence:Array.isArray(generatedEvidence)?generatedEvidence:[]
 }:{letter_cv_id:priorCvId(from)};
 return {...from,...source,letter_saved_at:now,user_edited:Boolean(base&&text!==base.trim())||Boolean(!generated&&from.user_edited)||(!generated&&!base),
  user_edited_at:now,letter_generated_text:base||null};
}
