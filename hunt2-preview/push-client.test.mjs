import test from "node:test";
import assert from "node:assert/strict";
import {pushSupport, base64UrlToBytes, subscriptionRegisteredFor, disconnectPushOnLogout} from "./push-client.mjs";

const supported = {serviceWorker:{}};
const supportedWindow = {PushManager:function(){},Notification:{permission:"default"},matchMedia:()=>({matches:false})};

test("iPhone Safari requires add-to-home-screen instead of immediately requesting permission",()=>{
  assert.equal(pushSupport({...supported,userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",standalone:false},supportedWindow).state,"ios_home");
  assert.equal(pushSupport({...supported,userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",standalone:true},supportedWindow).state,"ready");
});
test("regular supported browsers and denied permission get distinct states",()=>{
  assert.equal(pushSupport({...supported,userAgent:"Android Chrome"},supportedWindow).state,"ready");
  assert.equal(pushSupport({...supported,userAgent:"Android Chrome"},{...supportedWindow,Notification:{permission:"denied"}}).state,"denied");
  assert.equal(pushSupport({userAgent:"old browser"},{Notification:{permission:"default"}}).state,"unsupported");
});
test("subscription lookup always verifies current user's ownership",async()=>{
  const calls=[];
  const request={
    eq(key,value){calls.push([key,value]);return this;},
    maybeSingle:async()=>({data:{id:"sub-1"},error:null})
  };
  const db={from(table){assert.equal(table,"push_subscriptions");return{select(fields){assert.equal(fields,"id");return request;}}}};
  let assertions=0;
  assert.equal(await subscriptionRegisteredFor(db,{endpoint:"https://push.example/device"},"owner-123",()=>{assertions++}),true);
  assert.deepEqual(calls,[["user_id","owner-123"],["endpoint","https://push.example/device"]]);
  assert.equal(assertions,2);
});
test("a local browser subscription is not proof of account registration",async()=>{
  const request = {
    eq(){ return this; },
    maybeSingle: async()=>({data:null,error:null})
  };
  const db = { from(){ return { select(){ return request; } }; } };
  assert.equal(await subscriptionRegisteredFor(db,{endpoint:"https://push.example/device"},"owner-123"),false);
  assert.equal(await subscriptionRegisteredFor(db,null,"owner-123"),false);
});
test("base64url VAPID conversion handles URL safe base64",()=>{
  const orig=Buffer.from([251,255,1,2]);
  const encoded=orig.toString("base64url");
  const old=globalThis.atob;
  globalThis.atob=(v)=>Buffer.from(v,"base64").toString("binary");
  try {assert.deepEqual([...base64UrlToBytes(encoded)],[...orig])}
  finally{globalThis.atob=old}
});

test("logout reports server cleanup errors even after successful local unsubscribe",async()=>{
  const existingNavigator=globalThis.navigator, existingWindow=globalThis.window;
  const calls=[];
  const sub={endpoint:"https://push.example/device",unsubscribe:async()=>true};
  const query={
    eq(key,value){calls.push([key,value]);return this;},
    then(resolve){return Promise.resolve({error:{message:"database unavailable"}}).then(resolve);}
  };
  const db={from(table){
    assert.equal(table,"push_subscriptions");
    return {delete(){return query;}};
  }};
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{
    userAgent:"Android Chrome",
    serviceWorker:{getRegistration:async()=>({pushManager:{getSubscription:async()=>sub}})}
  }});
  Object.defineProperty(globalThis,"window",{configurable:true,value:{
    PushManager:function(){},Notification:{permission:"granted"}
  }});
  try {
    let checked=0;
    assert.equal(await disconnectPushOnLogout(db,"owner-123",()=>{checked++}),false);
    assert.deepEqual(calls,[["endpoint",sub.endpoint],["user_id","owner-123"]]);
    assert.ok(checked>=3);
  } finally {
    if(existingNavigator===undefined)delete globalThis.navigator;
    else Object.defineProperty(globalThis,"navigator",{configurable:true,value:existingNavigator});
    if(existingWindow===undefined)delete globalThis.window;
    else Object.defineProperty(globalThis,"window",{configurable:true,value:existingWindow});
  }
});
test("logout confirms success only when local unsubscribe and owner-scoped delete both succeed",async()=>{
  const existingNavigator=globalThis.navigator,existingWindow=globalThis.window;
  const sub={endpoint:"https://push.example/device",unsubscribe:async()=>true};
  const query={eq(){return this;},then(resolve){return Promise.resolve({error:null}).then(resolve);}};
  const db={from(){return {delete(){return query;}}}};
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{
    userAgent:"Android Chrome",serviceWorker:{getRegistration:async()=>({pushManager:{getSubscription:async()=>sub}})}
  }});
  Object.defineProperty(globalThis,"window",{configurable:true,value:{
    PushManager:function(){},Notification:{permission:"granted"}
  }});
  try {assert.equal(await disconnectPushOnLogout(db,"owner-123"),true);}
  finally{
    if(existingNavigator===undefined)delete globalThis.navigator;
    else Object.defineProperty(globalThis,"navigator",{configurable:true,value:existingNavigator});
    if(existingWindow===undefined)delete globalThis.window;
    else Object.defineProperty(globalThis,"window",{configurable:true,value:existingWindow});
  }
});
