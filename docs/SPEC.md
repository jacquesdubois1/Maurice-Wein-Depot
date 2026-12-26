# Weinkeller-App – Spezifikation für Claude Code (v2)

## 1. Ziel
Eine mobile Web-App (PWA) für meinen Vater (Samsung, Android, Chrome). Drei Funktionen:

1. **Keller:** Etikett fotografieren → KI liest die Daten aus → er prüft und ergänzt → speichern mit Lagerort, Anzahl und Herkunft.
2. **Glas-Empfehlung:** Zu jedem Wein zeigt die App, welches seiner sechs Riedel-Gläser passt (Liste in Abschnitt 7).
3. **Merkliste:** Weine, die er unterwegs entdeckt (z. B. im Restaurant), schnell festhalten, mit Links zum Suchen und Kaufen.

**Umfang:** Erfasst werden nur die *besonderen* Weine. Den Alltagswein führt er nicht im Bestand; dafür gibt es den Glas-Finder.

**Nutzer:** Ein einziges Konto. Mein Vater nutzt es täglich, ich logge mich bei Bedarf mit denselben Zugangsdaten ein. Er ist nicht technikaffin.

**Kosten:** Alles im Gratis-Rahmen von Vercel und Supabase. Einzige Ausnahme ist der Etikett-Scan (Abschnitt 6), der Rappenbeträge kosten kann.

## 2. Nicht im Umfang (bitte nicht bauen)
- Konsum-Historie, Statistiken
- Automatische Preis- oder Shop-Abfragen, Scraping
- Bewertungen, Punkte oder Preise von der KI (zu unzuverlässig)
- Mehrere Benutzer, Teilen, Rollen
- Offline-Erfassung mit Synchronisation (an beiden Lagerorten gibt es Netz)
- Native Android-App

## 3. Tech-Stack
- **Next.js (App Router) + TypeScript + Tailwind CSS**, gehostet auf **Vercel (Hobby)**
- **Supabase (Free):** Postgres, Storage (Etikett-Fotos), Auth (E-Mail + Passwort)
- **Gemini API** für den Etikett-Scan, nur serverseitig
- **Vitest** für Unit-Tests
- PWA: `manifest.json` (Name "Weinkeller", `display: standalone`, Theme-Farbe Bordeaux, Icons 192/512 px) plus minimaler Service Worker, der nur die App-Hülle cacht. Keine Offline-Daten. Ohne Netz ein klarer Hinweis "Keine Verbindung".

**Vor dem Bauen aktuelle Doku prüfen, nichts aus dem Gedächtnis annehmen:** Gemini-SDK und Modellname (aktuelles Flash-Modell mit Bild-Input und strukturiertem Output), Supabase-Auth für Next.js (`@supabase/ssr`) und die aktuellen Namen der Supabase-Keys, Next.js-Version.

Env-Variablen (in `.env.example` dokumentieren): Supabase-URL und öffentlicher Key, `GEMINI_API_KEY`, `GEMINI_MODEL`, `CRON_SECRET`.

## 4. Sicherheit und Betrieb
- **Row Level Security** auf allen Tabellen: Jeder sieht nur Zeilen mit seiner `user_id`.
- **Registrierung deaktiviert.** Das Konto lege ich im Supabase-Dashboard an. Kein Sign-up-Screen.
- **Storage-Bucket `labels` privat**, Zugriff über signierte URLs.
- **Alle API-Routen prüfen die Supabase-Session.** Ohne Login kein Scan und keine KI-Abfrage, sonst kann jeder mit der URL das Kontingent verbrauchen.
- **Tageslimit:** höchstens 40 KI-Aufrufe pro Tag (Zähler in der DB). Danach freundlicher Hinweis und manuelle Eingabe.
- **Keep-alive:** Supabase pausiert Gratis-Projekte nach etwa einer Woche ohne Datenbank-Aktivität. Deshalb ein Vercel-Cron-Job (einmal täglich, mehr erlaubt Hobby nicht) auf `/api/keepalive`, der eine kleine Datenbank-Abfrage macht. Mit `CRON_SECRET` absichern.
- Session bleibt dauerhaft bestehen; er soll sich nicht neu einloggen müssen.

