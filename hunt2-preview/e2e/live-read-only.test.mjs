import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {LIVE_BASE,liveConfiguration,classifyLiveRequest,installLiveReadOnlyGuard} from "./live-read-only.mjs";

const origin="https://dfiokxjfgqoboxckcuut.supabase.co";
const id="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222";
const account={email:"qa-a@example.test",password:"synthetic-pass-a",id};
const env={HUNT_E2E_TEST_ACCOUNTS_CONFIRMED:"synthetic-only",HUNT_E2E_EMAIL:account.email,HUNT_E2E_PASSWORD:account.password,HUNT_E2E_USER_ID:id,HUNT_E2E_EMAIL_2:"qa-b@example.test",HUNT_E2E_PASSWORD_2:"synthetic-pass-b",HUNT_E2E_USER_ID_2:other};

test("live requires approval, two distinct synthetic identities and official URL",()=>{
 assert.equal(liveConfiguration(env,LIVE_BASE).accounts.length,2);
 for(const bad of [{...env,HUNT_E2E_TEST_ACCOUNTS_CONFIRMED:""},{...env,HUNT_E2E_USER_ID_2:id},{...env,HUNT_E2E_EMAIL_2:account.email.toUpperCase()},{...env,HUNT_E2E_PASSWORD_2:""},{...env,HUNT_SHOT:"/tmp/shot"}])assert.throws(()=>liveConfiguration(bad));
 for(const base of ["http://giuliagrimaldi135-wq.github.io/HUNT-/hunt2-preview/","https://example.test/","https://giuliagrimaldi135-wq.github.io.evil.test/HUNT-/hunt2-preview/"])assert.throws(()=>liveConfiguration(env,base));
});

const classify=(method,url,preflightMethod)=>classifyLiveRequest({method,url,preflightMethod});
for(const [method,path,expected] of [
 ["GET","/rest/v1/jobs","read"],["HEAD","/rest/v1/user_cvs","read"],["GET","/auth/v1/user","read"],
 ["POST","/auth/v1/token?grant_type=password","auth"],["POST","/auth/v1/token?grant_type=refresh_token","auth"],["POST","/auth/v1/logout?scope=global","auth"],
 ["POST","/rest/v1/jobs","blocked"],["PATCH","/rest/v1/applications","blocked"],["DELETE","/rest/v1/user_cvs","blocked"],["PUT","/rest/v1/profiles","blocked"],
 ["GET","/rest/v1/rpc/hunt_delete_my_account","blocked"],["POST","/rest/v1/rpc/hunt_delete_my_account","blocked"],
 ["GET","/rest/v1/auth_users","blocked"],["GET","/storage/v1/object/authenticated/cvs/private.pdf","blocked"],
 ["POST","/storage/v1/object/cvs/file.pdf","blocked"],["POST","/functions/v1/hunt-application-dossier","blocked"],["GET","/functions/v1/hunt-match-refresh","blocked"],
 ["POST","/auth/v1/signup","blocked"],["PUT","/auth/v1/user","blocked"],["POST","/auth/v1/recover","blocked"],
 ["POST","/auth/v1/token?grant_type=password&grant_type=refresh_token","blocked"],["POST","/auth/v1/token?grant_type=pkce","blocked"],["POST","/auth/v1/logout?scope=others","blocked"],
 ["GET","/rest/v1/jobs%2fother","blocked"],["GET","/rest/v1/jobs/","blocked"]
])test(method+" "+path+" → "+expected,()=>assert.equal(classify(method,origin+path),expected));

test("static resources are restricted to official HTTPS locations and reads",()=>{
 assert.equal(classify("GET",LIVE_BASE+"app.js?v=1"),"static");
 assert.equal(classify("GET","https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm"),"static");
 for(const bad of ["https://giuliagrimaldi135-wq.github.io/HUNT-/../other","https://cdn.jsdelivr.net/other","https://dfiokxjfgqoboxckcuut.supabase.co.evil.test/rest/v1/jobs","https://evil@dfiokxjfgqoboxckcuut.supabase.co/rest/v1/jobs","http://dfiokxjfgqoboxckcuut.supabase.co/rest/v1/jobs","https://example.test/"])assert.equal(classify("GET",bad),"blocked");
 assert.equal(classify("POST",LIVE_BASE),"blocked");
});
test("preflight cannot authorize a mutating or unlisted endpoint",()=>{
 assert.equal(classify("OPTIONS",origin+"/rest/v1/jobs","GET"),"preflight");
 assert.equal(classify("OPTIONS",origin+"/auth/v1/token?grant_type=password","POST"),"preflight");
 assert.equal(classify("OPTIONS",origin+"/rest/v1/jobs","DELETE"),"blocked");
 assert.equal(classify("OPTIONS",origin+"/functions/v1/hunt-match-refresh","POST"),"blocked");
 assert.equal(classify("OPTIONS",origin+"/rest/v1/jobs"),"blocked");
});

