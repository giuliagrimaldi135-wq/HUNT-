import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const app=readFileSync(new URL("../app.js",import.meta.url),"utf8");
const outreach=readFileSync(new URL("../outreach-intelligence.js",import.meta.url),"utf8");
test("Brand da contattare is discoverable in desktop and mobile navigation",()=>{
 assert.match(app,/outreach:"Brand da contattare"/);
 assert.match(app,/outreach:"Brand"/);
 assert.match(app,/<h1>Brand da contattare<\/h1>/);
 assert.match(app,/if\(currentView==="outreach"\) return renderOutreach\(\)/);
});
test("Changing selected CV immediately changes email without an extra click",()=>{
 assert.match(app,/if\(cv\)cv.onchange=\(\)=>/);
 assert.match(app,/replaceWithCv\(nextId\)/);
 assert.match(app,/subject.value=next.subject;body.value=next.body/);
 assert.match(app,/refreshCvExplanation\(id\)/);
 assert.match(app,/wasEdited&&!window.confirm/);
 assert.doesNotMatch(app,/Per aggiornare l’email scegli «Ricrea dal CV selezionato»/);
});
test("Drafts are private per user and persist which CV produced the letter",()=>{
 assert.match(app,/from\("user_outreach_drafts"\).*select\("outreach_key,brand_name,subject,email_body,status,updated_at,cv_id"\).*eq\("user_id",currentUser.id\)/);
 assert.match(app,/from\("user_cvs"\).*eq\("user_id",currentUser.id\)/);
 assert.match(app,/const payload=\{user_id:owner,outreach_key:lead.key,brand_name:lead.brand,cv_id:letterCvId/);
 assert.match(app,/persistOutreachDraft\(privateAccountClient\(owner,assertCurrent\),payload,expected\)/);
 assert.match(app,/letterCvId=id\|\|null/);
 assert.match(app,/draft\?\.cv_id&&cvs.some\(c=>c.id===draft.cv_id\)/);
});
test("Per-user personalization and source-backed press appear in folder",()=>{
 assert.match(app,/from\("user_personalization"\)/);
 assert.match(app,/preferences:\{\.\.\.\(preferencesRes.data\|\|\{\}\),availability:/);
 assert.match(app,/composeOutreachEmail\(lead,selectedById\(id\),person,preferences\)/);
 assert.match(outreach,/brandGlobalNewsList/);
 assert.match(outreach,/data-outreach-news-filter="press"/);
 assert.match(outreach,/NOTIZIE E FONTI/);
 assert.match(outreach,/non post acquisiti automaticamente/);
});

test("Brand news can be filtered and all Fashion News opened through real actions",()=>{
 assert.match(app,/data-outreach-news-filter/);
 assert.match(app,/item.hidden=!match/);
 assert.match(app,/data-outreach-all-news/);
 assert.match(app,/renderWorldRadar\(\)/);
 assert.match(app,/data-outreach-jump/);
 assert.match(app,/scrollIntoView/);
});

test("Tab controls reveal exactly one panel, not scroll through repeated content",()=>{
 assert.match(app,/setOutreachTab=name=>/);
 assert.match(app,/panel.hidden=!active/);
 assert.match(app,/tab.setAttribute\("aria-selected",String\(active\)\)/);
 assert.match(outreach,/data-outreach-panel="reason"/);
 assert.match(outreach,/data-outreach-panel="application" hidden/);
 assert.match(outreach,/data-outreach-panel="news" hidden/);
 assert.doesNotMatch(app,/scrollIntoView\(\{behavior:"smooth",block:"start"\}\);\s*app.querySelectorAll\("\.outSectionNav/);
});

test("Opening a cached brand requires the current account",()=>{
 assert.match(app,/if\(!currentUser\|\|outreachCache.owner!==currentUser.id\)return;/);
 assert.match(app,/if\(!isCurrent\(\)\)return false;\s*const allLeads=/);
});
