import {CiP5ExportBulk} from "./p5-ci-export-bulk.js";
import {LeadError,parseLead} from "./p5-ci-leads.js";
import {parseActivity} from "./p5-ci-activities.js";
import {isCanonicalUuidV4 as uuid} from "./p4-approved-uuid.js";
import type {StageIdentity} from "./staging-membership-db.js";
const reject=():never=>{throw new LeadError(503);};
const exact=(v:unknown,k:string):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===k;
const rev=(v:unknown,min=0):v is number=>typeof v==="number"&&Number.isInteger(v)&&v>=min&&v<=1000000;
const duration=(v:unknown):v is number=>typeof v==="number"&&Number.isInteger(v)&&v>=1&&v<=480;
const outcome=(v:unknown):v is "COMPLETED"|"NO_ANSWER"|"RESCHEDULED"=>v==="COMPLETED"||v==="NO_ANSWER"||v==="RESCHEDULED";
export type ShareCommand={recipientId:string;requestId:string;active:boolean;expectedRevision:number};
export type CallCommand={id:string;kind:"CALL"|"MEETING";title:string;duration:number;outcome:"COMPLETED"|"NO_ANSWER"|"RESCHEDULED"};
const shareCommand=(v:unknown):v is ShareCommand=>exact(v,"active,expectedRevision,recipientId,requestId")&&uuid(v.recipientId)&&uuid(v.requestId)&&typeof v.active==="boolean"&&rev(v.expectedRevision,-1)&&v.expectedRevision<1000000;
const callCommand=(v:unknown):v is CallCommand=>exact(v,"duration,id,kind,outcome,title")&&uuid(v.id)&&(v.kind==="CALL"||v.kind==="MEETING")&&typeof v.title==="string"&&/^Demo [A-Za-z][A-Za-z0-9 &.-]{2,74}$/.test(v.title)&&duration(v.duration)&&outcome(v.outcome);
export function parseAccess(v:unknown,id:string){
 if(!exact(v,"access,canManage,events,lead,shares")||(v.access!=="OWN"&&v.access!=="TEAM"&&v.access!=="SHARED")||typeof v.canManage!=="boolean"||!Array.isArray(v.shares)||!Array.isArray(v.events)||v.shares.length>20||v.events.length>20||(!v.canManage&&(v.shares.length>0||v.events.length>0))||(v.access==="SHARED"&&v.canManage))return reject();
 const lead=parseLead(v.lead);if(lead.id!==id)return reject();
 let previous="";const shares=v.shares.map((s:unknown)=>{if(!exact(s,"active,eligible,recipientId,revision")||!uuid(s.recipientId)||s.recipientId<=previous||typeof s.active!=="boolean"||typeof s.eligible!=="boolean"||!rev(s.revision))return reject();previous=s.recipientId;return {recipientId:s.recipientId,active:s.active,eligible:s.eligible,revision:s.revision};});
 const seen=new Set<string>();const events=v.events.map((e:unknown)=>{if(!exact(e,"active,actorId,recipientId,requestId,revision")||!uuid(e.actorId)||!uuid(e.recipientId)||!uuid(e.requestId)||seen.has(e.requestId)||typeof e.active!=="boolean"||!rev(e.revision))return reject();seen.add(e.requestId);return {actorId:e.actorId,recipientId:e.recipientId,requestId:e.requestId,active:e.active,revision:e.revision};});
 return {lead,access:v.access,canManage:v.canManage,shares,events};
}
export function parseCall(v:unknown,deal:string){
 if(!exact(v,"activity,duration,outcome")||!duration(v.duration)||!outcome(v.outcome))return reject();
 const activity=parseActivity(v.activity,deal);if(activity.kind!=="CALL"&&activity.kind!=="MEETING")return reject();return {activity,duration:v.duration,outcome:v.outcome};
}
export function parseCalls(v:unknown,deal:string){if(!Array.isArray(v)||v.length>20)return reject();let previous="";return v.map(x=>{const r=parseCall(x,deal);if(r.activity.id<=previous)return reject();previous=r.activity.id;return r;});}
function receipt(v:unknown,expected:number){if(!exact(v,"revision")||v.revision!==expected+1)return reject();return {revision:v.revision};}

export class CiP5RecordAccess extends CiP5ExportBulk{
 async recordAccess(x:StageIdentity,org:string,id:unknown){const args=this.scope(x,org);if(!uuid(id))throw new LeadError(400);return this.transaction(false,async c=>parseAccess((await c.query("SELECT p5_ci.read_record_access($1,$2,$3,$4) AS data",[...args,id])).rows[0]?.data,id));}
 async saveRecordShare(x:StageIdentity,org:string,id:unknown,raw:unknown){const args=this.scope(x,org);if(!uuid(id)||!shareCommand(raw))throw new LeadError(400);return this.transaction(true,async c=>receipt((await c.query("SELECT p5_ci.write_record_share($1,$2,$3,$4,$5,$6,$7,$8) AS data",[...args,id,raw.recipientId,raw.requestId,raw.active,raw.expectedRevision])).rows[0]?.data,raw.expectedRevision));}
 async callDetails(x:StageIdentity,org:string,deal:unknown){const args=this.scope(x,org);if(!uuid(deal))throw new LeadError(400);return this.transaction(false,async c=>parseCalls((await c.query("SELECT p5_ci.read_call_details($1,$2,$3,$4) AS data",[...args,deal])).rows[0]?.data,deal));}
 async saveCallDetails(x:StageIdentity,org:string,deal:unknown,raw:unknown){const args=this.scope(x,org);if(!uuid(deal)||!callCommand(raw))throw new LeadError(400);return this.transaction(true,async c=>{const r=parseCall((await c.query("SELECT p5_ci.write_call_details($1,$2,$3,$4,$5,$6,$7,$8,$9) AS data",[...args,deal,raw.id,raw.kind,raw.title,raw.duration,raw.outcome])).rows[0]?.data,deal);if(r.activity.id!==raw.id||r.activity.kind!==raw.kind||r.activity.title!==raw.title||r.duration!==raw.duration||r.outcome!==raw.outcome)return reject();return r;});}
}
