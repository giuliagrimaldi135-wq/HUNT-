// Re-run the actual handler in Deno using the frozen synthetic labels.
import {assert,assertEquals} from "jsr:@std/assert@1";
const here=new URL(".",import.meta.url).pathname;
async function run(fixture:string){
 const out=await new Deno.Command(Deno.execPath(),{
  args:["run","-q","--allow-env","--allow-read","--import-map="+here+"../equivalence/import_map.json",here+"run-holdout.ts",here+"../index.ts","./"+fixture],
  stdout:"piped",stderr:"piped"
 }).output();
 if(!out.success)throw Error(new TextDecoder().decode(out.stderr));
 return JSON.parse(new TextDecoder().decode(out.stdout));
}
Deno.test("frozen holdout: all 39 applicable labels pass, policy-conflicting labels remain recorded",async()=>{
 const r=await run("cases.json");
 assertEquals(r.users,20);assertEquals(r.cvVersions,21);assertEquals(r.labelledPairs,41);
 // The old employment_types question was intentionally removed on 15/12.
 // Excluding based only on those stale values would violate the product rule.
 // Preserve the original H03/H27 labels and report them explicitly rather
 // than silently changing the preregistered dataset.
 const conflicts=new Set(["H03","H27"]);
 const invalid=r.results.filter((x:any)=>!conflicts.has(x.id)&&x.failures.length);
 assertEquals(invalid.map((x:any)=>({id:x.id,failures:x.failures})),[]);
 for(const x of r.results.filter((x:any)=>conflicts.has(x.id))){
  assert(x.match,"legacy contract preference must not hide "+x.id);
  assertEquals(x.failures,["unexpected_recommendation"]);
 }
 assertEquals(r.passed,39);
});
Deno.test("distinct validation: all 14 cases pass after the documented possessive-year correction",async()=>{
 const r=await run("validation-cases.json");
 assertEquals(r.users,11);assertEquals(r.cvVersions,11);assertEquals(r.labelledPairs,14);
 assertEquals(r.results.filter((x:any)=>x.failures.length).map((x:any)=>({id:x.id,failures:x.failures})),[]);
 assertEquals(r.criticalFailed,0);
});
