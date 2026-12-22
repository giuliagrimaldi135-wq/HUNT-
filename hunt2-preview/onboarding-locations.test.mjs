import test from "node:test";
import assert from "node:assert/strict";
import {addChosenCity,findCitySuggestions,LOCATION_SUGGESTIONS,ticinoSuggestions,TICINO_CITY_SUGGESTIONS} from "./onboarding-locations.mjs";
test("city suggestions appear before typing and can be searched",()=>{
 assert.ok(LOCATION_SUGGESTIONS.length>100);
 assert.ok(findCitySuggestions("",18).length>0);
 assert.equal(findCitySuggestions("",260).length,LOCATION_SUGGESTIONS.length);
 assert.ok(findCitySuggestions("Milano").includes("Milano"));
 assert.ok(findCitySuggestions("zurigo").includes("Zurigo"));
});
test("any city can be added; duplicate city spelling is not added twice",()=>{
 assert.deepEqual(addChosenCity([],"Tallinn"),["Tallinn"]);
 assert.deepEqual(addChosenCity(["Milano"]," milano "),["Milano"]);
 assert.deepEqual(addChosenCity(["Torino"],"<img src=x>"),["Torino"]);
 assert.deepEqual(addChosenCity(["Lugano"],"Lugano"),["Lugano"]);
 assert.deepEqual(addChosenCity(["Roma"],"Miami"),["Roma","Miami"]);
});

test("Ticino suggestions require an explicit Lugano choice and do not mutate choices",()=>{
 const selected=[" lugano "],other=["MENDRISIO"];
 assert.deepEqual(ticinoSuggestions(["Milano"],["Lugano"]),[]);
 assert.deepEqual(ticinoSuggestions(selected,other),TICINO_CITY_SUGGESTIONS.filter(city=>city!=="Mendrisio"));
 assert.deepEqual(selected,[" lugano "]);assert.deepEqual(other,["MENDRISIO"]);
 assert.ok(findCitySuggestions("stabio").includes("Stabio"));
});
test("chosen municipalities are omitted in both lists and appear again after removal",()=>{
 const selected=addChosenCity(["Lugano"],"Manno");
 assert.deepEqual(selected,["Lugano","Manno"]);
 assert.ok(!ticinoSuggestions(selected,["Bioggio"]).includes("Manno"));
 assert.ok(!ticinoSuggestions(selected,["Bioggio"]).includes("Bioggio"));
 assert.ok(ticinoSuggestions(["Lugano"],[]).includes("Manno"));
 assert.deepEqual(ticinoSuggestions(["Manno"]),[]);
});

test("Lugano e Ticino is a separately searchable explicit choice",()=>{
 assert.ok(findCitySuggestions("Lugano e Ticino").includes("Lugano e Ticino"));
 assert.deepEqual(addChosenCity(["Lugano"],"Lugano e Ticino"),["Lugano","Lugano e Ticino"]);
 assert.ok(LOCATION_SUGGESTIONS.includes("Lugano"));
});
