import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { TabBar } from "@/components/tab-bar";
import { TabBarView } from "@/components/tab-bar-view";

// Rahmen für alle Seiten nach dem Login: rotes Band oben, helle Tab-Leiste unten.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-xl flex-1 px-safe-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+7rem)] short:pt-4 short:pb-[calc(env(safe-area-inset-bottom)+5.5rem)]">
        {children}
      </main>
      {/* usePathname() braucht bei Seiten mit variabler Adresse eine Suspense-Grenze. */}
      <Suspense fallback={<TabBarView activeId={null} />}>
        <TabBar />
      </Suspense>
    </div>
  );
}
