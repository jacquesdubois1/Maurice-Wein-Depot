// Service Worker von Maurice Wein-Depot – bewusst minimal (SPEC §3).
//
// Er speichert nichts: weder Seiten noch Daten noch Fotos. Der Keller soll immer so
// erscheinen, wie er jetzt ist, und Daten des Kontos gehören nicht in einen Zwischenspeicher
// auf dem Handy. Er tut genau eines: Lässt sich eine Seite nicht laden, weil die Verbindung
// fehlt, zeigt er statt der Fehlerseite des Browsers einen Hinweis in der Sprache der App.

const OFFLINE_PAGE = `<!doctype html>
<html lang="de-CH">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f40009">
<meta name="color-scheme" content="only light">
<title>Keine Verbindung · Maurice Wein-Depot</title>
<style>
  html { font-size: 93.75%; color-scheme: only light; }
  body { margin: 0; min-height: 100dvh; background: #faf7f2; color: #1f1a17;
    font: 1.125rem/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  header { background: #f40009; color: #fff; text-align: center;
    padding: calc(env(safe-area-inset-top) + 1.125rem) 1rem 1.125rem;
    font: 1.25rem/1.5 ui-serif, Georgia, serif; letter-spacing: 0.04em; }
  main { max-width: 36rem; margin: 0 auto; padding: 1.5rem max(1rem, env(safe-area-inset-left)) 2rem; }
  h1 { font: 500 2rem/1.25 ui-serif, Georgia, serif; margin: 0 0 0.75rem; }
  p { margin: 0 0 1.5rem; }
  a { display: flex; min-height: 3.5rem; align-items: center; justify-content: center;
    border-radius: 1.75rem; background: #e60008; color: #fff; font-size: 1.25rem;
    font-weight: 500; text-decoration: none; }
  a:focus-visible { outline: 3px solid #1f1a17; outline-offset: 2px; }
</style>
</head>
<body>
<header>Maurice Wein-Depot</header>
<main>
<h1>Keine Verbindung</h1>
<p>Das Handy ist gerade nicht mit dem Internet verbunden. Deine Weine sind sicher gespeichert. Sobald die Verbindung wieder da ist, geht es weiter.</p>
<a href="">Nochmals versuchen</a>
</main>
</body>
</html>`;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Nur das Laden ganzer Seiten. Alles andere geht unverändert ans Netz.
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_PAGE, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }),
    ),
  );
});
