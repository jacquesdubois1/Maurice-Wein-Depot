"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { shouldRefreshOnReturn } from "@/lib/resume";

/**
 * Meldet den Service Worker an (public/sw.js) – nur in der gebauten App: Beim Entwickeln
 * stünde er dem Neuladen im Weg.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Ohne Service Worker läuft die App genauso; es fehlt nur der eigene Hinweis ohne Verbindung.
    });
  }, []);
  return null;
}

/**
 * Lädt die Daten neu, wenn die App nach einer Pause wieder in den Vordergrund kommt
 * (lib/resume.ts). Als installierte App bleibt sie sonst tagelang auf dem alten Stand.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  const pathname = usePathname();
  const hiddenAt = useRef<number | null>(null);
  const path = useRef(pathname);

  useEffect(() => {
    path.current = pathname;
  }, [pathname]);

  useEffect(() => {
    function onChange() {
      if (document.visibilityState === "hidden") {
        hiddenAt.current = Date.now();
        return;
      }
      const since = hiddenAt.current;
      hiddenAt.current = null;
      if (since === null) return;
      if (shouldRefreshOnReturn({ pathname: path.current, hiddenForMs: Date.now() - since, online: navigator.onLine })) {
        router.refresh();
      }
    }
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [router]);

  return null;
}
