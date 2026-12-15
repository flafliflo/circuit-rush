# Plan v3: Circuit Rush – Streckenauswahl, Kiesbetten, Crash-Schaden, Reifen & Boxenstopp, Design-Editor

Grundlage: bestehender Code in `circuit-rush/` (PLAN.md, PLAN-v2.md) und die Recherchen:
- `research/pisten.md` + `research/pisten/tracks.mjs` (6 geprüfte Strecken)
- `research/schaden-reifen-kies.md`
- `research/lackier-editor.md`

Umsetzung in **4 Etappen**. Nach jeder Etappe: `npm run build` fehlerfrei, `npm test` grün, Bots fahren auf jeder Strecke sauber. Code-Stil wie v2: lesbar, sprechende Namen, Tuning-Werte als benannte Konstanten, keine Allokationen im Game-Loop.

---

## Etappe 1: Mehrere Strecken + echte Kiesbetten + Untergründe

### 1.1 Streckendaten statt fest eingebauter Strecke
- Neuer Ordner `src/tracks/` mit einer Datei pro Strecke + `index.ts`. Typ `TrackDefinition`:
  `{ id, name, country/flavour text, points: [x,y,z][], width, widthOverrides?: {from,to,width}[], startT, theme, gravel: {from,to,side:'left'|'right'|'both', depth}[], asphaltRunoff: {...}[], walls?: {from,to,side}[], bankedCorners: {from,to,degrees}[], pitLane: {entryT, exitT, side, boxT} }`.
- Bestehender Alpenring wird ebenfalls zu einer Definition (Kiesbetten dort aus der bisherigen Kurven-Automatik einmal fest übernommen). Insgesamt **7 Strecken**: Alpenring + speed, street, mountain, country, desert, coast (Punkte aus `research/pisten/tracks.mjs`, Details aus `research/pisten.md`).
- `Track` nimmt eine Definition entgegen (Breite pro Stelle, Überhöhung aus Daten statt automatisch, Start/Ziel bei `startT`). Startaufstellung, Checkpoints, Minimap, Ideallinie, Bots rechnen mit der jeweiligen Strecke.
- Alle bisher fest codierten Positionen (Tribüne, Boxengebäude, Werbebanden, Baumbereiche, Torbogen) werden relativ zur Strecke gesetzt (z. B. entlang Start/Ziel-Gerade, Seite aus Daten).

### 1.2 Themen / Umgebung pro Strecke
- `theme`: Himmel (HDRI-Tag vs. Nacht-Sky/Sonnenuntergang über Sky-Shader-Parameter), Sonnenstand/-farbe, Nebel, Belichtung, Bodenfarbe, Vegetation (Kiefern / Laubbäume als eingefärbte Kiefern / Palmen prozedural / keine), Deko.
- Nacht-Strecken (street, desert): dunkler Himmel, Sterne (Punkte), Flutlichtmasten bzw. Straßenlaternen als emissive Meshes + wenige echte Lichter nahe der Kamera, Scheinwerfer der Autos an (SpotLight nur beim Spieler, sonst emissive).
- street: Stadtblöcke (instanzierte Quader mit Fensterreihen-Textur), Mauern statt Leitplanken, Wasserfläche.
- coast: Meer-Ebene mit leicht spiegelndem Material, Leuchtturm, Villen (weiße Quader). mountain: Felswände (verzerrte Kegel/Icosaeder), Schneegipfel. desert: Dünen im Terrain, Sand-Bodenfarbe.
- Terrain (Landscape) folgt der Strecke: an der Strecke flach auf Streckenhöhe, Höhenstrecken (mountain/coast) mit passenden Hängen.

### 1.3 Streckenauswahl im Menü
- Hauptmenü: „Strecke“ mit Karten (Name, Thema, Länge, Minimap-Vorschau aus den Streckenpunkten, Bestzeit). Bestzeit pro Strecke in localStorage (Schlüssel pro id).

