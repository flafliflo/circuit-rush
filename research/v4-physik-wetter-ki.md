# V4-Recherche: Fahrphysik, Wetter, Gegner-KI

Stand: 16.12.2026. Grundlage: Code in `circuit-rush/src/vehicle/*` und `circuit-rush/src/ai/*` (gelesen, nicht verändert) plus Online-Quellen (am Ende jedes Abschnitts). Zielgruppe: Implementierer (Codex). Alle Zahlen sind Startwerte zum Tunen, keine Messwerte.

---

## 0. Ausgangslage im Code (was schon da ist)

- `Vehicle.ts`: Rapier `DynamicRayCastVehicleController`, 60 Hz fix (`core/Time.ts`), Heckantrieb, pro Rad und Tick werden `frictionSlip` und `sideFrictionStiffness` über `applyGrip()` neu gesetzt (Untergrund, Reifen, Schaden). Schräglaufwinkel `alpha` pro Rad wird schon berechnet (Zeilen "across/along/longitudinal/transverse").
- `Handling.ts`: `sideStiffness(alpha)` fällt nach `peak = 7°` linear ab (bis 65 %). Das ist eine grobe Pacejka-Annäherung.
- Kombinierter Schlupf nur als Traktionsabzug (`traction = 1 - clamp((slip - .1)/.2)`), ABS als Faktor.
- Stabilisatoren (`stabilize()` mit `frontBar/rearBar`), Downforce als Kraft ∝ v², Luftwiderstand linear (`drag * speed`, als Kraft auf `velocity` → effektiv quadratisch, ok).
- Gierassistent für den Spieler (Drehmoment `yawDamping`), Drift-Hacks (`driftSide`, `driftGrip`).
- `Tires.ts`: Mischungen inkl. `Regen` (grip .85), Temperatur, Verschleiß. Es gibt aber **kein Wetter**: Regenreifen sind auf trockener Strecke nur langsamer.
- `BotDriver.ts`: Pure Pursuit auf Offset-Linie, Speed-Profil aus `RacingLine` (Krümmung → `sqrt(grip*g/κ)`, Vor-/Rückwärtsdurchlauf mit `brake 7.5–9`, `accel 5`), PI-Regler für Pedal, Raycasts nach vorne, einfaches Überholen nur in `overtaking`-Zonen, Gummiband über `power * (1 + gap/100*0.03)`, Fehler als `speed += 4` an zufälligem Punkt.
- `BotPersonality.ts`: `skill .9–.995`, `aggression`, `errorChance`, `power`.

### Wichtiger Befund: wie Rapier die Reibung rechnet
Aus dem Rapier-Quellcode (`ray_cast_vehicle_controller.rs`, Funktion `update_friction`):
- Seitenimpuls = `-0.2 * relativeSeitengeschwindigkeit * jacobianInv`, danach `* sideFrictionStiffness`. Es ist also eine **Dämpfung der Quergeschwindigkeit**, keine Kraft als Funktion des Schräglaufwinkels.
- Grenze: `maxImp = suspensionForce * dt * frictionSlip`. Geprüft wird eine **Ellipse** `(0.5*forward)² + side² > maxImp²`; dann werden beide Impulse mit `skid_info` skaliert. Lastabhängigkeit ist damit schon drin (über die Federkraft), Lastempfindlichkeit (degressiv) nicht.
- Die Grenze nutzt die **ungeclampte** Federkraft; angewendet wird die geclampte (`maxSuspensionForce`, Default **6000 N**). Im Code wird `setWheelMaxSuspensionForce` nicht gesetzt. Bei 1200 kg (≈2950 N statisch pro Rad) + Downforce (`downforce: 5` → bis ~6000 N gesamt) + Lastwechsel kann ein Rad über 6000 N kommen. → Risiko für "Einknicken" bei hohem Tempo in Kompressionen. **Prüfen und ggf. auf ~15000 N setzen.**
- Radrotation ist kinematisch (aus Fahrzeuggeschwindigkeit), es gibt **keinen echten Radschlupf**. Durchdrehende Räder / blockierende Räder existieren physikalisch nicht, nur über unsere Heuristiken.
- JS-API hat `wheelSuspensionForce(i)`, `wheelSideImpulse(i)`, `wheelForwardImpulse(i)`, `wheelContactNormal(i)` → Radlast pro Rad ist auslesbar.

Quellen: https://git.nea.moe/github/rapier.git/plain/src/control/ray_cast_vehicle_controller.rs , https://rapier.rs/javascript3d/classes/DynamicRayCastVehicleController.html , https://cdn.jsdelivr.net/npm/@dimforge/rapier3d@0.19.3/control/ray_cast_vehicle_controller.d.ts

---

## 1. Bessere Fahrphysik

### 1.1 Zwei Wege

