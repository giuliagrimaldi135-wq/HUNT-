// A saved spontaneous application is a personal record, not a live signal.
export const isSavedOutreachRecord=draft=>Boolean(draft?.outreach_key&&draft.brand_name&&(
 draft.status==="applied"||(["preparing","archived"].includes(draft.status)&&
 (String(draft.subject||"").trim()||String(draft.email_body||"").trim()))));
export function savedOutreachHistory(leads=[],drafts={}){
 const current=new Set(leads.map(x=>x.key));
 return Object.values(drafts).filter(d=>isSavedOutreachRecord(d)&&!current.has(d.outreach_key))
  .sort((a,b)=>String(b.updated_at||"").localeCompare(String(a.updated_at||"")));
}
// Preserve the recorded sent date and the submitted text. A stale browser must
// not overwrite a newer draft or downgrade an already-recorded application.
// Existing rows use optimistic revision checking; creation relies on the
// existing unique (user_id,outreach_key) constraint, never upsert-overwrite.
export async function persistOutreachDraft(client,payload,expected=null){
 const conflict={message:"La candidatura è cambiata in un’altra sessione. Riapri la pagina prima di salvare."};
 if(expected?.status==="applied")return {error:{message:"Questa candidatura risulta già inviata. Il testo e la data registrati restano invariati."}};
 try{
  const {user_id,outreach_key,...changes}=payload;
  const columns="outreach_key,status,updated_at,cv_id";
  let result;
  if(expected){
   if(!expected.updated_at)return {error:conflict};
   result=await client.from("user_outreach_drafts").update(changes).eq("user_id",user_id).eq("outreach_key",outreach_key)
    .eq("updated_at",expected.updated_at).eq("status",expected.status).select(columns).maybeSingle();
  }else{
   result=await client.from("user_outreach_drafts").insert(payload).select(columns).maybeSingle();
  }
  if(result?.error)return {error:result.error.code==="23505"?conflict:result.error};
  if(!result?.data)return {error:conflict};
  return {data:result.data,error:null};
 }catch{return {error:{message:"Salvataggio non riuscito. Riprova senza perdere il testo visualizzato."}}}
}
