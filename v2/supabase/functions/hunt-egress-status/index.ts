// HUNT egress-guard status for the GitHub monitor (hunt-supabase-guard.yml).
// The caller proves who it is with the OIDC token GitHub signs for each
// workflow run; no key or password is stored anywhere. Only that workflow,
// on main, can read the status. The publishable key is not needed.
import {meterUsage,serviceKey} from "./usage-meter.mjs";
import {createClient} from "npm:@supabase/supabase-js@2";
import {createRemoteJWKSet,jwtVerify} from "npm:jose@5.9.6";
import {ISSUER,AUDIENCE,monitorDecision,loggableClaims,monitorView} from "./oidc-policy.mjs";

const JWKS=createRemoteJWKSet(new URL(ISSUER+"/.well-known/jwks"));

Deno.serve(meterUsage("hunt-egress-status",async req=>{
 if(req.method!=="POST")return Response.json({error:"method_not_allowed"},{status:405});
 const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
 if(!token)return Response.json({error:"unauthorized"},{status:401});
 let payload:any;
 try{({payload}=await jwtVerify(token,JWKS,{issuer:ISSUER,audience:AUDIENCE}))}
 catch{console.log(JSON.stringify({hunt_egress_status:"rejected",reason:"invalid_signature_or_expired"}));return Response.json({error:"unauthorized"},{status:401})}
 // Identity fields only (never the token): lets the owner check which run called.
 const decision=monitorDecision(payload);
 console.log(JSON.stringify({hunt_egress_status:decision==="ok"?"accepted":"rejected",reason:decision,claims:loggableClaims(payload)}));
 if(decision!=="ok")return Response.json({error:"forbidden"},{status:403});
 const url=Deno.env.get("SUPABASE_URL")||"",key=serviceKey();
 if(!url||!key)return Response.json({error:"server_misconfigured"},{status:500});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.rpc("hunt_egress_alert");
 if(error)return Response.json({error:"status_unavailable"},{status:503});
 return Response.json(monitorView(data));
}));
