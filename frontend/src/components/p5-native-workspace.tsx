"use client";
import {useEffect,useState} from "react";
import {modules,canOpen,loadShellContext,type P5Module,type P5ShellContext} from "@/lib/p5-shell-context";
import {P5AccessWorkspace} from "./p5-access-workspace";
import {createP5AccessClient} from "@/lib/p5-access-client";
import {P5BulkWorkspace} from "./p5-bulk-workspace";
import {createP5BulkClient} from "@/lib/p5-bulk-client";
import {P5SettingsWorkspace} from "./p5-settings-workspace";
import {createP5SettingsClient} from "@/lib/p5-settings-client";
import {P5RulesWorkspace} from "./p5-rules-workspace";
import {createP5RulesClient} from "@/lib/p5-rules-client";
import {P5IntakeWorkspace} from "./p5-intake-workspace";
import {createP5IntakeClient} from "@/lib/p5-intake-client";
import {P5DuplicateWorkspace} from "./p5-duplicate-workspace";
import {createP5DuplicateClient} from "@/lib/p5-duplicate-client";
import {P5SearchWorkspace} from "./p5-search-workspace";
import {createP5SearchClient} from "@/lib/p5-search-client";
import {P5HandoffWorkspace} from "./p5-handoff-workspace";
import {createP5HandoffClient} from "@/lib/p5-handoff-client";
import {P5MailWorkspace} from "./p5-mail-workspace";
import {createP5MailClient} from "@/lib/p5-mail-client";
import {P5ForecastWorkspace} from "./p5-forecast-workspace";
import {createP5ForecastClient} from "@/lib/p5-forecast-client";
import {P5FollowupWorkspace} from "./p5-followup-workspace";
import {createP5FollowupClient} from "@/lib/p5-followups-client";
import {P5ActivityWorkspace} from "./p5-activity-workspace";
import {createP5ActivityClient} from "@/lib/p5-activities-client";
import {P5LeadWorkspace} from "./p5-lead-workspace";
import {createP5LeadClient} from "@/lib/p5-leads-client";
import {P5AccountWorkspace} from "./p5-account-workspace";
import {createP5AccountClient} from "@/lib/p5-accounts-client";
import {P5ContactWorkspace} from "./p5-contact-workspace";
import {createP5ContactClient} from "@/lib/p5-contacts-client";
import {P5ConversionWorkspace} from "./p5-conversion-workspace";
import {createP5ConversionClient} from "@/lib/p5-conversion-client";
import {P5DealWorkspace} from "./p5-deal-workspace";
import {createP5DealClient} from "@/lib/p5-deals-client";
import {P5PipelineWorkspace} from "./p5-pipeline-workspace";
import {createP5PipelineClient} from "@/lib/p5-pipelines-client";
import {P5SalesBoard} from "./p5-sales-board";
import {createP5SalesBoardClient} from "@/lib/p5-sales-board-client";

function ModuleView({organizationId:org,module}:{organizationId:string;module:P5Module}){
 return (module==="record-access"?<P5AccessWorkspace organizationId={org} client={createP5AccessClient()}/>:module==="exports"?<P5BulkWorkspace organizationId={org} client={createP5BulkClient()}/>:module==="settings"?<P5SettingsWorkspace organizationId={org} client={createP5SettingsClient()}/>:module==="lead-rules"?<P5RulesWorkspace organizationId={org} client={createP5RulesClient()}/>:module==="imports"?<P5IntakeWorkspace organizationId={org} client={createP5IntakeClient()}/>:module==="duplicates"?<P5DuplicateWorkspace organizationId={org} client={createP5DuplicateClient()}/>:module==="search"?<P5SearchWorkspace organizationId={org} client={createP5SearchClient()}/>:module==="handoffs"?<P5HandoffWorkspace organizationId={org} client={createP5HandoffClient()}/>:module==="emails"?<P5MailWorkspace organizationId={org} client={createP5MailClient()}/>:module==="reports"?<P5ForecastWorkspace organizationId={org} client={createP5ForecastClient()} pipelines={createP5PipelineClient()}/>:module==="followups"?<P5FollowupWorkspace organizationId={org} client={createP5FollowupClient()} activities={createP5ActivityClient()}/>:module==="activities"?<P5ActivityWorkspace organizationId={org} client={createP5ActivityClient()} deals={createP5DealClient()}/>:module==="board"?<P5SalesBoard organizationId={org} pipelines={createP5PipelineClient()} deals={createP5DealClient()} client={createP5SalesBoardClient()}/>:module==="pipelines"?<P5PipelineWorkspace organizationId={org} client={createP5PipelineClient()}/>:module==="deals"?<P5DealWorkspace organizationId={org} client={createP5DealClient()} accounts={createP5AccountClient()} contacts={createP5ContactClient()} pipelines={createP5PipelineClient()}/>:module==="conversion"?<P5ConversionWorkspace organizationId={org} client={createP5ConversionClient()} leads={createP5LeadClient()} accounts={createP5AccountClient()} contacts={createP5ContactClient()}/>:module==="contacts"?<P5ContactWorkspace organizationId={org} client={createP5ContactClient()} accounts={createP5AccountClient()}/>:module==="accounts"?<P5AccountWorkspace organizationId={org} client={createP5AccountClient()}/>:<P5LeadWorkspace organizationId={org} client={createP5LeadClient()}/>);
}
export function P5NativeWorkspace({organizationId,module}:{organizationId:string;module:P5Module}){
 const [context,setContext]=useState<P5ShellContext|null>(null),[denied,setDenied]=useState(false),[refresh,setRefresh]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();let active=true;
  setContext(null);setDenied(false);
  const timeout=setTimeout(()=>controller.abort(),8000);
  loadShellContext(organizationId,controller.signal).then(c=>{if(active&&!controller.signal.aborted)setContext(c);}).catch(()=>{if(active)setDenied(true);}).finally(()=>{clearTimeout(timeout);});
  return ()=>{active=false;clearTimeout(timeout);controller.abort();};
 },[organizationId,module,refresh]);
 return <div className="p5-native-workspace">
  <section className="panel" aria-label="Persisted synthetic CRM">
   <span className="eyebrow">P5 · DISPOSABLE CI WORKSPACE</span><h1>Sales CRM</h1>
   <p>Database-backed fictional records. No production access, external integration or deployment.</p>
   <button className="btn" onClick={()=>{setContext(null);setDenied(false);setRefresh(n=>n+1);}}>Refresh access</button>
   {context&&<><p>Verified CRM role: {context.manager?"Sales manager":"Sales representative"}{context.admin?" · configuration grant":""}</p>
    <nav aria-label="CRM modules" className="p5-native-nav">{modules.filter(m=>canOpen(m.id,context)).map(m=><a key={m.id} className={module===m.id?"btn btn-primary":"btn"} href={"/app/crm/"+m.id} aria-current={module===m.id?"page":undefined}>{m.label}</a>)}</nav></>}
   {!context&&!denied&&<p role="status">Checking CRM access…</p>}
   {denied&&<p role="alert">CRM access denied or unavailable.</p>}
   {context&&!canOpen(module,context)&&<p role="alert">Module access denied.</p>}
  </section>
  {context&&canOpen(module,context)&&<div className="p5-native-module"><ModuleView key={module+":"+organizationId} organizationId={organizationId} module={module}/></div>}
 </div>;
}
