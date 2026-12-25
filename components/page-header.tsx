"use client";

import { usePathname } from "next/navigation";

import { AppHeader } from "@/components/app-header";
import { backTarget } from "@/lib/navigation";

/** Kopfzeile im App-Rahmen: Auf der Seite eines Weins steht statt des Logos der Weg zurück. */
export function PageHeader() {
  return <AppHeader back={backTarget(usePathname())} />;
}
