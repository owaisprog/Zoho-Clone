import {test} from "node:test";import assert from "node:assert/strict";
import {p5ShellConfig,p5BridgePath,p5Cookie} from "../src/lib/p5-shell-server";
import {parseShellContext,canOpen} from "../src/lib/p5-shell-context";
const org="99400000-0000-4000-8000-000000000001";
const env={CI:"true",GITHUB_ACTIONS:"true",NODE_ENV:"development",P5_LEADS_CI:"true",P5_SHELL_CI:"true",P5_SHELL_CI_ORIGIN:"http://127.0.0.1:3001",P5_SHELL_CI_UPSTREAM:"http://127.0.0.1:4001",P5_SHELL_CI_ORG:org};
test("native CRM bridge is denied outside disposable dev CI and fixed tenant",()=>{
 assert.equal(p5ShellConfig({}),null);assert.equal(p5ShellConfig({...env,NODE_ENV:"production"}),null);assert.equal(p5ShellConfig({...env,VERCEL:"1"}),null);assert.equal(p5ShellConfig({...env,P5_SHELL_CI_UPSTREAM:"https://example.com"}),null);
 assert.equal(p5ShellConfig(env)?.host,"127.0.0.1:3001");assert.equal(p5BridgePath([org,"crm","leads"],org),"/api/p5/"+org+"/crm/leads");
 assert.equal(p5BridgePath([org,"crm","leads",".."],org),null);assert.equal(p5BridgePath(["public","lead-capture","token"],org),null);
 const cookie="p5_fixture="+"a".repeat(64);assert.equal(p5Cookie("other=anything; "+cookie),cookie);assert.equal(p5Cookie(cookie+"; "+cookie),null);
});
test("permission-aware module navigation is derived from verified projection",()=>{
 const data={organizationId:org,rep:true,manager:false,admin:false,canImport:true,canExport:false,canBulk:false};
 const c=parseShellContext({scope:"p5-synthetic",applicationAccess:false,data},org);
 assert.equal(canOpen("leads",c),true);assert.equal(canOpen("imports",c),true);assert.equal(canOpen("exports",c),false);assert.equal(canOpen("duplicates",c),false);
 assert.throws(()=>parseShellContext({scope:"p5-synthetic",applicationAccess:true,data},org));assert.throws(()=>parseShellContext({scope:"p5-synthetic",applicationAccess:false,data:{...data,admin:true}},org));
});
