import {CiP5RecordAccess} from "./p5-ci-record-access.js";
import {LeadError} from "./p5-ci-leads.js";
import type {StageIdentity} from "./staging-membership-db.js";
export class CiP5AppShell extends CiP5RecordAccess{
 async shellContext(x:StageIdentity,org:string){
 const args=this.scope(x,org);
 return this.transaction(false,async c=>{
 const v:unknown=(await c.query("SELECT p5_ci.read_shell_context($1,$2,$3) AS data",args)).rows[0]?.data;
 if(!v||typeof v!=="object"||Array.isArray(v))throw new LeadError(503);
 const r=v as Record<string,unknown>;
 if(Object.keys(r).sort().join(",")!=="admin,canBulk,canExport,canImport,manager,organizationId,rep"||r.organizationId!==org||typeof r.rep!=="boolean"||typeof r.manager!=="boolean"||typeof r.admin!=="boolean"||typeof r.canImport!=="boolean"||typeof r.canExport!=="boolean"||typeof r.canBulk!=="boolean"||(!r.rep&&!r.manager)||(r.admin&&!r.manager)||(r.canImport&&!r.rep))throw new LeadError(503);
 return {organizationId:org,rep:r.rep,manager:r.manager,admin:r.admin,canImport:r.canImport,canExport:r.canExport,canBulk:r.canBulk};
 });
 }
}
