# Maurice Wein-Depot – Arbeitsregeln

Mobile Web-App (PWA) für einen einzelnen, nicht technikaffinen Nutzer (Samsung, Android, Chrome):
**Keller** (Etikett fotografieren → KI liest → prüfen → speichern), **Glas-Empfehlung** (welches der
sechs Riedel-Performance-Gläser passt) und **Merkliste** (unterwegs entdeckte Weine).

Massgebend ist **`docs/SPEC.md`** – vor jeder Phase den betreffenden Abschnitt lesen. Diese Datei
fasst die Konventionen zusammen und hält fest, was beim Bauen geprüft und entschieden wurde.

@AGENTS.md

## Vorgehen

- In Phasen bauen (Tabelle unten). **Nach jeder Phase anhalten, zeigen, was läuft, und auf das OK warten.**
- Nach jeder Phase muss `npm run check` durchlaufen (Typecheck, Lint, Tests, Build).
- **Vor dem Bauen aktuelle Doku prüfen, nichts aus dem Gedächtnis annehmen.** Next.js: Doku liegt in
  `node_modules/next/dist/docs/`. Supabase und Gemini: aktuelle Online-Doku bzw. das installierte Paket.
- Keine weiteren Dienste oder grossen Bibliotheken ohne Rückfrage. Bisher bewusst ohne Icon-, Formular-,
  Validierungs- oder UI-Bibliothek.
- Committen und pushen nur auf ausdrücklichen Wunsch. Das Repository des Auftraggebers ist
  `github.com/jacquesdubois1/Maurice-Wein-Depot` (Branch `main`; daraus soll Vercel bauen).

| Phase | Inhalt | Fertig, wenn | Stand |
|---|---|---|---|
| 1 | Projekt, `supabase/schema.sql` (Tabellen, RLS, Bucket), Auth, Standard-Lagerorte | Login funktioniert, Uetikon und Bern existieren | abgenommen |
| 2 | Glas-Logik in `lib/glasses.ts` mit allen Pflicht-Tests | Tests grün, ohne UI | abgenommen |
| 3 | Keller: Erfassen von Hand, Liste, Detail, Bestand pro Ort, Verschieben, Rückgängig | Ein Wein lässt sich komplett verwalten | abgenommen |
| 4 | Etikett-Scan mit Wein-Info, Trinkreife-Badge und -Filter, Duplikat-Prüfung, KI-Fallback fürs Glas, Tageslimit | Etikett-Foto füllt Formular und Wein-Info | abgenommen und auf Vercel – der echte Scan nach der Korrektur `033c57b` (Antwort-Schema ohne Grenzen) ist vom Auftraggeber **noch nicht bestätigt** |
| 5 | Merkliste, Kauf-Links, «in den Keller» | Kompletter Ablauf Restaurant → Keller | gebaut (21.12.2026), wartet auf OK |
| 6 | Glas-Finder, Einstellungen, CSV-Export, PWA, Keep-alive-Cron | App auf dem Handy installierbar | auf Vercel, wartet auf OK – **auf einem echten Handy noch nicht installiert, der Cron bei Vercel noch nicht gelaufen** (braucht `CRON_SECRET` in Vercel) |
| 7 | `README.md` | Deploy allein möglich | gebaut (22.12.2026), wartet auf OK – Menünamen bei Supabase und Vercel stammen aus Doku und Websuche, nicht aus dem Dashboard selbst |

Das Seed-Skript mit elf Beispielweinen gibt es seit Phase 3: `npm run seed` (nur lokal, eigenes Konto).