function harness(){
 const handlers={};
 const ctx={async route(pattern,fn){assert.equal(pattern,"**/*");handlers.http=fn},async routeWebSocket(pattern,fn){assert.equal(pattern,"**/*");handlers.ws=fn}};
 return {ctx,handlers,async request(opts={}){
  const events=[];
  const request={url:()=>opts.url||origin+"/rest/v1/jobs",method:()=>opts.method||"GET",headers:()=>opts.headers||{},postDataJSON:()=>opts.body};
  const response={status:()=>opts.status??200,ok:()=>opts.status===undefined||opts.status>=200&&opts.status<300,json:async()=>opts.response??{user:{id},access_token:"test-access",refresh_token:"test-refresh"},dispose:async()=>events.push("dispose")};
  const route={request:()=>request,fetch:async config=>{events.push(["fetch",config]);if(opts.error)throw new Error("private diagnostic");return response},fulfill:async()=>events.push("fulfill"),abort:async()=>events.push("abort")};
  await handlers.http(route);return events;
 }};
}
const login={url:origin+"/auth/v1/token?grant_type=password",method:"POST",body:{email:account.email,password:account.password}};
const token={authorization:"Bearer test-access"};
const fetched=e=>e.some(x=>Array.isArray(x)&&x[0]==="fetch");

test("guard blocks before authentication and verifies the approved identity",async()=>{
 const h=harness(),stats=await installLiveReadOnlyGuard(h.ctx,account);
 assert.deepEqual(await h.request(),["abort"]);
 assert.deepEqual(await h.request({...login,body:{email:"someone@example.test",password:account.password}}),["abort"]);
 const wrong=await h.request({...login,response:{user:{id:other},access_token:"other-access",refresh_token:"other-refresh"}});
 assert.ok(fetched(wrong));assert.ok(!wrong.includes("fulfill"));
 assert.deepEqual(await h.request({headers:token}),["abort"]);
 assert.ok((await h.request(login)).includes("fulfill"));
 assert.ok((await h.request({headers:token})).includes("fulfill"));
 assert.equal(stats.blocked,4);
});
test("guard requires bearer and exact owner scope, rejects private embeds",async()=>{
 const h=harness(),stats=await installLiveReadOnlyGuard(h.ctx,account);await h.request(login);
 const own=origin+"/rest/v1/user_cvs?user_id=eq."+id;
 for(const opts of [{url:own},{url:own,headers:{authorization:"Bearer unrelated-token"}},{url:origin+"/rest/v1/user_cvs",headers:token},{url:origin+"/rest/v1/user_cvs?user_id=eq."+other,headers:token},{url:own+"&user_id=eq."+other,headers:token},{url:origin+"/rest/v1/jobs?select=id,user_cvs(id)",headers:token},{url:origin+"/rest/v1/jobs?select=id,x:user_cvs!inner(id)",headers:token}])assert.deepEqual(await h.request(opts),["abort"]);
 assert.ok((await h.request({url:own,headers:token})).includes("fulfill"));
 assert.equal(stats.blocked,7);
});
test("all writes, function invocations and WebSockets fail closed",async()=>{
 const h=harness(),stats=await installLiveReadOnlyGuard(h.ctx,account);await h.request(login);
 for(const method of ["POST","PUT","PATCH","DELETE"]){assert.deepEqual(await h.request({url:origin+"/rest/v1/applications",method,headers:token}),["abort"])}
 let closed=false;await h.handlers.ws({close:async()=>{closed=true}});
 assert.equal(closed,true);assert.equal(stats.blocked,5);
});
test("redirects are not followed or delivered; network failures are counted",async()=>{
 const h=harness(),stats=await installLiveReadOnlyGuard(h.ctx,account);
 for(const status of [301,302,307,308]){
  const events=await h.request({url:LIVE_BASE,status});
  assert.deepEqual(events,[["fetch",{maxRedirects:0,maxRetries:0,timeout:30000}],"abort","dispose"]);
 }
 const events=await h.request({url:LIVE_BASE,error:true});assert.ok(events.includes("abort"));
 assert.equal(stats.redirects,4);assert.equal(stats.errors,1);
});
test("refresh is restricted to the approved session; logout invalidates it",async()=>{
 const h=harness(),stats=await installLiveReadOnlyGuard(h.ctx,account);await h.request(login);
 const refresh=origin+"/auth/v1/token?grant_type=refresh_token";
 assert.deepEqual(await h.request({url:refresh,method:"POST",body:{refresh_token:"other"}}),["abort"]);
 assert.ok((await h.request({url:refresh,method:"POST",body:{refresh_token:"test-refresh"}})).includes("fulfill"));
 assert.ok((await h.request({url:origin+"/auth/v1/logout?scope=local",method:"POST",headers:token})).includes("fulfill"));
 assert.deepEqual(await h.request({headers:token}),["abort"]);
 assert.equal(stats.blocked,2);
});
test("live CLI fails before browser launch and does not print credentials",()=>{
 const runner=fileURLToPath(new URL("run-e2e.mjs",import.meta.url));
 const result=spawnSync(process.execPath,[runner,"--mode=live"],{env:{PATH:process.env.PATH,HUNT_E2E_PASSWORD:"DO-NOT-PRINT"},encoding:"utf8"});
 assert.equal(result.status,2);assert.match(result.stderr,/dedicated synthetic accounts/);
 assert.doesNotMatch(result.stdout+result.stderr,/DO-NOT-PRINT/);
 const source=readFileSync(runner,"utf8");
 assert.match(source,/serviceWorkers:"block",acceptDownloads:false/);
 assert.match(source,/if\(MODE==="live"\)\{results.push\(\{name,ok:false,error:"Live check failed/);
 assert.match(source,/if\(MODE==="fake"&&await page.\$\("#letterGenerate"\)\)/);
});
