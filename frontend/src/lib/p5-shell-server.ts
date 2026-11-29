// Server-side CI-only Next shell bridge. No live or local development activation.
import {isStageOrgId} from "./staging-membership";
export function p5ShellConfig(env:Readonly<Record<string,string|undefined>>=process.env){
 if(env.CI!=="true"||env.GITHUB_ACTIONS!=="true"||env.NODE_ENV!=="development"||env.P5_LEADS_CI!=="true"||env.P5_SHELL_CI!=="true"||env.VERCEL!==undefined||env.VERCEL_ENV!==undefined)return null;
 const origin=env.P5_SHELL_CI_ORIGIN,upstream=env.P5_SHELL_CI_UPSTREAM,organizationId=env.P5_SHELL_CI_ORG;
 const loopback=(s:unknown):s is string=>typeof s==="string"&&/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(s)&&Number(s.split(":").at(-1))<=65535;
 if(!loopback(origin)||!loopback(upstream)||origin===upstream||!isStageOrgId(organizationId))return null;
 return {origin,upstream,organizationId,host:origin.slice(7)};
}
export const p5Resources=new Set(["leads","accounts","contacts","deals","pipelines","board","activities","followups","reports","emails","templates","handoffs","search","saved-views","duplicates","merge","imports","lead-scoring","lead-sources","assignment-rules","settings","custom-fields","exports","bulk","record-access","call-details","shell-context"]);
export function p5BridgePath(parts:readonly string[],org:string){
 if(parts.length<3||parts.length>7||parts[0]!==org||parts[1]!=="crm"||!p5Resources.has(parts[2]!)||parts.slice(3).some(p=>!(/^[A-Za-z0-9-]{1,80}$/).test(p)))return null;
 return "/api/p5/"+parts.join("/");
}
export function p5Cookie(header:string|null){
 const matches=(header??"").split(";").map(x=>x.trim()).filter(x=>x.startsWith("p5_fixture="));
 return matches.length===1&&/^p5_fixture=[a-f0-9]{64}$/.test(matches[0]!)?matches[0]!:null;
}
