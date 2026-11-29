import type { ReactNode } from "react";
import { headers } from "next/headers";
import { p5ShellConfig } from "@/lib/p5-shell-server";
import { WorkspaceShell } from "@/components/workspace-shell";

export default async function DemoAppLayout({ children }: { children: ReactNode }) {
  const config=p5ShellConfig();
  const enabled=config!==null&&(await headers()).get("host")===config.host;
  return <WorkspaceShell enableCrmIntegration={enabled}>{children}</WorkspaceShell>;
}