## 5. Datenmodell

Stil-Angaben sind bewusst getrennt: `color` ist nur die Farbe, Schaumwein und Süsswein sind eigene Schalter.

### `locations`
`id`, `user_id`, `name`, `sort_order`. Beim ersten Login automatisch **"Uetikon"** und **"Bern"** anlegen. In den Einstellungen anlegen, umbenennen, löschen (löschen nur ohne Bestand).

### `wines` (Stammdaten, ein Eintrag pro Wein und Jahrgang)
| Feld | Typ | Pflicht | Hinweis |
|---|---|---|---|
| id, user_id | uuid | ja | |
| producer | text | nein | Weingut |
| name | text | ja | Weinname / Cuvée |
| vintage | int | nein | Jahrgang |
| country, region, appellation | text | nein | z. B. Frankreich / Bordeaux / Pauillac |
| grapes | text[] | nein | Rebsorten, Hauptsorte zuerst |
| color | enum | ja | `rot`, `weiss`, `rose` |
| sparkling | boolean | ja | Schaumwein, Default false |
| sweet | boolean | ja | Süsswein, Default false |
| oaked | boolean | nein | im Eichenfass ausgebaut |
| source_type | enum | ja | `gekauft` oder `geschenkt` |
| purchased_at | text | nein | wo gekauft |
| purchase_price | numeric | nein | CHF pro Flasche |
| gift_from | text | nein | von wem geschenkt, optional |
| rating | int | nein | 1–5 Sterne |
| notes | text | nein | |
| label_photo_path | text | nein | |
| glass | enum | ja | einer der 6 Glas-Keys |
| glass_match | text | nein | Eintrag oder Regel, über die das Glas gefunden wurde |
| glass_source | enum | ja | `riedel_liste`, `eigene_regel`, `ki`, `standard`, `manuell` |
| info_description | text | nein | Wein-Info: 2–3 Sätze zu Wein und Stil |
| info_serving_temp | text | nein | z. B. "16–18 °C" |
| info_decant | text | nein | z. B. "1 Stunde dekantieren" oder "nicht nötig" |
| info_food | text[] | nein | 3–5 passende Gerichte |
| info_drink_from, info_drink_until | int | nein | grobes Trinkfenster als Jahre, nur mit Jahrgang |
| info_source | enum | nein | `ki` oder `bearbeitet` |
| created_at, updated_at | timestamptz | ja | |

### `stock` (Bestand pro Lagerort)
Derselbe Wein kann gleichzeitig in Uetikon und in Bern liegen.

| Feld | Typ | Hinweis |
|---|---|---|
| id, user_id | uuid | |
| wine_id | uuid | → wines, on delete cascade |
| location_id | uuid | → locations |
| bottle_count | int | ≥ 0 |
| location_detail | text | Freitext, z. B. "Keller, Regal 2" |

Unique auf (`wine_id`, `location_id`). Gesamtbestand = Summe. Ein Wein gilt als ausgetrunken, wenn die Summe 0 ist; er bleibt gespeichert.

### `wishlist`
Gleiche Wein-Felder wie `wines` (producer bis oaked, glass-Felder, Wein-Info-Felder), dazu: `seen_at` (wo entdeckt), `seen_on` (Datum, Default heute), `price_seen` (CHF), `rating`, `notes`, `buy_url` (eigener Shop-Link), `label_photo_path`.

### `glass_rules` (gelernte Zuordnungen)
`user_id`, `key_type` (`appellation` | `region` | `grape`), `key` (normalisiert), `glass`, `source` (`manuell` | `ki`). Unique auf (`user_id`, `key_type`, `key`). Zweck siehe Abschnitt 7.

### `keepalive`, `ai_usage`
Kleine Hilfstabellen für den Cron-Job und das Tageslimit.

## 6. Etikett-Scan

