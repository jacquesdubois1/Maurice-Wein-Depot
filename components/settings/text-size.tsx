"use client";

import { useSyncExternalStore } from "react";

import { ChoiceGroup } from "@/components/ui/choice";
import { TEXT_SIZE_KEY, readTextSize, type TextSize } from "@/lib/text-size";

const OPTIONS: readonly { value: TextSize; label: string }[] = [
  { value: "klein", label: "Klein" },
  { value: "normal", label: "Normal" },
  { value: "gross", label: "Gross" },
];

const CHANGED = "maurice-wein-depot:schrift-geaendert";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

/** Was gerade gilt, steht am <html> – dort hat es das Skript aus app/layout.tsx gesetzt. */
const current = (): TextSize => readTextSize(document.documentElement.dataset.text);

/**
 * Schriftgrösse für dieses Gerät: «Klein», «Normal» oder «Gross». Wirkt sofort und bleibt im
 * Speicher des Browsers (lib/text-size.ts).
 */
export function TextSizeChoice() {
  const size = useSyncExternalStore(subscribe, current, () => "normal" as const);

  function choose(next: TextSize) {
    if (next === "normal") delete document.documentElement.dataset.text;
    else document.documentElement.dataset.text = next;
    try {
      if (next === "normal") window.localStorage.removeItem(TEXT_SIZE_KEY);
      else window.localStorage.setItem(TEXT_SIZE_KEY, next);
    } catch {
      // Privater Modus ohne Speicher: Die Wahl gilt dann bis zum Schliessen der Seite.
    }
    window.dispatchEvent(new Event(CHANGED));
  }

  return (
    <ChoiceGroup
      legend="Schriftgrösse"
      legendHidden
      hint="Gilt für Schrift und Schaltflächen, nur auf diesem Gerät"
      options={OPTIONS}
      value={size}
      onChange={choose}
    />
  );
}
