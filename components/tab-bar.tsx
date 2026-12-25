"use client";

import { usePathname } from "next/navigation";

import { TabBarView } from "@/components/tab-bar-view";
import { activeTabId, isScanStep } from "@/lib/navigation";

export function TabBar() {
  const pathname = usePathname();
  return (
    <TabBarView activeId={activeTabId(pathname)} scanOpen={pathname === "/scan"} scanReplace={isScanStep(pathname)} />
  );
}