### Ablauf
1. Foto aufnehmen (`<input type="file" accept="image/*" capture="environment">`) oder aus der Galerie wählen. Alternativ "Ohne Foto erfassen".
2. Bild im Browser verkleinern (lange Seite max. 1600 px, JPEG). Schlägt das fehl, Original hochladen.
3. `POST /api/scan` → Gemini mit **Response-Schema (JSON)**. Timeout 20 Sekunden.
4. Formular ist vorausgefüllt. Von der KI gefüllte Felder dezent markieren ("bitte prüfen"). Nichts wird automatisch gespeichert.

### Regeln für den Prompt
- Nur zurückgeben, was auf dem Etikett steht oder sich sicher aus Produzent und Appellation ergibt, sonst `null`. Nichts erfinden.
- Rebsorten aus der Appellation ableiten, wenn eindeutig (Chianti → Sangiovese, Sancerre → Sauvignon Blanc, Barolo → Nebbiolo). Hauptsorte zuerst.
- Schweizer Begriffe kennen: Fendant = Chasselas, Dôle = Pinot Noir/Gamay, Blauburgunder = Pinot Noir.
- **Mehrere Weine im Bild** (Foto einer Weinkarte): Liste zurückgeben. Die App zeigt dann eine Auswahl "Welchen Wein meinst du?".

### Wein-Info (im selben Aufruf wie der Scan)
Der Scan liefert zusätzlich eine kurze Einschätzung aus dem Allgemeinwissen des Modells, auf Deutsch:
- **Beschreibung:** 2–3 Sätze zu Wein und Stil
- **Serviertemperatur** und **Dekantieren** (ja/nein, wie lange)
- **Passende Gerichte:** 3–5 Stichworte
- **Trinkfenster:** "ab Jahr" und "bis Jahr", nur wenn der Jahrgang bekannt ist

Regeln:
- Typisches für Appellation, Rebsorte, Produzent und Jahrgang beschreiben. Keine Punkte, keine Preise, keine Auszeichnungen, keine erfundenen Details zur konkreten Flasche. Wenn unsicher: `null`.
- Trinkfenster eher vorsichtig schätzen und als ganze Jahre zurückgeben.
- In der App immer als **"KI-Einschätzung"** kennzeichnen. Jedes Feld ist von Hand änderbar; danach `info_source = bearbeitet` und nicht mehr automatisch überschreiben.
- Wurde ein Wein ohne Scan erfasst, gibt es in der Detailansicht den Button **"Wein-Info ergänzen"** (Text-Aufruf ohne Bild). Derselbe Button heisst bei vorhandener Info "Neu erzeugen" und fragt vor dem Überschreiben nach. Zählt zum Tageslimit.

### Fehlerfälle
Scan schlägt fehl, Limit erreicht oder kein Netz: verständliche Meldung auf Deutsch, Foto bleibt erhalten, leeres Formular zum Ausfüllen von Hand. Nie blockieren.

### Anbieter
Der Aufruf steckt hinter einer einzigen Funktion in `lib/vision.ts`, damit sich der Anbieter später tauschen lässt. Hinweis für die README: Googles Bedingungen verlangen für Nutzer in der Schweiz ein Projekt mit aktivierter Abrechnung (Bezahl-Tarif). Am Code ändert das nichts; es ist eine Einstellung im Google-Konto. In der README erklären, wie man die Abrechnung aktiviert und eine Budget-Warnung setzt.

## 7. Glas-Empfehlung

### Die sechs Gläser (alle RIEDEL Performance)
| Key | Anzeigename |
|---|---|
| `cabernet_merlot` | RIEDEL Performance Cabernet / Merlot |
| `pinot_noir` | RIEDEL Performance Pinot Noir |
| `syrah_shiraz` | RIEDEL Performance Syrah / Shiraz |
| `sauvignon_blanc` | RIEDEL Performance Sauvignon Blanc |
| `riesling` | RIEDEL Performance Riesling |
| `chardonnay` | RIEDEL Performance Chardonnay |

### Riedels Zuordnungsliste (1:1 übernehmen, nicht "korrigieren")
Auch wenn Zuordnungen überraschen (Primitivo beim Riesling-Glas, Rivaner und Müller-Thurgau bei verschiedenen Gläsern): Die Liste gilt so, wie sie ist.

