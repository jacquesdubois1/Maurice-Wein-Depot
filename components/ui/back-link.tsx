import Link from "next/link";
import type { ReactNode } from "react";

import { ArrowLeftIcon } from "@/components/icons";

/** Link zurück zur übergeordneten Seite, oben über dem Titel. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    // -ml-2 und px-2: Die Fläche zum Antippen ragt links hinaus, das Symbol steht auf der Textlinie.
    <Link
      href={href}
      className="mb-1 -ml-2 inline-flex min-h-12 items-center gap-2 rounded-xl px-2 font-medium text-ink-muted transition-colors active:bg-raised"
    >
      <ArrowLeftIcon className="size-6 shrink-0" />
      {children}
    </Link>
  );
}
