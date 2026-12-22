"use client";

import { useSyncExternalStore } from "react";

import { Card, CardTitle } from "@/components/ui/card";

const QUERY = "(display-mode: standalone)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** Läuft die App schon als installierte App (ohne Leisten des Browsers)? */
function installed(): boolean {
  // `standalone` kennt nur Safari auf dem iPhone; überall sonst gilt die Media Query.
  const apple = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return apple || window.matchMedia(QUERY).matches;
}

type Device = "apple" | "other";

function device(): Device {
  // Ein iPad gibt sich als Mac aus, hat aber einen Touchscreen.
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
  return apple ? "apple" : "other";
}

/**
 * Wie die App auf den Startbildschirm kommt. Steht nur da, solange sie im Browser läuft –
 * als installierte App braucht es den Hinweis nicht mehr.
 */
export function InstallHint() {
  const state = useSyncExternalStore<"installed" | Device>(
    subscribe,
    () => (installed() ? "installed" : device()),
    () => "installed",
  );
  if (state === "installed") return null;

  return (
    <Card>
      <CardTitle>App auf dem Handy</CardTitle>
      <p className="text-lg">So kommt Maurice Wein-Depot auf den Startbildschirm</p>
      {state === "apple" ? (
        <ol className="mt-2 list-decimal space-y-1 pl-6">
          <li>Unten in Safari auf «Teilen» tippen</li>
          <li>«Zum Home-Bildschirm» wählen</li>
          <li>Mit «Hinzufügen» bestätigen</li>
        </ol>
      ) : (
        <ol className="mt-2 list-decimal space-y-1 pl-6">
          <li>Oben rechts in Chrome auf die drei Punkte tippen</li>
          <li>«Zum Startbildschirm hinzufügen» wählen</li>
          <li>Mit «Installieren» bestätigen</li>
        </ol>
      )}
      <p className="mt-2 text-ink-muted">Danach öffnet sie sich wie jede andere App, ohne die Leisten des Browsers.</p>
    </Card>
  );
}
