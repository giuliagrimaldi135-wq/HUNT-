import test from "node:test";
import assert from "node:assert/strict";
import {FEED_CV_COLUMNS,resolveFeedCv} from "../feed-cv-policy.mjs";

test("structured and confirmed CVs never fetch raw text",async()=>{
 assert.ok(!FEED_CV_COLUMNS.includes("raw_text"));
 const forbid=()=>{throw new Error("unexpected OCR request")};
 let reads=0;
 const load=()=>{reads++;return "should not be read"};
 assert.equal((await resolveFeedCv({id:"cv",confirmed:true,education:[],experience:[]},load,forbid)).confirmed,true);
 assert.equal((await resolveFeedCv({id:"cv",education:[{school:"Example"}]},load,forbid)).confirmed,false);
 assert.equal((await resolveFeedCv({id:"cv",verified_history:true},load,forbid)).confirmed,true);
 assert.equal((await resolveFeedCv(undefined,load,forbid)).confirmed,false);
 assert.equal(reads,0);
});
test("legacy draft reads only the selected CV and does not become confirmed",async()=>{
 const ids=[];
 const result=await resolveFeedCv({id:"cv-a",languages:["English C1"]},async id=>{ids.push(id);return "synthetic text"},raw=>{
  assert.equal(raw,"synthetic text");
  return {education:[{end:"2025"}],languages:["French B2"],experience:[{role:"Intern"}]};
 });
 assert.deepEqual(ids,["cv-a"]);
 assert.deepEqual(result.languages,["English C1"]);
 assert.deepEqual(result.education,[{end:"2025"}]);
 assert.equal(result.confirmed,false);
});
test("legacy read failure has no effect on confirmed status or available fields",async()=>{
 const result=await resolveFeedCv({id:"cv-a",projects:["Sample"]},async()=>{throw Error("offline")},()=>{throw Error("should not interpret")});
 assert.equal(result.confirmed,false);
 assert.deepEqual(result.projects,["Sample"]);
});
