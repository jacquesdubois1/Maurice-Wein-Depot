"use client";

import { useEffect, useRef, useState } from "react";

import type { WebGlass } from "@/lib/glass-ai";
import type { GlassRule, WineColor, WineForGlass } from "@/lib/glasses";
import type { ScannedWine } from "@/lib/scan";
import { fetchWebGlass, needsWebGlass } from "@/lib/web-glass";

export type WebGlassState =
  | { phase: "idle" }
  | { phase: "searching" }
  /** `input`: die Angaben, zu denen die Antwort gehört */
  | { phase: "found"; found: WebGlass; input: WineForGlass }
  | { phase: "nothing" };

/**
 * Sucht nach einem Scan von selbst das Glas im Internet, einmal je Scan. Kennt der Scan die
 * Farbe nicht, zählt die im Formular gewählte. Das Formular wartet nie darauf.
 */
export function useWebGlass(
  scanned: { wine: ScannedWine; run: number } | null,
  chosenColor: WineColor | "",
  rules: readonly GlassRule[],
): WebGlassState {
  const [result, setResult] = useState<{ key: string; found: WebGlass | null } | null>(null);
  const wine = scanned?.wine ?? null;
  const color = wine?.color ?? (chosenColor || null);
  const key = scanned && wine && color && needsWebGlass(wine, color, rules) ? `${scanned.run}:${color}` : null;

  const finished = useRef<string | null>(null);
  useEffect(() => {
    if (!key || !wine || !color || finished.current === key) return;
    const controller = new AbortController();
    // Der kleine Aufschub verhindert in der Entwicklung eine doppelte, gezählte Abfrage.
    const timer = setTimeout(async () => {
      const found = await fetchWebGlass(wine, color, controller.signal);
      if (controller.signal.aborted) return;
      finished.current = key;
      setResult({ key, found });
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, wine, color]);

  if (!key || !wine || !color) return { phase: "idle" };
  if (result?.key !== key) return { phase: "searching" };
  return result.found
    ? { phase: "found", found: result.found, input: { ...wine, color } }
    : { phase: "nothing" };
}
