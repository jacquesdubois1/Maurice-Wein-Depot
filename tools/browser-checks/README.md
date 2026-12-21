# Prüfläufe im Handy-Browser

Kleine Skripte, die die App wie auf einem Samsung-Handy bedienen (360 px breit, Chromium) und
dabei die Vorgaben aus `docs/SPEC.md` §9 nachmessen: Schrift mindestens 18 px, alles Antippbare
mindestens 48 px hoch, kein Querscrollen. Dazu zwei Regeln der Gestaltung aus `CLAUDE.md`: keine
Schrift fetter als 500, und das Rot der Marke steht nur im Rahmen, nie im Inhalt. Die Farben lesen
die Skripte aus der geladenen Seite (`app/globals.css`), eigene Farbwerte kennen sie nicht.

Playwright ist bewusst **keine** Abhängigkeit des Projekts. Die Skripte nehmen ein global
installiertes Playwright (`npm install -g playwright && npx playwright install chromium`) oder
eines, das über `NODE_PATH` gefunden wird.

## Ablauf

```bash
tools/local-supabase/start.sh
tools/local-supabase/create-user.sh test@example.com nur-lokal-zum-testen
npm run build && npm run start        # in einem zweiten Fenster

node tools/browser-checks/phase1.mjs
```

| Skript | Prüft |
|---|---|
| `phase1.mjs` | Login (falsches Passwort, ohne Netz), Standard-Lagerorte, Tab-Leiste, Breiten 320–412 px, Abmelden |
| `phones.mjs` | **Smartphone zuerst:** Samsung-Profile (Galaxy S9+, S24, A55) hoch und quer, bedient mit Fingertipps. Tastatur und Passwort-Manager, Platz für den Inhalt, Querformat, Rahmen «Rot nur oben» (Band rot, Tab-Leiste hell, nur der aktive Tab rot), Login nach falschem Passwort (Meldung und Knopf bleiben zu sehen), Zeichnungen in Keller und Glas-Finder (passen in die Karte, sechs Gläser), Dunkelmodus des Handys, Datenmenge und Tempo im langsamen Mobilfunknetz |
| `outage.mjs` | Supabase nicht erreichbar und Handy ohne Netz: verständliche Meldung, niemand wird abgemeldet. Stoppt kurz das lokale Gateway |
| `session.mjs` | Token-Erneuerung und zwei Geräte mit einem Konto. Braucht `JWT_EXP=120 tools/local-supabase/start.sh` (vorher `stop.sh`), dauert rund zweieinhalb Minuten |
| `dev.mjs` | Startet selbst `next dev` (Port 3210, änderbar mit `DEV_PORT`), klickt sich durch und prüft, dass Server und Browser nichts melden |

Einstellungen über Umgebungsvariablen: `BASE_URL` (Standard `http://localhost:3000`), `TEST_EMAIL`,
`TEST_PASSWORD`, `SHOTS_DIR` (Ordner für Screenshots), `SERVER_LOG` (Datei mit der Ausgabe von
`next start`; `phase1.mjs` prüft dann auch, dass dort keine Fehler stehen).

Warum auch das Server-Log und der Entwicklungsmodus: Manche Fehler von Next.js – etwa beim
Vorab-Rendern – brechen weder den Build noch die Seite, sie stehen nur in der Ausgabe des Servers.
