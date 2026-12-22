import test from "node:test";
import assert from "node:assert/strict";
import {locationHit} from "./location-match.mjs";

test("Lugano-only legacy preferences never include Stabio",()=>{
 assert.equal(locationHit("Lugano",["Lugano"]),true);
 for(const city of ["Stabio","Mendrisio","Bioggio","Coldrerio","Manno","Cadempino"]){
  assert.equal(locationHit(city,["Lugano"]),false,city);
 }
});
test("explicit Lugano e Ticino opt-in includes the configured towns",()=>{
 for(const city of ["Lugano","Stabio","Mendrisio","Bioggio","Coldrerio","Manno","Cadempino","Stabio - VF Campus"]){
  assert.equal(locationHit(city,["Lugano e Ticino"]),true,city);
 }
});
test("unrelated Swiss cities remain outside the selected area",()=>{
 for(const city of ["Zurigo","Ginevra","Basilea","Berna","Zurich"]){
  assert.equal(locationHit(city,["Lugano e Ticino"]),false,city);
 }
});
test("other existing city preferences keep working in Italian and English",()=>{
 assert.equal(locationHit("Milan",["Milano"]),true);
 assert.equal(locationHit("Paris",["Parigi"]),true);
 assert.equal(locationHit("Rome",["Roma"]),true);
 assert.equal(locationHit("Stabio",["Milano","Lugano e Ticino"]),true);
 assert.equal(locationHit("Rome",["Milano","Lugano e Ticino"]),false);
});
test("Ticino selection matches city boundaries, not substrings",()=>{
 assert.equal(locationHit("Stabiolo",["Lugano e Ticino"]),false);
 assert.equal(locationHit("Mannova",["Lugano e Ticino"]),false);
});
