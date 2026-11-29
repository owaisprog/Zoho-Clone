import {isStageOrgId} from "./staging-membership";
export type P5ShellContext={organizationId:string;rep:boolean;manager:boolean;admin:boolean;canImport:boolean;canExport:boolean;canBulk:boolean};
export const modules=[
 {id:"leads",label:"Leads"},{id:"accounts",label:"Accounts"},{id:"contacts",label:"Contacts"},{id:"conversion",label:"Conversion"},{id:"deals",label:"Deals"},{id:"board",label:"Sales board"},{id:"pipelines",label:"Pipelines"},{id:"activities",label:"Activities"},{id:"followups",label:"Follow-ups"},{id:"emails",label:"Email history"},{id:"handoffs",label:"Onboarding"},{id:"search",label:"Search and views"},{id:"reports",label:"Reports"},{id:"lead-rules",label:"Lead rules"},{id:"duplicates",label:"Duplicates"},{id:"imports",label:"CSV import"},{id:"exports",label:"Export and bulk"},{id:"record-access",label:"Record access"},{id:"settings",label:"CRM settings"}
] as const;
export type P5Module=typeof modules[number]["id"];
export function isP5Module(v:unknown):v is P5Module{return modules.some(m=>m.id===v);}
export function canOpen(m:P5Module,c:P5ShellContext){
 if(m==="imports")return c.canImport;
 if(m==="exports")return c.canExport||c.canBulk;
 if(m==="duplicates")return c.manager;
 return c.rep||c.manager;
}
export function parseShellContext(v:unknown,org:string):P5ShellContext{
 if(!v||typeof v!=="object"||Array.isArray(v))throw Error("P5_CONTEXT_INVALID");
 const envelope=v as Record<string,unknown>;
 if(Object.keys(envelope).sort().join(",")!=="applicationAccess,data,scope"||envelope.scope!=="p5-synthetic"||envelope.applicationAccess!==false||!envelope.data||typeof envelope.data!=="object"||Array.isArray(envelope.data))throw Error("P5_CONTEXT_INVALID");
 const c=envelope.data as Record<string,unknown>;
 if(Object.keys(c).sort().join(",")!=="admin,canBulk,canExport,canImport,manager,organizationId,rep"||!isStageOrgId(org)||c.organizationId!==org||typeof c.rep!=="boolean"||typeof c.manager!=="boolean"||typeof c.admin!=="boolean"||typeof c.canImport!=="boolean"||typeof c.canExport!=="boolean"||typeof c.canBulk!=="boolean"||(!c.rep&&!c.manager)||(c.admin&&!c.manager)||(c.canImport&&!c.rep))throw Error("P5_CONTEXT_INVALID");
 return {organizationId:org,rep:c.rep,manager:c.manager,admin:c.admin,canImport:c.canImport,canExport:c.canExport,canBulk:c.canBulk};
}
export async function loadShellContext(org:string,signal:AbortSignal){
 if(!isStageOrgId(org))throw Error("P5_CONTEXT_INVALID");
 const r=await fetch("/api/p5/"+org+"/crm/shell-context",{headers:{"X-P5-Leads":"1",Accept:"application/json"},credentials:"same-origin",cache:"no-store",redirect:"error",signal});
 if(!r.ok||!r.headers.get("content-type")?.includes("application/json"))throw Error("P5_CONTEXT_DENIED");
 return parseShellContext(await r.json(),org);
}
