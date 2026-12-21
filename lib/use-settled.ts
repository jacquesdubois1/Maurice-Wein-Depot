"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Was eben erst erschienen ist, nimmt noch keinen Tipp an: Wer gerade auf etwas anderes
 * tippen wollte (oder doppelt tippt), löst sonst etwas aus, das er nicht gesehen hat.
 * Gibt eine Prüfung zurück, die für einen Tipp sagt, ob er schon zählt – wie bei den
 * Rückfragen (components/ui/confirm.tsx).
 */
export function useSettled(delayMs = 800): (event: { timeStamp: number }) => boolean {
  const shownAt = useRef(Number.POSITIVE_INFINITY);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);
  return useCallback((event) => event.timeStamp - shownAt.current >= delayMs, [delayMs]);
}
