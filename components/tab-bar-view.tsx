import Link from "next/link";
import type { ComponentType, SVGProps } from "react";

import {
  BookmarkIcon,
  BottleIcon,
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
 * Tab-Leiste aus hellem Glas am unteren Rand: Der Inhalt schimmert beim Rollen durch. Der aktive Tab steht in Rot auf einer
 * kleinen Stufe, die anderen in der Farbe des Nebentexts. Damit er sich nicht nur durch
 * die Farbe abhebt, ist sein Wort kräftiger gesetzt und sein Symbol getönt.
 * Die Beschriftung bleibt 18 px gross; damit alle vier Wörter auf ein schmales
 * Handy passen, läuft sie in der schmalen Schnittbreite der Schrift.
 */
export function TabBarView({ activeId }: { activeId: TabId | null }) {
  return (
    <nav
      aria-label="Hauptbereiche"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 backdrop-blur-lg pb-[env(safe-area-inset-bottom)] select-none"
    >
      <ul className="mx-auto flex max-w-xl items-stretch gap-1 px-safe-1 py-2 short:py-1">
        {TABS.map((tab) => {
          const Icon = ICONS[tab.id];
          const active = tab.id === activeId;
          return (
            <li key={tab.id} className="flex min-w-0 flex-auto">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                // Querformat (short:): Symbol und Wort nebeneinander, die Leiste wird flacher.
                className={`flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1 leading-5 [font-stretch:75%] transition-colors short:min-h-12 short:flex-row short:gap-2 ${
                  active
                    ? "bg-raised font-medium text-brand-strong"
                    : "font-normal text-ink-muted active:bg-raised"
                }`}
              >
                <Icon filled={active} className={`size-6 shrink-0 ${active ? "motion-safe:animate-pop" : ""}`} />
                <span className="max-w-full text-center hyphens-auto [overflow-wrap:anywhere]">
                  {tab.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
