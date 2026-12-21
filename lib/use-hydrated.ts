"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * Ist die Seite im Browser angekommen und bedienbar? Auf dem Server und im ersten
 * Durchgang im Browser: nein. Für alles, was erst dann gezeigt werden darf – etwa ein
 * Formular, in das sonst getippt würde, bevor die App mithört.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
}
