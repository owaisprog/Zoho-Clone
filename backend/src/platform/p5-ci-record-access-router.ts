import express,{Router,type Request,type ErrorRequestHandler} from "express";
import {isCanonicalUuidV4} from "./p4-approved-uuid.js";
import type {StageIdentity} from "./staging-membership-db.js";
import {LeadError} from "./p5-ci-leads.js";
import type {CiP5RecordAccess} from "./p5-ci-record-access.js";
export function createCiP5RecordAccessRouter(db:CiP5RecordAccess,verified:(req:Request)=>Promise<StageIdentity|null>){
 const router=Router(),path="/:orgId/crm";
 const handle=(write:boolean,run:(x:StageIdentity,org:string,id:unknown,body:unknown)=>Promise<unknown>)=>async(q:Request,r:express.Response)=>{
 try{r.setHeader("Cache-Control","no-store, private");r.setHeader("X-Content-Type-Options","nosniff");
 const x=await verified(q);if(!x){r.status(401).json({status:"denied",applicationAccess:false});return;}
 if(!isCanonicalUuidV4(q.params.orgId)||Object.keys(q.query).length||(write&&!q.is("application/json")))throw new LeadError(400);
 r.json({scope:"p5-synthetic",data:await run(x,q.params.orgId,q.params.id,q.body),applicationAccess:false});
 }catch(e){r.status(e instanceof LeadError?e.status:503).json({status:"denied",applicationAccess:false});}};
 const json=express.json({limit:"2kb",strict:true});
 router.get(path+"/record-access/:id",handle(false,(x,o,i)=>db.recordAccess(x,o,i)));
 router.post(path+"/record-access/:id",json,handle(true,(x,o,i,b)=>db.saveRecordShare(x,o,i,b)));
 router.get(path+"/call-details/:id",handle(false,(x,o,i)=>db.callDetails(x,o,i)));
 router.post(path+"/call-details/:id",json,handle(true,(x,o,i,b)=>db.saveCallDetails(x,o,i,b)));
 const malformed:ErrorRequestHandler=(_e,_q,r,_n)=>{r.status(400).json({status:"denied",applicationAccess:false});};router.use(malformed);return router;
}
