# Recherche: Lackier-/Design-Editor (three.js r180)

## Fakt aus dem Modell (von Claude geprüft)
- `sports_car.glb`: Knoten `BackWheels`, `FrontWheel_R`, `FrontWheel_L`, `Sports`; Karosserie = EIN Mesh mit 3 Primitiven, Materialien `Atlas`, `Headlights`, `BrakeLight`. Keine getrennten Teile (keine eigene Stoßstange, Haube, Spoiler, Spiegel, Türen).
- `sports_car_white.glb`: Karosserie 5 Primitive mit Materialien `White`, `Windows`, `Grey`, `Headlights`, `TailLights`, `Black`; Räder 2 Primitive. → Lack, Scheiben, Zierteile schon getrennt, gut für den Editor.
- Folge: Abfallende Teile (Stoßstange, Spoiler, Spiegel …) müssen als eigene einfache Meshes zum Modell ergänzt werden.

## Empfehlung: Lackier-Canvas über eine selbst erzeugte zweite UV-Ebene
- Quaternius-Modelle nutzen meist eine Farbpaletten-Textur (jede Fläche zeigt auf einen Farbfleck) → Original-UVs für Aufkleber unbrauchbar. Prüfen: UVs als Dreiecke auf ein Canvas zeichnen (Punkte/Klumpen = Palette).
- Beim Laden Dreiecke nach Farbe in Gruppen sortieren (Lack, Glas, Zierteile, Reifen, Felge) mit `toNonIndexed()` + `addGroup()` + Material-Array → Scheibentönung, Felgenfarbe, nur Lackflächen lackieren.
- `uv1` per Box-Projektion erzeugen: pro Dreieck dominante Normalenachse → Region im 2048²-Atlas (links, rechts, oben, vorn, hinten); `liveryTex.channel = 1`, `colorSpace = SRGBColorSpace`, max. Anisotropie, Regionen 4–8 px mit Grundfarbe auffüllen. Platzieren: `raycaster.intersectObject(body)[0].uv1`.
- DecalGeometry nur als Notlösung (eigener Draw Call pro Aufkleber, Z-Fighting, passt nicht zum Klarlack).

## Lackarten (MeshPhysicalMaterial)
| Art | metalness | roughness | clearcoat / ccRough | extra |
|---|---|---|---|---|
| Glanz | 0 | 0,4 | 1 / 0,03 | – |
| Metallic | 0,7–0,9 | 0,3 | 1 / 0,05 | – |
| Matt | 0 | 0,75 | 0 | – |
| Satin | 0,3 | 0,5 | 0,3 / 0,4 | sheen 0,3 |
| Perleffekt | 0,3 | 0,3 | 1 / 0,05 | iridescence 0,6–1, IOR 1,3–1,8, Dickenbereich [100, 800] |
| Chrom | 1 | 0,05 | 0 | helle Grundfarbe |
- Braucht Environment-Map (im Editor `RoomEnvironment`, im Rennen HDRI). Werte beim Laden setzen, nicht pro Frame (Shader-Neukompilierung). Glas: transparent, Deckkraft 0,4–0,9, kein `transmission`.

## Editor-Bedienung
- Ebenen `{id, type: rect|stripe|circle|text|number|image, region, x, y, rot, sx, sy, color, mirror, font, text}`; Neuzeichnen per Canvas2D (Grund → Zweifarbig → Streifen → Aufkleber → Nummer), `tex.needsUpdate = true`, beim Ziehen per rAF drosseln.
- 2D-Griffe im Canvas bzw. Ziehen direkt auf dem Auto (Raycast-uv1); Spiegeln links/rechts (Text in zweitem Durchgang lesbar halten); Farbwähler + Palette; Rückgängig = JSON-Schnappschüsse.
- Studio: Drehteller mit OrbitControls (autoRotate, kein Pan), RoomEnvironment, ein Schattenlicht, Boden mit ShadowMaterial; ACES oder AgX.
- Vorlagen: Rennstreifen, Seitennummer, Zweifarbig, Teamfarben.

## Speichern & Rennen
- localStorage (~5 MB): `{v:1, finish, colors:{paint, paint2, rim, trim}, tint, kit:{spoiler, rideHeight, rimStyle}, layers:[...]}` + Versionsfeld/Migration; Bilder ≤ 256 px webp oder IndexedDB.
- Vorschaubild: fester Winkel rendern → `toDataURL('image/webp', .8)` direkt nach `render()`, 256×144.
- Rennen: gemeinsame `buildLivery(design, size)`; Spieler 1024², Bots 512²; Material pro Auto klonen; zwischen Rennen `dispose()`.
- Bots: Zufall mit Seed (mulberry32 + Bot-Index) → Vorlage, Farben, Lackart, Nummer.

## Günstige Bodykit-Optionen
- Spoiler: eigenes Flügel-Mesh (Quader + 2 Streben) in Lackfarbe, Größe per scale, an/aus.
- Felgen: Farbe/Metallic der Felgengruppe; Tieferlegung nur optisch (Karosserie −3 bis +5 cm, Physik unverändert); Scheibentönung; Verbreiterung scale.x ≈ 1,03.

Quellen: threejs.org/docs (DecalGeometry, MeshPhysicalMaterial), three.js-Beispiel webgl_decals, github.com/mrdoob/three.js/issues/21187, github.com/marcofugaro/three-projected-material, discourse.threejs.org (Decal-Verzerrung, UV-Canvas), blog.wolfire.com (Decals). Einige API-Details (uv1/channel, TransformControls.getHelper, RoomEnvironment) aus Erfahrung – gegen r180 prüfen.
