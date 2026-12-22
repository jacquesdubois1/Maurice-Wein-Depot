"use client";

import { useSyncExternalStore } from "react";

import { ChoiceGroup } from "@/components/ui/choice";
import { TEXT_SIZE_KEY, readTextSize, type TextSize } from "@/lib/text-size";

const OPTIONS: readonly { value: TextSize; label: string }[] = [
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
 * Schriftgrösse für dieses Gerät: «Normal» oder «Gross». Wirkt sofort und bleibt im
 * Speicher des Browsers (lib/text-size.ts).
 */
export function TextSizeChoice() {
  const size = useSyncExternalStore(subscribe, current, () => "normal" as const);

  function choose(next: TextSize) {
    if (next === "gross") document.documentElement.dataset.text = "gross";
    else delete document.documentElement.dataset.text;
    try {
      if (next === "gross") window.localStorage.setItem(TEXT_SIZE_KEY, next);
      else window.localStorage.removeItem(TEXT_SIZE_KEY);
    } catch {
      // Privater Modus ohne Speicher: Die Wahl gilt dann bis zum Schliessen der Seite.
    }
    window.dispatchEvent(new Event(CHANGED));
  }

  return (
    <ChoiceGroup
      legend="Schriftgrösse"
      legendHidden
      hint="Gilt nur auf diesem Gerät. «Gross» macht Schrift und Schaltflächen grösser."
      options={OPTIONS}
      value={size}
      onChange={choose}
    />
  );
}
