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
npm run seed                          # Konto keller@example.com mit elf Beispielweinen
npm run build && npm run start        # in einem zweiten Fenster

node tools/browser-checks/phase1.mjs
node tools/browser-checks/phase3.mjs
node tools/browser-checks/phones.mjs
```

| Skript | Prüft |
|---|---|
| `phase1.mjs` | Login (falsches Passwort, ohne Netz), leerer Keller, Standard-Lagerorte, Tab-Leiste, Breiten 320–412 px, Abmelden mit Rückfrage |
| `phase3.mjs` | **Ein Wein von Anfang bis Ende:** erfassen (Pflichtfelder, Empfehlung beim Tippen, Entwurf nach Neuladen), Liste, Suche und Filter, entnehmen und «Rückgängig», verschieben, bearbeiten, Glas von Hand und «merken», löschen. Dazu das zweite Gerät (Bestand inzwischen geändert, Wein inzwischen gelöscht), Handy ohne Netz, Doppeltipp auf eine Rückfrage, Speichern ohne Login. Vergleicht jeden Schritt mit der Datenbank |
| `phones.mjs` | **Smartphone zuerst:** Samsung-Profile (Galaxy S9+, S24, A55) hoch und quer, bedient mit Fingertipps. Tastatur und Passwort-Manager, Platz für den Inhalt, Querformat, Rahmen «Rot nur oben», Zeichnungen in Keller und Glas-Finder, Dunkelmodus des Handys. Mit den Beispielweinen: Keller, Filter, ein Wein (Lagerort auf einer Zeile neben «−» und «+», Lage des Hinweises «Rückgängig», Rückfrage beim Löschen), beide Formulare (Tastatur je Feld, «Weiter», Feld mit Fehler rollt ins Bild). Datenmenge und Tempo im langsamen Mobilfunknetz für beide Konten |
| `outage.mjs` | Supabase nicht erreichbar und Handy ohne Netz: verständliche Meldung, niemand wird abgemeldet. Stoppt kurz das lokale Gateway |
| `session.mjs` | Token-Erneuerung und zwei Geräte mit einem Konto. Braucht `JWT_EXP=120 tools/local-supabase/start.sh` (vorher `stop.sh`), dauert rund zweieinhalb Minuten |
| `dev.mjs` | Startet selbst `next dev` (Port 3210, änderbar mit `DEV_PORT`), geht durch Tabs, Formular, Keller mit Weinen und einen Wein und prüft, dass Server und Browser nichts melden |

## Drei Konten

| Konto | Wozu | Inhalt |
|---|---|---|
| `test@example.com` (`TEST_EMAIL`) | Anmeldung, Rahmen, leere Zustände | **bleibt leer** – `phase1.mjs` und `phones.mjs` prüfen das |
| `keller@example.com` (`SEED_EMAIL`) | der Keller, wie er im Alltag aussieht | elf Beispielweine aus `npm run seed`. `phones.mjs` und `dev.mjs` ändern daran nichts (entnehmen und zurücklegen, Formulare abbrechen) und prüfen das am Ende. Nach einem abgebrochenen Lauf: `npm run seed -- --reset` |
| `ablauf@example.com` (`FLOW_EMAIL`) | `phase3.mjs` | wird zu Beginn geleert, legt sich selbst an |

Alle mit dem Passwort `nur-lokal-zum-testen` (`TEST_PASSWORD`, `SEED_PASSWORD`).

Weitere Einstellungen über Umgebungsvariablen: `BASE_URL` (Standard `http://localhost:3000`),
`SHOTS_DIR` (Ordner für Screenshots), `SERVER_LOG` (Datei mit der Ausgabe von `next start`;
`phase1.mjs`, `phase3.mjs` und `phones.mjs` prüfen dann auch, dass dort keine Fehler stehen –
darum vor `outage.mjs` laufen lassen, das absichtlich einen Fehler auslöst).

## Beim Schreiben neuer Prüfungen

- **Verlassene Seiten bleiben unsichtbar im Dokument** (Next.js hält sie für «zurück» bereit).
  `getByRole` sieht sie nicht; `getByLabel`, `getByText` und `querySelector` schon – dort nur
  nehmen, was zu sehen ist (`.filter({ visible: true })`, `getClientRects().length > 0`).
- **Auf den Keller warten** mit `cellarReady(page)`: leerer Zustand oder erster Wein.
- **Rückfragen beantworten** mit `answer(knopf)`: Ein Tipp auf «Ja, …» oder «Abbrechen» zählt erst
  0.8 s nach dem Aufklappen (Schutz vor doppeltem Antippen, `components/ui/confirm.tsx`).
- **Buchungen abwarten:** Nach «−», «+» oder «Rückgängig» auf die Antwort des Servers warten
  (`page.waitForResponse`), bevor die Seite verlassen wird. `waitForLoadState("networkidle")` hilft
  dafür nicht – auf einer geladenen Seite kehrt es sofort zurück.
- **Breite von Textfeldern:** `clientWidth` zählt bei `<input>` in Chrome den Innenabstand nicht mit.
- **Screenshots** mit `screenshot(page, name)`: Es wartet, bis die Seite stillsteht. Rückfragen und
  Formulare rollen weich ins Bild; ein Bild mitten im Rollen zeigt Kopfzeile und Tab-Leiste um
  einige Pixel verschoben, obwohl sie auf dem Handy fest am Rand stehen (in jedem Einzelbild
  nachgemessen).

Warum auch das Server-Log und der Entwicklungsmodus: Manche Fehler von Next.js – etwa beim
Vorab-Rendern – brechen weder den Build noch die Seite, sie stehen nur in der Ausgabe des Servers.