### 1.4 Echte Untergründe & Kiesbetten
- Untergrund pro Rad: Asphalt / Randstein flach / „Sausage“-Randstein / Gras / Kies / Asphalt-Auslauf. Bestimmung über Spline-Abstand + Streckendaten (Kiesbett-Bereiche), nicht mehr über Kurven-Automatik.
- Werte aus `research/schaden-reifen-kies.md` Abschnitt 8 (Tabelle frictionSlip ×, Seitensteifigkeit ×, μ_Roll).
- Kies: Widerstandskraft pro Rad F = 0,40·m·g/4·min(1, v/3) + 0,004·v² entgegen der Fahrtrichtung (Ziel ungebremst ~0,3–0,5 g, gebremst bis ~0,9 g); Einsinken (Ruhelänge −5 cm über 0,5 s, mehr Dämpfung), Motorkraft × 0,6. Steinspray-Partikel + beige Staubwolke + Kies-Knirschen (prozedurales Rauschen) + vereinzelte Steinschläge.
- Randsteine: rot/weiß sichtbar, Rütteln (±1,5 cm, 20 Hz) + Ton; Sausage-Randsteine an Schikanen als echte kleine Collider-Buckel (~8 cm).
- Kiesbett-Geometrie sichtbar mit Kies-Textur, Tiefe laut Daten (30–120 m), Barriere (Reifenstapel-Wand / Leitplanke) dahinter.
- Bots: meiden Kiesbetten; landen sie drin, fahren sie langsam heraus (bestehende Stuck-Logik beibehalten).

### 1.5 Tests Etappe 1
- Für jede der 7 Strecken: Strecke baut ohne Fehler, Startaufstellung liegt auf Asphalt, Checkpoints funktionieren.
- Bot-Simulation: auf jeder Strecke fahren alle Bots **1 Runde** ohne Reset (Alpenring weiterhin 3 Runden mit Zeitlimit wie bisher).
- Kies-Test: Auto fährt mit 100 km/h ohne Bremse ins Kies → Verzögerung im Bereich 2,5–5 m/s², kommt zum Stehen; mit Vollbremsung stärker.

---

## Etappe 2: Crash-Physik & Schaden

Werte aus `research/schaden-reifen-kies.md` Abschnitte 1–5.
- **Aufprall:** Contact-Force-Events am Chassis (Schwelle ≈ Masse·3 g), Stärke über Δv; Zonen vorn/hinten/links/rechts (0–100), 0,25 s Sperre pro Zone. Auch Auto-gegen-Auto.
- **Dellen:** Karosserie-Geometrie pro Auto klonen (nicht-indiziert ggf. einmal unterteilen), Verformung mit kubischem Abfall, max. 12 cm, Normalen nur pro Treffer neu.
- **Anbauteile, die abfallen können:** Das glTF hat KEINE getrennten Teile (Karosserie = ein Mesh). Deshalb als eigene einfache Meshes passend zum Modell ergänzen: Frontstoßstange/Frontsplitter, Heckstoßstange/Diffusor, Heckspoiler, 2 Außenspiegel, Motorhaube (dünne Platte bündig auf der Haube). Teile mit HP/Schwelle (Spiegel 25, Stoßstange 50, Spoiler 60, Haube 70); ab 50 % hängen sie schief; beim Abfallen eigener Rapier-Body mit Quader-Collider, erbt Tempo, nach 8–10 s ausblenden, max. 20 Trümmer. Räder können ab sehr hohem Seitenschaden (> 90) abfallen (Achse schleift).
- **Effekte:** Funken bei Treffer und Schleifen an Wand, Motorrauch je nach Motor-HP (hell → dunkel → kleine Flammen), Glas-/Teile-Splitter, Crash-Sound (gefiltertes Rauschen + tiefer Schlag), Kamera-Ruck.
- **Spürbarer Schaden** (Einstellung „Voll“): Motorleistung × (1 − 0,5·Front), Spur verzogen → Auto zieht (max 0,06 rad), weniger Grip auf beschädigter Seite, Spoiler weg → weniger Abtrieb hinten, Reifenschaden (Platten) per Zufall bei harten Treffern.
- **Einstellung „Schaden“:** Aus / Nur optisch / Voll (Standard: Voll, wie vom Nutzer gewünscht).
- **HUD:** kleines Auto-Symbol mit Zonen eingefärbt (grün/gelb/rot), Reifen-Symbole für Platten.
- Bots bekommen auch Schaden (Bot mit starkem Schaden fährt langsamer / geht in die Box, siehe Etappe 3).
- **Tests:** Schadensformel/Zonen-Zuordnung (reine Mathe), Aufprall in Wand mit 50 km/h ergibt Schaden in richtiger Zone, Teil fällt ab Schwelle ab, „Aus“ speichert keinen Schaden; Bot-Simulation weiterhin ohne Reset (Bots kollidieren normal nicht hart).

---

## Etappe 3: Reifen & Boxenstopp