**Weg A (empfohlen als erster Schritt, geringes Risiko): Rapier-Reibung behalten, Parameter physikalischer steuern.**
Pro Rad und Tick weiter `frictionSlip`/`sideFrictionStiffness` setzen, aber aus einem sauberen Modell statt aus Einzelhacks:
1. Radlast `Fz_i = controller.wheelSuspensionForce(i)` (nach `updateVehicle` des Vorticks merken).
2. Lastempfindlichkeit: `mu_i = mu0 * (Fz_i / Fz0) ** -0.12` mit `Fz0 = mass*g/4`. Dadurch verliert die stärker belastete Achse relativ Grip → realistischeres Unter-/Übersteuern, Stabis werden wirksames Tuning-Werkzeug.
3. Seitensteifigkeit nach Magic-Formula-Form: `sideStiffness = side * MF(alpha) / (alpha * B*C*D)` (normiert, damit bei kleinen Winkeln = `side`). Ersetzt das lineare `peak/fall` in `Handling.sideStiffness`. Wegen der Rapier-Dämpfungsform reicht die Form der Kurve; exakte Kräfte sind hier nicht erreichbar.
4. Reibungskreis: `traction` (Antrieb) und `impulse` (Bremse) mit dem verbleibenden Längsanteil `sqrt(1 - (Fy/Fymax)²)` skalieren, statt mit dem jetzigen `slip`-Heuristikwert. `Fy` ≈ `wheelSideImpulse(i)/dt`, `Fymax = mu_i * Fz_i`.
5. `setWheelMaxSuspensionForce(i, 15000)` setzen (siehe Befund).

**Weg B (das echte Upgrade, mehr Aufwand): eigenes Reifenmodell, Rapier nur noch für Federung.**
- `setWheelSideFrictionStiffness(i, 0)`, `setWheelEngineForce(i, 0)`, `setWheelBrake(i, 0)` → Rapier erzeugt keine Reibimpulse mehr, nur Federkraft und Kontaktpunkt.
- Eigener Radzustand pro Rad: Winkelgeschwindigkeit `omega`, Trägheit `Iw ≈ 1.2 kg·m²` (Rad+Reifen+anteilig Antrieb).
- Pro Tick und Rad:
  - Kontaktgeschwindigkeit im Radkoordinatensystem: `vx` (längs), `vy` (quer) – wird heute schon so berechnet.
  - Längsschlupf `kappa = (omega*r - vx) / max(|vx|, vMin)`, `vMin ≈ 3 m/s`.
  - Schräglauf `alpha = atan2(vy, max(|vx|, vMin))`.
  - Kombiniert (normierter Schlupf, "similarity method"): `sx = kappa/kappaPeak`, `sy = tan(alpha)/tan(alphaPeak)`, `s = hypot(sx, sy)`; `F = mu*Fz*MF(s)`; `Fx = F*sx/s`, `Fy = -F*sy/s`. Garantiert Reibungskreis, keine Extra-Clamps nötig.
  - Raddrehung: `Iw*dω/dt = Tantrieb - Tbremse - Fx*r`; Bremsmoment immer gegen `omega` und nie über Null hinaus (sonst Zittern).
  - Kräfte via `body.addForceAtPoint(F_welt, kontaktpunkt, true)` – passt zum bestehenden `resetForces()`-Muster in `control()`.
- **Substepping**: Die Raddrehung ist steif (kleine Trägheit, große Reifenkraft). Rapier bleibt bei 60 Hz, aber die Rad-ODE intern mit 4–8 Substeps (240–480 Hz) integrieren, Fahrzeuggeschwindigkeit dabei konstant halten. Alternativ implizit: `omega` so begrenzen, dass `kappa` in einem Schritt nicht das Vorzeichen wechselt.
- **Niedriges Tempo** (< ~3 m/s): Schlupfformeln explodieren. Unterhalb `vMin` auf Dämpfungsmodell überblenden (`Fy = -k*vy*m/4`, `Fx` aus `kappa*Steifigkeit`), oder Relaxationslänge (~0.3 m) für `alpha` (Tiefpass: `dα/dt = (|vx|/σ)*(α_ziel - α)`).
- Die vorhandenen Assists (Gierdämpfung, Gegenlenken) bleiben, werden aber neu getunt. Drift-Hacks (`driftSide`, `driftGrip`) können entfallen, weil Handbremse jetzt echte Hinterradblockade erzeugt.

### 1.2 Magic Formula (Pacejka, vereinfacht)
`MF(x) = D * sin(C * atan(B*x - E*(B*x - atan(B*x))))`, Kraft = `MF * Fz`.

| Oberfläche | B | C | D (≈μ) | E |
|---|---|---|---|---|
| Trockener Asphalt | 10 | 1.9 | 1.0 | 0.97 |
| Nasser Asphalt | 12 | 2.3 | 0.82 | 1.0 |
| Schnee | 5 | 2.0 | 0.3 | 1.0 |
| Eis | 4 | 2.0 | 0.1 | 1.0 |
(Quelle: MathWorks-Presets, Eingabe ist Längsschlupf κ.)

