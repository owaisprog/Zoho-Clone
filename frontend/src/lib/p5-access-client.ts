import {createP5RecordTransport} from "./p5-accounts-client";
import {isStageOrgId as uuid} from "./staging-membership";
import {LeadClientError,parseLead} from "./p5-leads-client";
import {parseActivity} from "./p5-activities-client";
const reject=():never=>{throw new LeadClientError(503);};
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

export function createP5AccessClient(request:typeof fetch=(u,o)=>fetch(u,o)){
 const access=createP5RecordTransport("record-access",request),calls=createP5RecordTransport("call-details",request);
 return {
 async access(org:string,id:string){if(!uuid(id))throw new LeadClientError(400);const r=await access(org,"/"+id);if(r.status!==200)return reject();return parseAccess(r.data,id);},
 async share(org:string,id:string,cmd:ShareCommand){if(!uuid(id)||!shareCommand(cmd))throw new LeadClientError(400);const r=await access(org,"/"+id,cmd);if(r.status!==200)return reject();return receipt(r.data,cmd.expectedRevision);},
 async calls(org:string,id:string){if(!uuid(id))throw new LeadClientError(400);const r=await calls(org,"/"+id);if(r.status!==200)return reject();return parseCalls(r.data,id);},
 async createCall(org:string,id:string,cmd:CallCommand){if(!uuid(id)||!callCommand(cmd))throw new LeadClientError(400);const r=await calls(org,"/"+id,cmd);if(r.status!==200)return reject();const c=parseCall(r.data,id);if(c.activity.id!==cmd.id||c.duration!==cmd.duration||c.outcome!==cmd.outcome||c.activity.kind!==cmd.kind||c.activity.title!==cmd.title)return reject();return c;}
 };
}
export type AccessClient=ReturnType<typeof createP5AccessClient>;
export type AccessView=ReturnType<typeof parseAccess>;
export type CallView=ReturnType<typeof parseCall>;
