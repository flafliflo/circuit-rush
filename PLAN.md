# Plan: 3D-Rennspiel „Circuit Rush“

Browser-Spiel (Windows, Chrome/Edge). Der Spieler läuft als Figur im Fahrerlager herum, steigt in sein Auto ein (Taste **E**) und fährt ein Rennen über 3 Runden gegen 5 KI-Bots auf einer geschlossenen Rennstrecke.

## 1. Tech-Stack (Entscheidung)

| Bereich | Wahl | Grund |
|---|---|---|
| Build | **Vite** + **TypeScript** (strict) | schneller Dev-Server, `npm run build` als Prüfung |
| Rendering | **three.js** | Standard für 3D im Browser |
| Physik | **@dimforge/rapier3d-compat** | aktiv gepflegt, WASM, enthält `DynamicRayCastVehicleController` (Raycast-Fahrzeug mit Federung, Reifen, Lenkung). `-compat` = WASM inline, kein Vite-Plugin nötig |
| Audio | WebAudio API (prozedural) | Motorsound per Oszillatoren, keine Asset-Dateien |
| Assets | **alles prozedural** (Geometrie aus Code) | keine Downloads, keine Lizenzfragen |
| Tests | **Vitest** für reine Logik (Spline, Rundenzählung, Platzierung, Bot-Regler) | |

Keine weiteren Frameworks (kein React). Keine Assets aus dem Netz.

## 2. Projektstruktur

```
circuit-rush/
  index.html
  package.json  tsconfig.json  vite.config.ts
  src/
    main.ts                 // Bootstrap: Rapier init, Game starten
    core/
      Game.ts               // Game-Loop, State-Machine, fester Physik-Tick
      Input.ts              // Tastatur + Gamepad -> abstrakte Steuerbefehle
      Time.ts               // fixed timestep (60 Hz) + Interpolation
    world/
      Track.ts              // Streckendaten (Kontrollpunkte), Spline, Mesh, Collider
      TrackBuilder.ts       // erzeugt Straße, Randsteine, Leitplanken, Gras, Start/Ziel
      Environment.ts        // Himmel, Licht, Schatten, Nebel, Deko (Bäume, Tribüne, Boxengasse)
    vehicle/
      VehicleConfig.ts      // Masse, Motorkurve, Gänge, Grip, Federung
      Vehicle.ts            // Rapier-Chassis + DynamicRayCastVehicleController + Mesh
      Drivetrain.ts         // Drehzahl, Gänge (Automatik), Motorkraft, Bremse
      CarModel.ts           // prozedurales Auto-Mesh (Karosserie, Räder, Lichter), Farbe pro Auto
    player/
      Character.ts          // Spielfigur zu Fuß (Kapsel, Rapier KinematicCharacterController)
      PlayerController.ts   // Zustand: OnFoot <-> InCar, Ein-/Aussteigen
    ai/
      RacingLine.ts         // Ideallinie + Geschwindigkeitsprofil
      BotDriver.ts          // Pure-Pursuit-Lenkung + PID-Gas/Bremse
      BotPersonality.ts     // Skill, Aggressivität, Fehlerquote
    race/
      RaceManager.ts        // Countdown, Runden, Checkpoints, Platzierung, Ziel
      Checkpoints.ts        // Sektor-Erkennung über Spline-Parameter
    camera/
      CameraRig.ts          // 3rd-Person zu Fuß, Verfolgerkamera, Cockpit, Kamerawechsel C
    audio/
      EngineSound.ts        // Drehzahl -> Frequenz/Lautstärke, Reifenquietschen
    ui/
      Hud.ts                // Tacho, Gang, Runde, Position, Rundenzeiten, Minimap
      Menus.ts              // Hauptmenü, Pause, Ergebnis-Screen, Einstellungen
      styles.css
  tests/
    spline.test.ts  race.test.ts  bot.test.ts
```

## 3. Spielablauf (State-Machine in `Game.ts`)

`Loading → MainMenu → Paddock (zu Fuß) → InCar/Grid → Countdown (3-2-1-GO) → Racing → Finished (Ergebnisse) → MainMenu`  
Jederzeit: `Esc` = Pause (Weiter / Neustart / Hauptmenü).

- **Paddock:** Spieler startet neben seinem Auto in der Startaufstellung (letzter Startplatz). Bots stehen schon auf ihren Plätzen. Hinweis „E – Einsteigen“, wenn Abstand < 2,5 m zur Fahrertür.
- **Einsteigen:** kurze Kamerafahrt (0,8 s) von 3rd-Person in Verfolgerkamera, Figur wird ausgeblendet, Motor startet (Sound). Danach startet der Countdown automatisch.
- **Aussteigen** (E, nur wenn Geschwindigkeit < 2 km/h): Figur erscheint links neben dem Auto. Während des Rennens erlaubt, das Rennen läuft dann aber weiter.
- **Rennen:** 3 Runden (Einstellung 1–10). Fehlstart-frei: Gas vor GO wird ignoriert.
- **Ziel:** nach Zieldurchfahrt übernimmt ein Bot-Fahrer das Spielerauto im Auslauf (langsam), Ergebnis-Screen mit Platz, Gesamtzeit, schnellster Runde, Tabelle aller Fahrer.

