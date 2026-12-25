# Maurice Wein-Depot

Web-App fürs Handy für den eigenen Weinkeller: Etikett fotografieren und erfassen, zu jedem Wein das
passende Riedel-Glas finden, unterwegs entdeckte Weine auf die Merkliste setzen.

Diese Anleitung führt von null bis zur fertigen App auf dem Handy. Der Code muss dafür nicht
verändert werden. Menüs bei Supabase, Google und Vercel ändern sich ab und zu; die Namen hier sind
vom Dezember 2026.

1. [Supabase: Datenbank und Konto](#1-supabase-datenbank-und-konto)
2. [Gemini: Schlüssel für die KI](#2-gemini-schlüssel-für-die-ki)
3. [Vercel: die App ins Internet stellen](#3-vercel-die-app-ins-internet-stellen)
4. [Handy: App auf den Startbildschirm](#4-handy-app-auf-den-startbildschirm)
5. [Test-Checkliste](#5-test-checkliste)
6. [Betrieb: ändern, sichern, Kosten](#6-betrieb-ändern-sichern-kosten)
7. [Wenn etwas nicht geht](#7-wenn-etwas-nicht-geht)
8. [Für die Entwicklung](#8-für-die-entwicklung)

**Du brauchst:** je ein Konto bei [GitHub](https://github.com), [Supabase](https://supabase.com),
[Vercel](https://vercel.com) und Google, dazu eine Zahlungskarte für Google. Supabase und Vercel sind
in der Gratis-Stufe gross genug.

**Diese vier Werte sammelst du unterwegs.** Am besten in einem Passwort-Manager, nie in einer Datei
dieses Projekts: Das Repository ist öffentlich.

| Name | Woher | Geheim |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Schritt 1 | nein |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Schritt 1 | nein |
| `GEMINI_API_KEY` | Schritt 2 | **ja** |
| `CRON_SECRET` | Schritt 3, selbst erzeugt | **ja** |

## 1. Supabase: Datenbank und Konto

**Projekt anlegen**

1. Auf [supabase.com/dashboard](https://supabase.com/dashboard) «New project» wählen.
2. Einen Namen eingeben, ein Datenbank-Passwort erzeugen und aufbewahren (die App braucht es nicht).
3. Als Region Zürich oder Frankfurt wählen und das Projekt erstellen. Das dauert ein paar Minuten.

**Datenbank einrichten**

4. Links «SQL Editor» öffnen und eine neue, leere Abfrage beginnen.
5. Den ganzen Inhalt von [`supabase/schema.sql`](supabase/schema.sql) hineinkopieren und «Run» wählen.
   Supabase warnt, dass die Abfrage etwas löschen kann («destructive»). Das ist in Ordnung: Ersetzt
   werden nur Regeln und Auslöser, keine Weine. Die Datei darf beliebig oft laufen.

Damit sind Tabellen, Zugriffsregeln und der private Speicher `labels` für die Etikett-Fotos angelegt.

**Registrierung ausschalten**

6. «Authentication» → «Sign In / Providers» öffnen.
7. «Allow new users to sign up» ausschalten und speichern. Der Anbieter «Email» selbst bleibt **an**,
   sonst kann sich niemand mehr anmelden.

**Konto anlegen**

8. «Authentication» → «Users» → «Add user» → «Create new user».
9. E-Mail-Adresse und ein gutes Passwort eingeben und «Auto Confirm User» eingeschaltet lassen.
   Nicht «Send invitation» nehmen: Damit entsteht kein Passwort.

Leg genau ein Konto an. Jedes Konto sieht nur seine eigenen Weine. Wer mitbenutzen soll, meldet sich
mit demselben Konto an. Die Lagerorte Uetikon und Bern entstehen beim ersten Anmelden von selbst.

**Zwei Werte notieren**

10. Oben «Connect» wählen oder «Settings» → «API Keys» öffnen.
    - Die Projekt-URL (`https://….supabase.co`) ist `NEXT_PUBLIC_SUPABASE_URL`.
    - Der «Publishable key» (`sb_publishable_…`) ist `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

Den «Secret key» (`sb_secret_…`) braucht die App nicht. Trag ihn nirgends ein.

## 2. Gemini: Schlüssel für die KI

Gemini liest die Etiketten, schreibt die Wein-Info und sucht das Glas für Weine, die nicht auf Riedels
Liste stehen. Ohne Schlüssel läuft die App auch, erfasst wird dann von Hand.

**Schlüssel erstellen**

1. [aistudio.google.com/api-keys](https://aistudio.google.com/api-keys) öffnen und die Bedingungen
   annehmen.
2. «Create API key» wählen (bei neuen Konten ist oft schon einer da) und den Schlüssel kopieren. Das
   ist `GEMINI_API_KEY`.

**Abrechnung aktivieren** – Google verlangt das für Nutzer in der Schweiz

3. Auf derselben Seite beim Projekt «Set up billing» wählen, Land und Zahlungskarte angeben.
4. Guthaben kaufen. Der Mindestbetrag ist meist 5 US-Dollar, bei manchen Konten verlangt Google beim
   ersten Mal mehr. Unbenutztes Guthaben verfällt nach 12 Monaten.

«Auto-reload» lädt das Guthaben selbst nach. Lässt du es aus, kann nie mehr verbraucht werden, als du
eingezahlt hast (bis auf ein paar Minuten Verzögerung). Ist das Guthaben leer, liest die App keine
Etiketten mehr, bis du unter [aistudio.google.com/billing](https://aistudio.google.com/billing)
nachlädst. Alles andere geht weiter.

**Ausgaben begrenzen und Warnung setzen**

5. Obergrenze: auf [aistudio.google.com/spend](https://aistudio.google.com/spend) unter «Monthly spend
   cap» → «Edit spend cap» zum Beispiel 10 US-Dollar eintragen.
6. Warnung per E-Mail: auf [console.cloud.google.com/billing](https://console.cloud.google.com/billing)
   das Rechnungskonto öffnen → «Budgets & alerts» → «Create budget», zum Beispiel 5 US-Dollar im Monat
   mit Meldungen bei 50, 90 und 100 Prozent. Diese Warnung stoppt nichts, sie meldet nur.

**Was es kostet:** Ein Scan kostet mit dem voreingestellten Modell rund einen Rappen. Er braucht zwei
Abfragen (Etikett, Preis) und eine dritte, wenn der Wein nicht auf Riedels Liste steht. Mehr als
40 Abfragen pro Tag lässt die App nicht zu.

## 3. Vercel: die App ins Internet stellen

**`CRON_SECRET` erzeugen.** Das ist ein frei erfundenes Passwort, mit dem sich der tägliche Aufruf
ausweist. Nimm im Passwort-Manager 32 oder mehr Zeichen, **nur Buchstaben und Ziffern**. Auf einem Mac
geht auch das Terminal:

```bash
openssl rand -hex 32
```

**App veröffentlichen**

1. Auf [vercel.com/new](https://vercel.com/new) mit GitHub anmelden und dieses Repository mit «Import»
   übernehmen. Importiere es nur **einmal**: Jedes weitere Projekt baut bei jeder Änderung mit und
   meldet Fehler, wenn ihm die Werte fehlen.
2. Vercel erkennt Next.js selbst. An den Build-Einstellungen nichts ändern.
3. «Environment Variables» aufklappen und alle vier Werte aus der Tabelle oben eintragen. Die Namen
   müssen genau stimmen, die Werte dürfen keine Leerzeichen am Anfang oder Ende haben. Wo Vercel nach
   der Art fragt, sind `GEMINI_API_KEY` und `CRON_SECRET` «Secret».
4. «Deploy» wählen und warten. Danach zeigt Vercel die Adresse der App, etwa
   `https://dein-projekt.vercel.app`.

**Werte später ändern oder ergänzen:** im Projekt «Environment Variables» öffnen (in der Seitenleiste
oder unter «Settings»). Eine Änderung gilt **erst nach einem neuen Deployment**: «Deployments» → beim
obersten Eintrag die drei Punkte → «Redeploy».

**Freiwillig:** Mit `GEMINI_MODEL` = `gemini-3.5-flash-lite` läuft ein günstigeres, etwas einfacheres
Modell. Vergleiche es an ein paar echten Flaschen, bevor du dabei bleibst.

**Täglicher Aufruf (Cron).** Supabase pausiert Gratis-Projekte, die eine Woche lang kaum benutzt werden.
Darum ruft Vercel einmal täglich zwischen 5 und 7 Uhr `/api/keepalive` auf. Eingerichtet ist das schon
([`vercel.json`](vercel.json)), es braucht nur das `CRON_SECRET`. So prüfst du es:

- Sofort: `https://dein-projekt.vercel.app/api/keepalive` im Browser öffnen. `{"ok":false}` ist hier
  **richtig**: Ohne das Geheimnis wird jeder abgewiesen.
- Am nächsten Tag: in Supabase «Table Editor» → Tabelle `keepalive` öffnen. In `pinged_at` steht der
  letzte Aufruf (in Weltzeit, also eine oder zwei Stunden früher als bei uns).

## 4. Handy: App auf den Startbildschirm

**Samsung (Android) mit Chrome**

1. Die Adresse der App in **Chrome** öffnen, nicht im Browser «Samsung Internet».
2. Anmelden und das Passwort speichern lassen. Die Anmeldung bleibt bestehen.
3. Oben rechts auf die drei Punkte tippen → «Zum Startbildschirm hinzufügen» → «Installieren».
4. Chrome schliessen und die App über ihr Icon öffnen. Sie erscheint ohne Adressleiste.
5. Beim ersten «Etikett fotografieren» den Zugriff auf die Kamera erlauben, falls das Handy fragt.
6. In der App unter «Einstellungen» → «Schriftgrösse» die passende Grösse wählen. Für deinen Vater ist
   «Gross» gedacht. Die Wahl gilt nur auf diesem Handy.

**iPhone:** in **Safari** öffnen → «Teilen» → «Zum Home-Bildschirm» → «Hinzufügen». Danach in der App
nochmals anmelden.

## 5. Test-Checkliste

Auf dem Handy durchklicken, am besten mit der installierten App und zwei echten Flaschen.

**Anmelden**
- [ ] Die App öffnet sich über das Icon, ohne Adressleiste
- [ ] Ein falsches Passwort gibt eine verständliche Meldung
- [ ] Nach dem Anmelden erscheint der Keller; App ganz schliessen und öffnen: immer noch angemeldet

**Wein erfassen**
- [ ] «Wein erfassen» → «Etikett fotografieren»: Die Kamera geht auf
- [ ] Nach einigen Sekunden sind Name, Jahrgang und Herkunft ausgefüllt, und ein Glas ist vorgeschlagen
- [ ] Anzahl Flaschen bei Uetikon und Bern eintragen, «Speichern»: Der Wein steht mit Foto im Keller
- [ ] Beim Wein steht die Wein-Info (Beschreibung, Temperatur, Gerichte)
- [ ] Dieselbe Flasche nochmals fotografieren: Die App merkt, dass es den Wein schon gibt
- [ ] «Ohne Foto suchen», einen Namen eintippen: Die Angaben sind ausgefüllt
- [ ] «Ohne Foto suchen» → «Selbst ausfüllen»: Der Wein lässt sich ganz von Hand erfassen

**Keller**
- [ ] «−» nimmt eine Flasche weg, «Rückgängig» bringt sie zurück
- [ ] «Flaschen verschieben» von Uetikon nach Bern: Beide Zahlen stimmen
- [ ] Runde Knöpfe, zum Beispiel «Rot» oder «Bern»: ein Tipp filtert, der nächste löst
- [ ] Die Suche findet einen Wein nach Name und nach Rebsorte

**Merkliste**
- [ ] «Wein merken» mit Foto und Speichern
- [ ] Die Links zu Vivino, Google Shopping und Wine-Searcher zeigen passende Treffer
- [ ] «Gekauft – in den Keller»: Die Angaben sind übernommen, der Wein liegt danach im Keller

**Glas-Finder**
- [ ] Etikett fotografieren: Das passende Glas erscheint gross
- [ ] «Wein eintippen» → «Barolo»: Es kommt das Glas Pinot Noir

**Einstellungen und Betrieb**
- [ ] Die Schriftgrösse ändert sich sofort und bleibt nach dem Schliessen
- [ ] «Keller herunterladen» öffnet sich in Excel mit richtigen Umlauten
- [ ] Flugmodus an: Die App meldet «Keine Verbindung»; Flugmodus aus: Es geht weiter
- [ ] Am nächsten Tag: In Supabase steht in der Tabelle `keepalive` ein neuer Zeitpunkt

## 6. Betrieb: ändern, sichern, Kosten

**Neue Version:** Jede Änderung, die auf GitHub im Branch `main` landet, veröffentlicht Vercel nach ein
bis zwei Minuten von selbst. Auf dem Handy die App einmal ganz schliessen und wieder öffnen.

**Zurück zur vorherigen Version:** in Vercel «Deployments» → beim vorletzten erfolgreichen Eintrag die
drei Punkte → «Instant Rollback». Weiter zurück geht es in der Gratis-Stufe nicht. Die Weine in der
Datenbank bleiben, wie sie sind.

**Datenbank geändert?** Hat eine neue Version Änderungen in `supabase/schema.sql`, führe die ganze Datei
nochmals im SQL Editor aus (Schritt 1, Punkte 4 und 5). Bestehende Weine bleiben erhalten.

**Sichern:** Die Gratis-Stufe von Supabase bietet **keine Sicherungen zum Herunterladen**. Lade darum ab
und zu in der App unter «Einstellungen» → «Daten sichern» den Keller und die Merkliste herunter. Die
Etikett-Fotos sind nicht dabei, und die App kann diese Dateien nicht wieder einlesen.

**Passwort vergessen:** Die App verschickt keine E-Mails. In Supabase im «SQL Editor» ein neues setzen,
mit deiner Adresse und deinem Passwort. Lösche die Abfrage danach, damit das Passwort nicht gespeichert
bleibt:

```sql
update auth.users
set encrypted_password = extensions.crypt('NEUES-PASSWORT', extensions.gen_salt('bf'))
where email = 'adresse@example.com';
```

Lösche nie das Konto, um es neu anzulegen: **Damit wären alle Weine weg.**

**Schlüssel bekannt geworden?** Den Gemini-Schlüssel in AI Studio löschen und neu erstellen, ein neues
`CRON_SECRET` erzeugen, beides in Vercel ersetzen und neu veröffentlichen.

## 7. Wenn etwas nicht geht

| Was du siehst | Woran es meist liegt | Was hilft |
|---|---|---|
| Vercel: «Deployment failed», im Log «Die Umgebungsvariable … fehlt» | Der genannte Wert fehlt in **diesem** Vercel-Projekt | Eintragen und «Redeploy». Ist es ein zweites, überzähliges Projekt: unter «Settings» ganz unten löschen |
| «Dieses Konto ist noch nicht freigeschaltet» | Konto ohne «Auto Confirm User» angelegt | In Supabase unter «Users» das Konto bestätigen |
| «Keine Verbindung zum Server» trotz Internet | Supabase hat das Projekt pausiert | Im Supabase-Dashboard «Resume project» (bis ein Jahr danach möglich, die Weine bleiben) |
| E-Mail von Supabase: Projekt wird bald pausiert | Zu wenig Aktivität. Der tägliche Aufruf hilft, ist aber keine Garantie | Dashboard öffnen und die App kurz benutzen; `pinged_at` in der Tabelle `keepalive` prüfen |
| `pinged_at` bleibt stehen | `CRON_SECRET` fehlt, ist kürzer als 16 Zeichen, oder seither kein neues Deployment | Wert prüfen und «Redeploy» |
| Kein Etikett wird mehr gelesen | Gemini-Guthaben leer, Obergrenze erreicht oder Schlüssel ungültig | [Guthaben prüfen](https://aistudio.google.com/billing). Der genaue Grund steht in Vercel unter «Logs» bei «KI-Aufruf abgelehnt» |
| «Für heute sind die KI-Abfragen aufgebraucht» | 40 Abfragen an einem Tag | Morgen geht es wieder; bis dahin von Hand erfassen |
| Die App zeigt noch die alte Version | Sie war nur im Hintergrund | Ganz schliessen und neu öffnen |

## 8. Für die Entwicklung

Voraussetzung: Node.js 22 oder neuer.

```bash
npm install
cp .env.example .env.local      # Werte eintragen, siehe Kommentare in der Datei
npm run dev                     # http://localhost:3000
```

Prüfen, bevor etwas auf `main` kommt (Typen, Lint, Tests und Build):

```bash
npm run check
```

- Spezifikation: [`docs/SPEC.md`](docs/SPEC.md)
- Arbeitsregeln, Aufbau und Entscheidungen: [`CLAUDE.md`](CLAUDE.md)
- Testumgebung ohne Supabase-Projekt, mit Beispielweinen: [`tools/local-supabase/README.md`](tools/local-supabase/README.md)
- Abläufe im Handy-Browser prüfen: [`tools/browser-checks/README.md`](tools/browser-checks/README.md)
