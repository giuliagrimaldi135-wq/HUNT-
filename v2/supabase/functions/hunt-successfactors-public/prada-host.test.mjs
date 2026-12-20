import test from "node:test";
import assert from "node:assert/strict";
import {isPradaGroupCareersHost} from "./prada-host.mjs";
test("recognizes the migrated official 1913 Group careers host",()=>{
 assert.equal(isPradaGroupCareersHost("https://jobs.1913group.com"),true);
 assert.equal(isPradaGroupCareersHost("https://jobs.pradagroup.com"),true);
});
test("does not attribute unrelated hosts to Prada Group",()=>{
 assert.equal(isPradaGroupCareersHost("https://careers.otb.net"),false);
 assert.equal(isPradaGroupCareersHost("https://evil-jobs.1913group.com"),false);
 assert.equal(isPradaGroupCareersHost("not a url"),false);
});
