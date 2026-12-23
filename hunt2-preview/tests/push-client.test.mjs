import test from "node:test";
import assert from "node:assert/strict";
import { pushSupport, base64UrlToBytes, NOTIFICATION_KINDS, subscriptionRegisteredFor, enablePush, disconnectPushOnLogout } from "../push-client.mjs";

const win = (standalone, perm = "default") => ({ matchMedia: () => ({ matches: standalone }), PushManager: function () {}, Notification: { permission: perm } });
test("iPhone needs the Home screen, Android works in the browser", () => {
  assert.equal(pushSupport({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)", serviceWorker: {} }, win(false)).state, "ios_home");
  assert.equal(pushSupport({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)", serviceWorker: {} }, win(true)).state, "ready");
  assert.equal(pushSupport({ userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/131", serviceWorker: {} }, win(false)).state, "ready");
  assert.equal(pushSupport({ userAgent: "Android", serviceWorker: {} }, win(false, "denied")).state, "denied");
});
test("base64url decoding of the server's public key; four kinds", () => {
  assert.deepEqual([...base64UrlToBytes("BAEC_-8")], [4, 1, 2, 255, 239]);
  assert.deepEqual(NOTIFICATION_KINDS.map((k) => k[0]), ["applications", "jobs", "news", "brands"]);
});

test("ownership query is scoped to the endpoint and account; errors and stale views fail closed", async () => {
  const calls = [];
  let row = null, error = null, active = true;
  const query = { select(v){calls.push(["select",v]);return this},eq(k,v){calls.push([k,v]);return this},
    async maybeSingle(){return { data: row, error }} };
  const db = { from(t){calls.push(["table",t]);return query} };
  const sub = { endpoint:"https://push.invalid/test" };
  const check=()=>{if(!active)throw Error("stale")};
  assert.equal(await subscriptionRegisteredFor(db,sub,"account-a",check),false);
  assert.deepEqual(calls,[["table","push_subscriptions"],["select","id"],["user_id","account-a"],["endpoint",sub.endpoint]]);
  row={id:"synthetic"};
  assert.equal(await subscriptionRegisteredFor(db,sub,"account-a",check),true);
  error={message:"offline"};
  await assert.rejects(subscriptionRegisteredFor(db,sub,"account-a",check),/verificare/);
  active=false;
  await assert.rejects(subscriptionRegisteredFor(db,sub,"account-a",check),/stale/);
});

async function withFakePush(fn){
  const descriptors=Object.fromEntries(["window","navigator","Notification"].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  let local=true,removed=0;
  const sub={endpoint:"https://push.invalid/test",toJSON:()=>({endpoint:"https://push.invalid/test",keys:{p256dh:"synthetic",auth:"synthetic"}}),
    async unsubscribe(){removed++;local=false;return true}};
  const reg={pushManager:{async getSubscription(){return local?sub:null},async subscribe(){local=true;return sub}}};
  const notification={permission:"granted",requestPermission:async()=>"granted"};
  const nav={userAgent:"Android",serviceWorker:{getRegistration:async()=>reg,register:async()=>reg,ready:Promise.resolve(reg)}};
  for(const [k,v] of Object.entries({window:{PushManager:function(){},Notification:notification},navigator:nav,Notification:notification}))
    Object.defineProperty(globalThis,k,{value:v,configurable:true});
  try{await fn({sub,local:()=>local,removed:()=>removed})}
  finally{for(const [k,d] of Object.entries(descriptors)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k]}}
}
test("a session change during activation prevents subscription registration",async()=>{
  await withFakePush(async()=>{
    let active=true;const calls=[];
    const db={async rpc(name){calls.push(name);active=false;return {data:"BAEC_-8",error:null}}};
    await assert.rejects(enablePush(db,()=>{if(!active)throw Error("stale")}),/stale/);
    assert.deepEqual(calls,["hunt_vapid_public_key"]);
  });
});
test("logout stops local delivery but reports failed server cleanup; deletion targets only departing owner",async()=>{
  await withFakePush(async({sub,local,removed})=>{
    const filters=[];
    const q={delete(){return this},eq(k,v){filters.push([k,v]);return this},then(ok,ko){return Promise.reject(Error("offline")).then(ok,ko)}};
    assert.equal(await disconnectPushOnLogout({from(t){assert.equal(t,"push_subscriptions");return q}},"account-a"),false);
    assert.equal(local(),false);assert.equal(removed(),1);
    assert.deepEqual(filters,[["endpoint",sub.endpoint],["user_id","account-a"]]);
  });
});
