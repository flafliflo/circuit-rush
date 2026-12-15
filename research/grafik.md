# Recherche: Realistischere Grafik (three.js r180, 60 FPS)

Renderer: bei WebGLRenderer bleiben (postprocessing, N8AO, CSM sind WebGL-reif).

1. **Umgebungslicht/IBL (größter Gewinn, keine Assets):** Sky in `scene.environment` via `PMREMGenerator.fromScene` (einmalig, nicht pro Frame). Sky: rayleigh 3, mieCoefficient 0.025, mieDirectionalG 0.7. Optional 1k-HDRI von Poly Haven mit `HDRLoader` (three/addons/loaders/HDRLoader.js), `EquirectangularReflectionMapping`. ACES, Exposure 0.85.
2. **Auto-Materialien (aus webgl_materials_car):** Lack `MeshPhysicalMaterial({metalness:1, roughness:0.5, clearcoat:1, clearcoatRoughness:0.03})`; Chrom metalness 1/roughness 0.1–0.2; Glas günstig `transparent, opacity .3, roughness .05, metalness .9`; Gummi 0x111111 roughness .9; Lichter emissive 2–5 (Bremslicht stärker beim Bremsen). Physical nur fürs Auto. Kontaktschatten-Plane unter dem Auto (MultiplyBlending, Radialgradient-Canvas).
3. **Auto-Geometrie:** A) CC0-glTF (Kenney Car/Racing Kit, Quaternius LowPoly Cars) mit GLTFLoader, Materialien per Mesh-Name tauschen. B) prozedural: Seitenprofil als `Shape` → `ExtrudeGeometry` mit Bevel (0.08, 3 Segmente), Felgen mit Speichen via `mergeGeometries`.
4. **Post-Processing (pmndrs `postprocessing`):** Renderer `antialias:false, stencil:false, depth:false, powerPreference:'high-performance'`; `EffectComposer({frameBufferType: HalfFloatType})`; `renderer.toneMapping = NoToneMapping` + `ToneMappingEffect(ACES_FILMIC)` am Ende. RenderPass → N8AOPostPass (`n8ao`, Performance-Modus, halfRes, aoRadius 1–2, intensity 2–3) → ein EffectPass mit SMAA(HIGH), Bloom(mipmapBlur, threshold 1.0, intensity .6), Vignette(.3/.5), HueSaturation/BrightnessContrast (~.1), ChromaticAberration ∝ Tempo. Kein DOF, kein Motion Blur.
5. **Schatten:** `CSM` (three/addons/csm/CSM.js): 3 Kaskaden, maxFar 300, practical, 2048, fade, `setupMaterial` für alle Materialien, `update()` pro Frame. Günstiger: eine Shadow-Map 2048, ±40 m, folgt dem Auto, bias -0.0005, normalBias .02.
6. **Straße/Terrain:** Asphalt mit map/normalMap/roughnessMap, RepeatWrapping, max. Anisotropie (prozedural per Canvas + Sobel-Normalmap oder CC0-Set). Überhöhung 2–5° in Kurven. Terrain: PlaneGeometry 200×200 mit SimplexNoise, an der Strecke flach; Vertex-Farben Gras/Erde.
7. **Vegetation:** bessere Bäume (gestapelte, gejitterte Kegel oder Kenney/Quaternius), Farbe/Größe pro Instanz; Grashalme als InstancedMesh nur nahe der Strecke mit Wind per onBeforeCompile; Billboards in der Ferne.
8. **Effekte:** Reifenrauch (Pool ~200 Instanzen, Radialgradient, depthWrite false, 1–2 s Lebensdauer), Staub auf Gras, Bremsspuren als Ringpuffer (~2000 Segmente, polygonOffset -4, Ausblenden), emissive Scheinwerfer.

Neue npm-Pakete: `postprocessing`, `n8ao`.

Quellen: threejs.org/docs (CSM, PMREMGenerator, MeshPhysicalMaterial), three.js-Beispiele webgl_materials_car / webgl_shaders_sky, github.com/pmndrs/postprocessing, github.com/N8python/n8ao, kenney.nl/assets/car-kit, kenney.nl/assets/racing-kit, opengameart.org/content/lowpoly-cars, discourse.threejs.org (Gras, Rauch).
