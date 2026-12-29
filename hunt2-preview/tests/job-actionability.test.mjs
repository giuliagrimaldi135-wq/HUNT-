import test from "node:test";
import assert from "node:assert/strict";
import {isActionablePreviewJob,dossierAvailability} from "../job-actionability.mjs";
const now=Date.parse("2026-11-16T18:00:00Z");
const cutoff=Date.parse("2026-10-27T00:00:00Z");
const valid={id:"a",state:"active_verified",published_at:"2026-11-10T00:00:00Z",first_seen_at:"2026-11-11T00:00:00Z",last_verified_at:"2026-11-16T17:00:00Z",canonical_title:"Buying Intern"};
test("new, truly verified opportunities remain available",()=>{
 assert.equal(isActionablePreviewJob(valid,cutoff,now),true);
});
test("published a month ago and verified today is STILL OLD",()=>{
 assert.equal(isActionablePreviewJob({...valid,published_at:"2026-10-01T00:00:00Z",last_verified_at:"2026-11-16T17:00:00Z"},cutoff,now),false);
});
test("when published_at is absent, use first_seen_at rather than recent verification",()=>{
 assert.equal(isActionablePreviewJob({...valid,published_at:null,first_seen_at:"2026-11-05T00:00:00Z"},cutoff,now),true);
 assert.equal(isActionablePreviewJob({...valid,published_at:null,first_seen_at:"2026-10-01T00:00:00Z"},cutoff,now),false);
});
test("unverified, future-verified, expired and quarantined postings stay hidden",()=>{
 assert.equal(isActionablePreviewJob({...valid,last_verified_at:null},cutoff,now),false);
 assert.equal(isActionablePreviewJob({...valid,last_verified_at:"2026-10-01T00:00:00Z"},cutoff,now),false);
 assert.equal(isActionablePreviewJob({...valid,last_verified_at:"2027-01-01T00:00:00Z"},cutoff,now),false);
 assert.equal(isActionablePreviewJob({...valid,state:"stale_possible"},cutoff,now),false);
 assert.equal(isActionablePreviewJob({...valid,metadata:{quality_quarantine:{reason:"duplicate"}}},cutoff,now),false);
 assert.equal(isActionablePreviewJob({...valid,canonical_title:"TEMPLATE STORE [INSERIRE BRAND]"},cutoff,now),false);
});

test("closed dossiers remain historical even with a recent verification",()=>{
 const r=dossierAvailability({...valid,state:"closed_verified"},now);
 assert.equal(r.kind,"closed");
 assert.equal(r.canPrepare,false);
 assert.match(r.message,/dossier/);
});
test("stale, invalid, unknown, future or quarantined records cannot generate a new letter",()=>{
 for(const patch of [{last_verified_at:null},{last_verified_at:"invalid"},{last_verified_at:"2026-11-09T17:59:59Z"},{last_verified_at:"2026-11-16T18:00:01Z"},{state:"stale_possible"},{metadata:{quality_quarantine:true}},{quality_quarantine:{reason:"duplicate"}},{canonical_title:"TEMPLATE STORE TEST"}]){
  assert.equal(dossierAvailability({...valid,...patch},now).canPrepare,false);
 }
});
test("fresh verified or likely jobs can be prepared, even if historical publication excludes the feed",()=>{
 assert.equal(dossierAvailability(valid,now).kind,"verified");
 assert.equal(dossierAvailability({...valid,last_verified_at:"2026-11-09T18:00:00Z"},now).canPrepare,true);
 const likely=dossierAvailability({...valid,state:"active_likely"},now);
 assert.equal(likely.canPrepare,true);
 assert.match(likely.message,/Ricontrolla/);
 const historical={...valid,published_at:"2026-10-01T00:00:00Z"};
 assert.equal(isActionablePreviewJob(historical,cutoff,now),false);
 assert.equal(dossierAvailability(historical,now).canPrepare,true);
});

test("merged SmartRecruiters duplicates cannot show as a fresh opportunity or prepare a new dossier",()=>{
 const duplicate={...valid,merged_into:"canonical-job-123"};
 assert.equal(isActionablePreviewJob(duplicate,cutoff,now),false);
 const availability=dossierAvailability(duplicate,now);
 assert.equal(availability.kind,"closed");
 assert.equal(availability.label,"Annuncio unificato");
 assert.equal(availability.canPrepare,false);
 assert.match(availability.message,/bozze salvate/);
 assert.equal(dossierAvailability({...duplicate,merged_into:null},now).canPrepare,true);
});