## 4. Strecke (`Track.ts`, `TrackBuilder.ts`)

- Strecke als **geschlossene `THREE.CatmullRomCurve3`** (closed, `centripetal`) aus ~20 Kontrollpunkten; ca. 1,8–2,2 km Länge, Mix aus langer Gerade, Haarnadel, schneller S-Kurve, Schikane, leichte Höhenunterschiede (max. ±6 m).
- **Breite 14 m.** Mesh: entlang der Kurve in 0,5–1 m-Schritten Querschnitte erzeugen (Tangente, Normale = Weltachse Y, Binormale), daraus `BufferGeometry` für Asphalt, Randsteine (rot/weiß, 1 m breit), Grasstreifen.
- **Kollision:** Asphalt + Gras als Rapier `trimesh`-Collider; **Leitplanken** links/rechts (Abstand 8 m Gras) als Kette von Quader-Collidern. Gras hat niedrigere Reibung → langsamer (Motorkraft-Multiplikator 0,6 wenn Rad auf Gras: Raycast-Kontakt + Spline-Abstand > 7 m).
- **Spline-Helfer** (rein mathematisch, testbar): `closestT(position)` (grobe Suche über 1000 Samples + Verfeinerung), `pointAt(t)`, `tangentAt(t)`, `curvatureAt(t)`, `lateralOffset(position)`.
- Start/Ziel-Linie mit Schachbrett-Banner, Startaufstellung: 6 Plätze, 2er-Reihen, 8 m versetzt.

## 5. Umgebung (`Environment.ts`)

- `Sky` (three/examples) + `DirectionalLight` mit Schatten (Shadow-Camera folgt dem Spieler-Auto), `HemisphereLight`, leichter `Fog`.
- Boden-Ebene (Gras, prozedurale Canvas-Textur), Bäume (instanziert, `InstancedMesh`, ~300), Tribüne an der Start-Geraden, Boxengebäude, Werbebanden.
- `renderer.toneMapping = ACESFilmic`, `outputColorSpace = SRGB`, Pixel-Ratio max. 2.
- Grafik-Qualität in Einstellungen: Niedrig/Mittel/Hoch (Schatten an/aus, Schattenauflösung, Baumanzahl).

## 6. Fahrphysik (`Vehicle.ts`, `Drivetrain.ts`)

Rapier-Raycast-Fahrzeug:
- Chassis: dynamischer RigidBody, Cuboid-Collider 1,9 × 0,5 × 4,2 m, Masse ~1200 kg, **Schwerpunkt tief** (`setAdditionalMassProperties` bzw. Collider-Offset nach unten) gegen Überschlag.
- `world.createVehicleController(chassis)`; 4× `addWheel(position, dirCs=(0,-1,0), axleCs=(-1,0,0), suspensionRestLength, radius)`.
- Pro Rad setzen: `setWheelSuspensionStiffness`, `setWheelSuspensionCompression/Relaxation` (Dämpfung), `setWheelMaxSuspensionTravel`, `setWheelFrictionSlip` (Grip), `setWheelSideFrictionStiffness`.
- Jeden Physik-Tick: `setWheelSteering` (Vorderräder), `setWheelEngineForce` (Hinterräder, Heckantrieb), `setWheelBrake` (alle, Verteilung 60/40), dann `vehicleController.updateVehicle(dt)` **vor** `world.step()`.
- Räder visuell: `wheelChassisConnectionPointCs`, `wheelSuspensionLength`, `wheelRotation`, `wheelSteering` auslesen und Rad-Meshes positionieren/rotieren.
- **Drivetrain:** Drehmomentkurve (Tabelle über RPM 1000–7500), 6-Gang-Automatik mit Hochschalten bei 7000, Runterschalten bei 3500, Rückwärtsgang wenn Bremse gehalten und v < 1 km/h. Engine-Force = Drehmoment × Übersetzung × Achsübersetzung / Radradius.
- **Fahrhilfen:** geschwindigkeitsabhängige Lenkung (max. Einschlag 35° bei Stand → 8° bei 200 km/h), Lenk-Glättung, leichte Abtriebskraft ∝ v² (`addForce` nach unten), Anti-Roll (Querneigung begrenzen), Handbremse (Leertaste: Hinterrad-Grip runter → Drift).
- **Zurücksetzen:** Taste **R** setzt das Auto auf den nächsten Spline-Punkt zurück (Richtung = Tangente), auch automatisch nach 3 s auf dem Dach oder 4 s festgefahren.
- Alle Werte zentral in `VehicleConfig.ts`; Bots nutzen dasselbe Auto mit Skill-Multiplikator auf Motorkraft (0,94–1,0).
- Physik: **fester Tick 60 Hz** mit Akkumulator, Render interpoliert zwischen den letzten zwei Zuständen.

