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
node tools/local-gemini/server.mjs    # in einem zweiten Fenster: Stellvertreter für die KI
npm run build && npm run start        # in einem dritten Fenster

node tools/browser-checks/phase1.mjs
node tools/browser-checks/phase3.mjs
node tools/browser-checks/phones.mjs
node tools/browser-checks/phase5.mjs
node tools/browser-checks/phase6.mjs  # braucht CRON_SECRET in .env.local (siehe unten)
node tools/browser-checks/phase4.mjs  # schreibt absichtlich Fehler ins Server-Log: nach den anderen
```

Seit Phase 4 fragt die App beim Speichern eines Weins, der nicht auf Riedels Liste steht, die KI.
Darum muss der Stellvertreter für **alle** Läufe laufen, und `.env.local` muss auf ihn zeigen:

```
GEMINI_API_URL=http://127.0.0.1:54340/v1/interactions
GEMINI_API_KEY=lokal-kein-echter-schluessel
```

Der Stellvertreter ist kein Gemini: Er liest kein Etikett, sondern antwortet mit festen Texten und
lässt sich auf Störungen stellen. Geprüft wird damit, was die App aus Antworten und Störungen
macht – nicht, wie gut die KI liest.

| Skript | Prüft |
|---|---|
| `phase1.mjs` | Login (falsches Passwort, ohne Netz), leerer Keller, Standard-Lagerorte, Tab-Leiste, Breiten 320–412 px, Abmelden mit Rückfrage |
| `phase3.mjs` | **Ein Wein von Anfang bis Ende:** erfassen (Pflichtfelder, Empfehlung beim Tippen, Entwurf nach Neuladen), Liste, Suche und Filter, entnehmen und «Rückgängig», verschieben, bearbeiten, Glas von Hand und «merken», löschen. Dazu das zweite Gerät (Bestand inzwischen geändert, Wein inzwischen gelöscht), Handy ohne Netz, Doppeltipp auf eine Rückfrage, Speichern ohne Login. Vergleicht jeden Schritt mit der Datenbank |
| `phase4.mjs` | **Foto → Scan → Formular → speichern:** Foto-Schritt, Verkleinern im Browser (gemessen am gespeicherten Bild), Vermerke «bitte prüfen», Wein-Info als KI-Einschätzung, Foto auf Wein-Seite und Karte, Trinkreife und ihr Filter. Duplikat-Frage (auch der zu frühe Tipp), mehrere Weine im Bild, jede Störung (kein Wein erkannt, Fehler, unlesbare Antwort, hängende KI, Zeitlimit, Upload scheitert, keine Bilddatei), Tageslimit, Glas von der KI samt gemerkter Regel, «Wein-Info ergänzen» und «Neu erzeugen», Foto ersetzen und entfernen, Aufräumen im Storage, Entwurf mit Foto, `/api/scan` ohne Login und mit fremden Pfaden. Dauert rund drei Minuten (einmal wird das Zeitlimit von 20 Sekunden abgewartet) |
| `phase5.mjs` | **Merkliste, Restaurant → Keller:** leere Merkliste, «Wein merken» nur mit Namen (ohne Farbe kein Glas, keine Frage an die KI), mit Etikett-Foto (Zusammenfassung unter «Weitere Angaben», Ort, Preis, Shop-Link samt falscher Adresse), Kauf-Links mit ihren Adressen, Liste neueste zuerst mit Suche, bearbeiten, Wein-Info ergänzen, «Gekauft – in den Keller» (abbrechen, speichern und behalten, speichern und entfernen, Duplikat), der zu frühe Tipp auf die Rückfrage, geteiltes Foto, «Nachkaufen» im Keller, entfernen, Adresse ohne Eintrag, 320 px |
| `phase6.mjs` | **Glas-Finder, Einstellungen, installierbare App:** Treffer laut Riedel, mehrere Treffer, «nicht auf der Liste» mit Farbe und KI (einmal gefragt, gemerkt), Tageslimit; Lagerorte anlegen, umbenennen, löschen (nur ohne Bestand, nie der letzte; der Tipp auf «Ändern» speichert nicht); Glas-Regeln löschen; Schriftgrösse «Gross» (dann gelten 18 px und 48 px); CSV-Export samt Download und entschärfter Formel; Manifest, Icons, Service Worker ohne Zwischenspeicher, Kopfzeilen; Hinweis und eigene Seite ohne Verbindung; Keep-alive mit und ohne Geheimnis; 320 px |
| `phones.mjs` | **Smartphone zuerst:** Samsung-Profile (Galaxy S9+, S24, A55) hoch und quer, bedient mit Fingertipps. Tastatur und Passwort-Manager, Platz für den Inhalt, Querformat, Rahmen «Rot nur oben», Zeichnungen in Keller und Glas-Finder, Dunkelmodus des Handys. Mit den Beispielweinen: Keller, Filter, ein Wein (Lagerort auf einer Zeile neben «−» und «+», Lage des Hinweises «Rückgängig», Rückfrage beim Löschen), beide Formulare (Tastatur je Feld, «Weiter», Feld mit Fehler rollt ins Bild). Datenmenge und Tempo im langsamen Mobilfunknetz für beide Konten |
| `outage.mjs` | Supabase nicht erreichbar und Handy ohne Netz: verständliche Meldung, niemand wird abgemeldet. Stoppt kurz das lokale Gateway |
| `session.mjs` | Token-Erneuerung und zwei Geräte mit einem Konto. Braucht `JWT_EXP=120 tools/local-supabase/start.sh` (vorher `stop.sh`), dauert rund zweieinhalb Minuten |
| `dev.mjs` | Startet selbst `next dev` (Port 3210, änderbar mit `DEV_PORT`), geht durch Tabs, Formular, Keller mit Weinen und einen Wein und prüft, dass Server und Browser nichts melden |

## Sechs Konten

| Konto | Wozu | Inhalt |
|---|---|---|
| `test@example.com` (`TEST_EMAIL`) | Anmeldung, Rahmen, leere Zustände | **bleibt leer** – `phase1.mjs` und `phones.mjs` prüfen das |
| `keller@example.com` (`SEED_EMAIL`) | der Keller, wie er im Alltag aussieht | elf Beispielweine aus `npm run seed`. `phones.mjs` und `dev.mjs` ändern daran nichts (entnehmen und zurücklegen, Formulare abbrechen) und prüfen das am Ende. Nach einem abgebrochenen Lauf: `npm run seed -- --reset` |
| `ablauf@example.com` (`FLOW_EMAIL`) | `phase3.mjs` | wird zu Beginn geleert, legt sich selbst an |
| `scan@example.com` (`SCAN_EMAIL`) | `phase4.mjs` | wird zu Beginn und am Ende geleert (Weine, Regeln, Fotos), legt sich selbst an. Stellt den Zähler des Tageslimits und setzt ihn am Ende auf 0 |
| `merk@example.com` (`WISH_EMAIL`) | `phase5.mjs` | wird zu Beginn und am Ende geleert (Weine, Merkliste, Regeln, Fotos), legt sich selbst an |
| `einst@example.com` (`SETTINGS_EMAIL`) | `phase6.mjs` | wie oben; dazu werden seine Lagerorte gelöscht (die App legt «Uetikon» und «Bern» neu an). Stellt den Zähler des Tageslimits und setzt ihn am Ende auf 0 |

Alle mit dem Passwort `nur-lokal-zum-testen` (`TEST_PASSWORD`, `SEED_PASSWORD`).

Für den Keep-alive in `phase6.mjs` muss die App mit einem `CRON_SECRET` laufen. In `.env.local`
(nicht eingecheckt) steht dafür ein Wert nur zum Testen, den das Skript als Standard kennt:
`CRON_SECRET=nur-lokal-zum-testen-0123456789`.

**Grössen:** Die App läuft in «Normal» mit 15/16 der Masse der SPEC (siehe CLAUDE.md, «Zwei
Grössen»). `checkRules` in `lib.mjs` rechnet damit (`SCALE`, `px()`): Schrift ≥ 16.9 px, Antippbares
≥ 45 px. Steht die Seite auf «Gross», gelten die vollen 18 px und 48 px.

Weitere Einstellungen über Umgebungsvariablen: `BASE_URL` (Standard `http://localhost:3000`),
`SHOTS_DIR` (Ordner für Screenshots), `SERVER_LOG` (Datei mit der Ausgabe von `next start`;
`phase1.mjs`, `phase3.mjs`, `phase5.mjs`, `phase6.mjs` und `phones.mjs` prüfen dann auch, dass dort keine Fehler stehen –
darum vor `phase4.mjs` und `outage.mjs` laufen lassen, die absichtlich Fehler auslösen; `phase4.mjs`
prüft, dass ausser seinen eigenen Störungen nichts im Log steht), `GEMINI_STANDIN` (Adresse des
Stellvertreters, Standard `http://127.0.0.1:54340`).

## Beim Schreiben neuer Prüfungen

- **Verlassene Seiten bleiben unsichtbar im Dokument** (Next.js hält sie für «zurück» bereit).
  `getByRole` sieht sie nicht; `getByLabel`, `getByText` und `querySelector` schon – dort nur
  nehmen, was zu sehen ist (`.filter({ visible: true })`, `getClientRects().length > 0`).
- **Auf den Keller warten** mit `cellarReady(page)`: leerer Zustand oder erster Wein.
- **«Wein erfassen» beginnt mit dem Foto.** Wer nur das Formular braucht: `byHand(page)`. Ein Foto
  «aufnehmen»: `setInputFiles` auf das versteckte Datei-Feld vor dem Knopf (`data-photo-input`);
  erfundene Etiketten als Bild liefert `labels.mjs`.
- **Eben erschienene Knöpfe** (Auswahl der Weine, «Nicht warten», «nochmals lesen», Antworten auf
  die Duplikat-Frage) zählen wie die Rückfragen erst nach 0.8 s: `answer(knopf)` nehmen.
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