**Cabernet / Merlot:** Bordeaux (rot), Boğazkere, Brunello di Montalcino, Cabernet Franc, Cabernet Sauvignon, Carménère, Fronsac, Graves (rot), Listrac, Margaux, Merlot, Montepulciano, Moulis, Médoc, Pauillac, Pessac Leognan (rot), Petit Verdot, Pomerol, St. Emilion, St. Estèphe, St. Julien, Vranec, Öküzgözü

**Pinot Noir:** Areni, Barbaresco, Barolo, Beaujolais Cru, Blanc de Noirs, Blauburgunder, Burgunder (rot), Chambolle Musigny, Echézeaux, Kalecik Karası, Karasakız, Mencia, Moulin à vent, Muscat Bailey A, Musigny, Nebbiolo, Nerello Mascalese, Nuits Saint Georges, Papaskarası, Pinot Noir Alte Welt, Pinot Noir Neue Welt, Pommard, Romanée Saint Vivant, Rosé Champagne, Santenay, St. Aubin, Volnay, Vosne-Romanée, Vougeot, Xinomavro, Çal Karası

**Syrah / Shiraz:** Aglianico, Alma Valley, Amarone, Barbera, Blaufränkisch, Bobal, Bonarda, Cahors, Cannonau, Carignan, Châteauneuf-du-Pape (rot), Cinsault, Cornas, Crianza, Crozes Hermitage, Côte Rôtie, Côtes du Rhône Rouge, Côtes du Roussillon, Côtes du Ventoux, Graciano, Gran Reserva, Grenache/Garnacha, Hermitage (rot), Hermitage (weiss), Kratošija, Lagrein, Madiran, Malbec, Montagny, Montsant, Mourvèdre, Nero d'Avola, Norton, Petite Sirah, Pinotage, Priorat, Refosco, Ribera del Duero, Rioja, Sangiovese, Saperavi, St. Joseph (rot), St. Laurent, Syrah Alte Welt, Tempranillo, Teroldego, Tinta de Toro, Tinto Reserva, Touriga Nacional, Valpolicella, Vino Nobile di Montepulciano, Yamasachi, Zweigelt

**Sauvignon Blanc:** Albariño, Arneis, Auslese (süss), Bacchus, Barsac, Blanc du Bois, Chasselas, Chenin Blanc, Corvina, Coulée de Serrant, Furmint, Gelber Muskateller, Gewürztraminer, Lambrusco, Loire (weiss), Loupiac, Malvazija Istriana, Muskat-Ottonel, Muskateller, Müller-Thurgau, Pouilly Fumé, Quarts de Chaume, Sancerre, Sauvignon Blanc, Sylvaner, Sémillon, Tokaji (süss), Tokaji (trocken), Traminer, Vermentino, Vouvray

**Riesling:** Alsace Grand Cru, Bardolino, Blauer Portugieser, Bordeaux (weiss), Catarratto, Châteauneuf-du-Pape (weiss), Côtes de Provence, Côtes du Rhône Rosé, Dolcetto, Dornfelder, Emir, Godello, Grüner Veltliner, Jurançon Sec, Marsannay rosé, Mosel-Saar-Ruwer, Muscadine, Narince, Primitivo, Riesling, Riesling (Spätlese), Riesling Smaragd, Rivaner, Rosé, Scheurebe, Schilcher, Smaragd, Soave, Sıdalan, Vernaccia, Welschriesling, Yapıncak, Zierfandler, Zinfandel

**Chardonnay:** Burgundy (weiss), Chablis, Chardonnay (im Eichenfass gelagert), Corton-Charlemagne, Garnatxa Blanca, Meursault, Montrachet, Morillon (im Eichenfass gelagert), Pouilly-Fuissé

### Datenstruktur
In `lib/glasses.ts` jeden Eintrag als Objekt ablegen, nicht als nackten String:

```ts
{ label: "Hermitage (weiss)", glass: "syrah_shiraz", type: "appellation",
  colors: ["weiss"], aliases: [] }
```