Werte aus `research/schaden-reifen-kies.md` Abschnitte 6–7.
- **Mischungen:** Weich / Mittel / Hart (+ Regen vorbereitet, ohne Wetter nicht wählbar). Grip, Verschleiß, Temperaturfenster wie Tabelle; Temperaturmodell pro Reifen, Kaltstart 40 °C; Verschleiß-„Klippe“ unter 30 %.
- **Alles über eine Funktion `applyGrip(wheel)`:** Untergrund × Reifen (Mischung·Temperatur·Verschleiß) × Schaden.
- **Vor dem Rennen:** Startreifen wählen (Menü vor Rennstart / in der Box).
- **Boxengasse** pro Strecke (aus `pitLane` der Streckendaten): sichtbare Fahrspur parallel zur Start/Ziel-Geraden mit Ein- und Ausfahrt, Tempolimit 80 km/h automatisch (Begrenzer, HUD-Anzeige), Halteplatz. Beim Halten Menü: Reifenmischung wählen, Reparatur (Aero / Komplett). Standzeit: Reifen 2,5 s + Aero 3 s + Komplett 0,1 s pro Schadenspunkt (max. 15 s), Fortschrittsbalken, danach Rausfahren. Reparatur setzt Dellen zurück und baut Teile wieder an.
- **Bots:** wechseln Reifen, wenn Verschleiß < 35 % oder Schaden hoch (Ideallinie hat Boxengassen-Variante); unterschiedliche Strategien (Startmischung variiert).
- **Rennlänge:** Rundenzahl-Einstellung bis 20; Verschleiß-Einstellung Aus / Normal / Schnell (×3), damit Boxenstopps auch in kurzen Rennen Sinn ergeben.
- **HUD:** 4 Reifen mit Farbe nach Temperatur und Balken nach Verschleiß, Mischungs-Buchstabe (W/M/H).
- **Tests:** Verschleiß-/Temperatur-/Grip-Formeln, Boxenstopp-Zeitberechnung, Bot fährt bei Verschleiß < 35 % in die Box und wieder raus ohne Reset.

---

## Etappe 4: Garage & Design-Editor

Nach `research/lackier-editor.md`. Basis-Modell für den Editor: `sports_car_white.glb` (Lack/Scheiben/Zierteile schon als eigene Materialien); das andere Modell bleibt als zweite Karosserie wählbar, falls sein Atlas sich in Gruppen zerlegen lässt (sonst nur Farbe).
- **Garage-Bildschirm** (Hauptmenü → „Garage“): Auto auf Drehteller, Studio-Licht (RoomEnvironment), Orbit-Kamera, Vorschau-Umgebung.
- **Lack:** Grundfarbe, zweite Farbe (Zweifarbig: Dach/oberer Bereich), Lackart Glanz/Metallic/Matt/Satin/Perleffekt/Chrom (Werte aus Tabelle), Felgenfarbe + Felgen-Metallic, Zierteile-Farbe, Scheibentönung.
- **Aufkleber/Ebenen:** eigene zweite UV-Ebene (`uv1`) per Box-Projektion, Lackier-Canvas 2048² im Editor; Ebenen Rechteck/Streifen/Kreis/Text/Startnummer (+ eigenes Bild, auf ≤ 256 px verkleinert); verschieben/drehen/skalieren per Ziehen direkt auf dem Auto, Spiegeln links/rechts, Ebenen-Liste (Reihenfolge, löschen, duplizieren), Rückgängig/Wiederholen.
- **Vorlagen:** Rennstreifen, Seitennummer, Zweifarbig, 3–4 fertige Designs.
- **Bodykit:** Heckspoiler an/aus/Größe (gleiches Teil wie in Etappe 2), Tieferlegung nur optisch, Verbreiterung leicht.
- **Speichern:** mehrere Designs in localStorage als JSON (mit Version) + Vorschaubild; eines als „aktiv“ → wird im Rennen aufs Spielerauto gelegt (1024²). Bots bekommen zufällige Designs aus den Vorlagen mit Seed (512²).
- Schaden aus Etappe 2 wirkt auch auf lackierte Autos (Dellen verformen das Mesh mit dem Design).
- **Tests:** Design-JSON speichern/laden/Migration, Box-Projektions-UVs liegen in den richtigen Regionen, Bot-Design-Zufall ist mit Seed reproduzierbar.

---

## Abnahme gesamt
- Build fehlerfrei, alle Tests grün, keine Konsolenfehler.
- 7 Strecken wählbar, jede mit eigener Atmosphäre, Bots fahren überall sauber.
- Kiesbetten bremsen spürbar und realistisch, mit Staub/Steinen/Ton.
- Crash: sichtbare Dellen, abfallende Teile, Funken/Rauch, spürbare Fahrauswirkung.
- Reifenmischungen mit Verschleiß/Temperatur, funktionierender Boxenstopp für Spieler und Bots.
- Garage mit Lack, Aufklebern, Startnummer, Bodykit; Design erscheint im Rennen.
- README (Deutsch) aktualisiert.