Spieltaugliche Startwerte für Circuit Rush (arcadig, etwas über Straßenreifen):
- Längs: `B=10, C=1.65, D=1.0, E=0.97` → Peak bei κ ≈ 0.10–0.12.
- Quer (α in rad): `B=8–10, C=1.3–1.5, D=1.0, E=-0.5…0.5` → Peak bei ~6–8° (heute `peak: 7°` – passt).
- `mu0`: Front 1.15, Heck 1.10 (Basis; Mischung × `compounds[].grip`, × Temperatur, × Verschleiß wie bisher in `Tires.grip()`).
- Flacher Abfall nach dem Peak (E nahe 1, C klein) = gutmütig; spitzer Peak = "nervöse", plötzlich abreißende Reifen. Für Tastatur-Spieler gutmütig wählen.
- Anfangssteigung = `B*C*D*Fz` (Schräglaufsteifigkeit) – darüber lässt sich das Einlenkverhalten tunen.

Alternative: **Brush-Modell** (nur μ, Latschlänge 0.15–0.25 m, Steifigkeit) – weniger Parameter, kombinierter Schlupf eingebaut. Gut, wenn Pacejka-Tuning zu fummelig wird.

### 1.3 Lastwechsel, Stabis, Differential, Aero
- **Lastwechsel**: entsteht bei Rapier automatisch über die Federn (Schwerpunkt liegt `centerDrop=.35` unter dem Body). Analytische Kontrolle: `ΔFz_längs = m*a*h/L`, `ΔFz_quer = m*ay*h/Spur`. Mit h≈0.45 m, L=2.7 m, Spur 1.64 m: bei 1 g quer ≈ 3200 N Transfer pro Achse-Summe → passt zur 6000-N-Grenze nicht (siehe Befund).
- **Stabis**: vorhanden. Mit Lastempfindlichkeit wirken sie: steiferer Front-Stabi → mehr Untersteuern; steiferer Heck-Stabi → mehr Übersteuern. Start: front 10000, heck 8000 (heutige Werte) beibehalten und danach tunen.
- **Sperrdifferential (LSD)**, nur sinnvoll mit Weg B: Antriebsmoment `T` auf linkes/rechtes Hinterrad; Sperrmoment `Tlock = clamp(k*(ωl-ωr), ±(Tpre + lockRatio*|T|))`, Startwerte `Tpre = 80 Nm`, `lockRatio = 0.3` (Zug) / `0.15` (Schub). Ohne LSD (offen) dreht in engen Kurven das innere Rad durch – realistisch, aber frustrierend.
- **Aero**: `F_down = 0.5*ρ*ClA*v²`, `F_drag = 0.5*ρ*CdA*v²` mit ρ=1.225. Für einen GT: `CdA ≈ 0.75 m²`, `ClA ≈ 1.2–2.0 m²` (bei 200 km/h ≈ 2.3–3.8 kN). Downforce **auf Vorder- und Hinterachse verteilt** angreifen lassen (Aero-Balance ~40/60), nicht nur am Schwerpunkt – so wird Heckflügel-Verlust (`spoilerGone`) physikalisch spürbar statt als Sonderfall. Rollwiderstand `Crr ≈ 0.015 * Fz` (heute `rolling[]`, ok).
- **Windschatten** (billig, großer Spaßfaktor): wenn ein Auto < 25 m vor uns im Kegel ±3 m liegt, `CdA *= 1 - 0.3*(1 - d/25)`.

### 1.4 Quellen Physik
- Marco Monster, "Car Physics for Games" (Formeln Drag/Rollwiderstand/Lastwechsel/Schlupf): https://rsms.me/etc/car-physics/ (Spiegel; asawicki.info hatte Bot-Schutz)
- Brian Beckman, "Physics of Racing" Teil 1 (Lastwechsel): https://gamedev.net/tutorials/programming/math-and-physics/the-physics-of-racing-part-1-weight-transfer-r1610
- MathWorks Magic Formula + Presets: https://au.mathworks.com/help/sdl/ref/tireroadinteractionmagicformula.html
- GDSim Devlog (Raycast-Auto mit Pacejka/Brush, Stabi aus Kompressionsdifferenz): https://lupine-vidya.itch.io/gdsim/devlog/677587/workshop-iii-rays-go-round-lateral-force-mirror , https://lupine-vidya.itch.io/gdsim/devlog/677596/workshop-vi-brushing-up-and-misc-details-mirror
- GameDev-Threads Pacejka in Spielen (Warnung: gutes Modell ≠ gutes Fahrgefühl): https://gamedev.net/forums/topic/462784-simplified-pacejka-magic-formula/ , https://www.gamedev.net/forums/topic/612987-pacejka-tire-model-question/
- BeamNG Reifenentwicklung: https://beamng.com/game/news/blog/a-look-at-tire-development-in-beamng-part-2
- PhysX Vehicles (Substep-/Reifen-Architektur als Referenz): https://nvidia-omniverse.github.io/PhysX/physx/5.3.0/docs/Vehicles.html