- `type`: `appellation`, `region`, `grape` oder `style` (z. B. Crianza, Gran Reserva, Rosé, Smaragd).
- `colors`: Für welche Weinfarben der Eintrag gilt. **Farb-Sperre:** Ein Eintrag passt nur, wenn die Farbe des Weins darin vorkommt. So landet ein weisser Rioja nicht über "Rioja" beim Syrah-Glas.
  - Standard: Einträge der drei Rotwein-Gläser gelten für `rot`, Einträge der drei Weisswein-Gläser für `weiss`.
  - Klammer-Zusätze gehen vor: (rot), (weiss), (süss) → `sweet`, (im Eichenfass gelagert) → `oaked`.
  - Ausnahmen bei den Rotwein-Gläsern: Montagny → weiss; Blanc de Noirs → Schaumwein; Rosé Champagne → Schaumwein rosé.
  - Ausnahmen bei den Weisswein-Gläsern: Corvina, Blauer Portugieser, Dolcetto, Dornfelder, Primitivo → rot; Bardolino, Zinfandel → rot und rosé; Lambrusco → rot, auch Schaumwein; Côtes du Rhône Rosé, Marsannay rosé, Rosé, Schilcher → rosé; Côtes de Provence → rosé und weiss; Muscadine → alle Farben; Barsac, Loupiac, Quarts de Chaume → `sweet`.
- `aliases`: nur echte Synonyme. Mindestens: Syrah, Shiraz → "Syrah Alte Welt" (auch für Neue Welt, das Glas heisst Syrah/Shiraz); Pinot Noir, Spätburgunder, Pinot Nero → Pinot-Noir-Einträge; Garnacha, Grenache; Tinto Fino, Tinta del País → Tempranillo; Fendant, Gutedel → Chasselas; Chardonnay mit `oaked` → Morillon-Eintrag gleichwertig. Rivaner und Müller-Thurgau **nicht** zusammenlegen, da Riedel sie verschiedenen Gläsern zuordnet.

### Reihenfolge beim Zuordnen
*Geändert am 25.12.2026: Riedels Liste gilt vor eigenen Regeln (vorher umgekehrt).*

1. **Riedel-Liste**, deterministisch:
   - Normalisieren: Kleinschreibung, Akzente und Sonderzeichen entfernen (é→e, ğ→g, ı→i, ß→ss), "St." = "Saint", Bindestriche als Leerzeichen.
   - Zuerst `appellation`, dann `region`, dann `grapes` (Hauptsorte zuerst), dann `name`.
   - Farb-Sperre anwenden. Innerhalb einer Stufe gewinnt der längste Treffer ("Vino Nobile di Montepulciano" vor "Montepulciano").
   - Der generische Eintrag "Rosé" greift für jeden Rosé ohne genaueren Treffer.
2. **Eigene Regel** (`glass_rules`, `source = manuell`) für Hauptrebsorte, Appellation oder Region. Nur für Weine, die nicht auf der Liste stehen.
3. **Gemerkte KI-Regel** (`glass_rules`, `source = ki`).
4. **KI-Abfrage** (Text, kein Bild): Weindaten und die komplette Liste mitgeben. Antwort strikt als JSON `{ glass, matched_entry, reason }`, nur die 6 Keys erlaubt, `reason` ein kurzer deutscher Satz. Ergebnis als KI-Regel für Appellation bzw. Hauptrebsorte speichern, damit dieselbe Sorte immer dasselbe Glas bekommt. Weisser Schaumwein (ohne Blanc de Noirs) und Rosé-Schaumwein ohne Rosé Champagne: nur `riesling` oder `chardonnay` je nach Stil, die Antwort wird nicht gemerkt (Rückmeldung vom 26.12.2026).
5. **Standard** ohne KI (Fehler, Limit): rot → `cabernet_merlot`; weiss → `sauvignon_blanc`, mit `oaked` → `chardonnay`; rosé → `riesling`; Schaumwein → `chardonnay`.

