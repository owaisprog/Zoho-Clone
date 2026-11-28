import {headers} from "next/headers";
import {notFound} from "next/navigation";
import {p5ShellConfig} from "@/lib/p5-shell-server";
import {isP5Module} from "@/lib/p5-shell-context";
import {P5NativeWorkspace} from "@/components/p5-native-workspace";
export const dynamic="force-dynamic";
export default async function CrmModulePage({params}:{params:Promise<{module:string}>}){
 const config=p5ShellConfig(),h=await headers(),{module}=await params;
 if(!config||h.get("host")!==config.host||!isP5Module(module))notFound();
 return <P5NativeWorkspace key={module} organizationId={config.organizationId} module={module}/>;
}
