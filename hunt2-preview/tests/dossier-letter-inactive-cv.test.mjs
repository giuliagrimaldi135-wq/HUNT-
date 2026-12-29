import test from "node:test";
import assert from "node:assert/strict";
import {letterSourceNotice,saveLetterMetadata,letterJobFingerprint} from "../dossier-letter-state.mjs";

const job={id:"job-test",canonical_title:"Merchandising Intern",company_id:"brand-test",city:"Milano",description:"Official responsibilities",primary_apply_url:"https://example.org/job/123",companies:{name:"Example Brand"}};
const cv={id:"cv-test",active:true,updated_at:"2026-12-28T12:00:00Z"};
const saved={letter_cv_id:cv.id,letter_cv_updated_at:cv.updated_at,letter_job_fingerprint:letterJobFingerprint(job)};

test("saved letter tied to a deactivated CV must warn before sending",()=>{
 const inactive={...cv,active:false};
 assert.match(letterSourceNotice(saved,inactive,job),/disattivato/);
 assert.match(letterSourceNotice(saved,inactive,job),/CV attivo/);
 assert.equal(letterSourceNotice(saved,cv,job),"");
});
test("saved letter keeps its unchanged source metadata across manual edits",()=>{
 const edited=saveLetterMetadata({previous:saved,cv:{...cv,active:false},job,text:"Edited content",now:"2026-12-29T01:00:00Z"});
 assert.equal(edited.letter_cv_id,saved.letter_cv_id);
 assert.equal(edited.letter_job_fingerprint,saved.letter_job_fingerprint);
 assert.match(letterSourceNotice(edited,{...cv,active:false},job),/disattivato/);
});
test("CV identity and update warnings still work with the inactive-CV check",()=>{
 assert.match(letterSourceNotice(saved,{...cv,id:"different"},job),/altro CV/);
 assert.match(letterSourceNotice(saved,{...cv,updated_at:"2026-12-29T01:00:00Z"},job),/aggiornato/);
});