### Ehrliche Anzeige
Riedels Liste hat Lücken: weisser Champagner und Prosecco, Portwein, Pinot Gris, Viognier, Chardonnay ohne Holz, Schweizer Spezialitäten (Petite Arvine, Heida, Cornalin, Humagne Rouge). Die App zeigt deshalb immer, woher die Empfehlung kommt:
- `riedel_liste`: "Laut Riedel: passt zu Pauillac"
- `eigene_regel` / `manuell`: "Deine Wahl"
- `ki`: "Nicht auf Riedels Liste. Am ähnlichsten: …" plus Begründung
- `standard`: "Standard-Empfehlung"

**Glas von Hand ändern:** Auswahl aus den 6 Gläsern. Die Wahl gilt für diesen Wein. Steht er nicht auf Riedels Liste, zusätzlich fragen: "Für alle <Hauptrebsorte bzw. Appellation> merken?" Bei Ja als manuelle Regel speichern.

Bei Bearbeitung eines Weins das Glas neu berechnen, ausser `glass_source = manuell`.

### Pflicht-Tests (Vitest)
Pauillac → Cabernet/Merlot · Barolo → Pinot Noir · Vino Nobile di Montepulciano → Syrah · Montepulciano d'Abruzzo → Cabernet/Merlot · Brunello → Cabernet/Merlot, Chianti (Sangiovese) → Syrah · Chablis → Chardonnay · Chardonnay mit Holz → Chardonnay, ohne Holz → kein Listen-Treffer · Bordeaux weiss → Riesling · Fendant → Sauvignon Blanc · Rioja rot → Syrah, Rioja weiss → kein Listen-Treffer · Hermitage weiss → Syrah · Shiraz aus Australien → Syrah · Spätburgunder → Pinot Noir · Rivaner → Riesling, Müller-Thurgau → Sauvignon Blanc · Côtes du Rhône Rosé → Riesling, beliebiger Rosé → Riesling · Sauternes-artig: Barsac → Sauvignon Blanc · Champagner weiss → kein Listen-Treffer · Riedel-Liste schlägt manuelle Regel.

## 8. Screens

Navigation: Tab-Leiste unten mit **Keller, Merkliste, Glas-Finder, Einstellungen**.

1. **Login:** nur E-Mail und Passwort.
2. **Keller (Start):**
   - Suche über Produzent, Name, Region, Rebsorte
   - Filter: Lagerort, Farbe, Glas, Trinkreife. Schalter "Ausgetrunkene anzeigen" (Standard aus)
   - Karten: Foto, Produzent + Name + Jahrgang, Bestand je Ort ("Uetikon 4 · Bern 2"), Glas-Badge, Trinkreife-Badge
   - **Trinkreife** aus dem Trinkfenster und dem aktuellen Jahr: "Noch lagern" (vor `drink_from`), "Trinkreif", "Bald trinken" (letztes Jahr des Fensters oder darüber). Ohne Trinkfenster kein Badge
   - Oben Gesamtzahl Flaschen, mit Ort-Filter die Zahl an diesem Ort
   - Runder Button unten rechts: **"Wein erfassen"**
3. **Wein erfassen:** Foto → Scan → Formular → speichern.
   - Lagerort und Anzahl; "Weiteren Ort hinzufügen" für den zweiten Ort
   - Umschalter gekauft/geschenkt blendet die passenden Felder ein
   - Glas-Empfehlung erscheint live
   - **Duplikat-Prüfung:** Gibt es Produzent + Name + Jahrgang schon (normalisiert verglichen), fragen: "Diesen Wein hast du schon. Bestand erhöhen?" statt einen zweiten Eintrag anzulegen
   - **Entwurf sichern:** Formularstand in `localStorage`, damit ein Anruf oder App-Wechsel nichts löscht
4. **Wein-Detail:**
   - Grosses Foto, alle Angaben, Glas-Empfehlung prominent mit Herkunft der Empfehlung
   - Block **"Wein-Info"** (KI-Einschätzung): Beschreibung, Serviertemperatur, Dekantieren, passende Gerichte, Trinkfenster mit Trinkreife-Badge. Bearbeitbar
   - Pro Lagerort eine Zeile mit grossen Buttons **−** und **+**. Nach "−" ein Hinweis **"Rückgängig"** für einige Sekunden
   - **"Flaschen verschieben":** von Ort, nach Ort, Anzahl
   - "Nachkaufen"-Links (siehe unten), Bearbeiten, Löschen mit Bestätigung
