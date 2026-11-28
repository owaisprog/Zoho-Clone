import {Router,type Request} from "express";
import {isCanonicalUuidV4} from "./p4-approved-uuid.js";
import type {StageIdentity} from "./staging-membership-db.js";
import {LeadError} from "./p5-ci-leads.js";
import type {CiP5AppShell} from "./p5-ci-app-shell.js";
export function createCiP5AppShellRouter(db:Pick<CiP5AppShell,"shellContext">,verified:(req:Request)=>Promise<StageIdentity|null>){
 const router=Router();
 router.get("/:orgId/crm/shell-context",async(q,r)=>{try{
 r.setHeader("Cache-Control","no-store, private");r.setHeader("X-Content-Type-Options","nosniff");
 const x=await verified(q);if(!x){r.status(401).json({status:"denied",applicationAccess:false});return;}
 if(!isCanonicalUuidV4(q.params.orgId)||Object.keys(q.query).length)throw new LeadError(400);
 r.json({scope:"p5-synthetic",data:await db.shellContext(x,q.params.orgId),applicationAccess:false});
 }catch(e){r.status(e instanceof LeadError?e.status:503).json({status:"denied",applicationAccess:false});}});
 return router;
}