---

## 2. Wetter

### 2.1 Datenmodell
Neues Modul `world/Weather.ts` mit einem Zustand, den Physik, Grafik, Audio und KI lesen:
```
type WeatherKind = 'dry' | 'rain' | 'snow'
interface WeatherState {
  kind; intensity: 0..1        // Niederschlag
  wetness: Float32Array         // pro RacingLine-Index (2000) 0..1, für Abtrocknen
  fog: 0..1; night: boolean     // night existiert schon als track.night
  temperature: number           // speist Tires.ambient (heute konstant 25)
}
```
Wetter wählbar im Rennmenü (Trocken / Regen / Abtrocknend / Schnee / zufällig), deterministisch per Seed (wichtig für Multiplayer).

### 2.2 Grip-Werte (Multiplikator auf `gripScale` pro Untergrund)
Reale Größen: trocken μ≈0.8–0.9, nass 0.5–0.7 (0.2 mm Wasser) bis ~0.5 (2 mm Pfütze), festgefahrener Schnee ~0.2, Eis ~0.1. Für ein Spiel stark abmildern:

| Zustand | Asphalt | Curb | Gras | Kies | Bemerkung |
|---|---|---|---|---|---|
| Trocken | 1.0 | 1.0 | 0.45 | 0.55 | heute |
| Feucht (wetness .3) | 0.88 | 0.75 | 0.38 | 0.55 | |
| Nass (wetness 1) | 0.72–0.78 | 0.55 | 0.30 | 0.50 | Curbs sehr rutschig |
| Schnee | 0.45 | 0.40 | 0.35 | 0.40 | |
| Eis (Flecken) | 0.30 | – | – | – | nur lokal, nie ganze Strecke |

Formel: `grip = lerp(dry, wet, wetness_lokal)`. Bei Weg B zusätzlich Pacejka-Satz "nass" (B 12, C 2.3, D .82) überblenden.

**Reifenmischungen** (Erweiterung `compounds` in `Tires.ts`): Faktor je Zustand, z. B.
- Slick (Soft/Medium/Hard): trocken 1.0, nass ×0.75, Schnee ×0.6
- Regen: trocken ×0.85 (überhitzt: heutige `max: 90` passt), nass ×1.15, Schnee ×0.9
- (optional) Winter/Spikes: Schnee ×1.4, trocken ×0.8
Damit wird der vorhandene Boxenstopp (`PitStop`, KI-`pitThreshold`) strategisch interessant.

### 2.3 Aquaplaning und Pfützen
- Faustformel: kritische Geschwindigkeit `Vc[kn] = 9*sqrt(p[psi])`; bei modernen Reifen eher Faktor 6–7. Für 2.2 bar (32 psi) → ~34–51 kn ≈ **63–95 km/h** in tiefem Wasser. Profil verschiebt das nach oben.
- Spielumsetzung: Pfützen als Zonen entlang der Strecke (`t`-Bereich + lateraler Versatz, Breite 2–5 m), in Senken/Kurveninnenseiten, nie auf der Ideallinie im Bremspunkt (unfair). Pro Rad: `aqua = smoothstep(Vc, Vc+15, v) * tiefe`; Regenreifen `Vc` +25 km/h. Effekt: `grip *= 1 - 0.7*aqua` an diesem Rad + leichtes Ziehen (asymmetrisch → Lenkimpuls). Lenkrad-/Kamera-Rütteln als Feedback.
- Pfützenoptik: flache Decals (Quad leicht über Asphalt) mit Spiegelung (Roughness ~0.02, Env-Map) + animierte Ringwellen-Normal-Map.

### 2.4 Abtrocknen / Ideallinie
- `wetness[i]` pro RacingLine-Segment (2000 Einträge, schon vorhanden als Index-Raster).
- Regen: `wetness += intensity * 0.02/s`. Trocken: `wetness -= 0.002/s` Grundrate, plus bei jeder Überfahrt eines Autos `−0.004` am Segment, **wenn** sein lateraler Offset nahe an `line.offsets[i]` (±1.5 m) liegt. Ergebnis: eine trockene Linie entsteht, daneben bleibt es nass (für 2D: `wetness` zusätzlich in 3 Spuren: links / Linie / rechts).
- Optik: Shader liest dieselbe Wetness als 1D-Textur (2000×3, `DataTexture`) über die Streckenkoordinate (UV.x der Strecken-Geometrie muss `t` sein – im `TrackBuilder` prüfen).