5. **Merkliste:**
   - Liste, neueste zuerst, mit Suche
   - **"Wein merken":** gleicher Scan, kurzes Formular. Alles ausser dem Namen ist optional. Ziel: in unter 30 Sekunden gespeichert
   - Detail mit Glas-Empfehlung, Wein-Info und Kauf-Links
   - **"Gekauft → in den Keller":** öffnet "Wein erfassen" mit den Daten, danach den Merklisten-Eintrag nach Rückfrage entfernen
6. **Glas-Finder:** Wein eintippen (Rebsorte, Region oder Name) → Glas-Empfehlung, gleiche Logik. Darunter die 6 Gläser mit ihren Listen zum Nachschlagen.
7. **Einstellungen:** Lagerorte verwalten, eigene Glas-Regeln ansehen und löschen, CSV-Export (Keller mit einer Bestandsspalte pro Ort, Merkliste), Logout.

### Kauf-Links
Keine Preise oder Shop-Daten abrufen. Nur Such-Links aus Produzent + Name + Jahrgang, die im Browser bzw. in der Vivino-App öffnen: **Vivino**, **Google Shopping** (mit Zusatz "kaufen Schweiz"), **Wine-Searcher**, dazu `buy_url`, falls hinterlegt. Aktuelle URL-Formate der Suchen prüfen.

## 9. Bedienung
- Komplett Deutsch, Schweizer Schreibweise ("ss" statt "ß"), Du-Form
- Schrift mindestens 18 px, Schaltflächen mindestens 48 px hoch, hoher Kontrast
- Ein Hauptbutton pro Screen, keine versteckten Gesten, nichts nur per Hover
- Ladezustände sichtbar, Fehlermeldungen in normaler Sprache ohne Fachbegriffe
- Preise in CHF

## 10. Vorgehen für Claude Code
Zuerst eine `CLAUDE.md` mit den Konventionen dieses Dokuments anlegen und den Plan zeigen. Dann in Phasen bauen. **Nach jeder Phase anhalten, zeigen, was läuft, und auf mein OK warten.** Nach jeder Phase müssen Typecheck, Lint, Tests und Build durchlaufen.

| Phase | Inhalt | Fertig, wenn |
|---|---|---|
| 1 | Projekt, `supabase/schema.sql` (Tabellen, RLS, Bucket), Auth, Standard-Lagerorte | Login funktioniert, Uetikon und Bern existieren |
| 2 | Glas-Logik in `lib/glasses.ts` mit allen Pflicht-Tests | Tests grün, ohne UI |
| 3 | Keller: Erfassen von Hand, Liste, Detail, Bestand pro Ort, Verschieben, Rückgängig | Ein Wein lässt sich komplett verwalten |
| 4 | Etikett-Scan mit Wein-Info, Trinkreife-Badge und -Filter, Duplikat-Prüfung, KI-Fallback fürs Glas, Tageslimit | Etikett-Foto füllt Formular und Wein-Info |
| 5 | Merkliste, Kauf-Links, "in den Keller" | Kompletter Ablauf Restaurant → Keller |
| 6 | Glas-Finder, Einstellungen, CSV-Export, PWA, Keep-alive-Cron | App auf dem Handy installierbar |
| 7 | `README.md` | Ich kann allein deployen |

Ein Seed-Skript mit etwa zehn Beispielweinen (verschiedene Farben, beide Orte) für lokale Tests anlegen. Keine weiteren Dienste oder grossen Bibliotheken ohne Rückfrage hinzufügen.

**README-Inhalt:** Supabase-Projekt anlegen, SQL ausführen, Registrierung deaktivieren, Konto für meinen Vater anlegen · Gemini-Key erstellen, Abrechnung und Budget-Warnung · Vercel-Deploy mit Env-Variablen und Cron · App auf dem Samsung über Chrome zum Startbildschirm hinzufügen · Test-Checkliste zum Durchklicken auf dem Handy.
