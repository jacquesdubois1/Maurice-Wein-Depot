import Link from "next/link";
import type { ComponentType, SVGProps } from "react";

import {
  BookmarkIcon,
  BottleIcon,
  CameraIcon,
  GearIcon,
  GlassIcon,
} from "@/components/icons";
import { TABS, type TabId } from "@/lib/navigation";

const ICONS: Record<TabId, ComponentType<SVGProps<SVGSVGElement> & { filled?: boolean }>> = {
  keller: BottleIcon,
  merkliste: BookmarkIcon,
  "glas-finder": GlassIcon,
  einstellungen: GearIcon,
};

/**
 * Tab-Leiste am unteren Rand, zwei Tabs links und rechts vom runden Scan-Knopf. Der aktive
 * Tab steht in Weinrot; damit er sich nicht nur durch die Farbe abhebt, ist sein Wort
 * kräftiger gesetzt und sein Symbol getönt. Die Wörter bleiben 18 px gross.
 */
export function TabBarView({
  activeId,
  scanOpen = false,
  scanReplace = false,
}: {
  activeId: TabId | null;
  scanOpen?: boolean;
  scanReplace?: boolean;
}) {
  const half = TABS.length / 2;
  return (
    <nav
      aria-label="Hauptbereiche"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] select-none"
    >
      <ul className="mx-auto flex max-w-xl items-stretch px-safe-1 py-2 short:py-1">
        {TABS.slice(0, half).map((tab) => (
          <Tab key={tab.id} tab={tab} active={tab.id === activeId} />
        ))}
        <ScanButton open={scanOpen} replace={scanReplace} />
        {TABS.slice(half).map((tab) => (
          <Tab key={tab.id} tab={tab} active={tab.id === activeId} />
        ))}
      </ul>
    </nav>
  );
}

function Tab({ tab, active }: { tab: (typeof TABS)[number]; active: boolean }) {
  const Icon = ICONS[tab.id];
  return (
    <li className="flex min-w-0 flex-auto">
      <Link
        href={tab.href}
        aria-current={active ? "page" : undefined}
        // Querformat (short:): Symbol und Wort nebeneinander, die Leiste wird flacher.
        className={`flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-0.5 py-1 leading-5 transition-colors active:bg-raised short:min-h-12 short:flex-row short:gap-2 ${
          active ? "font-bold text-action" : "font-normal text-ink-muted"
        }`}
      >
        <Icon filled={active} className={`size-6 shrink-0 ${active ? "motion-safe:animate-pop" : ""}`} />
        <span className="max-w-full text-center">{tab.label}</span>
      </Link>
    </li>
  );
}

/**
 * Der Hauptknopf der Listen: Er führt zur Frage, wofür das Foto ist, und dann zur Kamera. Er ragt ein Stück über die Leiste. Steht
 * auf der Seite schon ein Hauptknopf (Formulare, Glas-Finder), ist er nur umrandet.
 */
function ScanButton({ open, replace }: { open: boolean; replace: boolean }) {
  return (
    <li className="flex shrink-0 items-center px-1">
      <Link
        href="/scan"
        replace={replace}
        aria-current={open ? "page" : undefined}
        data-scan
        className="press -my-4 flex size-18 -translate-y-3 flex-col items-center justify-center rounded-full border-2 border-action wine-fill leading-5 font-medium text-white shadow-float [--press-light:rgb(255_255_255/0.4)] busy:bg-surface busy:text-action busy:shadow-none short:my-0 short:h-12 short:w-auto short:translate-y-0 short:flex-row short:gap-2 short:px-4"
      >
        <CameraIcon className="size-6 shrink-0" />
        Scan
      </Link>
    </li>
  );
}
