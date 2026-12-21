import {assert,assertEquals} from "jsr:@std/assert@1";
const here=new URL(".",import.meta.url).pathname;
const expected=[
 {fraction:0.4,matched:355,considered:7041,matchDigest:"98b55424aa5c61233ce2eb9da531d3ad853f4d3bbab50ee64c69427abfa09d90",analysisDigest:"2d453a5eadcc627c8243c558698afc67e7acb7693259568939ce10e616c35520"},
 {fraction:1,matched:881,considered:17481,matchDigest:"206791a72f516993f8d44c12e87697822124174d549820c13f3801f214f5bb06",analysisDigest:"fab1695df50f5d43d3ec64152706ae063601949a0993c551a7ab58349da517ff"},
];
Deno.test("kernel capacity regression on 5827 synthetic offers: identical outcomes, CV selection only for plausible jobs",async()=>{
 for(const t of expected){
  const out=await new Deno.Command(Deno.execPath(),{args:["run","-q","--allow-env","--allow-read","--import-map="+here+"../equivalence/import_map.json",here+"run-capacity.ts",here+"../index.ts","5827",String(t.fraction)],stdout:"piped",stderr:"piped"}).output();
  if(!out.success)throw Error(new TextDecoder().decode(out.stderr));
  const r=JSON.parse(new TextDecoder().decode(out.stdout));
  assertEquals(r.n,5827);assertEquals(r.users,3);assertEquals(r.cvs,5);
  assertEquals(r.stats.considered,t.considered);
  assertEquals(r.stats.matched,t.matched);
  assertEquals(r.matchDigest,t.matchDigest,"same recommendations and explanations");
  assertEquals(r.analysisDigest,t.analysisDigest,"same per-job metadata analysis");
  assert(r.stats.cvSelections>0&&r.stats.cvSelections<r.stats.considered/2,"CV examined on incompatible vacancies");
  console.log("capacity synthetic "+JSON.stringify({fraction:t.fraction,considered:r.stats.considered,cvSelections:r.stats.cvSelections,matched:r.stats.matched,cpuMs:r.cpuMs,elapsedMs:r.elapsedMs}));
 }
});
