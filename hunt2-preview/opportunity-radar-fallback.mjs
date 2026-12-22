// Load the emergency radar only when the regular feed is stale and usable.
// Check the view generation after asynchronous work, before initiating any
// private read or exposing results from a previous view/account.
export async function resolveOpportunityRadar({
 dbStale,feed,isCurrent,loadPublicPayload,candidateRows,loadCvs,rank
}){
 const empty=()=>({radarRows:[],radarPayload:null,radarCvRanked:false});
 if(!dbStale||!feed||feed.error||!isCurrent())return empty();
 let radarPayload=null;
 try{radarPayload=await loadPublicPayload()}catch{}

 if(!isCurrent()||!radarPayload)return empty();
 const rows=candidateRows(radarPayload);
 if(!rows.length)return {...empty(),radarPayload};
 let cvs=[];
 if(!feed.noCv){
   try{
     const res=await loadCvs();
     if(!isCurrent())return empty();
     if(!res?.error&&Array.isArray(res?.data))cvs=res.data;
   }catch{
     if(!isCurrent())return empty();
   }
 }
 if(!isCurrent())return empty();
 return {radarRows:rank(rows,cvs).slice(0,24),radarPayload,radarCvRanked:cvs.length>0};
}
