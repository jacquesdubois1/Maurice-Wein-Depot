import type { MetadataRoute } from "next";

// Web-App-Manifest: Damit lässt sich die App auf dem Handy installieren (SPEC §3, §10).
// Sie startet dann ohne die Leisten des Browsers, im Hochformat, mit dem Keller.
// Die Icons erzeugt tools/icons/make-icons.mjs aus app/icon.svg.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Maurice Wein-Depot",
    short_name: "Wein-Depot",
    description: "Weinkeller, Glas-Empfehlung und Merkliste",
    lang: "de-CH",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // Farbe des Startbilds (wie der Hintergrund der App) und der Statusleiste (das Weinrot des Kopfs).
    background_color: "#ffffff",
    theme_color: "#7a1628",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
