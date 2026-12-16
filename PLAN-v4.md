# PLAN v4 – Circuit Rush wird ein fertiges Produkt

Ziel: Nach jeder Etappe ist das Spiel online besser (Prüfung durch Claude → Commit → Push → GitHub Pages).
Umsetzung: Codex. Recherche-Grundlagen liegen in `research/v4-*.md` und gelten als Teil dieses Plans.

## Regeln für alle Etappen
- Lesbarer Code (sprechende Namen, normale Einrückung), TypeScript strict, keine neuen Warnungen.
- `npm run build` und `npm test` grün; neue Funktionen bekommen Tests.
- Nur erlaubte Dateitypen in `dist/` (.html .css .js .wasm .json .txt .md .jpg .png .webp .svg …). Neue Modelle/HDRIs mit den Skripten in `circuit-rush/scripts/` umwandeln, Originale in `assets-src/`.
- Alle Asset-Pfade relativ, das Spiel liegt unter `/circuit-rush/play/`.
- Keine E-Mail-Adressen oder lokalen Pfade in Dateien.
- Texte von anderen Spielern (Namen, Map-Titel) nur mit `textContent` ausgeben, nie mit `innerHTML`.

## Etappe A – Landing Page (läuft)
Quelle: `research/v4-landing-editor.md`. Landing unter `/`, Spiel unter `/play/`, Deep-Links `?track=`.

## Etappe B – Physik, Wetter, Bots
Quelle: `research/v4-physik-wetter-ki.md`, **Weg A** (Rapier behalten, kein eigenes Reifenmodell).
1. `maxSuspensionForce` je Rad setzen (≈15 000 N) und prüfen, ob es heute überschritten wird.
2. Radlast aus `wheelSuspensionForce`, lastabhängiger Grip `(Fz/Fz0)^-0.12`, Reibungskreis für Gas und Bremse (kombinierter Schlupf), Abtrieb auf beide Achsen, Windschatten.
3. `Weather.ts` mit Seed: trocken, Regen, starker Regen, Schnee, Nebel, Nacht. Griptabelle aus der Recherche, Reifenmischungen mit Faktoren je Wetter, Nässe-Karte mit abtrocknender Ideallinie, Pfützen nur außerhalb von Bremszonen, Aquaplaning.
4. Grafik: nasser Asphalt (dunkler, glatter, Spiegelung), instanzierter Regen und Schnee im Shader, Gischt hinter den Autos, Nebel über `scene.fog`. Alles nach Grafikstufe abschaltbar.
5. Wetter wählbar im Menü (inkl. „Zufall“), angezeigt im HUD.
6. Bots: Zustandsautomat (Normal, Überholen, Verteidigen, Folgen, Erholen) mit Hysterese, Nachbarliste, Seite-an-Seite-Regeln, gelernte Bremspunkte je Kurve, Anpassung an Nässe, Schwierigkeit über Können-Werte statt Gummiband (Gummiband nur noch als Option).
7. Tests: Bots fahren auf allen Strecken in jedem Wetter ohne Zurücksetzen ins Ziel; Rundenzeiten nass langsamer als trocken; Fahrphysik-Regressionstests bleiben grün oder werden begründet angepasst.

## Etappe C – Landschaft und Platzierung
Quelle: `research/v4-landschaft.md`.
1. Gemeinsame `place()`-Funktion mit Abstandsraster: Mindest- und Höchstabstände je Objekttyp (Tabelle aus der Recherche), Sperrzonen für Boxengasse, Start, Kurven-Sichtlinien, Wasser. **Alle** Objekte laufen darüber, auch Häuser, Leuchtturm, Farm.
2. Biom je Strecke (HDRI, Bodenschichten nach Höhe und Neigung, Vegetation, Objekte, Horizont-Silhouetten) laut Konzept.
3. CC0-Assets aus der Liste der Recherche herunterladen, umwandeln, pro Strecke nur laden, was gebraucht wird. `CREDITS.md` ergänzen.
4. Prozedural: Tribünen an Bremszonen, Werbebanden, Streckenposten, Fangzäune.
5. Test: Kein Objekt steht näher als erlaubt an der Strecke, auf allen Strecken.

## Etappe D – Multiplayer und Lobbys (Supabase)
Quelle: `research/v4-multiplayer-supabase.md`.
- Projekt `jootvfcbikpocrvyciec` (wird mit gipfeliiq geteilt). **Alles in eigenem Schema `circuit_rush`**, nichts in `public` oder anderen Schemas ändern, keine projektweiten Einstellungen ohne Rückfrage.
- Anonyme Anmeldung mit Anzeigenamen, Lobbys mit 6-stelligem Code, Bereit-Status, Start mit Serverzeit, Host simuliert Bots und entscheidet über Runden und Platzierung, eigenes Auto vom Client, fremde Autos interpoliert.
- Private Realtime-Kanäle mit RLS, Schreiben nur über `security definer`-RPCs, maximal 4 Menschen pro Lobby, 10 Hz, Rest Bots (Gratis-Plan-Kontingent).
- SQL als Migrationsdatei im Repo; Claude spielt sie im Dashboard ein.
- Fehlt die Verbindung, bleibt das Einzelspieler-Spiel voll nutzbar.

## Etappe E – Map-Editor und Admin-Freigabe
Quelle: `research/v4-landing-editor.md` (Editor, Validierung, Moderation).
- Spline-Editor im Browser, gemeinsame `validateTrack()` (die 7 Strecken als Regressionstest), Testfahrt vor dem Einreichen.
- Einreichen in Tabelle `circuit_rush.maps` (Status `pending` → `published`/`rejected`), Admin-Seite nur für Konten in `circuit_rush.admins`.
- Veröffentlichte Maps erscheinen in der Streckenauswahl. KI-Prompt kommt später (Edge Function, Schlüssel als Secret).

## Rechtliches
Datenschutz-Seite (GitHub Pages, Supabase Irland, lokale Speicherung, Lösch-Möglichkeit für Konten), Regeln für Nutzerinhalte. Kein Impressum nötig, solange privat und ohne Werbung (keine Rechtsberatung).
