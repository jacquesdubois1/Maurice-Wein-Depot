import type { Metadata } from "next";
import Link from "next/link";

import { BookmarkIcon, BottleIcon, ChevronRightIcon, GlassIcon } from "@/components/icons";
import { Page } from "@/components/ui/page";
import { SCAN_GOALS, type ScanGoalId } from "@/lib/navigation";

export const metadata: Metadata = { title: "Scan" };

const ICONS: Record<ScanGoalId, typeof BottleIcon> = {
  keller: BottleIcon,
  merkliste: BookmarkIcon,
  glas: GlassIcon,
};

/**
 * Vor dem Foto wählt man, wofür es ist (Wunsch des Auftraggebers, 25.12.2026). `replace`: Wer das
 * Formular verlässt, kommt dorthin zurück, wo er auf «Scan» getippt hat, und nicht nochmals hierher.
 */
export default function ScanPage() {
  return (
    <Page title="Scan" line="Was möchtest du mit dem Wein tun?">
      {/* main-button: Die Wahl steht hier im Mittelpunkt, der Scan-Knopf ist nur umrandet (Variante «busy:»). */}
      <ul className="main-button space-y-3">
        {SCAN_GOALS.map(({ id, href, label, hint }) => {
          const Icon = ICONS[id];
          return (
            <li key={id}>
              <Link
                href={href}
                replace
                className="press flex min-h-24 items-center gap-4 rounded-[1.375rem] bg-row px-4 py-4 select-none"
              >
                <span className="flex size-14 shrink-0 items-center justify-center rounded-full wine-fill text-white">
                  <Icon className="size-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xl font-bold">{label}</span>
                  <span className="block leading-6 text-ink-muted">{hint}</span>
                </span>
                <ChevronRightIcon className="size-6 shrink-0 text-ink-muted" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