### 2.5 Darstellung (WebGL + pmndrs postprocessing, wie heute in `render/Pipeline.ts`)
**Nasser Asphalt** (`MeshStandardMaterial.onBeforeCompile`, `customProgramCacheKey` setzen):
- `albedo *= mix(1.0, 0.55, wet)` (nasser Asphalt wird deutlich dunkler)
- `roughness = mix(roughness, 0.08, wet)`; in Pfützen 0.02
- Ripple-Normal-Map (2 gegenläufig scrollende Kacheln, Stärke ∝ Regenintensität) nur bei `wet > 0.6`
- Reflexionen: Env-Map reicht meistens (billig). SSR ist teuer und in pmndrs nicht Standard → nur auf "Ultra". Lichter (Nacht!) spiegeln sich dann automatisch über die Env-Map/Spekular, an Nachtstrecken Bloom verstärkt das.

**Regen-Partikel**:
- Ein `InstancedMesh` aus schmalen Quads (Billboard nur um Y-Achse, Streak 0.02×0.6 m), 8 000–20 000 Instanzen je nach Grafikstufe (`GraphicsConfig.ts`).
- Animation **komplett im Vertex-Shader**: Startposition aus Instanz-Attribut, `y = mod(seed - time*speed, H)`, Box (z. B. 60×30×60 m) per `mod()` um die Kamera gewickelt → null CPU-Arbeit pro Frame, nur `uTime`/`uCameraPos` Uniforms. Streak-Länge ∝ Fallgeschwindigkeit + Kamerageschwindigkeit (Motion-Blur-Eindruck).
- Alpha ∝ Intensität, ins Nebel-Fog einbeziehen.
- **Gischt** hinter Autos: vorhandene `render/TireEffects.ts` erweitern – bei `wetness > .3` und v > 15 m/s pro Hinterrad Spray-Partikel (große, weiche, graue Sprites, Lebensdauer 0.6 s), Dichte ∝ v². Das ist das wichtigste Element, damit Regen "racig" aussieht, und reduziert Sicht hinter Gegnern (Gameplay!).
- **Kamera-Tropfen** (nur Cockpit/Stoßstangenkamera): Fullscreen-Effect in der pmndrs-Pipeline, prozedurale Tropfen (Hash-Gitter, Refraktion durch Offset des Szenenbilds), Abfluss nach unten-hinten mit Tempo. Scheibenwischer nur bei Cockpitansicht: Maske, die Tropfen periodisch löscht.

**Schnee**: gleiche Instanz-Technik mit `Points`/Quads, langsamer (1–1.5 m/s), seitliches Flattern `x += sin(time*f + seed)*a`, mehr Windeinfluss. Schneedecke neben der Strecke: Landschaftsmaterial per Uniform weiß überblenden (`mix` abhängig von Normalen-Y, also nur flache Flächen), Strecke bleibt grau mit weißen Rändern; zwei dunkle Fahrspuren auf der Ideallinie (Wetness-Textur wiederverwenden).

**Nebel**: `scene.fog` existiert bereits (`Environment.ts`, near 125, far 660). Wetter-Nebel: `far` auf 180–300 senken, Farbe grauer; Himmel/Sonne dämpfen. Billig und sehr wirkungsvoll. Bei Regen immer etwas Nebel (Sicht ~400 m).

**Nacht**: existiert (`track.night`). Mit Regen kombiniert: Scheinwerfer-Spiegelung auf nassem Asphalt ist der stärkste Effekt – keine Extra-Technik nötig, sobald Roughness niedrig ist.

**Audio**: Regenrauschen (Loop, Lautstärke ∝ Intensität), Reifen-Zischen statt Quietschen bei Nässe, Gischtgeräusch beim Vorbeifahren.

### 2.6 Quellen Wetter
- Reibwerte trocken/nass/Schnee/Eis: https://hpwizard.com/tire-friction-coefficient.html , https://hyperphysics.gsu.edu/hbase/Mechanics/frictire.html , https://saemobilus.sae.org/papers/tire-ice-friction-values-960959
- Aquaplaning (9·√p, moderne Reifen 6–7): https://skybrary.aero/articles/aquaplaning , https://ntrs.nasa.gov/api/citations/19690011094/downloads/19690011094.pdf
- Three.js Regen/Schnee/nasse Oberflächen (eine Wetter-Variable für Partikel, Nässe, Roughness; Instanz-Quads mit Kapselmaske): https://raw.githubusercontent.com/linegel/threejs-complete-set-of-skill/main/threejs-rain-snow-and-wet-surfaces/SKILL.md , https://tessl.io/registry/skills/github/MengTo/Skills/threejs-weather
- Realistischer Regen/Schnee GPU-Partikel in three.js: https://discourse.threejs.org/t/realistic-rain-snow-fall-with-threejs/53810 , https://discourse.threejs.org/t/making-rain-drop-collision/66226
- Schnee-Shader-Tutorial: https://soledadpenades.com/articles/three-js-tutorials/rendering-snow-with-shaders/ , Screen-Space-Schnee: https://discourse.threejs.org/t/how-to-make-a-fast-screen-space-snow/88319
- Regentropfen auf Scheibe in three.js: https://cprimozic.net/notes/posts/building-realistic-rainy-window-pane-in-threejs/
- MeshStandardMaterial erweitern (onBeforeCompile + customProgramCacheKey): https://discourse.threejs.org/t/how-to-extend-custom-shader-effects-based-on-meshstandardmaterial/49715 , https://medium.com/@pailhead011/extending-three-js-materials-with-glsl-78ea7bbb9270
- Pfützen-/Ripple-Ansatz (Masken auf flachen Flächen, scrollende Normal-Maps): https://docs.unity3d.com/Packages/com.unity.shadergraph@17.0/manual/Shader-Graph-Sample-Production-Ready-Weather.html , https://godotshaders.com/shader/rain-puddles-v1/