## 7. Spielfigur zu Fuß (`Character.ts`)

- Kapsel (Radius 0,35, Höhe 1,8), Rapier `KinematicCharacterController` (Treppen/Schrägen, `snapToGround`), Schwerkraft, Sprung (Leertaste).
- WASD relativ zur Kamera, Shift = Sprinten, Maus = Kamera drehen (Pointer Lock).
- Einfaches prozedurales Modell (Körper, Kopf, Helm in Spielerfarbe) mit Lauf-Wippen.

## 8. KI-Bots (`ai/`)

Recherche-Ergebnis: übliches Vorgehen = Ideallinie + Geschwindigkeitsprofil + Regler-Schicht, die Lenkung/Gas/Bremse erzeugt (GameAIPro-Architektur); rein waypoint-basierte PID-Lenkung schwingt → deshalb Pure Pursuit mit geschwindigkeitsabhängigem Vorausblick.

1. **Ideallinie (`RacingLine.ts`):** Streckenmitte vorberechnen (2000 Samples), dann seitlich verschieben (max. ±5 m) mit einfacher Iteration, die Krümmung minimiert (Punkte Richtung Mittelpunkt ihrer Nachbarn schieben, 50–100 Iterationen, an Streckenbreite klemmen).
2. **Geschwindigkeitsprofil:** `vMax(i) = sqrt(μ · g / |κ(i)|)` (κ = Krümmung, μ ≈ 1,6 inkl. Abtrieb, gekappt bei Höchstgeschwindigkeit). Dann **Rückwärts-Durchlauf** mit Bremsverzögerung (≈ 9 m/s²) und **Vorwärts-Durchlauf** mit Beschleunigungsgrenze → realistische Bremspunkte.
3. **Lenkung (Pure Pursuit):** Zielpunkt auf der Linie im Abstand `L = 6 m + 0,45 · v`; Lenkwinkel = `atan(2 · Radstand · sin(α) / L)`.
4. **Gas/Bremse:** PI-Regler auf (Zielgeschwindigkeit × Skill − aktuelle Geschwindigkeit); negative Fehler > 3 m/s → bremsen.
5. **Persönlichkeit:** Skill 0,90–1,0 (Kurvengeschwindigkeit), Linien-Offset-Rauschen (langsam variierend, ±0,8 m), kleine Fehlerwahrscheinlichkeit pro Runde (zu spät bremsen).
6. **Gegner-Ausweichen:** 3 Raycasts nach vorn (−15°, 0°, +15°, Länge 12 m + 0,3·v) gegen andere Autos → seitlicher Linien-Offset Richtung freie Seite, sonst Gas zurücknehmen. Überholen auf Geraden.
7. **Erholung:** steckt Bot > 2 s fest → 1,5 s rückwärts mit Gegenlenkung; > 6 s → Reset auf Strecke.
8. **Rubber-Banding (Einstellung, Standard „leicht“):** Bots weit vorn −3 % Motorkraft, weit hinten +3 %.
9. **Schwierigkeit:** Leicht / Mittel / Schwer → skaliert Skill-Bereich.

## 9. Rennlogik (`RaceManager.ts`, `Checkpoints.ts`)

- Fortschritt jedes Autos = `runde + t` (t = Spline-Parameter 0..1). Runde zählt nur, wenn alle 8 Sektor-Checkpoints in Reihenfolge passiert wurden (gegen Abkürzen / Rückwärts fahren).
- Platzierung = Sortierung nach Fortschritt; Ziel-Autos nach Zielzeit.
- Rundenzeiten, Bestzeit, Abstand zum Vordermann. „Falsche Richtung!“-Warnung wenn Fahrtrichtung · Tangente < −0,5 für 1,5 s.
- Bestzeit pro Strecke in `localStorage`.

## 10. Kamera (`CameraRig.ts`)

- **Zu Fuß:** Orbit-3rd-Person (Maus), Kollision gegen Wände per Raycast.
- **Im Auto:** Verfolgerkamera mit Feder-Dämpfung (Position lerpt, schaut leicht voraus), FOV steigt mit Tempo (65° → 80°); **C** wechselt: Verfolger nah / Verfolger fern / Cockpit / Motorhaube. Leichtes Kamerawackeln bei hohem Tempo und Kollisionen.
- Rückspiegel: optional nicht nötig.

