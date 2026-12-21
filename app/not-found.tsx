import type { Metadata } from "next";
import Link from "next/link";

import { AppHeader } from "@/components/app-header";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Seite nicht gefunden" };

// Ausserhalb des App-Rahmens, aber mit demselben roten Band oben wie überall.
export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-safe-5 py-10">
        <h1 className="font-serif text-3xl font-medium">
          Diese Seite gibt es nicht
        </h1>
        <p className="mt-2 mb-6 text-ink-muted">
          Vielleicht wurde der Wein gelöscht oder die Adresse ist falsch
        </p>
        <Link href="/" className={buttonClass("primary", "w-full")}>
          Zum Keller
        </Link>
      </main>
    </div>
  );
}
