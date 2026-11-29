import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {resolve} from "node:path";
import {createServer} from "node:net";
import type {AddressInfo} from "node:net";
import type pg from "pg";
import type {Browser} from "playwright";
import {setTimeout as delay} from "node:timers/promises";
type Input={base:string;organizationId:string;repCookie:string;ownerCookie:string;managerCookie:string;browser:Browser;admin:pg.Pool;rep:string;manager:string;knownCompany:string;accountId:string;leadId:string};
export async function verifyNativeCrmShell(x:Input){
 const portServer=createServer();await new Promise<void>((resolve,reject)=>{portServer.once("error",reject);portServer.listen(0,"127.0.0.1",resolve);});
 const port=(portServer.address() as AddressInfo).port;await new Promise<void>((resolve,reject)=>portServer.close(e=>e?reject(e):resolve()));
 const origin="http://127.0.0.1:"+port;
 const child=spawn(process.execPath,[resolve("node_modules/next/dist/bin/next"),"dev","--hostname","127.0.0.1","--port",String(port)],{
  cwd:resolve("frontend"),env:{...process.env,NODE_ENV:"development",NEXT_TELEMETRY_DISABLED:"1",P5_SHELL_CI:"true",P5_SHELL_CI_ORIGIN:origin,P5_SHELL_CI_UPSTREAM:x.base,P5_SHELL_CI_ORG:x.organizationId},stdio:"ignore",detached:true});
 let failed=false;let checkpoint="startup";child.on("error",()=>{failed=true;});
 const ctx=await x.browser.newContext();
 try{
  let ready=false;
  for(let i=0;i<90&&!failed&&child.exitCode===null;i++){
   try{const r=await fetch(origin+"/app/crm/leads",{signal:AbortSignal.timeout(10000),redirect:"manual"});if(r.status===200){ready=true;break;}}catch{}
   await delay(1000);
  }
  assert.equal(ready,true,"Native Next CRM route did not become available");
  checkpoint="bridge";
  const api=origin+"/api/p5/"+x.organizationId+"/crm/";
  const req=(path:string,cookie?:string)=>fetch(api+path,{headers:{"X-P5-Leads":"1",...(cookie?{Cookie:"p5_fixture="+cookie}:{})},redirect:"manual",signal:AbortSignal.timeout(20000)});
  checkpoint="anonymous";assert.equal((await req("shell-context")).status,401);
  checkpoint="owner";assert.equal((await req("shell-context",x.ownerCookie)).status,403);
  checkpoint="rep";const allowed=await req("shell-context",x.repCookie);assert.equal(allowed.status,200);
  checkpoint="rep-capabilities";const envelope=await allowed.json();assert.equal(envelope.data.rep,true);assert.equal(envelope.data.canImport,true);assert.equal(envelope.data.canExport,false);
  checkpoint="manager";assert.equal((await req("shell-context",x.managerCookie)).status,200);
  checkpoint="unknown";assert.equal((await req("unknown",x.repCookie)).status,404);
  checkpoint="foreign-origin";assert.equal((await fetch(api+"leads",{method:"POST",headers:{"X-P5-Leads":"1",Cookie:"p5_fixture="+x.repCookie,Origin:"https://foreign.example.com","Content-Type":"application/json"},body:"{}",signal:AbortSignal.timeout(10000)})).status,403);
  checkpoint="browser";await ctx.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await ctx.addCookies([{name:"p5_fixture",value:x.repCookie,url:origin,httpOnly:true,sameSite:"Strict"}]);
  const page=await ctx.newPage();page.setDefaultTimeout(30000);
  await page.goto(origin+"/app/crm/leads");
  const nav=page.getByRole("navigation",{name:"CRM modules",exact:true});
  await nav.getByRole("link",{name:"CSV import",exact:true}).waitFor();
  assert.equal(await nav.getByRole("link",{name:"Export and bulk",exact:true}).count(),0);
  assert.equal(await nav.getByRole("link",{name:"Duplicates",exact:true}).count(),0);
  await page.getByLabel("Company name",{exact:true}).fill("Demo Native CRM Lead");
  await page.getByLabel("Contact email",{exact:true}).fill("nativecrm@example.com");
  await page.getByRole("button",{name:"Save lead",exact:true}).click();await page.getByText("Lead saved.",{exact:true}).waitFor();
  assert.equal(Number((await x.admin.query("SELECT count(*) FROM p5_ci.leads WHERE organization_id=$1 AND contact_email='nativecrm@example.com'",[x.organizationId])).rows[0].count),1);
  await page.reload();await page.getByLabel("Search leads",{exact:true}).fill("Native CRM");
  await page.getByRole("button",{name:"Load leads",exact:true}).click();await page.getByRole("button",{name:"View Demo Native CRM Lead",exact:true}).waitFor();
  await nav.getByRole("link",{name:"Onboarding",exact:true}).click();
  await page.getByLabel("Account ID",{exact:true}).fill(x.accountId);
  await page.getByRole("button",{name:"Load account onboarding",exact:true}).click();
  await page.getByRole("article",{name:x.knownCompany,exact:true}).getByText("READY · 3/3 completed",{exact:true}).waitFor();
  await page.goto(origin+"/app/crm/exports");await page.getByText("Module access denied.",{exact:true}).waitFor();
  await x.admin.query("UPDATE p5_ci.import_grants SET active=false WHERE organization_id=$1 AND user_id=$2",[x.organizationId,x.rep]);
  try{await page.goto(origin+"/app/crm/imports");await page.getByText("Module access denied.",{exact:true}).waitFor();assert.equal(await page.getByRole("navigation",{name:"CRM modules",exact:true}).getByRole("link",{name:"CSV import",exact:true}).count(),0);}
  finally{await x.admin.query("UPDATE p5_ci.import_grants SET active=true WHERE organization_id=$1 AND user_id=$2",[x.organizationId,x.rep]);}
  await ctx.clearCookies();await page.goto(origin+"/app/crm/leads");await page.getByText("CRM access denied or unavailable.",{exact:true}).waitFor();
  assert.equal(await page.getByRole("button",{name:"Save lead",exact:true}).count(),0);
  console.log("P5_NATIVE_SHELL_PASS: actual Next app navigation, signed fixture session, persisted mutation, account onboarding and live permission revocation");
 }catch(error){
  console.error("P5_NATIVE_SHELL_CHECKPOINT="+checkpoint+" childExit="+String(child.exitCode));
  throw error;
 }finally{
  await ctx.close();
  if(child.pid&&child.exitCode===null){try{process.kill(-child.pid,"SIGTERM");}catch{}}
 }
}
