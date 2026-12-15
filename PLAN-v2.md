# Upgrade-Plan v2: Circuit Rush – realistischere Grafik, bessere Steuerung, Fehlerkorrekturen

Grundlage: das bestehende Spiel in `circuit-rush/` (siehe PLAN.md) und die Recherchen in `research/grafik.md`, `research/steuerung.md`, `research/assets.md`.

## Allgemeine Vorgaben
- **Lesbarer Code** in allem, was neu oder geändert wird: 2 Leerzeichen Einrückung, sprechende Namen (kein `a`, `b`, `L`), kurze Kommentare bei Physik-Formeln, Tuning-Werte als benannte Konstanten in `VehicleConfig.ts` bzw. einer neuen `src/render/GraphicsConfig.ts`.
- Weiter 60 FPS bei Grafik „Mittel“ auf einem normalen Laptop. Teure Effekte hängen an der Grafikstufe.
- Assets liegen in `circuit-rush/public/assets/` (siehe Abschnitt D). Fehlt eine Datei, fällt das Spiel auf die bisherige prozedurale Variante zurück und läuft weiter.
- Neue npm-Pakete: `postprocessing`, `n8ao` (werden vorab installiert).

## A. Fehlerkorrekturen (aus der Prüfung)
1. **Auto rollt endlos:** Rapier wendet Rollreibung nur an, wenn Gas oder Bremse ≠ 0. → Motorbremse: ohne Gas immer eine Hinterrad-Bremse von 5–10 % der Maximalbremse, dazu Luft- und Rollwiderstand F = −Cdrag·v|v| − Crr·v (Ausrollen ca. 2–3 m/s²). Unter 3 km/h ohne Eingabe: Haltebremse, Auto bleibt stehen.
2. **Rückwärtsgang:** Bremse bremst bis v ≤ 0,5 m/s; erst wenn das Auto steht und die Bremse weiter gehalten wird (0,4 s), wird rückwärts eingelegt. Rückwärtskraft 30 % der Vorwärtskraft. Aussteigen erlaubt unter 5 km/h.
3. **Gezieltes Überholen der Bots:** Auto vor dem Bot innerhalb 25 m, Geschwindigkeitsprofil ≥ 85 % der Höchstgeschwindigkeit (Gerade) und Bot schneller → freie Seite wählen, Linien-Offset 3,5–4,5 m, halten bis vorbei, dann zurückblenden.
4. **Schwerpunkt:** effektiven Schwerpunkt ca. 0,35 m unter Chassis-Mitte (`setAdditionalMassProperties` o. Ä.); künstliches Anti-Roll-Drehmoment reduzieren, wird durch echte Stabilisatoren (B3) ersetzt.
5. **Kamera zu Fuß:** Kamera-Ray trifft auch Fahrzeuge (nicht die eigene Figur), damit die Kamera nicht durch Autos schaut.

## B. Steuerung & Fahrgefühl (research/steuerung.md)
1. **Grip-Basis:** frictionSlip vorn 2,0, hinten 1,85 (statt 2,5). sideFrictionStiffness Basis 0,9.
2. **Schräglaufkurve (Pacejka-light)** pro Achse jedes Tick: α = atan2(v_quer, |v_längs|) am Rad; sideStiff = Basis · clamp(1 − max(0, |α| − 7°)/15° · 0,35, 0,65, 1). Kein abruptes Ausbrechen.
3. **Stabilisatoren** pro Achse: F = (FederwegL − FederwegR)·K, K ≈ 10000 N vorn / 8000 N hinten, als Kraft an den Radaufstandspunkten. Abtrieb nur mit Bodenkontakt, steigt bis 200 km/h.
4. **Lenkung über Ziel-Gierrate** (für Tastatur):
   - Tastatur-Rampe: einlenken 3,5/s, zurück 6/s, Richtungswechsel 8/s; Gamepad direkt (mit leichter Glättung).
   - r_ziel = input · min(v·tan(δmax(v))/Radstand, μ·g/v · 0,9); δ = atan(r_ziel·Radstand/v) + 0,08·(r_ziel − r_ist). Unter 5 m/s klassischer Lenkwinkel.
   - δmax: 35° bei 0 km/h → 7° bei 150 km/h.
   - Gegenlenk-Hilfe: δ_hilfe = −k·β (β = Schwimmwinkel), k = 0,9 Tastatur / 0,6 Gamepad, ab 5 m/s, wird zum Spieler-Input addiert.
   - Stabilitätskontrolle: Giermoment −3·I·(r_ist − r_ziel), wenn das Auto stärker dreht als gewollt; beim Driften auf 30 %.
   - Einstellung „Lenkhilfe“: Aus / Normal / Stark (skaliert Gegenlenk-Hilfe + Stabilität).
