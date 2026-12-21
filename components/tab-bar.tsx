"use client";

import { usePathname } from "next/navigation";

import { TabBarView } from "@/components/tab-bar-view";
import { activeTabId } from "@/lib/navigation";

export function TabBar() {
  const pathname = usePathname();
  return <TabBarView activeId={activeTabId(pathname)} />;
}
