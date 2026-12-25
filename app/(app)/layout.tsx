import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { RefreshOnReturn } from "@/components/app-life";
import { OfflineStrip } from "@/components/offline-strip";
import { PageHeader } from "@/components/page-header";
import { TabBar } from "@/components/tab-bar";
import { TabBarView } from "@/components/tab-bar-view";

// Rahmen für alle Seiten nach dem Login: weinroter Kopf oben, helle Tab-Leiste mit Scan-Knopf
// unten. Den Titel im Kopf und das weisse Blatt darunter bringt jede Seite mit (components/ui/page.tsx).
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="app-frame flex min-h-dvh flex-col">
      {/* usePathname() braucht bei Seiten mit variabler Adresse eine Suspense-Grenze. */}
      <Suspense fallback={<AppHeader />}>
        <PageHeader />
      </Suspense>
      <OfflineStrip />
      <main className="flex w-full flex-1 flex-col">{children}</main>
      {/* usePathname(): siehe oben. */}
      <Suspense fallback={<TabBarView activeId={null} />}>
        <TabBar />
      </Suspense>
      {/* usePathname(): siehe oben. */}
      <Suspense fallback={null}>
        <RefreshOnReturn />
      </Suspense>
    </div>
  );
}