---

## 3. Bessere Gegner-KI

### 3.1 Architektur (nach Game AI Pro, Kap. 38)
Vier Ebenen: **Persona** (Skill, Aggression, Kontrolle, Fehler) → **Strategie** (Zustandsautomat mit Nutzwerten, 10 Hz) → **Taktik/Linie** (Ziel-Offset, Zielgeschwindigkeit) → **Steuerung** (Pure Pursuit + PI, gibt es schon). Daneben Kollisionsvermeidung nah (Raycasts, gibt es) und fern (Hindernisse, `avoidStopped`, gibt es).

Zustände: `Normal`, `Overtake`, `Defend`, `Follow` (Windschatten), `Recover`, `Pit` (gibt es). Jeder Zustand liefert einen Nutzwert; Wechsel nur wenn `neu > aktuell + Hysterese` (z. B. +15 %). Nach abgebrochenem Überholen 3 s Sperre.

### 3.2 Dynamische Linie pro Auto
Heute: eine globale `offsets[]` + `noise` + `avoidance`. Neu:
- Pro Bot ein **Ziel-Offset-Profil** als Überlagerung: `offset = line.offsets[i] + plan.lateral(i)`, wobei `plan` eine glatte Kurve (z. B. kubische Rampe über 60–120 m) zwischen "Ideallinie" und "Überhol-/Verteidigungsspur" ist. Kein sprunghaftes `avoidance`.
- **Zweite vorberechnete Linie "innen"** pro Kurve (Offset Richtung Kurveninnenseite, Speed-Profil neu mit `limitSpeeds` gerechnet, Grip −5 %). Überholen = auf Innenlinie wechseln, späteres Bremsen nicht nötig, sondern kürzerer Weg. Analog zu Forzas "Multi-Line"-Ansatz.
- **Speed-Profil an die tatsächliche Spur anpassen**: wenn ein Bot nicht auf der Ideallinie fährt, Kurvenradius aus der tatsächlich gefahrenen Linie neu schätzen (lokal, ±40 Indizes) → fährt nicht mit Ideallinien-Tempo auf der Außenseite raus.

### 3.3 Überholen mit Seit-an-Seit-Bewusstsein
- Pro Bot jedes Tick eine **Nachbarliste** (alle Autos mit |Δs| < 40 m), mit `Δs` (Streckenkoordinate), `Δlateral`, `Δv`. Heute wird ein Teil davon in `tick()` schon berechnet – in eine Struktur auslagern, einmal pro Tick für alle (O(n²) bei ≤ 12 Autos ok).
- **Überhol-Nutzwert**: `u = Δv_erwartet(nächste 150 m) * w1 + bremszone_voraus * w2 + aggression * w3 - risiko`. `Δv_erwartet` aus beiden Speed-Profilen (eigene Linie vs. Linie des Vordermanns); vor Kurven groß, auf Geraden nur mit Windschatten-Vorteil. Zonen (`overtaking`) bleiben als Bonus, nicht als harte Bedingung.
- **Seite wählen**: Kurveninnenseite der nächsten Kurve bevorzugen; nur wenn lateraler Freiraum ≥ Autobreite + 1.0 m (Track-Rand minus Nachbar-Offsets).
- **Seit an Seit** (|Δs| < Autolänge+1): beide Autos halten ihren Offset ("Spur halten"), der äußere darf nicht einlenken; wer die Kurvenspitze nicht "besitzt" (Vorderachse hinter B-Säule des anderen beim Einlenkpunkt), gibt nach (Lift, Speed −3 m/s). Das ist die Regel, die in `tick()` als "yield to a car already ahead" angedeutet ist – explizit machen.
- Abbruch: wenn Lücke sich schließt oder Bremspunkt verpasst würde.

### 3.4 Verteidigen
- Auslöser: Auto hinten < 20 m, schneller, nicht auf gleicher Linie.
- Aktion: **ein** Spurwechsel Richtung Innenseite vor der Bremszone (F1-Regel "one move"), max. 2.5 m lateral, nicht später als 50 m vor Bremspunkt. Abbruch sobald Gegner überlappt oder bei Gefahr (Gegner auf Gras).
- Aggression bestimmt Häufigkeit. Gegen Spieler gedeckelt (Fairness).