## 11. Audio (`EngineSound.ts`)

- Erst nach erstem Klick/Taste starten (Autoplay-Regeln).
- Motor: 2 Oszillatoren (sawtooth + square, Frequenz = RPM/60 × 2 Zylinder-Faktor) durch Lowpass, Lautstärke nach Gas. Bots: eigene leisere Instanz mit `PannerNode` (3D-Position), nur die 3 nächsten Bots hörbar.
- Reifenquietschen: gefiltertes Rauschen, Lautstärke = seitlicher Schlupf. Kollisions-„Thud“. Countdown-Piepser.
- Master-Lautstärke in den Einstellungen.

## 12. HUD & Menüs (`ui/`, HTML/CSS-Overlay über dem Canvas)

- **HUD:** Tacho (km/h, analoge Nadel als SVG), Drehzahl-Balken, Gang, Position „3/6“, Runde „2/3“, aktuelle/letzte/beste Rundenzeit, **Minimap** (Canvas 2D, Strecke als Linie, Autos als farbige Punkte), Hinweis-Texte (Einsteigen, Falsche Richtung), großer Countdown.
- **Hauptmenü:** Rennen starten, Einstellungen (Runden, Bots 1–7, Schwierigkeit, Grafik, Lautstärke, Autofarbe), Steuerung.
- **Ergebnis-Screen:** Tabelle (Platz, Name, Gesamtzeit, beste Runde), Buttons Neustart / Hauptmenü.
- Gestaltung: dunkles, klares Motorsport-Design, eine Akzentfarbe, gut lesbar.

## 13. Steuerung

| Aktion | Tastatur | Gamepad |
|---|---|---|
| Gas / Bremse+Rückwärts | W/↑, S/↓ | RT / LT |
| Lenken | A/D, ←/→ | linker Stick |
| Handbremse | Leertaste | A |
| Ein-/Aussteigen | E | Y |
| Kamera | C | RB |
| Zurücksetzen | R | Back |
| Pause | Esc | Start |
| Zu Fuß: laufen/sprinten/springen | WASD / Shift / Leertaste | Stick / LB / A |

Tastatur-Lenkung wird geglättet (Rampe), Gamepad analog.

## 14. Performance-Ziele

- 60 FPS auf einem normalen Laptop bei Grafik „Mittel“.
- Instancing für Bäume/Randsteine, geteilte Materialien, Bot-Physik identisch zum Spieler (gleicher Tick), keine Allokationen im Game-Loop (Vektoren wiederverwenden).

## 15. Umsetzungsreihenfolge (Meilensteine)

1. Vite+TS-Projekt, Rapier-Init, leere Szene, Game-Loop mit festem Tick.
2. Strecke (Spline, Mesh, Collider) + Umgebung.
3. Spielerauto mit Raycast-Fahrzeug, Drivetrain, Verfolgerkamera — fahrbar.
4. Spielfigur zu Fuß + Ein-/Aussteigen.
5. Ideallinie, Geschwindigkeitsprofil, Bot-Fahrer (5 Bots).
6. RaceManager: Countdown, Runden, Checkpoints, Platzierung, Ziel.
7. HUD, Minimap, Menüs, Ergebnis-Screen, Einstellungen.
8. Audio.
9. Feinschliff: Fahrhilfen, Reset, Grafikstufen, Bestzeiten.
10. Tests (Vitest) + `npm run build` fehlerfrei.

## 16. Abnahmekriterien („fertig“)

- `npm install && npm run build` ohne Fehler, `npm test` grün, `npm run dev` startet das Spiel.
- Man startet zu Fuß, läuft zum Auto, steigt mit E ein, Countdown läuft, 5 Bots fahren selbstständig saubere Runden ohne an Leitplanken hängen zu bleiben.
- Bots auf „Mittel“ sind schlagbar, aber nicht trivial; sie überholen und weichen aus.
- Runden, Position, Zeiten stimmen; Abkürzen wird nicht gezählt; nach letzter Runde erscheint der Ergebnis-Screen.
- Auto überschlägt sich bei normaler Fahrt nicht, R-Reset funktioniert.
- Keine Konsolen-Fehler.

## Quellen der Recherche

- Rapier `DynamicRayCastVehicleController`: https://rapier.rs/javascript3d/classes/DynamicRayCastVehicleController.html
- Rapier-Fahrzeug-Demo: https://elettrotecnica.github.io/aframe-rapier-physics/examples/vehicle.html
- Racing-AI-Architektur (GameAIPro, Kap. 38): https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter38_An_Architecture_Overview_for_AI_in_Racing_Games.pdf
- Waypoint-Bots / Schwingungsprobleme: https://forum.playcanvas.com/t/car-bot-that-follows-waypoints/24174 , https://core.ac.uk/download/77037936.pdf
