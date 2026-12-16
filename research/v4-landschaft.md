# V4 – Abwechslungsreiche Landschaften für Circuit Rush

Stand: 16.12.2026. Recherche für three.js 0.180. Es wurde kein Code geändert und nichts heruntergeladen. Größen und Lizenzen wurden am 16.12.2026 live über die Poly-Haven-API (`api.polyhaven.com/files/<slug>`) und die Poly-Pizza-Modellseiten (HEAD-Request auf die GLB-Datei) geprüft.

## 0. Ist-Zustand (aus `src/world/*`)

- **Landscape.ts**: Für alle Strecken gibt es dasselbe Gelände: Simplex-Hügel, eine Grastextur (Wüste und Stadt nutzen `gravel_floor` mit Farbton) und Vertex-Farben. Als Bäume gibt es überall nur `pine_trees` (in der Wüste prozedurale Palmen). Daher wirken die Strecken gleich.
- **Scenery.ts**: Die Landmarken sind Boxen und Kegel (gleiche Berg-Kegel bei Alpenring und Kesselgrat, Box-Häuser an der Küste, Box-Hochhäuser in der Stadt).
- **Environment.ts**: Ein HDRI (`kloofendal`) oder der prozedurale `Sky`. Der Nebel unterscheidet sich nur nach Tageszeit.
- **Clearance.ts**: Ein boolesches 2-m-Raster bis zur Barrierenlinie (`track.barrier`) plus 1,5 m Rand. Es gibt keine Abstufung nach Objekttyp, keine Sichtlinien und keine Masken für Pit-Lane oder Start.
- **Ursachen, warum Objekte in die Strecke ragen** (gefunden im Code):
  1. In `Scenery.landmarks` werden die **Küstenhäuser** (`track.offset(.64+…, -45-random*35)`), der **Leuchtturm** (`offset(.27, 65)`) und die **Farm** (`offset(.28,-65)`) **ohne `grid.clear`** platziert. Ein anderer Streckenabschnitt, der dort vorbeiläuft, wird also nicht geprüft.
  2. Der 1,5-m-Rand ist für Baumkronen und große Felsen zu klein. Die Footprint-Box der Bäume deckt nur die normierte Modell-AABB ab und hat keinen Sicherheitsabstand pro Typ.
  3. Hecken (24 m lang, gedreht) werden nur mit dem Radius 13 geprüft. Das ist knapp, aber meist ausreichend.
  4. Das Gelände steigt ab 8 m hinter der Barriere an (`smoothstep(clearance, 8, 110)`). Darauf gesetzte große Objekte stehen höher und überragen optisch die Fahrbahn.

## 1. Biom-Konzept pro Strecke

| Strecke (id) | Biom | HDRI / Licht | Boden-Layer (Splat) | Vegetation & Objekte | Horizont / Silhouette |
|---|---|---|---|---|---|
| **Alpenring** (`alpenring`) | Hochalpen, Sommer | `alps_field` (klar, kräftige Sonne) | Gras → Fels ab Neigung >35° → Schnee über Höhe H | Fichten (vorhanden), Birken, Felsen, Holzzäune, Kühe/Heu auf Wiesen, Kuhglocken-Banner | 2–3 Ringe gezackter Gipfel mit Schneekappen, starker Luftperspektiven-Nebel (blau) |
| **Aurelia Speedbowl** (`speed`) | Flaches Hochgeschwindigkeits-Oval, Sonnenblumen-/Feldlandschaft | `sunflowers_puresky` oder bestehendes `kloofendal` | Kurzes Gras, Asphalt-Vorplätze, Kies | Wenige, große Bäume weit weg; viele Tribünen, Werbebanden, Fahnenmasten, Lichtmasten, Zelte im Infield | Flacher Horizont, ferne Windräder/Pappelreihen |
| **Kesselgrat** (`mountain`) | Raues Gebirge, Spätherbst/Schnee | `snowy_hillside` | Fels (Triplanar) dominant, Geröll, Schnee ab mittlerer Höhe, wenig Gras | Verschneite Kiefern, tote Bäume mit Schnee, große Felsbrocken, Schutzzäune, Felswand innen | Hohe, enge Bergwände (Talkessel), Nebel kürzer, Wolkenbank |
| **Hollowmere Park** (`country`) | Englische Hügel-/Parklandschaft, Herbst | `autumn_field_puresky` | Grün-gelbes Gras, Erde/Waldboden, Feldstreifen (Noise-Bänder) | Laubbäume/Birken in Gruppen, Hecken, Weidezäune, Scheune, Windmühle, Heuballen, Kühe | Sanfte Hügelketten, Baumreihen-Silhouette |
| **Mirage Flats** (`desert`) | Wüste bei Nacht | `rogland_clear_night` (Sternenhimmel, Mond) | Sand (Dünen), rissiger Trockenboden, Geröll | Kakteen, Felsen, vereinzelte Palmen an Oase, Lichtmasten mit warmem Licht, Zelte | Tafelberge (Mesas) als Silhouette, sehr weiter dunkler Horizont |
| **Cala Serena** (`coast`) | Mittelmeerküste | `spiaggia_di_mondello` | Sandstrand, Fels an der Klippe, trockenes Gras | Palmen, Pinien/Zypressen-Ersatz (schmale Kiefer), weiße Häuser mit Ziegeldach, Leuchtturm, Bootssteg, Segelboote | Meer mit Wasser-Shader, Landzungen und Inseln als Silhouette |
| **Porto Lumen** (`street`) | Hafenstadt, Dämmerung/Nacht | `neuer_zollhof` (Dämmerung, Stadt) oder `rooftop_night` | Asphalt, Pflaster, Beton | Kenney-Gebäude in der ersten Reihe, prozedurale Blöcke dahinter, Straßenlaternen, Werbetafeln, Metallzäune, Hafenkräne/Boote | Skyline-Impostor (emissive Fenster), Hafenwasser |