### 3.5 Bremspunkte lernen statt raten
- Pro Bot (oder pro Strecke+Wetter gespeichert in `localStorage`) eine Tabelle `brakeScale[kurve]` (Start 1.0).
- Nach jeder Kurve auswerten: Rad auf Gras/Kies oder Abweichung > 2 m von der Linie → `brakeScale *= 0.97`; Kurve sauber und Minimal-Speed < 92 % vom Profil → `*= 1.01`. Gedeckelt [0.85, 1.05].
- Vorteil: funktioniert automatisch für Nässe, neue Strecken, Map-Editor-Strecken (Admin-Maps!) ohne Handtuning (`cornerGrip`-Zonen werden überflüssig bzw. Startwert).
- Offline-Variante: vor Release pro Strecke 20 Bot-Runden headless laufen lassen und Ergebnis als JSON mitliefern (Game AI Pro: Monte-Carlo/genetisch über Liniensegmente).

### 3.6 Nässe-Anpassung
- `RacingLine` mit Grip-Parameter instanziieren: `lateralGrip *= weatherGrip`, `brake *= weatherGrip`, `accel *= 0.9`. Bei Abtrocknen: Speed-Profil pro Segment mit `wetness[i]` skalieren (billig: `speed_i * sqrt(gripFaktor_i)`).
- Pfützen meiden: Offset-Kosten erhöhen, wo Pfützen liegen.
- Skill bestimmt, wie gut der Bot den Grip schätzt: `geschätzt = echt * (1 + (1-skill)*rand(-0.08, +0.05))` → schwache Bots sind übervorsichtig oder fliegen ab.

### 3.7 Schwierigkeit ohne Gummiband-Cheat
Heute: `power * (1 + gap/100*0.03)` = Gummiband. Empfehlung (Game AI Pro): Balance über Fahrerkönnen, nicht über Physik-Cheats.
- Skill-Parameter pro Bot: `cornerSkill` (Anteil vom Grip-Limit, 0.88–1.0), `brakeSkill` (Bremspunkt-Spätheit), `throttleSkill` (wie früh Vollgas am Ausgang), `consistency` (Streuung), `racecraft` (Überhol-/Verteidigungs-Nutzwert), `wetSkill`.
- **Biorhythmus**: `skill(t) = base + 0.01*sin(2π t/100 s + phase)` → Feld bleibt gemischt, Spieler erlebt Duelle.
- Fehler: statt `speed += 4` realistische Fehler – Bremspunkt 10–20 m zu spät, Ausgang zu früh Gas (Heck kommt), Kurve zu weit – Häufigkeit aus `consistency`, mehr unter Druck (Auto dicht hinten) und bei Nässe.
- Gummiband höchstens als **Option** ("Aufholhilfe") und dann nur über Skill (±2 %), nie über Motorleistung.

### 3.8 Quellen KI
- Game AI Pro Kap. 38 "An Architecture Overview for AI in Racing Games" (Persona/Skill/Biorhythmus 100 s, Nutzwert-FSM mit Hysterese, Overtake/Defend/Recover, Balance über Fahrphysik statt Gummiband, Offline-Lernen der Linie): https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter38_An_Architecture_Overview_for_AI_in_Racing_Games.pdf
- Weitere freie Kapitel (Track-Repräsentation, PID-Steuerung, Heat Vision): https://gameaipro.com/
- Forza Drivatar / Multi-Line-AI: https://forza.net/news/forza-motorsport-drivatar-changes , https://gamedeveloper.com/design/how-forza-s-drivatar-actually-works , https://learn.microsoft.com/es-es/archive/blogs/research/forza-motorsport-game-engine-drivatar-ai
- TORCS/Speed Dreams Bots (Simplix vorsichtig/konsistent, K1999-Linie, separater Überholplaner): https://sourceforge.net/p/speed-dreams/wiki/ListOfRobots , https://sourceforge.net/p/speed-dreams/wiki/RobotsMain , https://fenix.tecnico.ulisboa.pt/downloadFile/1689244997260665/89378-guilherme-gomes_dissertacao.pdf
- Quellcode Speed Dreams (Simplix-Robot zum Nachlesen): https://forge.a-lec.org/speed-dreams/speed-dreams-code

---

## 4. Schrittliste für den Implementierer

Reihenfolge so gewählt, dass jeder Schritt einzeln spielbar und testbar bleibt.