5. **Längsdynamik:** Gas-Rampe 4/s auf Tastatur; Traktionskontrolle (Motorkraft · (1 − clamp((Schlupf − 0,1)/0,2, 0, 0,7))); ABS-Näherung (Bremse kurz auf 60 % bei Schlupf > 0,15); Schaltvorgang: 0,12 s Moment auf 30 %, hoch bei 90 % Drehzahl, runter bei 40 %.
6. **Handbremse/Drift:** hinten Seitensteifigkeit × 0,35, frictionSlip × 0,6, Hinterradbremse 30 %; Lenkung × 0,4 nicht nötig wenn Gierraten-Lenkung aktiv. Nach Loslassen Grip über 1,2 s per smootherstep zurück. Drift halten (|β| 10–35° + Gas): hinten 0,6, Gegenlenk-Hilfe aktiv; über 40° Stabilität wieder einblenden.
7. **Kamera:** kritisch gedämpfte Feder (ω 7 längs, ω 4 seitlich), 5,5 m hinter / 2 m über; Blickrichtung 60 % Fahrtrichtung / 40 % Fahrzeugnase; Vorausblick 0,3 s · v + 0,5 m · Lenkung; FOV 60 → 75° geglättet.
8. **Bots** nutzen dieselbe Physik; ihre Ideallinien-Geschwindigkeit (μ in RacingLine) an den neuen Grip anpassen, damit sie weiter sauber fahren.

## C. Grafik (research/grafik.md)
1. **Bildbasiertes Licht:** HDRI-Himmel (`HDRLoader`, EquirectangularReflectionMapping) als `scene.background` und `scene.environment`; ohne Datei: Sky-Shader per `PMREMGenerator.fromScene` einmalig als Environment. Sonne (DirectionalLight) passend zur HDRI-Sonne ausrichten.
2. **Post-Processing** (pmndrs `postprocessing`): Renderer `antialias:false, stencil:false, depth:false, powerPreference:'high-performance'`, Composer mit HalfFloat. RenderPass → N8AO (nur Grafik „Hoch“, halfRes, Performance-Modus) → ein EffectPass mit SMAA, Bloom (mipmapBlur, Schwelle 1,0, Stärke 0,6), Vignette, leichter Farbkorrektur, ToneMapping ACES am Ende (Renderer-ToneMapping auf NoToneMapping). Chromatische Aberration leicht mit Tempo. Grafik „Niedrig“: kein Composer, nur Renderer mit MSAA.
3. **Autos:** glTF-Sportwagen (Abschnitt D) mit GLTFLoader, ein Modell geklont pro Auto. Karosserie-Material durch `MeshPhysicalMaterial` ersetzen (clearcoat 1, clearcoatRoughness 0,03, metalness 0,6–0,9, roughness 0,35) in der jeweiligen Teamfarbe; Glas, Chrom, Gummi wie in der Recherche. Vorderräder lenken + drehen, Hinterräder drehen. Scheinwerfer und Bremslichter emissive (Bremslicht hell beim Bremsen → Bloom). Kontaktschatten-Plane unter jedem Auto. Physik-Maße (Radstand/Spur/Radius) an das Modell anpassen bzw. Modell auf die Physik skalieren. Fallback: bestehendes Box-Auto.
4. **Strecke:** Asphalt, Gras, Randsteine/Beton mit PBR-Texturen (map, normalMap, roughnessMap, RepeatWrapping, max. Anisotropie, UVs entlang der Strecke in Metern). Kies-Auslauf in den schnellen Kurven (mit niedrigerem Grip). Leichte Kurvenüberhöhung 2–4°. Fallback: prozedurale Canvas-Texturen.
5. **Gelände:** Boden als PlaneGeometry mit Höhenvariation (SimplexNoise), nahe der Strecke flach; Vertex-Farben Gras/Erde. Berge bleiben im Hintergrund, aber mit HDRI stimmiger.
6. **Vegetation & Deko:** glTF-Kiefern als InstancedMesh (Größe/Farbe variieren), Reifenstapel an Kurvenaußenseiten, Pylonen an der Boxengasse.
7. **Schatten:** Grafik „Mittel“: eine Shadow-Map 2048, ±40 m, folgt dem Spielerauto, bias −0,0005, normalBias 0,02; „Hoch“: CSM (3 Kaskaden, maxFar 300, fade).
8. **Effekte:** Reifenrauch (Pool ~200 Partikel, bei Schlupf), Staub auf Gras/Kies, Bremsspuren als Ringpuffer (~2000 Segmente, verblassen), Funken optional.
9. **Grafikstufen** steuern: Pixel-Ratio, Post-Effekte, AO, Schatten, Partikelzahl, Baumanzahl.

## D. Assets (CC0, aus research/assets.md)
Ablage `circuit-rush/public/assets/`:
- `hdri/kloofendal_2k.hdr` (Poly Haven)
- `textures/asphalt_track_{diff,nor_gl,rough}_1k.jpg`, `grass_ground_…`, `concrete_floor_02_…`, `gravel_floor_…` (Poly Haven)
- `models/sports_car.glb` (Quaternius, Knoten `BackWheels`, `FrontWheel_R`, `FrontWheel_L`, `Sports`), `models/sports_car_white.glb` (für Gegner einfärbbar)
- `models/pine_trees.glb`, `models/traffic_cone.glb`, `models/tire_stack.glb`
- `public/assets/CREDITS.md` mit Quelle und Lizenz jeder Datei.

## E. Abnahme
- `npm run build` ohne Fehler, `npm test` grün.
- Bestehender Bot-Test: alle Bots fahren 3 Runden ohne Reset, Zeiten nicht deutlich langsamer.
- Neue Tests: Auto rollt ohne Eingabe aus und bleibt stehen (kein Wegrollen in den Rückwärtsgang); Lenkung: Tastatur-Rampe und Gegenlenk-Hilfe (reine Mathe-Funktionen).
- Im Browser: sichtbar realistischeres Bild (Spiegelungen am Lack, texturierte Straße, Bloom an Lichtern, Rauch/Bremsspuren beim Driften), keine Konsolenfehler, Aussteigen klappt.
