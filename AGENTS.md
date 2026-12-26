# Holz&Stein – geteilte Listen

Anleitung für alle, die an diesem Projekt arbeiten (Claude Code, Codex, Menschen).
`CLAUDE.md` bindet diese Datei nur ein – **Änderungen bitte hier**.

## Worum es geht

Eine private Listen-App für Tobi und seine Freundin: Einkaufen, Todos, Filme, Date-Ideen,
Reiseplanung. Beide öffnen denselben Link (`?room=…`) und sehen Änderungen sofort. Kein Konto,
keine Kosten. Genutzt wird sie fast nur **auf dem Handy als Home-Bildschirm-App – iPhone und
Samsung**. Desktop muss funktionieren, hat aber keine Priorität.

- **Live:** https://leafy-piroshki-8d1875.netlify.app
- **Repo:** `tobi020/Shared-Lists`, Branch `main`

## Was dem Nutzer wichtig ist

Alles davon wurde ausdrücklich gewünscht – nicht „aufräumen":

- Bedienung und Texte auf Deutsch, Optik wie aktuelles iOS, Marke rot auf fast schwarz.
- Glocke, Sonne/Mond, Teilen und Plus sind **einzelne sichtbare Knöpfe** im Kopf, kein Zahnrad-Menü.
- **Keine Nutzungs- oder Steuerungshinweise** in der Oberfläche (keine Tipps, keine „z. B.…"-Platzhalter).
- **Kein Punkt** in Logo oder Kopfzeile. Der Sync meldet sich nur als Wort, wenn etwas nicht stimmt.
- Logo: „&" aus einem Strich, dessen rechter Arm ein Haken ist – im Schriftzug und als App-Icon.
- Dunkel ist Standard; Hell nur, wenn man es selbst umschaltet.
- Titelbilder sind **gezeichnete Motive**, keine Farbflächen. Eigene Fotos bleiben zusätzlich möglich.
- Große Icon-Auswahl mit Kategorien und Suche, alle im selben Linienstil.
- Abgehaktes rutscht animiert nach unten; Töne beim Abhaken und Hinzufügen.
- Fotos öffnen im Vollbild wie eine Instagram-Story (Listen-Icon + Name oben, Wischen schließt).
- Listen lassen sich in Projekte ziehen; ein Projekt löschen löscht nie seine Listen.
- Termine, Geburtstage, Jahrestage frei anlegen, umbenennen, löschen; Projekte haben einen Zeitraum mit
  Countdown auf dem Titelbild. Erinnert wird per Push nur an runden Tagen (100, 50, 30, 10), übermorgen, morgen, heute.
- Zettel (Text, Zeichnung oder Bild) liegen beim anderen oben in der App und sind **genau einmal** ansehbar.
  Dafür gibt es **absichtlich keine Push-Mitteilung**.
- Die Adresse darf sich **nie** ändern, sonst müssten beide die App neu zum Home-Bildschirm hinzufügen.

## Starten und testen

```
python serve.py        # http://localhost:3001, ohne Cache
node --test            # Sync-Logik, Termine, Erinnerungen, Icons, Titelbilder, Push, Offline-Dateiliste
```

Kein Build, kein Framework, keine Pakete lokal. `localhost` schreibt in die **echte** Datenbank –
zum Testen immer einen neuen Raum nehmen (`?room=` + neue UUID), nie den echten der beiden.

Oberfläche immer **wirklich ansehen** (Screenshot in 393×852 und 360×780, hell und dunkel, auch
Desktop) und Gesten mit echten Touch-Events prüfen. Nur DOM-Abfragen reichen nicht: Im Juli 2026
gingen so eine kaputte Desktop-Ansicht und ein nicht funktionierendes Maus-Ziehen als „getestet" live.
Echtes iOS lässt sich hier nicht testen – Notch, Tastatur und Haptik beim Nutzer erfragen.

Achtung bei automatisierten Tests: Ein ferngesteuerter Edge/Chrome (headless) behandelt auf *jeder*
Handyseite Berührungen etwa 17 s nach dem Start als nicht mehr aufhaltbar – Zieh-Gesten brechen dann
ab. Das ist der Testbrowser, nicht die App: Zieh-Tests jeweils in einem frischen Browser starten.

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Gerüst: Kopf, Seite, alle `<dialog>`-Sheets |
| `style.css` | Alle Styles. Farben/Maße als Variablen oben, Handy zuerst, Desktop ab 701 px |
| `app.js` | Klasse `ListApp`: State, Sync, Darstellung, Sheets, Push, Fotos |
| `dates-ui.js` / `notes-ui.js` | Termine / Zettel in der Oberfläche, werden an `ListApp` gehängt |
| `dates.js` | Datumslogik und Erinnerungstexte – benutzt von App **und** Server (getestet) |
| `util.js` | Gemeinsame Helfer (`$`, `haptic`, `reconcile`, `esc` …) |
| `merge.js` | Drei-Wege-Abgleich zweier Geräte (reine Funktionen, getestet) |
| `gestures.js` | Wischen, Gedrückthalten, Ziehen – für Finger und Maus |
| `icons.js` / `covers.js` | Icons mit Suchbegriffen / gezeichnete Titelbilder |
| `sw.js` | Offline-Start, automatische Updates, Push-Anzeige |
| `netlify/functions/send-push.js` | Verschickt Push-Mitteilungen |
| `netlify/functions/reminders.mjs` | Läuft stündlich, verschickt fällige Erinnerungen (9–22 Uhr deutscher Zeit) |
| `netlify/functions/register-room.mjs` | Meldet einen Raum für Erinnerungen an; `GET` zeigt den letzten Lauf |
| `netlify/lib/` | Gemeinsamer Code der Funktionen, ohne Netlify testbar |
| `firestore.rules` | Datenbankregeln – **nur Kopie**, gelten erst nach Einfügen in der Firebase Console |

**Neue Datei?** In `SHELL` in `sw.js` eintragen, sonst fehlt sie offline (ein Test prüft das).

## Daten und Sync

Firestore-Projekt `claude-shared-lists`. Ein Dokument pro Raum, Fotos einzeln:

```
rooms/{roomId}   listTypes: string[]            Reihenfolge der Listen
                 listNames, listIcons: { [listenId]: string }
                 lists: { [listenId]: Item[] }
                 projects: { id, name, image, coverPreset, listTypes[] }[]
                 dates: { id, kind: event|birthday|anniversary|project, title, date, end, time,
                          icon, note, projectId, noYear, mute }[]      Daten als 'JJJJ-MM-TT'
                 notes: { id, from, name, paper, createdAt }[]         nur der Hinweis, nicht der Inhalt
                 pushSubs: { [geräteId]: { sub, ts, name } }
images/{id}      { data: "data:image/jpeg…", roomId, createdAt }
                 bei Zetteln: data = JSON { kind: text|draw|photo, text | src }, nach dem Ansehen ''

Item = { id, text, completed, createdAt, priority: low|medium|high, listType, tags[], notes, image }
```

Diese Form **nicht brechen**: Auf den Handys kann noch eine ältere Version laufen.

Ablauf: Änderung am `this.state` → `_commit()` → sofort `localStorage` und Anzeige → `_flush()`
schreibt in einer Transaktion. Regeln, die nicht verletzt werden dürfen:

1. **Nie das Dokument blind überschreiben.** Bis Dezember 2026 war das so; wer offline etwas
   änderte, löschte damit die Einträge des anderen. Immer über `mergeState(base, local, remote)`.
2. `_base` ist der letzte gemeinsame Stand und liegt mit im `localStorage`
   (`claude-list-app-v1:<raum>`), damit auch offline Geändertes nach einem Neustart ankommt.
3. Geschrieben wird erst nach dem ersten Server-Stand (`_serverSeen`).
4. `render()` darf vorhandene Elemente nicht neu bauen (`reconcile`), sonst schließt sich beim
   Tippen die Tastatur, sobald das andere Handy etwas ändert.
5. „Rückgängig" läuft über `_undoable()` und nimmt nur die eigene Änderung zurück.

**Erinnerungen:** Der Server darf die Räume nicht auflisten (Datenbankregeln). Deshalb meldet die App einen
Raum mit Terminen einmal im Monat bei `register-room` an; `reminders` arbeitet nur diese Liste ab und merkt
sich in Netlify Blobs, was heute schon verschickt wurde. Auf `localhost` wird nichts angemeldet. Kontrolle:
`/.netlify/functions/register-room` im Browser öffnen → Zeitpunkt und Anzahl des letzten Laufs.

## Flüssige Animationen

Die Bildrate war ausdrücklich Kritik. Deshalb:

- Animiert werden nur `transform` und `opacity` (Aufklappen zusätzlich `clip-path`). Nie Höhe, Rasterzeilen,
  Verläufe oder Teile innerhalb eines SVG.
- Kein `backdrop-filter` – auf Samsung beim Scrollen die teuerste Operation.
- `_updateCard()` überspringt unveränderte Karten. Die drei Ansichten (Start, Projekt, Suche) bleiben im
  DOM und werden nur umgeblendet.
- Speichern in `localStorage` ist um 0,5 s verzögert und passiert spätestens beim Verlassen der App.
- iPhones zeichnen Webseiten mit höchstens 60 Bildern/s, im Stromsparmodus mit 30.

Alles, was aus der Datenbank kommt, mit `textContent` oder `esc()` ausgeben.

## Handy-Eigenheiten

- **Haptik:** Samsung über `navigator.vibrate`. iPhone hat das nicht; dort tickt nur ein *echter*
  Schalter beim Antippen – deshalb liegt über jedem Kreis ein unsichtbares `<input type="checkbox" switch>`.
- **Tastatur:** Android verkleinert die Seite (`interactive-widget`), iOS nicht → `--vvh`/`--vvt`.
  Eingaben brauchen mindestens 16 px Schrift, sonst zoomt iOS hinein.
- **Zurück-Geste/-Taste:** Projekte haben einen eigenen Verlaufseintrag (`history.pushState`).
- **Push auf dem iPhone** nur in der Home-Bildschirm-App; die Erlaubnis muss direkt im Tipp-Ereignis
  angefragt werden, also vor jedem anderen `await`.
- Der Raum steht in URL, Cookie und `localStorage`. Den Cookie teilen sich Safari und Home-Bildschirm-App.

## Veröffentlichen

`git push` auf `main` genügt: Netlify veröffentlicht unter derselben Adresse, die Daten bleiben
unberührt. Die Apps auf den Handys vergleichen beim Öffnen ihre Dateien mit dem Server und laden sich
selbst neu (`sw.js` → `_onUpdate()`). Keine Versionsnummer, kein Neu-Hinzufügen.

- Änderungen **bündeln**: Im Gratis-Tarif von Netlify kostet jede Veröffentlichung Guthaben.
- **Keine `Co-Authored-By`-Zeile** in Commits – Netlify brach den Build deswegen ab.
- Push von der Kommandozeile braucht den Git Credential Manager (ist im Repo eingerichtet).
- VAPID-Schlüssel (`VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT`) liegen als Umgebungsvariablen bei
  Netlify. `netlify-env.env` ist die lokale Kopie und darf nie ins Repo.

## Ideen für später

Kasse (Ausgaben teilen), gemeinsam entscheiden (beide wischen, Treffer), Essensplan, Album. Außerdem:
Aktivitäts-Verlauf („wer hat was geändert"), Link-Vorschau mit Titel und Bild, verwaiste Fotos aufräumen.