**Phase 1 – Physik Weg A (1 Tag)**
1. `setWheelMaxSuspensionForce(i, 15000)` in `Vehicle`-Konstruktor. Test: Highspeed-Kompression im Alpenring, kein Durchschlagen.
2. Radlast nach `updateVehicle` speichern (`wheelSuspensionForce`), Lastempfindlichkeit in `applyGrip()`.
3. `Handling.sideStiffness` durch normierte Magic-Formula-Form ersetzen; Parameter in `VehicleConfig`.
4. Reibungskreis: Antrieb/Bremse mit `sqrt(1-(Fy/Fymax)²)` skalieren statt Heuristik-`traction`.
5. Aero: Downforce auf Achsen verteilt, Windschatten.
6. Regressionstest: Rundenzeiten Spieler-Bot (Bot fährt Strecke) vorher/nachher ±3 %; Headless-Tests aus `testbericht` erneut laufen lassen.

**Phase 2 – Wetter Kern (1–2 Tage)**
7. `world/Weather.ts` (Zustand, Seed, Wetness-Raster), Menüoption.
8. Grip-Tabelle nach Wetter + Reifenmischung (`Tires.ts`), Umgebungstemperatur an `Tires`.
9. Asphalt-Shader (dunkler, glatter, Ripples) via `onBeforeCompile`, Wetness-DataTexture.
10. Regen-InstancedMesh (Shader-animiert), Nebel-Anpassung, Gischt in `TireEffects`.
11. Pfützen-Zonen + Aquaplaning; Abtrocknen der Linie.
12. Schnee-Variante (Partikel, Landschaft weiß, Grip-Tabelle).
13. Optional: Kamera-Tropfen/Wischer als Post-Effekt.

**Phase 3 – KI (2 Tage)**
14. Nachbarliste + Nutzwert-FSM (Normal/Overtake/Defend/Follow/Recover) mit Hysterese; bestehende Logik (`planPass`, Seit-an-Seit-Block) dorthin umziehen.
15. Innenlinien pro Kurve + glatte Spurwechsel-Rampen.
16. Bremspunkt-Lernen (`brakeScale` pro Kurve, `localStorage`).
17. Wetter-Anpassung der `RacingLine`.
18. Persona erweitern (Skill-Vektor, Biorhythmus, realistische Fehler), Gummiband zur Option machen.

**Phase 4 – Physik Weg B (optional, 3+ Tage, eigener Branch)**
19. Eigenes Reifenmodell mit Radrotation, Substeps, LSD; Assists neu tunen. Nur mergen, wenn Tastatur-Fahrgefühl mindestens so gut ist wie vorher.

Definition "fertig" je Phase: Build grün, bestehende Tests grün, 3 Strecken × (trocken/nass) je ein Rennen mit 8 Bots ohne Bot-Stillstand, ohne Abflug-Serien, FPS auf Grafikstufe "Mittel" nicht mehr als −10 %.

---

## 5. Risiken

- **Fahrgefühl kippt**: Physik-Umbau verändert alles, was bisher (Assists, Drift, Bot-Speed-Profile, `cornerGrip`-Zonen) getunt wurde. Deshalb Weg A zuerst, Weg B nur im Branch. Alle Konstanten zentral in `VehicleConfig`, damit schnell zurückgedreht werden kann.
- **Rapier-Eigenheiten**: Seitenreibung ist Dämpfung, nicht Kraft (siehe Befund) – Pacejka-Werte lassen sich in Weg A nicht 1:1 übertragen, nur die Kurvenform. Die 6000-N-Grenze kann bestehende Bugs erklären.
- **Stabilität bei 60 Hz**: Eigene Reifenkräfte (Weg B) neigen zu Zittern bei Stillstand und zu Oszillation der Radrotation → Substeps + Niedriggeschwindigkeits-Überblendung zwingend.
- **Bots und Physik gekoppelt**: `RacingLine` nutzt `config.lineGrip`/`1.28` als Querbeschleunigung. Nach Physikänderung muss das neu kalibriert werden (am besten automatisch über Bremspunkt-Lernen bzw. Messfahrt).
- **Performance**: Regenpartikel + Gischt + Spiegelungen auf schwachen Laptops. Partikelzahl an `GraphicsConfig` koppeln, SSR nur Ultra, Kamera-Tropfen abschaltbar.
- **Fairness/Frust**: Aquaplaning und Eis sind schnell unfair. Pfützen nie in Bremszonen auf der Ideallinie, Eis nur als Option. Gischt darf Sicht nicht komplett nehmen (Gegner-Rücklichter immer sichtbar, Nebel-Lichter an).
- **Multiplayer (Supabase)**: Wetter muss per Seed deterministisch sein, Wetness-Raster entweder lokal aus gleichen Inputs simuliert oder periodisch vom Host gesendet; Physik-Änderungen erhöhen sonst Desync.
- **Quellenqualität**: Reibwerttabellen (hpwizard) und Aquaplaning-Faustformel sind Richtwerte; einige Three.js-"Skill"-Dokumente sind Community-Inhalte und zielen auf WebGPU/TSL (r185) – hier gilt WebGL + `onBeforeCompile`, weil das Projekt `WebGLRenderer` und pmndrs `postprocessing` nutzt. Ein Umstieg auf WebGPU ist nicht Teil dieses Plans.