**Hosting:** Supabase-Projekt und Vercel (Hobby) laufen; Vercel baut bei jedem Push auf `main`
automatisch neu. **Am Repository hängen zwei Vercel-Projekte:** Die App ist
`maurice-wein-depot-52zp`; `maurice-wein-depot` schlägt bei jedem Push fehl (sehr wahrscheinlich ohne
Umgebungsvariablen – so bricht der Build genau ab) und kann weg. Status je Commit: GitHub, «commit
status». In Vercel gesetzt: `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `GEMINI_API_KEY`; **für Phase 6 kommt `CRON_SECRET` dazu**
(setzt der Auftraggeber selbst – Geheimnisse nie in den Chat). `GEMINI_MODEL` ist frei wählbar
(günstiger: `gemini-3.5-flash-lite`; an echten Flaschen vergleichen, bevor es bleibt).

### Nicht im Umfang – nicht bauen

Konsum-Historie und Statistiken · automatische Preis- oder Shop-Abfragen, Scraping · Bewertungen, Punkte
oder Preise von der KI (Ausnahme seit 25.12.2026: gefunden per Google-Suche und mit Quelle, siehe
«Merkliste und Kauf-Links») · mehrere Benutzer, Teilen, Rollen · Offline-Erfassung mit Synchronisation ·
native Android-App.

## Befehle

```bash
npm run dev          # Entwicklungsserver
npm run check        # typecheck + lint + test + build (muss nach jeder Phase grün sein)
npm run typecheck    # next typegen && tsc --noEmit
npm run lint
npm run test         # Vitest
npm run build
```

Lokale Datenbank und Auth ohne Docker (Linux mit Root, z. B. Cloud-Container) – Details in
`tools/local-supabase/README.md`:

```bash
tools/local-supabase/start.sh                 # Postgres + Supabase Auth + PostgREST + Storage-Stellvertreter, spielt schema.sql ein
tools/local-supabase/create-user.sh <e-mail> <passwort>
node tools/local-supabase/check.mjs           # Prüfungen an der Datenbank: RLS, Rechte, Lagerorte, Wein und Bestand, Fotos, Tageslimit
node tools/local-gemini/server.mjs            # Stellvertreter für die Gemini-API (feste Antworten, kein Gemini) – muss für die Prüfläufe laufen
npm run seed                                  # Beispieldaten: keller@example.com mit elf Weinen (-- --reset: neu)
tools/local-supabase/gen-types.sh             # lib/supabase/database.types.ts neu erzeugen
node tools/browser-checks/phase1.mjs          # Ablauf im Handy-Browser (braucht Playwright, siehe README dort)
node tools/browser-checks/phase3.mjs          # ein Wein von Anfang bis Ende, zweites Gerät, ohne Netz
node tools/browser-checks/phase4.mjs          # Foto → Scan → Formular, Wein-Info, Duplikat, KI-Glas, Tageslimit, Störungen
node tools/browser-checks/phase5.mjs          # Merkliste: merken, Kauf-Links, «Gekauft – in den Keller» mit Rückfrage
node tools/browser-checks/phase6.mjs          # Glas-Finder, Einstellungen, CSV-Export, installierbare App, ohne Verbindung, Keep-alive
node tools/icons/make-icons.mjs               # App-Icons aus app/icon.svg neu erzeugen (nur wenn sich das Logo ändert)
node tools/browser-checks/phones.mjs          # Samsung-Profile hoch und quer, Fingertipps, Dunkelmodus, Tempo
node tools/browser-checks/dev.mjs             # startet selbst «next dev» und prüft, dass niemand etwas meldet
```

Weitere Prüfläufe (Störung bei Supabase, Dauer-Anmeldung auf zwei Geräten), die sechs Testkonten und
die Variable `SERVER_LOG` stehen in `tools/browser-checks/README.md`. Vor dem Abschluss einer Phase
alle laufen lassen – `phase4.mjs` und `outage.mjs` nach den anderen, weil sie absichtlich Fehler ins
Server-Log schreiben. `.env.local` zeigt dafür auf den Stellvertreter (`GEMINI_API_URL`, siehe
`.env.example`); für den Keep-alive steht dort auch ein `CRON_SECRET` nur zum Testen. Das Konto
`test@example.com` bleibt leer (leere Zustände), die Beispielweine liegen in `keller@example.com`.

## Smartphone zuerst – gilt für jeden Bildschirm

Vorgabe des Auftraggebers (16.12.2026, nach Phase 1): «Smartphone Web App! Also angepasst für und
optimiert für das Smartphone.» Die App ist **keine Website mit Handy-Ansicht**, sondern wird für das
Handy gebaut und dort geprüft.

- **Zielgerät:** Samsung-Handy mit Chrome, Hochformat, 320–480 px breit, bedient mit dem Daumen.
  Es gibt keine eigene Ansicht für grosse Bildschirme: Dort bleibt es dieselbe schmale Spalte (`max-w-xl`).
- **Daumen:** Navigation und Hauptaktion unten bzw. in Reichweite, nie nur oben in der Ecke. Keine
  Wisch-Gesten, kein Hover, kein Rechtsklick, kein langes Drücken.
- **Platz:** Im Hochformat bleiben mindestens drei Viertel der Höhe für den Inhalt. Im Querformat
  (`short:`-Variante in `app/globals.css`) rollt die Kopfzeile weg und die Tab-Leiste wird flach.
- **Ränder:** `px-safe-*` und `env(safe-area-inset-*)` statt fester Ränder an den Bildschirmkanten
  (Kamera-Aussparung, Gestenbalken). Volle Höhe mit `min-h-dvh`, nie `100vh`/`min-h-screen`.
- **Bildschirmtastatur:** Jedes Feld bekommt den passenden `type`/`inputMode` (Zahlen: `numeric`
  bzw. `decimal`), `autoComplete`, und wo nötig `autoCapitalize`/`autoCorrect`. Feste Elemente dürfen
  ein Feld beim Tippen nicht verdecken (`scroll-padding` in `globals.css`).
- **Tippen:** `touch-action: manipulation` ist global gesetzt (zweimal schnell «+» zoomt nicht).
  Zoomen mit zwei Fingern nie sperren. Jedes Antippbare zeigt den Druck über `active:`.
- **Dunkelmodus:** `color-scheme: only light` (Meta-Angabe und CSS) nicht entfernen. Mit blossem
  `light` dunkelt Chrome die App ab, wenn das Handy im Dunkelmodus ist – nachgemessen in `phones.mjs`.
- **Leicht:** Gemessen in Phase 3: erster Aufruf rund 340 kB (leerer Keller) bzw. 360 kB (Keller mit
  zehn Weinen), jeder weitere Start unter 30 kB, erstes Bild im langsamen Mobilfunknetz nach 0.8 s.
  Obergrenzen stehen in `phones.mjs`. Fotos immer über `next/image` und vor dem Hochladen
  verkleinern (SPEC §6).
- **Prüfen:** `node tools/browser-checks/phones.mjs` – Samsung-Profile hoch und quer mit Fingertipps.
  Neue Bildschirme dort aufnehmen.
- **Installierbar (Phase 6):** Symbol auf dem Startbildschirm, Start ohne Browser-Leiste
  (`display: standalone`), Hochformat fest (`orientation: portrait`), Hinweis «Keine Verbindung» –
  siehe Abschnitt «Installierbare App».

## Bedienung (SPEC §9) – gilt für jeden Bildschirm

- **Komplett Deutsch, Schweizer Schreibweise («ss» statt Eszett), Du-Form.** Anführungszeichen «so».
  Preise in CHF.
- **Dazu «Klein»** (Wunsch des Auftraggebers, 22.12.2026): `html` auf 87.5 %, Schrift ≥ 15.75 px,
  Antippbares ≥ 42 px – bewusst unter der SPEC, nur auf ausdrückliche Wahl. Eingabefelder bleiben über
  16 px, sonst zoomt das iPhone beim Antippen hinein.
- **Zwei Grössen, eine Regel.** Die SPEC verlangt Schrift ≥ 18 px und Schaltflächen ≥ 48 px. Der
  Auftraggeber fand das auf seinem iPhone «ein wenig gross» (21.12.2026). Seither rechnet die App
  alles in `rem`, und `html` steht in `app/globals.css` auf 93.75 % (15 statt 16 px): **«Normal»**
  = Schrift ≥ 16.9 px, Antippbares ≥ 45 px, Knöpfe 52.5 px – die Masse, die auf dem Handy üblich
  sind (Apple: 17 pt Text, 44 pt Ziele). **«Gross»** (Einstellungen → Schriftgrösse) stellt `html`
  auf 100 % zurück: die Masse der SPEC (18 px, 48 px, Knöpfe 56 px) für alle, die es grösser
  brauchen. Die Wahl gilt pro Gerät (`localStorage`, `lib/text-size.ts`; ein kleines Skript im
  `<head>` setzt sie vor dem ersten Bild), nicht pro Konto – Vater und Sohn teilen sich das Konto.
  **Beim Einrichten des Handys des Vaters «Gross» wählen.**
- **`text-base` ist die kleinste Grösse**; `text-xs`/`text-sm` gibt es absichtlich nicht (siehe
  `app/globals.css`). Keine festen Pixelgrössen – alles in `rem`, sonst wächst es bei «Gross» nicht mit.
- **Alles Antippbare mindestens `min-h-12`** (45 px normal, 48 px gross). Knöpfe über
  `components/ui/button.tsx` (`min-h-14`).
- **Hoher Kontrast.** Nur die Farben aus `app/globals.css` verwenden; die Kontrastwerte stehen dort.
  Neue Farbpaare erst nachrechnen (Text ≥ 4.5:1, besser ≥ 7:1).
- **Ein Hauptknopf pro Bildschirm** (`variant="primary"`, Tinte). Alles andere `secondary`,
  Löschen/Abmelden `danger` und immer mit Rückfrage.
- **Rückfragen immer über `components/ui/confirm.tsx`** (Löschen, Verwerfen, Abmelden). Die Frage
  klappt an der Stelle des Knopfs auf und rollt ins Bild – dabei gerät «Ja, …» genau unter den
  Finger (nachgemessen: nach rund 0.1 s). Darum zählt ein Tipp auf «Ja, …» oder «Abbrechen» erst
  0.8 s nach dem Aufklappen: Wer doppelt tippt, löscht nichts. Nicht entfernen.
- **Nichts Antippbares taucht unter dem Finger auf.** Was nach einem Tipp erscheint (Hinweis,
  Rückfrage, Formular), darf an der eben berührten Stelle keinen Knopf mit Folgen haben – oder er
  zählt wie oben erst nach einem Moment. Und: Auf der Seite verschiebt sich nichts von selbst.
- **Keine versteckten Gesten, nichts nur per Hover.** Symbole nie ohne Wort daneben.
- **Ladezustände sichtbar** (`components/ui/loading.tsx`), **Fehler in normaler Sprache** ohne Fachbegriffe
  (`components/ui/notice.tsx`, `components/error-view.tsx`). Eingaben nach einem Fehler nie verwerfen.
- Tabs: Merkliste, Keller, Scan-Knopf, Gläser (Glas-Finder), Mehr (Einstellungen) (`lib/navigation.ts`;
  Reihenfolge auf Wunsch des Auftraggebers vom 25.12.2026, abweichend von SPEC §8). Die App öffnet weiterhin im Keller.
- Geprüft wird mit `tools/browser-checks/` bei 320 bis 480 px Breite, hoch und quer.

## Gestaltung – gilt für jeden Bildschirm

**Seit dem 25.12.2026 gilt «Variante C · Farbkacheln»**, vom Auftraggeber aus drei Vorschlägen nach dem
Vorbild der Vivino-App gewählt: weinroter Kopf, weisses Blatt mit runden oberen Ecken, farbige
Kacheln für die Arten, kurze Zeilen, Scan-Knopf in der Mitte. Sie löst das helle Rot vom 22.12. ab.

Am 18.12.2026 nach dem Skill «unslop» überarbeitet (vom Auftraggeber geliefert; unslop by Damir
Sokolovsky, @heydamir, CC BY 4.0). Wo dessen Richtwerte für dichte Desktop-Oberflächen gedacht sind
(12–15 px Schrift, 32–36 px Zeilen), gelten die Vorgaben der SPEC oben.

**Richtung**

- **Produkt:** Handy-App, mit der der Vater seine Flaschen an zwei Lagerorten im Blick behält, das
  passende seiner sechs Riedel-Gläser findet und sich Entdeckungen merkt.
- **Charakter:** persönlich, gelassen, genau.
- **Welt:** Weinrot, weisses Papier, die Flasche im Regal.
- **Momente** (dort darf es reich werden, sonst nirgends): das fotografierte Etikett jedes Weins
  (gross im weinroten Kopf der Wein-Seite, klein in der Zeile der Liste) und die Gläser als Zeichnung. Gebaut sind die Zeichnungen der beiden leeren
  Zustände – die erste Flasche im Regal (Keller) und die sechs Gläser im Regal (Glas-Finder) – und
  die gefüllte Flasche (`wine-bottle.tsx`), die in Liste und Wein-Seite den Platz des Fotos hält, solange ein Wein
  keines hat (alle in `components/drawings/`).
- **Signatur:** der Umriss des Glases – überall dort, wo es um die Wahl des Glases geht, sonst
  nirgends. Gebaut als Reihe der sechs Gläser (`components/drawings/glass-shelf.tsx`). Das
  einzelne Glas neben einer Empfehlung ist vorgesehen, aus denselben Formen
  (`lib/glass-shapes.ts`) und eingeschenkt mit 1 dl in der Farbe des Weins, um den es gerade
  geht – aber erst nach dem Abgleich: **Die Formen sind nachgerechnet, nicht mit den echten
  Gläsern verglichen** (siehe «Entscheidungen»). Bis dahin steht das Glas im Keller als Text.
  **Ausnahme Glas-Finder** (22.12.2026): Der Auftraggeber will das Glas dort sehen. Es steht gross
  über seinem Namen (`components/drawings/glass.tsx`); der Name bleibt massgebend.

**Weinrot**

- **Weinrot heisst: antippbar oder gewählt.** `wine-fill` (#8c1a2c) für den Hauptknopf, den Scan-Knopf
  und das Gewählte, `wine-field` (#7a1628) für den Kopf und die Anmeldung, `action` als Schriftfarbe für
  den aktiven Tab und «Gekauft». Im Inhalt kein Weinrot als Schmuck (`wine-rot` ist die Farbe des Weins).
- Nebenknöpfe, «−» und «+»: weiss (`surface`) mit dem kräftigen Rand. **Löschen ist nie gefüllt**, sonst
  sieht es aus wie der Hauptknopf.
- **Ein gefüllter Knopf pro Bildschirm:** Steht auf der Seite ein Hauptknopf (Klasse `main-button`) oder die Auswahl von «Scan», ist der
  Scan-Knopf nur umrandet (Variante `busy:` in `app/globals.css`).
- **Farben der Arten:** kräftig auf den Kacheln (`tile-*`), zart hinter Foto und Flasche (`tint-*`). Nur dafür.
- **Antippen** (`press`): Der Knopf gibt nach (0.96), beim Loslassen läuft ein Lichtkreis darüber.
  Bei der Auswahl (`ChoiceGroup`) gleitet die weinrote Fläche zum gewählten Feld. Mit «Bewegung
  reduzieren» bleibt nur das Aufhellen. `TapFeedback` nicht entfernen: Ohne einen Zuhörer für
  Berührungen zeigt Safari auf dem iPhone `:active` nicht.

**Rahmen**

- **Jede Seite ist ein `<Page>`** (`components/ui/page.tsx`): Titel und eine Zeile stehen im weinroten Kopf,
  der Inhalt auf dem weissen Blatt, das ihn überlappt. `hero` ersetzt den Titel (Wein-Seite).
- Darüber bleibt die Kopfzeile stehen: Logo, auf Unterseiten eines Weins «‹ Keller» oder
  «‹ Merkliste» (`backTarget`). Sie liegt im Layout und nicht in der Seite, weil Next verlassene Seiten
  unsichtbar im Dokument behält. Fehlerseite und «Seite nicht gefunden» nehmen `AppHeader`.
- Tab-Leiste unten: weiss mit Haarlinie, in der Mitte der runde Scan-Knopf (führt überall
  zuerst zur Frage, wofür das Foto ist). Der aktive Tab hebt sich nicht nur
  durch die Farbe ab: Sein Wort steht in 700 statt 400, sein Symbol ist getönt (`filled` in `components/icons.tsx`).
- Das Logo bleibt, wie es ist: weiss auf Weinrot (`components/brand/wordmark.svg`). Nicht umfärben.

**Regeln**

- **Farbe:** eine neutrale, warm getönte Reihe (`paper`, `surface`, `raised`, `ink`, `ink-muted`),
  dazu Weinrot als Akzent und die Farben der Arten (oben, «Weinrot»), Gold nur für den Stern der Bewertung (`star`). Trennlinien und
  Kartenränder sind Haarlinien (`line`); nur Eingabefelder und Nebenknöpfe haben den kräftigeren
  Rand `line-strong` (Kontrast). Bedeutungsfarben nur für Bedeutung (`danger`), nie als Schmuck.
  Verläufe nur in den gezeichneten Flaschen, Schatten nur unter Scan-Knopf und Hinweisen. «bitte prüfen» (Phase 4) steht als Wort in
  `ink-muted` rechts neben der Beschriftung des Felds (SPEC §6: «dezent markieren») – kein Kasten,
  keine Farbe.
- **Schrift:** Figtree für alles. Gewichte 400, 600 (`font-medium`) und 700 (Titel und Weinnamen),
  nichts Fetteres. Rangfolge über Grösse und Farbe. Keine Versalien mit Sperrung, kein Kursiv.
  Zahlen (Jahrgang, Bestand, CHF) mit `tabular-nums` und überall im gleichen Format.
  Überschriften brechen ausgeglichen um, Absätze ohne einzelnes Wort in der letzten Zeile
  (`text-wrap` in `app/globals.css`) – Text darum in `<h1>`–`<h3>` bzw. `<p>` setzen, nicht in `<div>`.
- **Abstände:** alles auf dem 4-px-Raster, auch Zeilenhöhen (28/28/32/32/40 px). Keine Zwischenwerte
  wie `gap-2.5` oder `py-1.5`. Gleiche Dinge sind gleich gross; innerhalb einer Gruppe enger als
  zwischen Gruppen. Text beginnt links auf einer Linie.
- **Symbole:** eigener Satz in `components/icons.tsx`, immer 24 px (`size-6`), Strich 1.75, in der
  Farbe des Textes daneben. Kein Symbol als Schmuck (vor Überschriften, über leeren Zuständen, vor
  Listenzeilen). Auswahlfelder tragen statt dem Pfeil des Systems den eigenen
  Winkel nach unten (`SelectField`), damit sie auf jedem Handy wie die Textfelder aussehen. Neben Text, der umbrechen kann: `h-7 w-6` statt `size-6` – der Kasten ist dann so
  hoch wie eine Zeile, das Symbol sitzt mittig auf der ersten (Beispiel `components/ui/notice.tsx`).
- **Texte:** keine Ausrufezeichen, keine Werbesprache. Überschriften, Beschriftungen, Knöpfe und
  einzeilige Erläuterungen ohne Schlusspunkt; nur Text aus mehreren Sätzen und Meldungen behalten
  ihre Punkte. Überschriften nennen die Sache mit den Wörtern des Produkts (Flasche, Lagerort, Glas).
- **Ecken:** Knöpfe rund (28 px, bei einer Zeile ein Halbkreis), Eingabefelder 12 px (`rounded-xl`),
  Karten 16 px (`rounded-2xl`), Zeilen und Kacheln 20 bis 22 px, das weisse Blatt oben 28 px.
- **Leere Zustände:** `components/ui/empty-state.tsx` – eine Zeile, was fehlt, eine, wie es sich füllt,
  linksbündig. Ein Bild nur, wenn es etwas über den Inhalt zeigt (`visual`); die Merkliste hat
  bewusst keines.
- **Zeichnungen** (`components/drawings/`): Seitenriss, gezeichnet in Millimetern. Strich in `ink`,
  so stark wie bei den Symbolen und unabhängig von der Grösse (`line.ts`). Dazu höchstens eine
  Farbfläche, und die bedeutet etwas: der Wein im Glas, die Kapsel der Flasche (`wine-rot`,
  `wine-weiss`, `wine-rose`). Was gezeichnet
  ist, steht oder liegt auf einer Linie – dem Regalbrett. Kein Text in der Zeichnung. **Ausnahme** seit
  «Variante C»: `wine-bottle.tsx` ist gefüllt, mit Verlauf und ohne Strich. Neue Zeichnungen nur für Dinge, die es in diesem
  Keller wirklich gibt.
- **Bewegung:** eine Kurve (`--default-transition-timing-function`), 150 ms; die federnde Kurve nur für die
  gleitende Auswahl und das Symbol des neuen Tabs. Antippen: `press` (oben). Nichts läuft in
  Schleife ausser dem Ladekreis. Übergänge immer benennen (`transition-colors`), nie `transition-all`.

**Nachgemessen** wird davon nur ein Teil (`tools/browser-checks/`): Schriftgewicht höchstens 700 und
Weinrot im Inhalt nur auf Antippbarem, nie in einer Zeichnung – auf jedem
geprüften Bildschirm (`lib.mjs`); der Rahmen (Kopf weinrot, Leiste weiss, aktiver Tab weinrot, Scan-Knopf in der Mitte) und dass die Zeichnungen in ihre Karte
passen in `phones.mjs`. Die Masse der Gläser prüft `lib/glass-shapes.test.ts`. Aus «Bedienung»
gemessen: Schrift mindestens 18 px und Antippbares mindestens 48 px mal 15/16 (bei «Gross» die vollen Werte), kein Querscrollen (`lib.mjs`),
dazu seit Phase 3, dass «Rückgängig» nie auf der bedienten Zeile liegt (`phones.mjs`) und dass
ein sofortiger zweiter Tipp keine Rückfrage beantwortet (`phase1.mjs`, `phase3.mjs`, für die
Duplikat-Frage `phase4.mjs`). Abstände,
Texte, Ecken und Symbole prüft kein Skript: beim Bauen selbst einhalten und neue Bildschirme auf
dem Handy-Profil ansehen. Nicht nachstellen lässt sich die echte Bildschirmtastatur des Handys.

**Durchsicht nach Apples Richtlinien** (21.12.2026, auf Wunsch des Auftraggebers; Grundlage: die
mitgegebene Sammlung der Human Interface Guidelines, Urteil «gut», zehn Punkte)

Umgesetzt – und so soll es bleiben:

- Aktiver Tab nicht nur über die Farbe (oben, «Rahmen»).
- `GlassName`: Die Serie «RIEDEL Performance» steht klein darüber, das Glas ist die Hauptzeile. In
  der Liste der sechs Gläser im Glas-Finder fällt die Serie weg (`series={false}`), sie steht im Satz
  darüber.
- Auswahlfelder mit eigenem Winkel (oben, «Symbole»).
- Einstellungen: «Schriftgrösse» zuoberst, dann Lagerorte, Glas-Regeln, Daten sichern, App auf dem
  Handy, Konto.
- Rückfrage «Von der Merkliste entfernen?»: beide Antworten als Nebenknopf. Keine gefüllte
  Schaltfläche für etwas, das entfernt.

Bewusst nicht umgesetzt (dem Auftraggeber als Möglichkeit genannt, nicht ohne sein Wort bauen):

- «Gross» noch grösser (112.5 %): «Gross» ist das Mass der SPEC und auf allen Breiten geprüft.
- Das lange Formular «Wein erfassen» in aufklappbare Teile gliedern: abgenommener Stand aus
  Phase 3 und 4.

## Sicherheit und Betrieb (SPEC §4)

- **Row Level Security auf allen Tabellen:** Jeder sieht nur Zeilen mit seiner `user_id`.
- **Registrierung deaktiviert.** Das Konto wird im Supabase-Dashboard angelegt. Kein Sign-up-Screen.
- **Storage-Bucket `labels` privat**, Zugriff über signierte URLs. Pfad: `<user_id>/<datei>`.
- **Alle API-Routen prüfen die Supabase-Session.** Ohne Login kein Scan und keine KI-Abfrage.
- **Tageslimit:** höchstens 40 KI-Aufrufe pro Tag (Zähler in `ai_usage`). Danach freundlicher Hinweis
  und manuelle Eingabe.
- **Keep-alive:** Vercel-Cron einmal täglich auf `/api/keepalive`, mit `CRON_SECRET` abgesichert.
- **Session bleibt dauerhaft bestehen**; er soll sich nicht neu einloggen müssen.
- Gemini nur serverseitig; der Schlüssel erreicht nie den Browser.

So ist das umgesetzt – beim Weiterbauen einhalten:

- `proxy.ts` (Next 16: ersetzt `middleware.ts`) erneuert vor jeder Anfrage die Sitzung und lässt ohne
  Login nur `/login` durch; `/api/*` bekommt dann 401. Die Regeln stehen in `lib/access.ts` (getestet).
  Öffentlich sind seit Phase 6 ausser `/login` nur `/api/keepalive` (weist sich mit `CRON_SECRET`
  aus), `/manifest.webmanifest` und `/sw.js` (beide ohne Daten des Kontos). Weitere öffentliche
  Pfade nur dort eintragen, mit Test in `lib/access.test.ts`.
- `proxy.ts` allein ist kein Schutz: **Jede Seite, jede Server Action und jeder Route Handler, die Daten
  lesen oder ändern, ruft zuerst `requireUser()` aus `lib/auth.ts` auf.**
- Serverseitig immer `supabase.auth.getClaims()`, nie `getSession()`.
- Es gibt **keinen Secret-/Service-Key** in der App. Alles läuft mit dem Publishable Key und der Sitzung
  des Kontos, also unter RLS. Was mehr Rechte braucht, ist eine eng gefasste SQL-Funktion in `schema.sql`.
- **Abmelden immer mit `scope: "local"`** – Vater und Sohn teilen sich das Konto; der Standard `global`
  würde das andere Gerät mit abmelden.
- Die Sitzung läuft bei Supabase von sich aus nicht ab (Zeitlimits sind Pro-Funktionen und bleiben aus).
  Das Cookie gilt 400 Tage und wird bei jeder Erneuerung neu gesetzt.
- **Tageslimit (Phase 4):** `use_ai_call()` in `schema.sql` zählt **über alle Konten** (40 pro Tag
  nach Schweizer Zeit, einer nach dem anderen) – so schützt es auch, falls die Registrierung bei
  Supabase versehentlich offen wäre. Gezählt wird vor jedem Aufruf (Scan, Wein-Info, Glas); auch
  ein gescheiterter Aufruf zählt. Jede KI-Abfrage läuft über `ask()` in `lib/ai.ts`.
- **`/api/scan`** prüft die Sitzung selbst (`currentUser()` aus `lib/auth.ts`, 401 ohne Login) und
  nimmt nur einen Foto-Pfad des eigenen Kontos (`isPhotoPath`). Das Bild holt der Server aus dem
  Storage – der Browser schickt der Route keine Bilddaten.
- **Fotos:** Der Browser lädt direkt in den privaten Bucket `labels`, mit einer signierten
  Upload-Adresse aus der Server Action `preparePhotoUpload` (Pfad `<user_id>/<uuid>.<endung>`, den
  Namen vergibt der Server). Angezeigt wird über signierte Adressen (24 Stunden gültig).

## Glas-Empfehlung (SPEC §7) – so ist sie gebaut

Alles steht in `lib/glasses.ts`: reine Logik ohne Datenbank und ohne Oberfläche, läuft im Browser
(Empfehlung live beim Erfassen) wie auf dem Server. `lib/glasses.test.ts` enthält jeden Pflicht-Test
der SPEC unter seinem Wortlaut.

- **Riedels Liste gilt, wie sie ist** (181 Einträge). Der Test vergleicht sie Eintrag für Eintrag mit
  `docs/SPEC.md`. Ergänzt werden dürfen Synonyme und Bedingungen, nie das Glas eines Eintrags.
- **Aufruf:** `recommendGlass(wein, regeln)` gibt `{ glass, source, match, reason }` zurück – die
  Werte für `glass`, `glass_source`, `glass_match`, `glass_reason`. Reihenfolge: **Riedels Liste**,
  eigene Regel, gemerkte KI-Regel, Standard. Kommt `standard` zurück, steht der Wein nirgends;
  dann fragt `saveWine` beim Speichern die KI (siehe unten «Glas von der KI»). `manuell` setzt nur die Oberfläche (Wahl von Hand beim
  einzelnen Wein); solche Weine werden nicht neu berechnet. Den Satz zur Herkunft der Empfehlung
  liefert `describeGlassSource()`, die Namen der Gläser `GLASS_NAMES`. Was die KI zu genau diesem Wein
  gesagt hat, geht einer KI-Regel vor (`recommendWithKnown`).
- **Suche in der Liste** (`matchRiedelList`): Appellation, dann Region, dann die Rebsorten
  (Hauptsorte zuerst), dann der Name; die erste Angabe mit einem Treffer entscheidet. In jeder
  Angabe darf jede Art Eintrag stehen («Bordeaux» als Appellation, «Brunello» im Namen); `type`
  beschreibt den Eintrag und entscheidet nur bei Gleichstand. Verglichen werden ganze Wörter nach
  `normalizeTerm()`. Der längste Treffer gewinnt, und ein Wort zählt immer zum längsten Begriff der
  Liste, in dem es steht: Weisser Crozes-Hermitage ist kein «Hermitage (weiss)».
- **Vier Sperren pro Eintrag:** Farbe (`colors`), Schaumwein (`sparkling`), Süsswein (`sweet`),
  Holz (`oaked`). Ohne Angabe gilt ein Eintrag für stillen, trockenen Wein. «Im Eichenfass
  gelagert» passt auch, wenn über das Holz nichts bekannt ist: Riedel nennt den Chardonnay nur bei
  einem Glas. Nur ein klares «nein» schliesst den Eintrag aus.
- **Regeln füllen Lücken** (Wunsch vom 25.12.2026: «Sie sollen basierend auf der Riedel-Empfehlung
  sein»). Vorher ging eine eigene Regel vor, und eine einzige Korrektur für «Toskana» stellte jeden
  roten Toskaner um. Jetzt gilt: Steht ein Wein auf der Liste, ändert keine Regel sein Glas, und
  «Für alle … merken» wird nicht angeboten. Eine Wahl von Hand beim einzelnen Wein gilt immer.
- **Ein gespeicherter Wein wechselt sein Glas nicht von selbst.** `glassChanges(weine, vorher,
  nachher)` fasst nur Weine an, für die eine Regeländerung etwas ausmacht; eine neue KI-Antwort
  ersetzt keine gespeicherte. Kommt die Empfehlung beim Öffnen zu einem anderen Glas als dem
  gespeicherten, setzt `keptGlass` das gespeicherte als Wahl von Hand ins Formular. Auf der
  Merkliste bleibt es beim Bearbeiten ebenso.

Entscheide, die über den Wortlaut der SPEC hinausgehen (21.12.2026, dem Auftraggeber gemeldet):

- **Schaumwein und Süsswein sind eigene Sorten Wein.** Sie passen nur zu Einträgen, die Riedel dafür
  nennt; alles andere geht an die KI bzw. den Standard. Grund: Die SPEC zählt weissen Champagner,
  Prosecco und Portwein zu den Lücken der Liste. Ohne diese Sperre bekäme ein Portwein über
  «Touriga Nacional» das Syrah-Glas mit dem Vermerk «Laut Riedel» und ein Sauternes über
  «Bordeaux (weiss)» das Riesling-Glas.
- **Der generische Eintrag «Rosé»** greift für jeden stillen Rosé ohne genaueren Treffer, trocken
  oder süss – nicht für Schaumwein. Die SPEC schreibt bei «Rosé» nur «rosé», beim Lambrusco
  dagegen «rot, auch Schaumwein»; für Rosé-Schaumwein nennt Riedel einzig den Rosé Champagne.
  `ListMatch.via === "fallback"` kennzeichnet diesen Treffer.
- **Nachsicht bei vergessenen Schaltern**, wo es den Wein nur in einer Art gibt: Barsac, Loupiac und
  Quarts de Chaume (immer süss) und Rosé Champagne (immer Schaumwein) passen mit und ohne Schalter.
  «Riesling (Spätlese)» passt trocken wie süss. «Auslese (süss)», «Tokaji (süss)» und
  «Blanc de Noirs» (Schaumwein) verlangen den Schalter, weil es sie auch anders gibt.
- **Alte oder Neue Welt** (nur Pinot Noir) entscheidet das Land des Weins (`NEW_WORLD`); ohne Land
  gilt Alte Welt. Syrah und Shiraz führen von überall zu «Syrah Alte Welt» (SPEC).
- **Synonyme** über das Minimum der SPEC hinaus, alle beim Eintrag notiert. Die wichtigsten:
  «Beaujolais Cru» = die neun Crus ausser Moulin-à-Vent; Müller-Thurgau = Riesling-Silvaner
  (Schweizer Name; Rivaner bleibt getrennt); Blauburgunder = Clevner; «Côtes du Rhône» für den roten
  wie den Rosé-Eintrag (die Farbe entscheidet); Champagne/Champagner für «Rosé Champagne».
  Bewusst **nicht** aufgenommen, weil das Wort auch anderes heisst: Rolle (Mont-sur-Rolle),
  Cabernet allein (Cabernet Dorsa, Cabernet Jura), Johannisberg, Ermitage, Toro, Steen, Tokay und
  «Burgunder» für Weisswein (Weisser und Grauer Burgunder sind Rebsorten).
- **Montepulciano** ist bei Riedel die Rebsorte. «Rosso di Montepulciano» und «Vin Santo di
  Montepulciano» (Stadt in der Toskana) sind über `exclude` ausgenommen.
- **Regeln** (`findRule`): Die Hauptrebsorte, die Appellation oder die Region muss (in dieser
  Reihenfolge) genau übereinstimmen; die Region zählt nur, wenn Rebsorte und Appellation fehlen
  (nach `normalizeTerm()`), und die Regel gilt nur für dieselbe Farbe, getrennt nach
  Still- und Schaumwein und nach trocken und süss. Schlüssel in `glass_rules.key` mit
  `normalizeTerm()` bilden.

**Glas von der KI** (Phase 4, SPEC §7 Schritte 3–5; `lib/glass-ai.ts`, `chooseGlass` in `lib/ai.ts`):

- Gefragt wird **beim Speichern**, nur wenn die Empfehlung sonst `standard` wäre, mit den Angaben
  zum Wein und Riedels ganzer Liste, ohne Bild; höchstens 10 Sekunden. Das Formular sagt vorher:
  «Nicht auf Riedels Liste. Beim Speichern sucht die App das ähnlichste Glas.» Scheitert die
  Abfrage (Störung, Limit, kein Schlüssel), wird mit dem Standard-Glas gespeichert – nie blockieren.
- **Gemerkt wird für die Hauptrebsorte, sonst für die Appellation, nie für die Region allein**
  (`aiRuleTarget`). Grund: weite Appellationen («Valais» reicht von Fendant bis Cornalin).
  Eine Antwort ohne Eintrag von Riedels Liste wird nicht gemerkt; sie gilt nur für diesen Wein.
- Ohne Rebsorte und Appellation lässt sich nichts merken. Damit so ein Wein beim Bearbeiten nicht
  auf den Standard zurückfällt und nicht nochmals gefragt wird, gilt seine gespeicherte Antwort
  weiter, solange sich an den Angaben fürs Glas nichts geändert hat (`sameGlassInput`,
  `recommendWithKnown`).
- Die Antwort der KI wird geprüft wie eine Eingabe: nur die sechs Glas-Schlüssel; `matched_entry`
  zählt nur, wenn es den Eintrag auf Riedels Liste gibt, und wird dann im Wortlaut der Liste
  angezeigt (`readGlassAnswer`). **Es gilt immer das Glas, das Riedel für diesen Eintrag nennt**,
  auch wenn die KI ein anderes angibt; `alignRule` zieht beim Lesen ältere Regeln nach.

**Glas aus dem Internet** (Wunsch vom 25.12.2026; `searchGlass` in `lib/ai.ts`, `app/api/glass`,
`lib/web-glass.ts`, `use-web-glass.ts`):

- Nach jedem Scan (Foto oder «Ohne Foto suchen») eines Weins, der weder auf Riedels Liste steht noch
  unter eine eigene Regel fällt, schlägt Gemini ihn mit der Google-Suche nach und wählt dann den ähnlichsten
  Eintrag der Liste. Eine gemerkte KI-Regel genügt bei einem Scan nicht. Es gilt immer das Glas des
  Eintrags; ohne Eintrag zählt die Antwort nicht (`readWebGlass`).
- Die Suche läuft neben dem Formular (höchstens 20 Sekunden) und hält das Speichern nie auf. Kommt nichts,
  bleibt es bei der Frage beim Speichern, ohne Internet. Im Glas-Finder genauso, nacheinander.
- **Googles Bedingungen:** Quellen und Suchvorschläge stehen immer dabei (`WebSources`), und der Text wird
  nicht gespeichert. Beim Wein steht nur der Eintrag von Riedels Liste (`glassFieldsFromEntry`,
  `glass_reason` leer), den der Browser als `glassEntry` mitschickt. Es entsteht keine Regel.
- Die Antwort gilt nur, solange die Angaben im Formular dieselben sind (`sameGlassInput`). Gespeicherte
  Weine werden nie nachgeschlagen; «In den Keller» nimmt das Glas der Merkliste mit.
- Jede Suche zählt zum Tageslimit: Ein Scan braucht damit zwei Abfragen, bei solchen Weinen drei.
  Mit echtem Gemini noch nicht geprüft.

**Champagner und anderer Schaumwein** (Rückmeldung vom 26.12.2026: Es kam immer das Rotweinglas):

- Riedel nennt nur «Rosé Champagne» und «Blanc de Noirs», beide mit dem Pinot-Noir-Glas. Das gilt weiter. Jeder
  andere weisse oder rosé Schaumwein bekommt das Riesling- oder das Chardonnay-Glas, je nach Stil
  (`glassChoices`; Frage, Schema und Prüfung der Antwort). Stiller Weisswein von der KI nie ein Rotweinglas.
- Ohne erkannte Farbe zählt «Rosé Champagne» nur, wenn «Rosé» dasteht (`guessedRose`). Ein gescannter
  Champagner ist immer Schaumwein und weiss, ausser er ist ein Rosé (`readWine`).
- Antworten der KI zu Schaumwein werden nicht gemerkt, und ältere zählen nicht mehr (`ruleCounts`): Es kommt
  auf das Haus an, nicht auf die Rebsorte. Eigene Regeln zählen weiter.

**Ohne Farbe** (Phase 5/6, `lib/glass-finder.ts`): Auf der Merkliste darf die Farbe fehlen, und der
Glas-Finder bekommt nur freien Text. Dann wird dieselbe Logik für jede Farbe (und jede Art Wein)
einmal gefragt; Treffer über den Auffang-Eintrag «Rosé» (`fallback`) zählen nicht. Merkliste
(`glassWithoutColor`): ein Glas nur, wenn alle Farben, die etwas finden, dasselbe nennen – sonst
keines, mit dem Hinweis, die Farbe zu ergänzen; die KI wird ohne Farbe nie gefragt. Glas-Finder
(`findGlasses`): alle unterschiedlichen Treffer untereinander («Es kommt auf den Wein an»).
Nach jeder neuen, geänderten oder gelöschten Regel führt `lib/glass-sync.ts` Keller **und**
Merkliste nach.

## Keller (SPEC §8) – so ist er gebaut

Phase 3 war «von Hand»; Foto, Scan, Wein-Info, Trinkreife und Duplikat-Prüfung kamen mit Phase 4
(Abschnitt «Etikett-Scan» unten). Hat ein Wein kein Foto, steht auf Karte und Wein-Seite die
Zeichnung einer stehenden Flasche; ihre Kapsel trägt die Farbe des Weins
(`components/drawings/wine-bottle.tsx`). «Nachkaufen» (Phase 5) und das Verwalten von Lagerorten und
Regeln (Phase 6) stehen in den Abschnitten «Merkliste und Kauf-Links» und «Glas-Finder,
Einstellungen, Export».

**Daten**

- Lesen: `lib/wines.ts` (`getCellar`, `getWine`, `getGlassRules`, `getWinesForGlass`).
- Ändern: Server Actions in `app/(app)/wein/actions.ts` – `saveWine`, `changeStock`,
  `moveStock`, `deleteWine`, seit Phase 4 dazu `addToExistingWine`, `generateWineInfo`,
  `preparePhotoUpload`, `getPhotoUrl`, `discardPhoto`. Jede beginnt mit `requireUser()`, prüft ihre Eingaben selbst und gibt
  erwartbare Fehler als Wert zurück (Texte in `lib/wine-errors.ts`). Nach jeder Änderung `refresh()`.
- Was mehrere Zeilen zugleich ändert, ist eine SQL-Funktion in `schema.sql` (`security invoker`,
  läuft also unter RLS): `create_wine`, `update_wine`, `adjust_stock`, `move_stock`, `add_bottles`.
- **Gezählt wird in der Datenbank.** `adjust_stock` bucht eine Differenz und gibt `null` zurück,
  wenn dort nicht genug Flaschen liegen. Die Zahl auf dem Bildschirm springt sofort um
  (`useOptimistic`) und fällt zurück, wenn die Buchung scheitert.
- **Zwei Geräte, ein Konto:** Ein Formular überschreibt keine Zahl, die es nicht angefasst hat
  (`stockChanges` vergleicht mit dem Stand beim Öffnen; `bottle_count: null` heisst «nicht
  anfassen»). Ist der Bestand inzwischen anders oder der Wein gelöscht, lädt die Seite neu und sagt
  es (`stockEmpty`, `moveShort`, `stockGone`; im Ergebnis `stale: true`).
- Ein Wein ohne Flaschen bleibt gespeichert (SPEC §5) und erscheint mit «Ausgetrunkene anzeigen».
  Bestandszeilen mit 0 bleiben stehen; ein neuer Wein braucht mindestens eine Flasche.

**Bildschirme**

- **Keller** (`components/cellar/`): Suche und Filter laufen im Browser über die geladene Liste
  (`lib/cellar.ts`) und bleiben stehen, wenn man einen Wein öffnet und zurückkommt. Gesucht wird in
  Produzent, Name, Region und Rebsorten, dazu in Appellation, Land und Jahrgang. Oben steht, was
  gerade gezeigt wird («35 Flaschen · 10 Weine», mit Ort-Filter «16 Flaschen in Bern · 5 Weine»).
  Feste Reihenfolge: Produzent, Name, Jahrgang. Filter: Lagerort, Art, Glas, Trinkreife.
  **Vier Arten** (`lib/category.ts`, Wunsch vom 25.12.2026) gliedern Keller und Merkliste: Rotwein,
  Weisswein, Rosé, Champagner & Schaumwein. Jeder Schaumwein gehört unabhängig von der Farbe zur letzten.
  **Kacheln und Knöpfe** (`category-tiles.tsx`, `filter-chips.tsx`, `quickFilters`): die vier Arten als farbige Kacheln
  mit Anzahl, darunter Lagerorte, «Trinkreif», «Bald trinken» und «Filter» – ein Tipp setzt, der nächste löst.
  Es steht nur da, wovon es Flaschen gibt und was die Liste teilt.
  **«Jetzt trinkreif»** (`readyNow`): höchstens drei Weine zuoberst, nur solange nichts gefiltert ist. Sie stehen
  weiter unten nochmals bei ihrer Art (`data-ready` für die Prüfläufe).
  **Zeilen sind kurz** (`wine-row.tsx`): Foto oder Flasche, Name, Produzent, Zahl der Flaschen, dazu die Trinkreife und
  die Orte, wenn es mehr als einer ist. Das Glas steht auf der Wein-Seite, nicht mehr in der Liste.
- **Wein** (`components/wine/wine-detail.tsx`): Foto im Kopf, dann Produzent, Name, Bewertung, drei Fakten
  (Keller, Glas, Trinken), Geschmack, Passt zu, Bestand, Glas, Preis, Wein-Info, Angaben, Bearbeiten, Löschen. Die
  Seite hat keinen Hauptknopf; «Verschieben» ist der Hauptknopf im aufgeklappten Formular. «−» und
  «+» tragen nur das Zeichen (die SPEC nennt sie so) und ein `aria-label`. Unter 360 px Breite sind
  sie 48 statt 56 px gross, damit der Name des Lagerorts daneben auf einer Zeile Platz hat.
- **«Rückgängig»** (`stock-panel.tsx`): flacher Hinweis für 10 Sekunden, fest über der Tab-Leiste.
  Mehrmals «−» am selben Ort zählt zusammen. Läge er unten auf den Knöpfen, die gerade bedient
  werden (tiefer als 96 px über der Tab-Leiste), steht er oben unter der Kopfzeile: Die Zahl, die
  sich eben geändert hat, bleibt sichtbar, und beim zweiten «−» liegt nie «Rückgängig» unter dem
  Finger. Der Ort steht im Satz erst ab 480 px Breite; vorgelesen wird er immer.
- **Formular** für Erfassen und Bearbeiten (`components/wine/wine-form.tsx`, Logik und Meldungen in
  `lib/wine-form.ts`). Pflicht sind Name, Farbe und beim Erfassen mindestens eine Flasche. Geprüft
  wird beim Speichern – im Browser und noch einmal in der Server Action; danach steht das erste
  Feld mit Fehler angewählt im Bild. «Abbrechen» fragt nur nach, wenn etwas geändert wurde. Nach
  Speichern oder Abbrechen geht es dorthin zurück, woher man kam (`lib/leave.ts`).
- **Entwurf** (nur beim Erfassen, SPEC §8): Jede Änderung liegt sofort in `localStorage`
  (`NEW_WINE_DRAFT_KEY`). Beim nächsten Öffnen ist er wieder da, mit Hinweis und «Entwurf verwerfen».
- **Glas im Formular:** Die Empfehlung rechnet der Browser beim Tippen (`recommendGlass`), die
  Server Action beim Speichern noch einmal (`resolveGlass` in `lib/wine-glass.ts`). «Anderes Glas
  wählen» zeigt die sechs Gläser; wer das empfohlene wählt, hat nichts von Hand gewählt. Dazu
  «Für alle … merken» (`ruleTarget`), nur wenn der Wein nicht auf Riedels Liste steht: Gilt schon eine eigene Regel, wird sie geändert; sonst bei
  einer einzigen Rebsorte die Rebsorte, bei einem Verschnitt die Appellation, ohne Appellation die
  Hauptsorte, ohne Rebsorten die Region. Nach dem Merken werden die anderen Weine nachgeführt
  (`glassChanges`), ausser denen mit `glass_source = manuell`.
- **Holz** ist ein Kästchen: angekreuzt heisst ja, leer heisst unbekannt.
- **Kein Glasumriss neben der Empfehlung**, solange die Formen nicht mit den echten Gläsern
  verglichen sind: Das Glas steht als Text da (`glass-name.tsx`; der Kurzname bricht nicht um).
- **Wein, den es nicht gibt:** gewöhnliche Ansicht `wine-gone.tsx` («Diesen Wein gibt es nicht
  mehr»), nicht `notFound()` – siehe «Technik».

## Etikett-Scan, Fotos und Wein-Info (SPEC §6, §8) – so ist es gebaut

**Stand der Prüfung:** Alles hier ist gegen zwei lokale Stellvertreter geprüft
(`tools/local-gemini/server.mjs` mit festen Antworten, `tools/local-supabase/storage.mjs`), nicht
gegen die echte Gemini-API und nicht gegen den echten Supabase-Storage. Geprüft ist also, was die
App aus Antworten und Störungen macht – nicht, wie gut die KI liest, und nicht jeder Randfall des
Storage. Sobald es einen Schlüssel und ein Supabase-Projekt gibt: einmal mit echten Etiketten
durchgehen (Prompt, Schema, Dauer, Kosten) und hier nachtragen.

Erster Lauf beim Auftraggeber (21.12.2026, Vercel + echtes Supabase + echtes Gemini): Login,
Foto-Upload und Anzeige des Fotos funktionieren. Der Scan wurde von Gemini mit HTTP 400 abgelehnt
(«schema produces a constraint that has too many states for serving») – Ursache `maxItems` im
Antwort-Schema. Seither stehen in den Schemas keine Grenzen mehr (`lib/ai-prompts.ts`, mit Test).
Am 24.12.2026 scheiterte der Scan auf dem Handy erneut («konnte gerade nicht gelesen werden»), Grund
unbekannt, weil das Log fehlt. Seither gibt es zwei Umwege (`nextAttempt` in `lib/vision.ts`): Bei
HTTP 400 fragt die App nochmals und nennt das Schema nur im Text, bei HTTP 404 nimmt sie statt
`GEMINI_MODEL` das Modell der App. Jeder Versuch zählt zum Tageslimit; der Weg, der klappt, wird
gemerkt, solange der Server läuft. **Ob der Scan damit durchläuft, ist noch nicht bestätigt.** Der Grund einer Ablehnung steht jeweils
im Vercel-Log unter `/api/scan` («KI-Aufruf abgelehnt …»).

**Ablauf beim Erfassen** (`components/wine/scan-steps.tsx`, `use-label-scan.ts`, `wine-form.tsx`)

- «Wein erfassen» beginnt mit drei Knöpfen: «Etikett fotografieren» (Hauptknopf, Kamera hinten),
  «Aus der Galerie wählen», «Ohne Foto suchen». Liegt ein Entwurf bereit, steht gleich das Formular da.
- Foto gewählt → im Browser verkleinern (`lib/photo-client.ts`: lange Seite 1600 px, JPEG; dazu ein
  Bild mit 320 px für die Liste, `<uuid>-klein.jpg`; das Neuzeichnen entfernt auch die Aufnahmedaten
  wie den Standort) → hochladen → `POST /api/scan` mit dem Pfad → Formular. Scheitert das
  Verkleinern, geht das Original hoch (nur JPEG, PNG, WebP; höchstens 15 MB).
- **Ohne Foto** (Wunsch vom 25.12.2026, `wine-search.tsx`): Wein eintippen → `POST /api/wine-search` → dieselbe
  Antwortform und derselbe Weg ins Formular wie beim Foto (`findWines`, `readSearch`). Höchstens vier Treffer, alle mit
  Wein-Info. Die KI antwortet aus ihrem Wissen, ohne Websuche; Preis und Bewertung kommen danach wie beim Scan. Ein
  Jahrgang zählt nur, wenn er eingetippt wurde. «Selbst ausfüllen» führt zum leeren Formular und nimmt Name und Jahrgang mit.
- Währenddessen stehen Foto, «Das Etikett wird gelesen …» und «Nicht warten und von Hand erfassen» da.
- **Nichts wird automatisch gespeichert.** Gefüllte Felder tragen «bitte prüfen» (`aiFields`); wer
  ein Feld ändert, nimmt dessen Vermerk weg.
- **Mehrere Weine im Bild:** «Welchen Wein meinst du?» mit höchstens 20 Weinen und «Keiner davon».
  In diesem Fall liefert die KI keine Wein-Info (ein Aufruf, begrenzte Antwort); sie lässt sich nach
  dem Speichern ergänzen.
- **Nie blockieren:** Jede Störung endet im Formular mit einer Meldung (`SCAN_MESSAGES` in
  `lib/scan.ts`), das Foto bleibt. Bei Zeitüberschreitung (Server 20 s, Browser 30 s), Störung und
  fehlender Verbindung gibt es «Etikett nochmals lesen», beim gescheiterten Upload «Nochmals
  hochladen», am Tageslimit nichts dergleichen.
- **Beim Bearbeiten** wird ein neues Foto nur hochgeladen, nicht gelesen – die Angaben des Weins
  bleiben, wie sie sind.
- Knöpfe, die eben erst erschienen sind (Auswahl, «Nicht warten», «nochmals», Duplikat-Antworten),
  zählen wie die Rückfragen erst nach 0.8 s (`lib/use-settled.ts`).

**Fotos** (`lib/photos.ts`, `lib/photo-store.ts`, `lib/photo-urls.ts`, `components/wine/label-photo.tsx`)

- Hochladen ohne Supabase-Client im Browser: ein `fetch` auf die signierte Adresse, gebaut wie
  `uploadToSignedUrl` in `@supabase/storage-js` (nachgelesen im installierten Paket). Grund für den
  direkten Weg: Vercel nimmt in einer Anfrage höchstens 4.5 MB an.
- Anzeige über `next/image` mit `unoptimized` (signierte Adressen, kein `remotePatterns` nötig).
  Der Browser merkt sich die erste signierte Adresse je Foto 23 Stunden (`localStorage`) und die
  Vorschau eben aufgenommener Fotos – sonst lüde er jedes Bild bei jedem Aufruf neu, weil die
  Adresse jedes Mal anders ist. Bilder erscheinen erst nach dem Hydrieren (`LabelPhoto`).
- **Aufräumen:** Ein Foto, das zu keinem Wein gehört, wird gelöscht – beim Abbrechen, beim
  Verwerfen des Entwurfs, beim Ersetzen, beim Duplikat (ausser der vorhandene Wein hat noch keines:
  dann bekommt er es) und mit dem Wein. `discardPhoto` löscht nur, was kein Wein und kein Eintrag
  der Merkliste verwendet. Das Foto eines gespeicherten Weins wird erst beim Speichern ersetzt.
  Nicht aufgeräumt wird, wenn jemand mitten im Erfassen den Browser schliesst und den Entwurf nie
  mehr öffnet – das Foto hängt dann am Entwurf und bleibt im Storage liegen.

**Wein-Info** (SPEC §6)

- **Geschmacksprofil** (Wunsch vom 25.12.2026 nach dem Vorbild von Vivino; `lib/taste.ts`,
  `taste-profile.tsx`, Spalte `info_taste`): Säure, Süsse, Tannin, Körper je 1–5, 0 = unbekannt (Zeile
  fällt weg). Kommt im selben KI-Aufruf wie die Wein-Info und ist nicht von Hand änderbar. Die Marke ist
  `wine-rot`, nicht das Rot der Knöpfe, und verdeckt nie ein Wort. Gerichte stehen als Schilder ohne Rand.
- Kommt mit dem Scan (ein Aufruf) oder über «Wein-Info ergänzen» auf der Wein-Seite
  (`generateWineInfo`, Text ohne Bild, zählt zum Tageslimit). Bei vorhandener Info heisst der Knopf
  «Neu erzeugen» und fragt nach. An die KI gehen nur die Angaben zum Wein (`factsOf`) – keine
  Notizen, kein Preis, nichts zum Konto.
- Die Felder stehen im Formular des Weins. `info_source = ki` zeigt «KI-Einschätzung», nach einer
  Änderung von Hand `bearbeitet` und «Von dir bearbeitet». Beim Bearbeiten schickt der Browser mit,
  ob Foto oder Wein-Info angefasst wurden (`changed`); `update_wine` schreibt sie nur dann.
- Trinkfenster nur mit Jahrgang (`readInfo`), als ganze Jahre; «bis» nie vor «ab».
- **Trinkreife** (`lib/drinking.ts`): «Noch lagern» vor `drink_from`, «Bald trinken» im letzten
  Jahr des Fensters oder darüber, sonst «Trinkreif»; ohne Fenster kein Badge. Das Jahr ist das
  Schweizer Jahr (`zurichYear`).

**Duplikat-Prüfung** (`lib/duplicates.ts`): Produzent, Name und Jahrgang normalisiert verglichen,
beim Speichern eines neuen Weins auf dem Server. Statt zu speichern, fragt das Formular «Diesen
Wein hast du schon. Bestand erhöhen?» – «Ja, Bestand erhöhen» bucht die Flaschen aus dem Formular
zum vorhandenen Wein (`add_bottles`), «Nein, zurück zum Formular» ändert nichts. Einen zweiten
Eintrag legt nur an, wer danach Produzent, Name oder Jahrgang ändert.

## Merkliste und Kauf-Links (SPEC §8) – so ist es gebaut (Phase 5)

- **Liste zum Abhaken** (Wunsch vom 25.12.2026): Umschalter «Noch kaufen» / «Gekauft»
  (`wishlist.bought_at`), gegliedert nach Art. «Gekauft» hakt ab, mit «Rückgängig» oben (unten liegt
  der Scan-Knopf). Unter «Gekauft» legt «In den Keller» (`move-to-cellar.tsx`, `moveWishToCellar`) den Wein
  mit Lagerort und Anzahl in den Bestand; ist er schon dort, kommen die Flaschen dazu. Danach
  verschwindet der Eintrag ohne Rückfrage. Kam ein gekaufter Wein auf anderem Weg in den Keller
  (Vivino-Import), steht statt des Knopfs «Liegt im Keller» (`storedWishes`), damit nichts doppelt zählt. Der längere Weg über die Seite des Weins bleibt.
- **Zurück auf die Merkliste** (Wunsch vom 25.12.2026): «Auf die Merkliste» auf der Seite eines Weins im Keller
  (`move-to-wishlist.tsx`, `moveWineToWishlist`, `wineToWish`), mit Rückfrage. Der Wein steht danach unter «Noch kaufen»
  und ist mitsamt Bestand aus dem Keller weg; ein bestehender Eintrag wird wieder ungekauft, statt dass ein zweiter entsteht.
- **Preis und Bewertung** (Wunsch vom 25.12.2026, abweichend von SPEC §1; `lib/market.ts`,
  `app/api/market`, `market-card.tsx`): Gemini mit Google-Suche, nach einem Scan von selbst, sonst mit
  «Preis suchen». Ohne Quelle zeigt die App nichts. **Nicht speichern und die Suchvorschläge immer mit
  anzeigen:** Das verlangen Googles Bedingungen. Jede Suche zählt zum Tageslimit. Kein Abruf von Vivino.
  Mit echtem Gemini noch nicht geprüft.
- **Ein Formular für beides.** `components/wine/wine-form.tsx` kennt `target="wishlist"`: gleicher
  Foto-Schritt und Scan, aber ohne Bestand, ohne Wahl des Glases und ohne «Gekauft oder geschenkt».
  Sichtbar sind Etikett, Wein (Produzent, Name, Jahrgang), «Entdeckt» (wo, Preis, Shop-Link),
  Bewertung und Notizen; Art, Herkunft und Wein-Info liegen hinter «Weitere Angaben» mit einer
  Zeile, die zusammenfasst, was der Scan gelesen hat. **Nur der Name ist Pflicht** (SPEC: «in unter
  30 Sekunden gespeichert»). Die Formularfelder `purchasedAt`/`purchasePrice` stehen hier für
  `seen_at`/`price_seen`; `parseWishForm` in `lib/wine-form.ts` liest das Formular. Eigener Entwurf
  (`NEW_WISH_DRAFT_KEY`).
- **Glas:** mit Farbe wie im Keller (Liste, Regeln, KI mit Merken); ohne Farbe siehe «Ohne Farbe»
  oben. Die Wein-Info lässt sich wie im Keller ergänzen (`WineInfoCard` mit `kind="wish"`).
- **Kauf-Links** (`lib/buy-links.ts`, `components/wine/buy-links.tsx`): reine Such-Links aus
  Produzent, Name und Jahrgang – Vivino (`/search/wines?q=`), Google Shopping (`udm=28`, mit
  «kaufen Schweiz», `hl=de&gl=ch`), Wine-Searcher (`/find/wort+wort/jahrgang`), dazu der eigene
  Shop-Link zuerst, falls hinterlegt. Sie öffnen ausserhalb der App (`target="_blank"`,
  `rel="noopener noreferrer"`). **Es wird nichts abgerufen** – keine Preise, keine Shop-Daten. Die
  Formate sind per Websuche geprüft (21.12.2026); die drei Seiten selbst waren aus der
  Entwicklungsumgebung nicht erreichbar, **auf einem echten Handy also noch nicht angetippt**. Der
  Shop-Link nimmt nur `http`/`https` an (`normalizeShopUrl`). Im Keller heisst die Karte
  «Nachkaufen», auf der Merkliste «Kaufen».
- **«Gekauft – in den Keller»:** `/wein/neu?merkliste=<id>` öffnet «Wein erfassen» mit den Angaben
  (`wishToCellarValues`: eine Flasche am ersten Lagerort; «wo entdeckt» und Preis werden «Gekauft
  bei» und «Preis pro Flasche»; der Shop-Link kommt als Zeile `Shop: …` in die Notizen, weil
  `wines` keine Spalte dafür hat). Nach dem Speichern – auch nach «Bestand erhöhen» bei einem
  Duplikat – fragt `BoughtQuestion`: «Der Wein ist im Keller. Von der Merkliste entfernen?» mit
  demselben 0.8-s-Schutz wie jede Rückfrage. «Abbrechen» führt zurück zum gemerkten Wein und ändert
  nichts.
- **Geteilte Fotos:** Wein und Merklisten-Eintrag können dasselbe Foto zeigen. Gelöscht wird eine
  Datei nur, wenn sie niemand mehr braucht (`deleteUnusedPhotos` in `lib/photo-store.ts`).
- Daten: `lib/wishlist.ts` (lesen), `lib/wish.ts` (Suche, Reihenfolge, Texte),
  `app/(app)/merkliste/actions.ts` (`saveWish`, `generateWishInfo`, `deleteWish`,
  `removeBoughtWish`).

## Glas-Finder, Einstellungen, Export (SPEC §8) – so ist es gebaut (Phase 6)

- **Glas-Finder: Foto zuerst** (Wunsch des Auftraggebers, 22.12.2026: «viel zu chaotisch … einfach
  ein Bild machen und dann das Glas angezeigt»; weicht von SPEC §8 ab, die nur das Eintippen kennt).
  `components/glass-finder/glass-finder.tsx`: «Etikett fotografieren» ist der Hauptknopf, dazu Galerie
  und «Wein eintippen»; Riedels Liste liegt zugeklappt darunter. Nach dem Scan (`useLabelScan`, eigene
  Meldungen `FINDER_SCAN_MESSAGES`) entscheidet `glassForLabel`: Glas sofort, Frage nach der Farbe oder
  Frage an die KI (`findGlassForLabel`, zweiter Aufruf im Tageslimit, gemerkt wie beim Erfassen).
  Die Antwort ist ein Glas, gross gezeichnet (`glass-answer.tsx`). **Gespeichert wird nichts:** Das Foto
  wird nach dem Lesen gelöscht, auch beim Abbrechen und beim Verlassen der Seite.
- **Eintippen** (`glass-search.tsx`): Gesucht wird beim Tippen im Browser
  (`findGlasses`). Steht der Wein auf Riedels Liste oder in einer eigenen Regel, gibt es keinen
  Knopf für die KI. Sonst: «Nicht auf Riedels Liste», Farbe wählen, «Ähnlichstes Glas suchen»
  (`findSimilarGlass` in `app/(app)/glas-finder/actions.ts`, zählt zum Tageslimit). Die Antwort
  wird wie eine Hauptrebsorte gemerkt (`key_type: "grape"`, Schlüssel = Suchtext): Dieselbe Suche
  fragt nicht nochmals, und ein Wein mit dieser Rebsorte bekommt beim Erfassen dasselbe Glas.
  Scheitert die KI (Limit, Zeit, Verbindung), steht die Standard-Empfehlung da und warum.
- **Lagerorte** (`components/settings/locations-editor.tsx`, Regeln in `lib/location-names.ts`):
  anlegen, umbenennen, löschen. Löschen nur ohne Bestand (SPEC §5) und nie den letzten – sonst
  legte die Datenbank beim nächsten Laden wieder «Uetikon» und «Bern» an. Warum es nicht geht,
  steht anstelle des Knopfs. Bestandszeilen ohne Flaschen (nur ein Vermerk zum Platz) gehen mit
  dem Ort. **Die `key`s an Zeile und Formular nicht entfernen:** Ohne sie baut React den Knopf
  «Ändern» während des Tippens zum Knopf «Namen speichern» um, und ein Tipp speichert sofort
  (im Prüflauf gefunden).
- **Glas-Regeln:** eigene Regeln und die gemerkten Antworten der KI, je mit «Regel löschen» und
  Rückfrage. Geht einer Regel Riedels Liste vor (`listedInstead`), steht «Zählt nicht mehr» dabei. Danach führt `syncGlasses` die Weine nach.
- **CSV-Export** (`lib/csv.ts`, `app/api/export/keller` und `…/merkliste`): Strichpunkt, CRLF und
  BOM für Excel in der Schweiz; im Keller eine Spalte «Bestand <Ort>» pro Lagerort, das Total und
  – falls vermerkt – «Platz <Ort>». Zellen, die wie eine Formel beginnen (`=`, `+`, `-`, `@`),
  bekommen ein Hochkomma davor: Namen und Notizen können von einem Etikett stammen. Die Routen
  prüfen die Sitzung selbst und warten mit `connection()` auf die echte Anfrage.
- **Konto:** Abmelden wie bisher. Solange die App im Browser läuft, steht in den Einstellungen,
  wie sie auf den Startbildschirm kommt (`components/settings/install-hint.tsx`).

## Installierbare App und Keep-alive (SPEC §3, §4) – so ist es gebaut (Phase 6)

- **Manifest** `app/manifest.ts` (→ `/manifest.webmanifest`), Icons in `public/icons/` und
  `app/apple-icon.png`, erzeugt von `tools/icons/make-icons.mjs` aus `app/icon.svg`. Auf dem
  iPhone: `appleWebApp` in `app/layout.tsx` mit `black-translucent` – das rote Band reicht bis
  unter die Statusleiste und hält den Platz selbst frei.
- **Service Worker** `public/sw.js`, bewusst minimal: **Er speichert nichts** – keine Seiten, keine
  Daten, keine Fotos. Er zeigt nur einen eigenen Hinweis «Keine Verbindung», wenn sich eine Seite
  nicht laden lässt. Angemeldet wird er nur in der gebauten App (`components/app-life.tsx`).
  Kopfzeilen dazu in `next.config.ts` (nie zwischenspeichern).
- **Ohne Verbindung** steht unter dem roten Band «Keine Verbindung zum Internet»
  (`components/offline-strip.tsx`). Offline erfassen gibt es weiterhin nicht (nicht im Umfang).
- **Zurück aus dem Hintergrund:** War die App länger als eine Minute im Hintergrund, lädt sie die
  Daten neu (`lib/resume.ts`, `RefreshOnReturn`) – ausser auf Seiten mit einem Formular und ohne
  Verbindung.
- **Keep-alive:** `vercel.json` ruft einmal täglich `/api/keepalive` auf (Hobby erlaubt nicht
  mehr). Die Route prüft `Authorization: Bearer $CRON_SECRET` in gleichbleibender Zeit
  (`lib/keepalive.ts`; ohne oder mit zu kurzem Geheimnis kommt niemand durch) und ruft mit dem
  öffentlichen Schlüssel `keepalive_ping()` auf – mehr darf dieser Aufruf in der Datenbank nicht.
  Vercel schickt den Kopf von selbst mit, sobald `CRON_SECRET` als Umgebungsvariable gesetzt ist.
  Stand der Doku (Dezember 2026): `crons` in `vercel.json` gilt weiter; Vercel will bestehende
  Cron-Jobs ab Mitte 2027 von selbst zu «Schedules» überführen.
  **Keine Garantie:** Laut Supabase-Doku (22.12.2026) halten «a few user requests … each day» ein
  Gratis-Projekt wach; ein Aufruf pro Tag ist eher wenig. Vor dem Pausieren kommt eine Warnung per
  E-Mail, danach lässt sich das Projekt ein Jahr lang wieder starten (README, «Wenn etwas nicht geht»).

## Technik – geprüfter Stand (Dezember 2026)

**Next.js 16.5** (App Router, Turbopack, React 19.3, Tailwind 4.3)

- `cacheComponents` und `partialPrefetching` sind an (Vorgabe von create-next-app). Folge: Wer
  `cookies()`, `headers()`, `searchParams` oder unbekannte `params` liest – also alles, was Daten des
  Kontos lädt –, **muss hinter `<Suspense>` stehen**, sonst bricht der Build ab. Muster: Seite ist
  statische Hülle, die Daten lädt eine eigene `async`-Komponente (Beispiel `components/location-list.tsx`).
- `usePathname()` in einem Layout braucht `<Suspense>`, sobald darunter Seiten mit variabler Adresse
  liegen (darum der Fallback um die Tab-Leiste in `app/(app)/layout.tsx`).
- Fehlergrenzen (`error.tsx`) bekommen `{ error, retry }`, nicht mehr `reset`.
- Typen: `LayoutProps<'/…'>` und `PageProps<'/…'>` sind global; `npm run typecheck` erzeugt sie.
- Daten werden bewusst bei jedem Aufruf frisch gelesen (kein `use cache`), weil zwei Geräte dasselbe
  Konto nutzen. Nach Änderungen in Server Actions `revalidatePath`/`refresh` aus `next/cache`.
- **Daten des Kontos nur über `createClient()` aus `lib/supabase/server.ts` lesen.** Dort steht
  `await io()` (aus `next/cache`): Es hält jedes Vorab-Rendern an, auch das für vorgeladene Links. Ohne
  das meldet Next «encountered the unstable value `Date.now()` while prerendering», weil der
  Supabase-Client die Uhrzeit liest. Wer anderswo `Date.now()`, `new Date()` oder `Math.random()` in
  einer Server Component braucht, ruft vorher ebenfalls `await io()` auf (hinter `<Suspense>`).
- Nach Änderungen immer auch das Server-Log ansehen (`next start` und `next dev`): Solche Meldungen
  brechen weder Build noch Seite, stehen aber dort.
- **Server Actions** (Phase 3): `proxy.ts` lässt Anfragen mit `next-action` auch ohne Login durch –
  die Aktion prüft selbst (`requireUser()` leitet auf `/login` um; nachgestellt in `phase3.mjs`).
  Im Browser wirft ein `redirect()` aus der Aktion eine Ausnahme: in jedem `catch` zuerst
  `unstable_rethrow(error)`. `refresh()` aus `next/cache` liest die aktuelle Seite neu und verwirft
  auch die Seiten, die für «zurück» bereitliegen.
- **Verlassene Seiten bleiben eingehängt** (`display: none`) und behalten ihren Zustand. Folgen:
  IDs über `useId()`; was zum Moment gehört (offene Rückfrage, Hinweis, Meldung), in
  `useLayoutEffect(() => () => …, [])` zurücksetzen; ein Formular, das bei jedem neuen Aufruf frisch
  beginnen soll, bekommt `key={useRouter().bfcacheId}` (bleibt bei «zurück» gleich).
- **`notFound()` hinter `<Suspense>`** (also überall, wo Daten des Kontos gelesen werden) lässt den
  Browser bei jedem Aufruf «Minified React error #419» melden. Stattdessen eine gewöhnliche Ansicht
  zurückgeben (`wine-gone.tsx`).
- `params` ist ein Promise: unverändert an die `async`-Komponente hinter `<Suspense>` weitergeben.
- CSS: `:read-only` trifft auch jedes `<select>` (nicht zum Einfärben gesperrter Felder nehmen).
  Mehrzeilige Felder wachsen mit `field-sizing: content`.

**Supabase** (`@supabase/ssr` 0.12, `@supabase/supabase-js` 2.120)

- Env-Namen: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Format
  `sb_publishable_…`; die alten `anon`-JWTs funktionieren weiterhin).
- Server: `lib/supabase/server.ts` (`createClient()`, pro Anfrage neu). Einen Supabase-Client im
  Browser gibt es nicht – auch nicht für Fotos (signierte Upload-Adresse, siehe «Etikett-Scan»).
- Die lokale Testumgebung hat keinen echten Storage-Dienst (sein Bau aus den Quellen wurde nicht
  freigegeben), sondern den Stellvertreter `tools/local-supabase/storage.mjs`. Er bildet die
  Aufrufe nach, die die App braucht; die Rechte entscheidet wie im echten Dienst `schema.sql`.
- `supabase/schema.sql` ist die einzige Quelle für die Datenbank und **mehrfach ausführbar**
  (SQL-Editor). Nach jeder Änderung: `start.sh`, `check.mjs`, `gen-types.sh`.
  `lib/supabase/database.types.ts` nie von Hand ändern.

**Gemini** (Doku geprüft am 21.12.2026 auf ai.google.dev; **mit echtem Schlüssel noch nie aufgerufen**)

- Der Aufruf steckt hinter einer einzigen Funktion: `askModel()` in `lib/vision.ts` (SPEC §6).
  Alles, was die App die KI fragt, steht darüber in `lib/ai.ts` (`scanLabel`, `describeWineInfo`,
  `chooseGlass`), die Texte und Schemas in `lib/ai-prompts.ts`.
- **Ohne SDK:** ein `fetch` auf die Interactions API, `POST …/v1/interactions` mit den Kopfzeilen
  `x-goog-api-key` und `Api-Revision: 2026-05-20`. Das SDK `@google/genai` wäre rund 14 MB für
  einen einzigen Aufruf. Strukturierte Ausgabe über `response_format` (JSON mit Schema),
  `store: false` (Vorgabe wäre `true`), `thinking_level: low`.
- Modell aus `GEMINI_MODEL`, Vorgabe `gemini-helium` (1.50 / 7.50 USD pro Million Token ein/aus –
  ein Scan kostet damit rund einen Rappen); günstiger wäre `gemini-3.5-flash-lite`.
- Für Nutzer in der Schweiz verlangt Google ein Projekt mit aktivierter Abrechnung (Hinweis für
  die README, Phase 7).
- `GEMINI_API_URL` gibt es nur für die lokalen Prüfläufe (Stellvertreter). In Vercel nicht setzen.
- Jede Antwort wird gelesen wie eine Eingabe von aussen (`lib/scan.ts`, `lib/glass-ai.ts`):
  Längen, Jahre, Farben, erlaubte Schlüssel. Im Server-Log steht bei einer Störung eine Zeile ohne
  Bilddaten und ohne Angaben zum Konto.

## Entscheidungen und Abweichungen von der SPEC

- **Name und Farbe:** Die App heisst «Maurice Wein-Depot» (statt «Weinkeller»), Markenfarbe ist seit dem
  25.12.2026 Weinrot `#7A1628` (vom 22.12. an `#F40009`, davor das Rot des Logos `#D5111D`). Vorgabe des Auftraggebers.
  Die App-Icons tragen noch das helle Rot. Logo:
  `components/brand/wordmark.svg` (aus `design/logo-original.jpg` nachgezeichnet).
- **`glass_rules`** ist zusätzlich nach `color`, `sparkling` und `sweet` getrennt (unique auf `user_id,
  key_type, key, color, sparkling, sweet`) und hat `label`, `matched_entry`, `reason`. Grund: Eine Regel
  für «Rioja» darf wegen der Farb-Sperre nicht gleichzeitig für roten und weissen Rioja gelten, eine für
  «Sémillon» nicht für den trockenen und den süssen (`sweet` seit Phase 2).
- **Glas-Empfehlung:** Was über den Wortlaut der SPEC hinausgeht, steht im Abschnitt «Glas-Empfehlung».
- **`wines.glass_reason` / `wishlist.glass_reason`:** Begründung der KI für die Anzeige (SPEC §7).
- **`wishlist`:** `color`, `glass`, `glass_source` dürfen leer sein («alles ausser dem Namen ist optional»).
- **`ai_usage`** ist für das Konto nur lesbar; hochgezählt wird über die SQL-Funktion `use_ai_call()`,
  die über alle Konten zählt (siehe «Sicherheit»).
- **Phase 4:** Was über den Wortlaut der SPEC hinausgeht, steht in den Abschnitten «Etikett-Scan»
  und «Glas von der KI» – vor allem: Foto-Upload direkt in den Storage und `/api/scan` mit Pfad
  statt Bild; Aufruf ohne SDK; KI-Regel für die Rebsorte vor der Appellation; mehrere Weine im
  Bild ohne Wein-Info; beim Duplikat nur «Bestand erhöhen» oder zurück; Wein-Info als Teil des
  Formulars; beim Bearbeiten wird ein neues Foto nicht gelesen; «Wein erfassen» beginnt mit dem
  Foto-Schritt; kleines Bild für die Liste.
- **Standard-Lagerorte:** SQL-Funktion `ensure_default_locations()`, aufgerufen beim Login und als
  Sicherheitsnetz beim ersten Lesen (`lib/locations.ts`). Damit das «erste Login» eindeutig bleibt,
  darf der letzte Lagerort später nicht gelöscht werden.
- **Zuerst das Ziel, dann das Foto** (Wunsch vom 25.12.2026): «Scan» öffnet `/scan` mit drei Wegen: «In den Keller»,
  «Auf die Merkliste», «Nur das Glas finden» (`SCAN_GOALS`). Die Wahl ersetzt `/scan` im Verlauf, und wer in einem
  neuen Formular nochmals «Scan» antippt, ersetzt auch dieses (`isScanStep`): «Zurück» führt immer zur Liste. Die
  Formulare sagen im Kopf, wohin der Wein kommt.
- **Scan-Knopf in der Mitte der Tab-Leiste** (seit 25.12.2026, wie bei Vivino) statt unten rechts (SPEC §8). Damit fünf
  Felder mit 18-px-Schrift Platz haben, heissen die hinteren Tabs kurz «Gläser» und «Mehr»; die Seiten behalten ihre Titel.
- **Keller (Phase 3):** Was über den Wortlaut der SPEC hinausgeht, steht im Abschnitt «Keller» –
  vor allem: Flaschen-Zeichnung statt Foto bis Phase 4, «Rückgängig» als Hinweis für 10 Sekunden,
  der der bedienten Zeile ausweicht, Rückfragen mit Schutz vor doppeltem Antippen, Suche auch in
  Appellation, Land und Jahrgang, Regel-Schlüssel für «merken».
- **Abmelden** nutzt seit Phase 3 dieselbe Rückfrage wie alles andere (`components/ui/confirm.tsx`).
- **Glasumrisse sind berechnet, nicht abgezeichnet** (`lib/glass-shapes.ts`, zweiter unslop-Durchgang
  am 18.12.2026). Quellen: riedel.com für Höhe (245 mm bei allen) und Inhalt, barstuff.com für den
  Durchmesser von Kelch und Öffnung (Syrah, Sauvignon Blanc, Riesling, Chardonnay). Die Kelchhöhe
  nennt niemand; sie folgt aus dem Inhalt. Geschätzt sind die Lage der breitesten Stelle, die
  Rundung des Bodens und beim Cabernet und Pinot Noir auch Öffnung und Fuss. Herstellerbilder
  liessen sich nicht ansehen (riedel.com ist in der Arbeitsumgebung gesperrt). **Offen:** Abgleich
  mit den echten Gläsern oder mit Fotos – vorher nicht als Erkennungshilfe neben Empfehlungen
  einsetzen. Korrigiert wird nur die Tabelle `GLASSES`; die Tests rechnen den Inhalt nach.
  Fundstellen: riedel.com/en/shop/performance/ (`cabernet-merlot-688400098`, `pinot-noir-688400067`,
  `syrah-shiraz-688400041`, `sauvignon-blanc-688400033`, `riesling-688400015`,
  `chardonnay-688400097`) und die Seiten der vier Gläser der Serie «Performance» auf barstuff.com;
  für das Verhältnis von Öffnung zu Kelch beim Pinot Noir und Cabernet die Veritas-Gläser dort.

## Aufbau

```
app/                     Seiten. (app)/ = alles nach dem Login mit Kopfzeile und Tab-Leiste
  login/                 Login (Server Action in actions.ts)
  (app)/wein/            neu/, [id]/, [id]/bearbeiten/ und die Server Actions (actions.ts)
  (app)/merkliste/       Liste, neu/, [id]/, [id]/bearbeiten/ und die Server Actions
  (app)/glas-finder/     Glas-Finder und die Server Action «Ähnlichstes Glas suchen»
  (app)/einstellungen/   Einstellungen und ihre Server Actions (Lagerorte, Glas-Regeln, Abmelden)
  (app)/scan/            «Scan»: wählen, wofür das Foto ist
  api/scan/              Etikett lesen lassen (Route Handler, prüft die Sitzung selbst)
  api/wine-search/       eingetippten Wein suchen lassen (prüft die Sitzung selbst)
  api/export/            CSV-Export von Keller und Merkliste (prüfen die Sitzung selbst)
  api/keepalive/         täglicher Aufruf von Vercel (prüft CRON_SECRET)
  manifest.ts            Web-App-Manifest; apple-icon.png, icon.svg: Icons
components/              Bausteine
  ui/                    Knopf, Karte, Feld, Auswahl, Zähler, Rückfrage, Hinweis, Ladezustand, leerer Zustand
  cellar/                Keller: Liste mit Suche, Kacheln der Arten und Filter
  wine/                  Wein-Seite, Bestand mit «Rückgängig» und Verschieben, Formular, Löschen,
                         Foto-Schritte und Scan (scan-steps, use-label-scan), Etikett-Foto, Wein-Info-Knopf
  wishlist/              Merkliste: Liste mit Suche, gemerkter Wein, Entfernen
  glass-finder/          Glas-Finder: Suche, Treffer, Frage an die KI
  settings/              Lagerorte, Glas-Regeln, Schriftgrösse, Hinweis zum Installieren
  app-life.tsx           Service Worker anmelden, nach einer Pause neu laden; offline-strip.tsx: «Keine Verbindung»
  drawings/              Zeichnungen: sechs Gläser im Regal, erste Flasche, gefüllte Flasche je Art
lib/                     Logik ohne UI, mit Tests daneben (*.test.ts)
  glasses.ts             Glas-Empfehlung: die sechs Gläser, Riedels Liste, Regeln, Standard
  glass-shapes.ts        Masse und Umrisse der sechs Gläser
  wines.ts               Weine, Bestand und Regeln lesen
  cellar.ts              Suche, Filter, Reihenfolge und Zahlen im Keller
  wine-form.ts           Formular: lesen, prüfen, Entwurf, Änderungen am Bestand
  wine-glass.ts          Glas beim Speichern: Wahl von Hand, «merken», andere Weine nachführen
  wine-text.ts           Wörter und Zahlen rund um den Wein (Flaschen, CHF, Titel)
  wine-errors.ts         Meldungen und Fehler der Datenbank in normaler Sprache
  vision.ts              der eine Aufruf des KI-Anbieters (Gemini)
  ai.ts, ai-prompts.ts   die drei KI-Abfragen mit Tageslimit; Anweisungen und Antwort-Schemas
  scan.ts, glass-ai.ts   Antworten der KI lesen und prüfen; Meldungen zum Scan
  photos.ts              Pfade, Grössen und Dateitypen der Fotos (photo-store: Server, photo-client/-urls: Browser)
  drinking.ts            Trinkfenster und Trinkreife
  duplicates.ts          Duplikat-Prüfung
  wish.ts, wishlist.ts   Merkliste: Suche, Reihenfolge, Texte; lesen
  buy-links.ts           Kauf-Links (reine Such-Links) und Prüfung des Shop-Links
  glass-finder.ts        Glas suchen ohne Farbe: Glas-Finder und Merkliste; glass-sync.ts: Gläser nachführen
  location-names.ts      Regeln für Lagerorte; settings.ts: Daten der Einstellungen
  csv.ts, export.ts      CSV-Export
  keepalive.ts           Prüfung des Keep-alive-Aufrufs
  text-size.ts           Schriftgrösse «Normal»/«Gross»; resume.ts: neu laden nach einer Pause
  access.ts              welche Pfade ohne Login erreichbar sind
  supabase/              Server-Client, Sitzungs-Proxy, erzeugte Typen
proxy.ts                 Sitzung erneuern, Zugriff ohne Login sperren
supabase/schema.sql      Tabellen, RLS, Funktionen, Bucket
tools/local-supabase/    lokale Testumgebung ohne Docker, Storage-Stellvertreter, Beispieldaten (seed.mjs)
tools/local-gemini/      Stellvertreter für die Gemini-API mit festen Antworten (nur für Prüfläufe)
tools/browser-checks/    Abläufe im Handy-Browser (Playwright): Phase 1 und 3 bis 6, Samsung-Profile, Störung, Sitzung, Dev-Modus
tools/icons/             App-Icons aus app/icon.svg erzeugen
public/sw.js             Service Worker (speichert nichts); public/icons/: Icons der installierten App
vercel.json              täglicher Keep-alive-Aufruf
docs/SPEC.md             Spezifikation
```

Code-Bezeichner englisch, Kommentare und alle sichtbaren Texte deutsch. Logik, die sich ohne Browser
prüfen lässt, gehört nach `lib/` und bekommt Tests.
