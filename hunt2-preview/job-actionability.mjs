// Use the ORIGINAL publication date (or first discovery if unknown).
// A fresh verification is evidence that a job is still available, not a new posting.
export function isActionablePreviewJob(job,cutoffMs,nowMs=Date.now()){
 if(!job||!["active_verified","active_likely"].includes(job.state)||job.merged_into)return false;
 const posted=Date.parse(job.published_at||job.first_seen_at||"");
 const verified=Date.parse(job.last_verified_at||"");
 if(!Number.isFinite(posted)||posted<cutoffMs||posted>nowMs+86400000)return false;
 if(!Number.isFinite(verified)||verified<nowMs-7*86400000||verified>nowMs+86400000)return false;
 if(job.metadata?.quality_quarantine)return false;
 const title=String(job.canonical_title||"");
 if(/^\s*TEMPLATE STORE\b/i.test(title)||/\[INSERIRE\b/i.test(title))return false;
 return true;
}

// Dossiers can be opened from history even after an offer disappears from the
// feed. Preserve their documents, but distinguish current availability from
// the stored text. An old publication alone is not proof of closure.
export function dossierAvailability(job,nowMs=Date.now()){
 const blocked=(kind,label,message)=>({kind,label,message,canPrepare:false});
 // A merged duplicate is not an independent open vacancy, even if an old
 // cached row still carries an active state. Keep historical dossiers readable.
 if(job?.merged_into)return blocked("closed","Annuncio unificato",
   "Questa copia dell’annuncio è stata unificata con un’altra offerta. Il dossier e le bozze salvate restano consultabili, ma non creare nuove candidature da questa copia.");
 if(job?.state==="closed_verified")return blocked("closed","Annuncio chiuso",
   "La fonte non indica più questa posizione come aperta. Puoi consultare il dossier e le eventuali bozze già salvate.");
 const title=String(job?.canonical_title||"");
 if(job?.metadata?.quality_quarantine||job?.quality_quarantine||/^\s*TEMPLATE STORE\b/i.test(title)||/\[INSERIRE\b/i.test(title))return blocked("quarantined","Annuncio da verificare",
   "Questa posizione non è utilizzabile come nuova candidatura. Il dossier resta consultabile.");
 const verified=Date.parse(job?.last_verified_at||"");
 if(!job||!["active_verified","active_likely"].includes(job.state)||!Number.isFinite(nowMs)||
    !Number.isFinite(verified)||verified<nowMs-7*86400000||verified>nowMs)
   return blocked("unconfirmed","Disponibilità da verificare",
     "HUNT non ha una conferma recente che la posizione sia aperta. Controlla la fonte originale prima di candidarti; il dossier resta consultabile.");
 return {kind:job.state==="active_likely"?"likely":"verified",
   label:job.state==="active_likely"?"Disponibilità da ricontrollare":"Verifica recente",
   message:job.state==="active_likely"?"Ricontrolla la disponibilità sulla fonte originale prima di candidarti.":"",
   canPrepare:true};
}
