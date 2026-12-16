# Etappe C - Landschaft und Platzierung

## Ladevolumen pro Strecke

Dateigrössen aus dem Produktionsbuild in MB (1 MB = 1 000 000 Byte). Die Biomspalten enthalten die streckenspezifischen Dateien. Die Gesamtwerte enthalten auch die 10.200 MB gemeinsamen Modelle und Texturen bei leerem Cache. HTML, CSS, JavaScript und HTTP-Kompression sind ausgenommen. Bereits geladene Dateien werden bei einem Streckenwechsel wiederverwendet.

| Strecke | Biom niedrig | Biom mittel/hoch | Gesamt niedrig | Gesamt mittel/hoch |
|---|---:|---:|---:|---:|
| alpenring | 2.563 | 4.984 | 12.763 | 15.184 |
| speed | 4.261 | 4.261 | 14.461 | 14.461 |
| street | 1.973 | 2.695 | 12.173 | 12.895 |
| mountain | 2.097 | 3.972 | 12.297 | 14.172 |
| country | 2.171 | 3.265 | 12.370 | 13.465 |
| desert | 2.231 | 3.674 | 12.431 | 13.874 |
| coast | 2.979 | 3.996 | 13.179 | 14.196 |

## Neue Dateien in `dist/assets/`

Die 45 Dateien entsprechen bytegenau den Dateien in `public/assets/`. Zusammen belegen sie 15885613 Byte. Die prozeduralen Banden und Bergsilhouetten benötigen die ebenfalls konvertierten Modelle `ad_board.json` und `mountains.json` zur Laufzeit nicht.

| Pfad | Bytes |
|---|---:|
| hdri/alps_field_1k_rgbe.png | 1410891 |
| hdri/autumn_field_puresky_1k_rgbe.png | 688860 |
| hdri/neuer_zollhof_1k_rgbe.png | 1203560 |
| hdri/rogland_clear_night_1k_rgbe.png | 1638044 |
| hdri/snowy_hillside_1k_rgbe.png | 1232183 |
| hdri/spiaggia_di_mondello_1k_rgbe.png | 1246121 |
| models/ad_board.json | 29473 |
| models/barn.json | 167927 |
| models/birch_tree.json | 128700 |
| models/bushes.json | 627623 |
| models/cactus.json | 31397 |
| models/dead_tree_with_snow.json | 74973 |
| models/dock_long.json | 122255 |
| models/fence_holz.json | 13696 |
| models/hay.json | 35809 |
| models/hedge.json | 212520 |
| models/large_building.json | 190125 |
| models/light_house.json | 369081 |
| models/metal_fence.json | 117773 |
| models/mountains.json | 204141 |
| models/palm_tree.json | 156316 |
| models/palm_tree_variante.json | 153582 |
| models/pine_tree_with_snow.json | 125501 |
| models/rock.json | 39956 |
| models/rocks_set.json | 7105 |
| models/sail_boat.json | 74795 |
| models/skyscraper.json | 39478 |
| models/small_building.json | 57908 |
| models/street_light.json | 13451 |
| models/tent.json | 27714 |
| models/windmill.json | 163874 |
| textures/aerial_beach_01_diff_1k.jpg | 115382 |
| textures/aerial_beach_01_nor_gl_1k.jpg | 262878 |
| textures/cobblestone_floor_04_diff_1k.jpg | 356938 |
| textures/cobblestone_floor_04_nor_gl_1k.jpg | 365415 |
| textures/dry_ground_rocks_diff_1k.jpg | 499500 |
| textures/dry_ground_rocks_nor_gl_1k.jpg | 548797 |
| textures/forrest_ground_01_diff_1k.jpg | 465059 |
| textures/forrest_ground_01_nor_gl_1k.jpg | 629022 |
| textures/rocky_terrain_02_diff_1k.jpg | 293261 |
| textures/rocky_terrain_02_nor_gl_1k.jpg | 344928 |
| textures/sand_01_diff_1k.jpg | 316712 |
| textures/sand_01_nor_gl_1k.jpg | 394660 |
| textures/snow_02_diff_1k.jpg | 241088 |
| textures/snow_02_nor_gl_1k.jpg | 447141 |

## Weitere geänderte und neue Dateien

- `src/main.ts`
- `src/core/Game.ts`
- `src/render/Assets.ts`
- `src/render/Pipeline.ts`
- `src/world/biomes.ts`
- `src/world/Clearance.ts`
- `src/world/Environment.ts`
- `src/world/Horizon.ts`
- `src/world/Instances.ts`
- `src/world/Landscape.ts`
- `src/world/Scenery.ts`
- `src/world/Vegetation.ts`
- `tests/landscape.test.ts`
- `scripts/convert-models.mjs`
- `scripts/convert-sky.mjs`
- `public/assets/CREDITS.md`
- `ETAPPE-C.md`

## Kontrolle im Spiel

V schaltet die Karte ein und aus. Gelb markiert reservierte Grundflächen, Rot die Boxengasse, Rosa den Startbereich, Violett die Sichtlinien und Blau das Wasser. Der Grünton nimmt mit dem Abstand zur Strecke zu.

Die Tests prüfen die Instanzen aller sieben Strecken in drei Grafikstufen. Pro Kombination werden 100 Kamerapositionen entlang der Runde ausgewertet. Die Geometriegrenzen gelten vor dem Frustum-Culling und ohne zusätzliche Schattenpässe. Für die Bildrate auf Niedrig ist ein Vergleich auf derselben GPU erforderlich.

Bei einer Sichtfahrt besonders auf die Höhe der Banden an Mauern, Vegetation auf Böschungen, Sichtkontakt zwischen Streckenposten, die Wasserlinie am Steg, Beleuchtung bei Nacht, Schneedecke und das Einblenden der Vegetation achten.