## 2. Asset-Shortlist (≈ 27 Dateien, ≈ 20–24 MB nach Konvertierung)

Alle hier aufgeführten Assets sind **CC0** (Stand 16.12.2026, auf der Seite geprüft). Poly Haven ist komplett CC0 (https://polyhaven.com/license). Bei Poly Pizza steht die Lizenz pro Modell: Viele Treffer sind **CC-BY 3.0** und wurden bewusst weggelassen. Vor dem Download sollte man auf der Modellseite noch einmal „CC0 / Public Domain“ prüfen.

### 2a. HDRIs (Poly Haven, 1k .hdr → mit `scripts/convert-sky.mjs` in RGBE-PNG umwandeln)

| Datei | Strecke | Seite | Direkt-URL | Größe (1k HDR) |
|---|---|---|---|---|
| alps_field | Alpenring | https://polyhaven.com/a/alps_field | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/alps_field_1k.hdr | 1,61 MB |
| snowy_hillside | Kesselgrat | https://polyhaven.com/a/snowy_hillside | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/snowy_hillside_1k.hdr | 1,61 MB |
| autumn_field_puresky | Hollowmere | https://polyhaven.com/a/autumn_field_puresky | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/autumn_field_puresky_1k.hdr | 1,09 MB |
| rogland_clear_night | Mirage (Nacht) | https://polyhaven.com/a/rogland_clear_night | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/rogland_clear_night_1k.hdr | 1,69 MB |
| spiaggia_di_mondello | Cala Serena | https://polyhaven.com/a/spiaggia_di_mondello | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/spiaggia_di_mondello_1k.hdr | 1,53 MB |
| neuer_zollhof | Porto Lumen (Dämmerung) | https://polyhaven.com/a/neuer_zollhof | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/neuer_zollhof_1k.hdr | 1,49 MB |
| *(Alternativen)* sunflowers_puresky (Aurelia) 1,48 MB · rooftop_night (Stadt) 1,62 MB · kiara_1_dawn 1,48 MB · qwantani_dusk_2_puresky 1,17 MB · rogland_moonlit_night | | | gleiches URL-Schema `…/hdr/1k/<slug>_1k.hdr` | |

Hinweis: 1k reicht für Reflexionen und das Environment. Wenn das HDRI als sichtbarer Hintergrund dienen soll, wird es mit 1k unscharf. Dann entweder 2k nehmen (≈ 6 MB HDR) oder den Hintergrund aus `Sky`/Farbverlauf plus Silhouetten-Ringen bauen und das HDRI nur als `scene.environment` nutzen. **Empfehlung: Variante 2**, denn sie spart viel Größe.

### 2b. Boden-Texturen (Poly Haven, 1k JPG; nur `diff` + `nor_gl` nötig, `arm`/Displacement weglassen → nach WebP ≈ 0,4–0,9 MB pro Set)

URL-Schema: `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/<slug>/<slug>_{diff,nor_gl,arm}_1k.jpg`

| Slug | Einsatz | Seite | Größe (diff+nor+arm+disp, JPG) |
|---|---|---|---|
| rocky_terrain_02 | Fels-Layer Alpen/Kesselgrat (Triplanar auf Steilhängen) | https://polyhaven.com/a/rocky_terrain_02 | 2,6 MB |
| snow_02 | Schnee-Layer | https://polyhaven.com/a/snow_02 | 1,64 MB |
| sand_01 | Wüstensand (Dünen) | https://polyhaven.com/a/sand_01 | 1,67 MB |
| aerial_beach_01 | Strand Cala Serena | https://polyhaven.com/a/aerial_beach_01 | 0,74 MB |
| dry_ground_rocks | Trockenboden/Geröll Wüste + Kesselgrat | https://polyhaven.com/a/dry_ground_rocks | 2,63 MB |
| forrest_ground_01 | Waldboden/Erde Hollowmere, Alpen | https://polyhaven.com/a/forrest_ground_01 | 2,88 MB |
| *(Alternativen)* aerial_rocks_02 (2,29), aerial_grass_rock (1,96), cobblestone_floor_04 (1,77, Stadt-Pflaster), coast_sand_rocks_02 (3,32) | | | |

Bestehende Texturen (`grass_ground`, `gravel_floor`, `concrete_floor_02`, `asphalt_track`) bleiben als Basis-Layer.

### 2c. Modelle (Poly Pizza, GLB → mit `scripts/convert-models.mjs` in glTF-JSON umwandeln)

Seite: `https://poly.pizza/m/<id>`. Die Direkt-URL ist die GLB auf `static.poly.pizza`.

| Objekt | Strecke(n) | Autor | Seite | Direkt-URL (GLB) | Größe |
|---|---|---|---|---|---|
| Cactus | Mirage | Quaternius | https://poly.pizza/m/HsEJgRLQWX | https://static.poly.pizza/c9bfa77b-fc43-402a-aee4-f34b2581b0f6.glb | 24 KB |
| Palm Tree | Cala Serena, Mirage-Oase | Quaternius | https://poly.pizza/m/A6cKJYFsIb | https://static.poly.pizza/4c17decd-3087-4afe-9611-cfd92cca47cd.glb | 118 KB |
| Palm Tree (Variante) | Cala Serena, Porto Lumen | Quaternius | https://poly.pizza/m/DsrrAYmucG | https://static.poly.pizza/21d44b5b-efef-4abd-96ad-fc59e4ad373b.glb | 116 KB |
| Rocks (Set) | alle Natur-Biome | Quaternius | https://poly.pizza/m/OQvi8PIZ40 | https://static.poly.pizza/c6f65def-08c5-4c81-b17f-f37b171ad911.glb | 6 KB |
| Rock | alle Natur-Biome | Quaternius | https://poly.pizza/m/RtLRqYjfMs | https://static.poly.pizza/87d3dfd2-de47-4b03-b9f1-4c84c2a605b0.glb | 31 KB |
| Pine Tree with Snow | Kesselgrat, Alpenring (oben) | Quaternius | https://poly.pizza/m/17vQv2X5rh | https://static.poly.pizza/1e077c40-f8df-4322-9faf-964faecc5860.glb | 95 KB |
| Dead Tree with Snow | Kesselgrat | Quaternius | https://poly.pizza/m/PILl2nbDNz | https://static.poly.pizza/4cfe60b4-042a-44fa-881d-0a3ed5adce04.glb | 57 KB |
| Birch Tree | Alpenring, Hollowmere | Quaternius | https://poly.pizza/m/k6cozoNfLH | https://static.poly.pizza/f51ba6c2-51e9-43ce-b2a9-ccb0230b55e6.glb | 98 KB |
| Bushes | Hollowmere, Cala Serena, Alpen | Quaternius | https://poly.pizza/m/J2h3HrO356 | https://static.poly.pizza/11bcb3a1-5901-402c-9863-75988b9e21d8.glb | 473 KB |
| Hedge | Hollowmere | Quaternius | https://poly.pizza/m/df8uCl1YpK | https://static.poly.pizza/c9493f96-5158-4a5a-8742-79eaf50676a5.glb | 160 KB |
| Fence (Holz) | Alpen, Hollowmere | Quaternius | https://poly.pizza/m/e02PFKKhbr | https://static.poly.pizza/ee42b0f4-fbcd-425f-804e-02d791bc35f6.glb | 11 KB |
| Metal Fence | Zuschauerzäune, Stadt | Quaternius | https://poly.pizza/m/qWKhREFj7H | https://static.poly.pizza/94d06743-b682-4a86-9bba-499c351282b7.glb | 90 KB |
| Barn | Hollowmere, Alpenring | Quaternius | https://poly.pizza/m/vSqQNA7ez6 | https://static.poly.pizza/e0ecaf1c-bff4-4f30-9a53-0cf0c1c90deb.glb | 129 KB |
| Windmill | Hollowmere, Aurelia | Quaternius | https://poly.pizza/m/WUbU1Nct2W | https://static.poly.pizza/6bf79810-ea32-4451-84e9-221e69020a40.glb | 126 KB |
| Hay | Hollowmere, Alpen | Quaternius | https://poly.pizza/m/Yu8TOERkpw | https://static.poly.pizza/8ab0043c-9a54-47b1-9b46-31b98d2f6ed8.glb | 27 KB |
| Light House | Cala Serena | MaverickFX | https://poly.pizza/m/KRebJXIRb8 | https://static.poly.pizza/b636f408-b481-4316-8fd5-cf6b784be2f3.glb | 279 KB |
| Sail Boat | Cala Serena, Porto Lumen | Quaternius | https://poly.pizza/m/BgSZXwmm7k | https://static.poly.pizza/b1d42c7e-152a-4d56-a754-cca000a5abad.glb | 58 KB |
| Dock Long | Cala Serena, Porto Lumen | Quaternius | https://poly.pizza/m/bN9Oz3niNm | https://static.poly.pizza/4c55ba08-c218-4526-bfdc-3f6a0a2b7e7f.glb | 93 KB |
| Skyscraper | Porto Lumen | Kenney | https://poly.pizza/m/XST1j6kYsL | https://static.poly.pizza/2bd81cbf-3d1b-4b64-935a-bc8f42896c16.glb | 31 KB |
| Large Building | Porto Lumen | Kenney | https://poly.pizza/m/ppwtREejXg | https://static.poly.pizza/b946d1a0-babe-4249-9964-5c3368f706d5.glb | 144 KB |
| Small Building | Porto Lumen, Cala Serena | Kenney | https://poly.pizza/m/gyjF60t7CG | https://static.poly.pizza/23f5c878-1de4-4816-b227-9fc79adb6216.glb | 45 KB |
| Street Light | Porto Lumen, Mirage | Quaternius | https://poly.pizza/m/nFwrlcLvM5 | https://static.poly.pizza/9a8aac3e-d1ee-4860-b294-edca62ef50be.glb | 11 KB |
| Ad Board | alle (Werbebanden) | Uykucukoala | https://poly.pizza/m/8G0qJ84VDS | https://static.poly.pizza/8e408f0c-0bf9-4c89-bb6b-782a4b5c0b9d.glb | 24 KB |
| Tent | Aurelia-Infield, Mirage | Kenney | https://poly.pizza/m/LrTs3hVGXv | https://static.poly.pizza/559b06c1-dd7f-46ef-ad2a-c7a6b845b4ef.glb | 21 KB |
| Mountains | Silhouetten (Alpen/Kesselgrat) | Quaternius | https://poly.pizza/m/w9VBrh7Nz0 | https://static.poly.pizza/37567fee-ed12-4122-a1ae-ffe14b378739.glb | 154 KB |

Optional (CC0, geprüft): Cow 331 KB (https://poly.pizza/m/5XSc2Fka3F), Cruise Ship 62 KB (https://poly.pizza/m/yq9EKmEmfC), Birch Tree with Snow 105 KB (https://poly.pizza/m/R4NgnzZHcK), Flag 14 KB (https://poly.pizza/m/FuOkF3WBrx), Traffic Barrier 26 KB (https://poly.pizza/m/cM3aJPU9NS), Barn (CreativeTrio) 254 KB (https://poly.pizza/m/A6UkPq33aZ).

**Bewusst nicht aufgenommen:**
- Poly-Haven-Modelle wie Bäume (`fir_tree_01` 487 MB, `island_tree_01` 66 MB) und Felsen (`boulder_01` 5,8 MB) sind zu schwer und stilistisch zu realistisch neben den Low-Poly-Autos.
- Für die Treffer zu Tribünen und Billboards auf Poly Pizza gilt CC-BY 3.0 (z. B. „Stadium Seats“, „Billboard“, „Track Kit“). Sie wurden weggelassen, damit kein Attributionszwang entsteht.
- **Tribünen, Marshal-Posten, Debris-Fence und Werbetafeln baut man besser prozedural.** `paddock()` erzeugt die Tribünen bereits aus Boxen. Die Werbeflächen bekommen eine CanvasTexture mit Fantasie-Sponsoren (keine echten Marken).
- Alternative für Racing-Deko: das **Kenney Racing Kit** (110 Assets, CC0, https://kenney.nl/assets/racing-kit). Es ist nur als ZIP über die Seite erhältlich, ohne stabile Direkt-URL.

### Budget

| Gruppe | Dateien | geschätzt nach Konvertierung |
|---|---|---|
| 6 HDRIs als RGBE-PNG 1k | 6 | ≈ 7–9 MB |
| 6 Textur-Sets (diff + nor, WebP) | 12 | ≈ 6–8 MB |
| ~24 Modelle (glTF-JSON, Base64 ≈ +33 %) | 24 | ≈ 3,5 MB |
| **Summe** | | **≈ 17–21 MB** (unter 30 MB). Pro Strecke werden nur die Assets des eigenen Bioms geladen (≈ 3–5 MB). |

## 3. Techniken (three.js 0.180)

### 3.1 Terrain-Splatting nach Höhe und Neigung
- Auf `MeshStandardMaterial` mit `onBeforeCompile` (oder TSL/`NodeMaterial`, falls WebGPU geplant ist) aufsetzen. Gewichte pro Layer:
  - `wRock = smoothstep(0.55, 0.75, 1.0 - normal.y)` für die Neigung
  - `wSnow = smoothstep(Hs - 8, Hs + 8, worldPos.y + noise*6) * (1 - wRock*0.7)`
  - `wSand/wDirt` über Noise-Maske plus Distanz zur Strecke (Erde/Abrieb nahe der Strecke)
  - Gras bekommt den Rest.
- **Anti-Tiling:** pro Layer zwei UV-Skalen mischen (z. B. 1/4 m und 1/37 m), dazu eine Makro-Farbvariation per Low-Frequency-Noise. Das ist der wichtigste Hebel gegen den „samey“-Eindruck.
- **Triplanar-Mapping** nur für den Fels-Layer, sonst werden die Texturen an steilen Hängen gestreckt.
- Gewichte alternativ einmalig auf der CPU in eine Splat-Map (RGBA-DataTexture, 512²) backen, wie es Unity/Unreal-Terrain tun. Das ist billiger im Fragment-Shader und erlaubt manuelles Malen der Maske (z. B. Kiesbett, Pit-Bereich).
- Quellen: Splat-Map-Ansatz in `fabiodr/terra` (https://github.com/fabiodr/terra), Grass/Terrain von Al Ro (https://al-ro.github.io/projects/grass).

### 3.2 Ferne Berg-Silhouetten / Impostors
- Statt 35 gleicher Kegel 2–3 **konzentrische Ringe** (Radius z. B. 900/1400/2000 m), jeder als *eine* BufferGeometry: Höhe = `ridgedNoise(angle)`, oben Schnee per Vertex-Farbe.
- Jeder Ring wird weiter in Richtung Nebelfarbe getönt (Luftperspektive). Das ergibt sofort Tiefe.
- Material `fog: false` mit selbst gemischter Nebelfarbe, damit die Ringe außerhalb von `fog.far` nicht verschwinden.
- Biom-Varianten:
  - Alpen: zackig, hoch, Schnee
  - Kesselgrat: sehr nahe Wände, die den Talkessel bilden
  - Wüste: flache Mesas mit Plateau (Noise quantisiert)
  - Küste: Inseln und Landzungen auf dem Meer
  - Stadt: Skyline-Ring aus Boxen mit emissiver Fenster-Textur
- Alternative: das Quaternius-Modell „Mountains“ instanziert und mit Zufallsskalierung einsetzen.

### 3.3 Instanzierte Vegetation mit LOD und Windbewegung
- Pro Modell-Mesh ein `InstancedMesh` (gibt es bereits in `instances()`). Neu: die Instanzen in Chunks (z. B. 128 m Kacheln) aufteilen, damit Frustum-Culling greift (`boundingSphere` pro Chunk berechnen).
- **LOD:** Nah wird das Modell gezeigt, ab ~250 m ein Kreuz-Billboard (2 Quads, Textur aus dem Modell vorgerendert) oder die Instanz wird einfach ausgeblendet. three.js hat `LOD` nur für Einzelobjekte, für Instanzen entscheidet man pro Chunk. `BatchedMesh` (seit r159) ist eine Alternative mit eigener Sichtbarkeit pro Instanz.
- **Windbewegung:** im Vertex-Shader per `onBeforeCompile`, z. B. `offset = sin(time*1.7 + instancePos.x*0.13 + instancePos.z*0.11) * 0.08 * pow(position.y, 2)`. Die Bewegung wächst mit der Höhe, die Phase hängt von der Instanzposition ab. Für Palmen mehr Amplitude an der Krone, für Kakteen keine.

### 3.4 Gras-Karten nahe der Strecke
- 20–40 k instanzierte Quads (3 Kreuz-Quads pro Büschel), alpha-getestet, im Band **2–25 m hinter der Barrierenlinie** und nur dort, wo der Splat-Layer „Gras“ ist.
- Die Dichte fällt mit dem Kameraabstand ab: im Shader per Hash verwerfen, ab ~60 m Alpha auf 0.
- Referenzen: „Simple instanced grass example“ (https://discourse.threejs.org/t/simple-instanced-grass-example/26694), Al Ro.

### 3.5 Wasser-Shader (Cala Serena, Porto Lumen)
- `three/addons/objects/Water.js` (Normal-Map `waternormals.jpg` aus den three.js-Beispielen, MIT) liefert Reflexion und Wellen. Es kostet aber einen zusätzlichen Render-Pass, deshalb nur bei Grafik-Stufe „hoch“.
- **Günstige Standard-Variante:** eigenes `MeshStandardMaterial` mit zwei gegeneinander scrollenden Normal-Maps, `roughness 0.05`, `envMap` aus dem HDRI und Fresnel über `onBeforeCompile`.
- Uferschaum: Terrainhöhe in eine Höhen-Textur backen und im Wasser-Shader `smoothstep(0, 1.5, waterY - terrainY)` als weißes Band rendern.

### 3.6 Prozedurale Stadt (Porto Lumen)
- Blöcke aus einem Grundraster parzellieren; Lots nur dort, wo `distanceToBarrier > 6 m` ist. Die erste Reihe (6–40 m) besteht aus Kenney-Modellen mit „Large/Small Building“-Variation. Dahinter stehen instanzierte Boxen mit Fenster-Atlas (gibt es schon). Die Höhe steigt zum „Zentrum“ hin (Noise plus Distanz).
- Fassaden-Variation über `instanceColor` und 2–3 Fenster-Atlanten. Mit dem Nacht-HDRI emissiv.
- Straßenlaternen alle 25–30 m hinter der Mauer, Werbetafeln an Geraden.

### 3.7 Scatter: Poisson-Disk plus Exclusion-Masken
- **Bridson Poisson-Disk** (O(n), Minimalabstand `r` pro Layer) ersetzt das jetzige „zufälliger Terrain-Vertex“. Dadurch wirkt die Verteilung natürlich und ohne Klumpen auf Vertex-Raster. Für Wälder wird Poisson mit Cluster-Noise kombiniert (nur akzeptieren, wenn `noise(x,z) > Schwelle`).
- **Clearance v2 = Distanzfeld statt Bool-Raster:** Float32-Raster (2 m Zellen) mit dem *Abstand zur Barrierenlinie*, einmal pro Strecke berechnet (Brute-Force über die Samples oder Jump-Flooding). Dazu Bit-Masken pro Zelle:
  - `PIT` (Boxengasse ± 20 m)
  - `START` (Start/Ziel ± 85 m, gibt es schon im Code)
  - `SIGHT` (Sichtlinie in Kurven)
  - `WATER`
  - `RESERVED` (Landmarken wie Leuchtturm/Farm, damit kein Baum darin steht)
- **Sichtlinien-Maske:** Für jede Kurve (Krümmung > Schwelle) die Sehne vom Bremspunkt (t − 0,02) bis zum Kurvenausgang (t + 0,02) auf der Innenseite rastern. Dort sind nur Objekte unter 1 m Höhe erlaubt (Gras, kleine Steine).
- **Regel-Check pro Objekt:** `dist(center) − footprintRadius ≥ rule.minDist` **und** keine verbotene Maske im Footprint. Alle Objekte, auch Landmarken, laufen durch dieselbe `place()`-Funktion. Damit ist Ursache 1 aus Abschnitt 0 behoben.
- **Ground-Snapping:** `heightAt(x,z)` einmal aus `landscape()` exportieren (die Dreiecks-Interpolation in `roadside()` existiert schon). Die Basis eines Objekts wird auf das *Minimum* der Höhen an 4 Footprint-Ecken gesetzt, damit es nicht schwebt, und dann um 0,1–0,3 m eingesenkt. Nur Felsen werden an der Normalen ausgerichtet. Bäume bleiben senkrecht, und bei Neigung > 30° wird nicht platziert.

## 4. Platzierungsregeln (Strecken-Design)

**Hintergrund aus der realen Praxis:**
- **FIA Appendix O** regelt Auslaufzonen, Barrieren, Marshal-Posten und Zuschauerschutz: https://www.fia.com/sites/default/files/appendix_o_2023_published_31.08.2023.pdf
- **FIA Standard 3502-2018** regelt die Debris-Fences (Fangzäune vor Zuschauern): https://www.fia.com/sites/default/files/fia_standard_3502-2018_debris_fences.pdf
- Die **FIA Temporary Venue Safety Guidelines** verlangen eine Pufferzone zwischen der Begrenzung des Wettbewerbsbereichs und dem Zuschauerbereich: https://www.fia.com/sites/default/files/temporary_motorsport_venue_safety_guidelines.pdf

**Prinzipien, die sich daraus ableiten:**
- Zwischen Fahrbahn und Zuschauern gibt es zwei Schutzlinien: zuerst die Barriere, dann den Zaun bzw. die Pufferzone.
- In der Auslaufzone stehen keine festen Hindernisse.
- Marshal-Posten stehen so, dass jeder Posten den nächsten sieht und alle Streckenabschnitte überwacht werden. Sie stehen hinter der Barriere, bevorzugt vor Kurven.
- Tribünen stehen an Bremszonen und Haarnadeln (Überholpunkte) sowie an Start/Ziel, immer hinter Barriere und Fangzaun.
- Werbebanden stehen direkt an der Barriere und sind zur Kamera bzw. zum Fahrer ausgerichtet, besonders an Geraden und Kurveneingängen.

Die konkreten Meter-Werte unten sind **abgeleitete Spielwerte** (Game-Scale), keine Zitate aus dem FIA-Regelwerk. Die PDF-Texte konnten nicht maschinell ausgelesen werden.

Gemessen wird **ab der Barrierenlinie `track.barrier(t, side)`** (Ende von Kies und Auslauf) bis zur nächsten Kante des Objekt-Footprints, nicht bis zum Mittelpunkt.

| Objekttyp | Min.-Abstand hinter Barriere | Max. | Zusätzliche Regeln |
|---|---|---|---|
| Reifenstapel / Barrieren-Deko | 0 m (direkt an der Linie, außen) | 1 m | nur außen an Kurven und an Mauern; nie auf Kies |
| Werbebande (Ad Board) | 0,5 m | 2 m | Geraden und Bremszonen, Höhe ≤ 2,5 m, Front zur Strecke, nicht in der Sichtlinien-Maske |
| Debris-Fence / Fangzaun | 0,5 m | 2 m | nur vor Tribünen und Zuschauerzonen |
| Marshal-Posten | 1 m | 4 m | alle 250–400 m Strecke, bevorzugt 50–100 m *vor* Kurven, abwechselnd links/rechts; Sichtkontakt zum nächsten Posten |
| Streckenlaterne / Lichtmast | 3 m | 8 m | Abstand 25–40 m entlang der Strecke |
| Tribüne | 8 m | 25 m | Bremszonen vor Haarnadeln, Start/Ziel; Fangzaun davor; nicht auf der Pit-Seite |
| TV-/Kameraturm | 6 m | 15 m | Außenseite von Kurven, Höhe ≤ 8 m |
| Gras-Karten / Bodendecker | 1 m | 25 m | Höhe < 0,6 m, in der Sichtlinien-Maske erlaubt |
| Busch / Hecke | 4 m | – | innen an Kurven nur außerhalb der Sichtlinien-Maske |
| kleiner Fels (< 1 m) | 3 m | – | darf in die Sichtlinie |
| großer Fels / Felsbrocken | 10 m + Radius | – | Kesselgrat-Felswand ≥ 15 m |
| Kaktus | 6 m | – | Mirage, Gruppen von 2–5 |
| Palme | 8 m + Kronenradius | – | an der Küste bevorzugt Strand-Layer |
| Baum (Laub/Nadel) | 12 m + Kronenradius | – | außen an Kurven ≥ 20 m; im Start-Bereich ± 85 m keine Bäume (bereits im Code) |
| Wohnhaus / Scheune | 20 m | – | Front zur Strecke, ebener Grund (Neigung < 10°) |
| Stadtgebäude (Porto Lumen) | 6 m (hinter der Mauer) | – | Lots auf Raster, Sichtlinie in Kurven frei |
| Weidezaun | 10 m | – | parallel zur Strecke oder zu Feldgrenzen |
| Tiere (Kühe) | 30 m | – | nur auf Gras-Layer, flach |
| Boote / Steg | nur auf Wasser bzw. am Ufer | – | ≥ 20 m zur Barriere |
| Landmarke (Leuchtturm, Windmühle) | 40 m | – | gezielt als Blickfang am Ende einer Geraden, Zelle als `RESERVED` markieren |
| Pit-Bereich | Pit-Seite von `pitLane.entryT − 20 m` bis Ausfahrt + 20 m | – | nur Pit-Gebäude (paddock) |

## 5. Umsetzungsschritte (für Codex)

1. **Biom-Konfiguration** `src/world/biomes.ts` anlegen. Ein Eintrag pro Track-ID mit:
   - `hdri` und Nebelfarbe/-distanzen
   - Silhouetten-Typ
   - Splat-Layer (Textur, Höhen-/Neigungsbereich, Tönung)
   - Scatter-Layern `{ model, density, poissonR, minDist, maxDist, slopeMax, heightRange, scale, clusterNoise, windAmp }`

   Die hartcodierten `id === '…'`-Zweige in `Landscape.ts` und `Scenery.ts` werden dadurch ersetzt.
2. **Clearance v2** (`Clearance.ts`): Distanzfeld plus Masken (PIT, START, SIGHT, WATER, RESERVED) und eine zentrale Funktion `place(footprint, rule)`. **Alle** Objekte inklusive Küstenhäuser, Leuchtturm und Farm laufen darüber.
3. **`heightAt(x,z)`** aus `landscape()` exportieren. Ground-Snapping wie in 3.7 beschrieben. Die doppelte Dreiecks-Interpolation in `roadside()` wird dadurch ersetzt.
4. **Poisson-Disk-Scatter** (Bridson, seeded `random`) pro Layer, mit Chunking für das Culling.
5. **Terrain-Splat-Material** (`onBeforeCompile`): 3–4 Layer, Höhe/Neigung/Noise, Doppel-UV gegen Tiling, Triplanar für Fels.
6. **Silhouetten-Ringe** ersetzen die Kegel-Berge in `Scenery.landmarks`.
7. **Wind-Shader** für Vegetation; **Gras-Karten** nahe der Strecke (nur ab Grafik-Stufe „mittel“).
8. **Wasser** für Cala Serena und Porto Lumen (günstige Variante als Standard, `Water.js` nur bei „hoch“).
9. **Renn-Deko:**
   - prozedurale Werbebanden mit CanvasTexture (fiktive Sponsoren)
   - Marshal-Posten
   - Fangzaun vor Tribünen
   - zusätzliche Tribünen an den 2 stärksten Bremszonen. Diese ergeben sich aus der Krümmung: Maximum von |κ| mit langer Gerade davor.
10. **Asset-Pipeline:**
    - Download der Liste aus Abschnitt 2
    - `node scripts/convert-models.mjs` (GLB → glTF-JSON)
    - `node scripts/convert-sky.mjs` (HDR → RGBE-PNG)
    - Texturen nach `.webp` konvertieren
    - `public/assets/CREDITS.md` ergänzen (Titel, Autor, Link, CC0)
    - Assets **pro Biom lazy laden**
11. **Automatischer Test** (headless): Für jede Strecke werden alle Instanz-Bounding-Boxes gegen das Distanzfeld geprüft. Bei Abstand < `rule.minDist` schlägt der Test fehl. Dazu ein Debug-Overlay (Taste), das Masken und Distanzfeld einfärbt.
12. **Performance-Budget pro Strecke:** ≤ 150 Draw-Calls Landschaft, ≤ 300 k Dreiecke sichtbar, Gras-Karten auf „niedrig“ aus. Mit dem bestehenden `graphics`-Preset koppeln.
