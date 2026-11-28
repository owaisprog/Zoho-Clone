import {p5ShellConfig,p5BridgePath,p5Cookie} from "@/lib/p5-shell-server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
type Context={params:Promise<{path:string[]}>};
const deny=(status:number)=>Response.json({status:"denied",applicationAccess:false},{status,headers:{"Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff"}});
async function bounded(body:ReadableStream<Uint8Array>|null,max:number){
 if(!body)return new Uint8Array(0);
 const reader=body.getReader();let count=0;const chunks:Uint8Array[]=[];
 try{for(;;){const x=await reader.read();if(x.done)break;count+=x.value.byteLength;if(count>max){await reader.cancel();throw Error("P5_LIMIT");}chunks.push(x.value);}}finally{reader.releaseLock();}
 const out=new Uint8Array(count);let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}return out;
}
async function handle(req:Request,context:Context){
 const cfg=p5ShellConfig();if(!cfg||req.headers.get("host")!==cfg.host)return deny(404);
 const path=p5BridgePath((await context.params).path,cfg.organizationId),url=new URL(req.url);
 if(!path||url.pathname!==path||url.search.length>1024)return deny(404);
 if(req.headers.get("x-p5-leads")!=="1"||req.headers.has("authorization")||(req.headers.has("sec-fetch-site")&&req.headers.get("sec-fetch-site")!=="same-origin"))return deny(403);
 const cookie=p5Cookie(req.headers.get("cookie"));if(!cookie)return deny(401);
 const write=req.method==="POST"||req.method==="PATCH";
 if(req.method!=="GET"&&!write)return deny(405);
 if(write&&(req.headers.get("origin")!==cfg.origin||req.headers.get("content-type")?.split(";")[0]!=="application/json"))return deny(403);
 try{
 const bytes=write?await bounded(req.body,16384):undefined;
 const res=await fetch(cfg.upstream+path+url.search,{method:req.method,headers:{"X-P5-Leads":"1","Cookie":cookie,"Accept":"application/json",...(write?{"Origin":cfg.upstream,"Content-Type":"application/json"}:{})},...(bytes?{body:new TextDecoder("utf-8",{fatal:true}).decode(bytes)}:{}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(7000)});
 if(!res.headers.get("content-type")?.startsWith("application/json"))return deny(503);
 const result=await bounded(res.body,65536);return new Response(new TextDecoder("utf-8",{fatal:true}).decode(result),{status:res.status,headers:{"Content-Type":"application/json","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff"}});
 }catch{return deny(503);}
}
export const GET=handle;
export const POST=handle;
export const PATCH=handle;
