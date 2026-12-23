import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {locationHit} from "../location-match.mjs";

const current = JSON.parse(readFileSync(new URL("./release-manifest.json", import.meta.url), "utf8"));
const next = JSON.parse(readFileSync(new URL("./next-candidate-ticino.json", import.meta.url), "utf8"));
const source = readFileSync(new URL("../index.ts", import.meta.url), "utf8");

test("next Ticino candidate has a distinct engine identity, frozen .6 manifest unchanged",()=>{
  assert.equal(current.candidateEngine,"match-engine-2026-12-22.6|cv-evidence-v3");
  assert.equal(next.parent_candidate_engine,current.candidateEngine);
  assert.notEqual(next.candidate_engine,current.candidateEngine);
  assert.ok(source.includes('const ENGINE_VERSION="match-engine-2026-12-23.7-ticino|"+MODEL_VERSION;'));
  assert.equal(next.production_deploy_authorized,false);
  assert.equal(next.automatic_full_recalculation_authorized,false);
  assert.equal(next.merge_authorized,false);
});
test("next candidate expands only the explicit Ticino selection",()=>{
  for(const place of ["Lugano","Stabio","Mendrisio","Bioggio","Coldrerio","Manno","Cadempino"]){
    assert.equal(locationHit(place,["Lugano e Ticino"]),true,place);
  }
  for(const place of ["Stabio","Mendrisio","Bioggio","Coldrerio","Manno","Cadempino","Mannheim"]){
    assert.equal(locationHit(place,["Lugano"]),false,place);
  }
  assert.equal(locationHit("Mannheim",["Lugano e Ticino"]),false);
});

test("every staged .7 source blob matches independently pinned hashes",()=>{
  const matcherDir=fileURLToPath(new URL("../",import.meta.url));
  for (const [filename, expected] of Object.entries(next.candidate_source_blobs)) {
    const bytes=readFileSync(resolve(matcherDir,filename));
    const hash=createHash("sha1").update("blob "+bytes.length+"\\0").update(bytes).digest("hex");
    assert.equal(hash,expected,filename);
  }
  assert.notEqual(next.candidate_source_blobs["index.ts"],current.files["index.ts"]);
  assert.equal(next.candidate_source_blobs["cv-evidence.mjs"],current.files["cv-evidence.mjs"]);
});
