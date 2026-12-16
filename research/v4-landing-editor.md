# Circuit Rush v4 – Landing Page, Strecken-Editor, Prompt-zu-Strecke, Moderation

Recherche-Stand: 16.12.2026. Grundlage: `circuit-rush/src/tracks/*.ts` (Format `TrackDefinition`), `src/ui/Menus.ts`, `src/ui/styles.css`, Screenshots in `testbericht/bilder/`. Es wurde kein Code geändert.

---

## 0. Ausgangslage (Ist-Stand)

- **Look:** Low-Poly-3D (three.js + Rapier), dunkles Navy-UI (`#070d15`…`#172331`), Akzentfarbe Lime `#ceff32`, kursive, schräg gestellte Buttons (`skew(-8deg)`), riesige kursive Headline in Arial Black. HUD mit Position/Runde, Rundenzeiten, Tacho, Minimap. Sieben Strecken mit Themen (Alpen, Pinienpark, Hafenstadt bei Nacht, Hochgebirge, Hügelland, Wüste bei Flutlicht, Steilküste).
- **Streckenformat:** `TrackDefinition` mit ~20–25 Kontrollpunkten `[x, y, z]` (y = Höhe), geschlossene **centripetal Catmull-Rom**-Kurve (`Track.ts`). Alle Zonen werden über den normalisierten Kurvenparameter `t ∈ [0,1)` adressiert; Bereiche dürfen über 0 „umbrechen" (z. B. `overtaking: { from: 0.93, to: 0.08 }`).
- **Build:** Vite 7, `base: './'`, ein Einstiegspunkt `index.html`, Rapier als eigener Chunk (groß, `chunkSizeWarningLimit: 3200`). Deploy per GitHub Actions auf `https://flafliflo.github.io/circuit-rush/`.
- **Konsequenz:** Heute lädt jeder Besucher sofort die komplette 3D-Engine + Physik (mehrere MB). Die Landing Page muss davon entkoppelt werden.

---

## 1. Landing Page

### 1.1 Was gute Indie-Game-Landing-Pages enthalten (Recherche)

- **Genau eine Haupt-Aktion über dem Falz** (Xsolla, Kenney): bei uns „Jetzt spielen". Alles andere ist sekundär.
- **Hero mit bewegtem Gameplay** (Trailer 30–90 s oder Loop) statt statischer Grafik; mindestens 3 hochaufgelöste Screenshots (Buildbox, gamedeveloper.com).
- **Wiedererkennbarer Titel/Logo**, kurze Ein-Satz-Beschreibung, darunter Features, Galerie, Steuerung.
- **PolyTrack auf itch.io** (direkter Vorbild-Konkurrent, ebenfalls three.js-Browser-Racer): Titel → „Run game"-Button sofort darunter → Kurzbeschreibung → getrennte Steuerungslisten für Spiel und Editor → Community-Links → Credits/Lizenzen der Musik und „Made with"-Liste (Blender, three.js, …). Strecken werden als Text-Code geteilt.
- **Slow Roads, Drift Hunters, Polytrack** auf Portalen (Poki, CrazyGames): Spiel startet in 1 Klick, keine Registrierung, „läuft im Browser, kein Download" wird prominent genannt.
- **Footer:** Press-Kit/Kontakt, Credits, Rechtliches.

### 1.2 Abschnittsliste mit Textvorschlägen (Deutsch)

| # | Abschnitt | Inhalt / Copy-Vorschlag |
|---|-----------|-------------------------|
| 1 | **Header** (sticky, schmal) | Logo „CIRCUIT RUSH" links; rechts Anker: *Strecken · Features · Steuerung · FAQ*, Button **„Jetzt spielen"** (Lime). |
| 2 | **Hero** | Hintergrund: stummes, geloopt abgespieltes Gameplay-Video (WebM/AV1 + MP4-Fallback, `poster`-Bild = `12-fahren-121kmh.jpg`, `preload="none"` auf Mobil). Kicker: *BROWSER-RACING · KOSTENLOS · OHNE DOWNLOAD*. Headline: **„Vollgas. Direkt im Browser."** Unterzeile: *Sieben Strecken von den Alpen bis zur Hafenstadt bei Nacht. Reifen, Schaden, Boxenstopps – und sechs Gegner, die nicht auf dich warten.* CTA: **„Jetzt spielen"** (primär) + sekundärer Textlink *„Strecken ansehen ↓"*. Kleingedruckt: *Läuft in Chrome, Edge, Firefox und Safari. Tastatur oder Gamepad.* |
| 3 | **Feature-Raster** (6 Kacheln, je Icon + 1 Satz) | **Echte Fahrphysik** – *Gewichtsverlagerung, Grip-Grenze, Driften mit der Handbremse.* · **Reifen & Boxenstopp** – *Soft, Medium, Hard: Verschleiß wählst du, die Box rettet dich.* · **Schaden** – *Mauerkontakt kostet – optisch oder voll.* · **Kluge Gegner** – *Bis zu 7 Bots in drei Stufen.* · **Garage** – *Lackiere dein Auto im Design-Editor.* · **Eigene Strecken** (sobald Editor live) – *Bau deine Strecke, teste sie, reiche sie ein.* |
| 4 | **Strecken-Galerie** | Horizontales Karussell, je Karte: Screenshot (lazy), Name, Thema, Länge (z. B. *Alpenring · Alpen · Nachmittag · 3,1 km*), SVG-Umriss aus `MapProjection` (wiederverwendbar, sehr leicht). Klick → `/play/?track=alpenring`. Überschrift: **„Sieben Strecken. Sieben Charaktere."** |
| 5 | **Kamera/Modi** (optional) | 3 Screenshots Verfolger / Motorhaube / Cockpit (`13`–`15`). Überschrift: **„Deine Perspektive."** |
| 6 | **Steuerung** | Zwei Spalten Tastatur / Gamepad als Tasten-Grafik (`<kbd>`): *W/↑ Gas · S/↓ Bremse · A/D Lenken · Leertaste Handbremse · C Kamera · R Zurücksetzen · Esc Pause.* (aus `research/steuerung.md` übernehmen, Werte gegen Code prüfen). |
| 7 | **Systemanforderungen** | *Aktueller Desktop-Browser mit WebGL 2. Empfohlen: dedizierte oder moderne integrierte Grafik, 8 GB RAM. Erster Start lädt ca. X MB, danach aus dem Cache. Smartphones: experimentell.* Tipp: *Ruckelt es? Grafik auf „Niedrig" stellen.* |
| 8 | **FAQ** (`<details>`, kein JS) | *Kostet das etwas?* Nein. · *Muss ich mich registrieren?* Nein, Bestzeiten bleiben lokal in deinem Browser. · *Wo werden meine Daten gespeichert?* Nur im `localStorage` deines Browsers (bzw. bei Multiplayer/Editor: siehe Datenschutz). · *Gamepad?* Ja, Xbox/PlayStation-Controller per Gamepad-API. · *Warum ist der erste Start langsam?* Die 3D-Engine und Physik werden einmalig geladen. · *Kann ich eigene Strecken bauen?* Ja, im Editor (sobald verfügbar). |
| 9 | **Credits & Lizenzen** | Verweis auf `LICENSES.txt` (in `public/` vorhanden) als eigene Seite `/credits/`; Kurzliste „Gebaut mit three.js, Rapier, postprocessing, n8ao, Vite" + Asset-Autoren (CC0/CC-BY korrekt namentlich). |
| 10 | **Footer** | *© 2026 Circuit Rush · Impressum · Datenschutz · Credits · Quellcode auf GitHub.* |

### 1.3 Gestaltung

- Bestehende Designsprache übernehmen: Navy-Verlauf, Lime-Akzent, schräge Buttons, kursive Riesen-Headline, dezente Diagonalstreifen (`main:before`). So wirkt Landing und Spiel wie ein Produkt.
- Hero-CTA groß (min. 56 px hoch), auf Mobil volle Breite. Auf Mobil Hinweis „Am besten am PC" statt Video-Autoplay.
- Zugänglichkeit: `prefers-reduced-motion` → Video pausiert/Poster; Kontrast Lime auf Navy ist ausreichend, Lime-Text auf Weiß vermeiden.

### 1.4 Performance-Budget (Ziel: Landing < 300 KB ohne Video)

- **Landing = reines HTML + kleines CSS + max. ~10 KB JS** (Karussell optional per CSS `scroll-snap`, gar kein JS nötig). Kein Import von three.js/Rapier auf der Landing.
- Bilder: AVIF/WebP, `loading="lazy"`, `decoding="async"`, feste `width/height` gegen Layout-Shift; Hero-Poster ≤ 80 KB, `fetchpriority="high"`.
- Video: separat, `preload="none"` oder `metadata`, erst nach `load` bzw. via IntersectionObserver starten; 720p-Loop ≤ 1,5 MB (zählt nicht ins 300-KB-Budget, wird nach dem ersten Render geladen).
- **Vorwärmen:** Beim Hover/Focus auf „Jetzt spielen" `<link rel="prefetch">` auf den Spiel-Chunk und Rapier-WASM einfügen → gefühlt schneller Start.
- Fonts: Systemschriften (wie im Spiel) → keine Webfont-Kosten.

### 1.5 Vite-Multi-Page-Struktur (landing unter `/`, Spiel unter `/play/`)

Vite unterstützt mehrere HTML-Einstiegspunkte über `build.rollupOptions.input`; der Ausgabepfad im `dist` folgt dem Pfad der HTML-Datei (nicht dem Schlüssel). Pfade mit `resolve(__dirname, …)` absolut angeben (Vite-5-Bug #15992 mit relativen Pfaden).

```
circuit-rush/
  index.html            → Landing (neu, statisch)
  play/index.html       → Spiel (bisheriges index.html, Script /src/main.ts)
  editor/index.html     → Strecken-Editor (später)
  impressum/index.html, datenschutz/index.html, credits/index.html
  src/landing/landing.ts, landing.css
```

```ts
// vite.config.ts (Skizze)
import { resolve } from 'node:path'
export default defineConfig({
  base: './',
  build: { rollupOptions: { input: {
    main: resolve(__dirname, 'index.html'),
    play: resolve(__dirname, 'play/index.html'),
    editor: resolve(__dirname, 'editor/index.html'),
  }, output: { manualChunks: { physics: ['@dimforge/rapier3d-compat'] } } } }
})
```

Hinweise:
- `base: './'` bleibt richtig für GitHub Pages im Unterordner `/circuit-rush/`; Asset-Pfade im Spiel (glTF, RGBE-PNG in `public/assets`) müssen aus `/play/` heraus mit `import.meta.env.BASE_URL` bzw. `../assets/…` funktionieren → nach Umbau unbedingt im `dist` per `vite preview` **und** auf Pages testen.
- Deep-Links: `/play/?track=porto-lumen` → `Menus` liest `URLSearchParams` und wählt Strecke vor.
- GitHub Pages kennt keine Rewrites; Unterordner mit eigener `index.html` funktionieren ohne Tricks. Optional `404.html` mit Link zurück.

### 1.6 SEO & Social Cards

```html
<html lang="de">
<title>Circuit Rush – Browser-Rennspiel kostenlos spielen</title>
<meta name="description" content="3D-Rennspiel direkt im Browser: 7 Strecken, Reifenverschleiß, Boxenstopps, Schaden und KI-Gegner. Kostenlos, ohne Download, ohne Anmeldung.">
<link rel="canonical" href="https://flafliflo.github.io/circuit-rush/">
<meta property="og:type" content="website">
<meta property="og:title" content="Circuit Rush – Vollgas im Browser">
<meta property="og:description" content="7 Strecken, echte Reifen- und Schadensphysik, KI-Gegner. Sofort spielen.">
<meta property="og:image" content="https://flafliflo.github.io/circuit-rush/og.jpg"> <!-- 1200×630, absolute URL -->
<meta property="og:url" content="https://flafliflo.github.io/circuit-rush/">
<meta property="og:locale" content="de_DE">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#070d15">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"VideoGame","name":"Circuit Rush","genre":"Racing","gamePlatform":"Web browser","applicationCategory":"Game","operatingSystem":"Any","offers":{"@type":"Offer","price":"0","priceCurrency":"EUR"}}</script>
```

- `og:image` **muss absolute URL** sein (relativer `base` hilft hier nicht).
- `/play/` und `/editor/` mit `<meta name="robots" content="noindex">` optional, damit nur die Landing rankt.
- `robots.txt` + `sitemap.xml` (Landing, Credits, Impressum, Datenschutz) in `public/`.

### 1.7 Rechtliches (Hinweis, keine Rechtsberatung)

- Impressumspflicht ergibt sich heute aus **§ 5 DDG** (ersetzt TMG) und gilt für „geschäftsmäßige" digitale Dienste. Rein private Seiten ohne wirtschaftlichen Bezug brauchen keins; **Werbung, Spenden-Buttons, Affiliate-Links** können den Bezug aber herstellen (e-recht24, IHK). Der Wohnsitz/Standort des Betreibers entscheidet über das anwendbare Recht (bei Schweiz: UWG Art. 3 Abs. 1 lit. s für Online-Handel, sonst geringere Pflichten) – vor Livegang prüfen.
- **Datenschutzerklärung ist praktisch immer sinnvoll**, sobald Daten fließen: GitHub Pages loggt IP-Adressen (Hosting durch GitHub/USA), Supabase (Multiplayer, Editor-Uploads, Accounts) verarbeitet personenbezogene Daten → Datenschutzseite mit Verantwortlichem, Zweck, Rechtsgrundlage, Empfängern (GitHub, Supabase), Speicherdauer, Betroffenenrechten.
- Keine E-Mail-Adresse im Klartext im öffentlichen Repo (Kontext: „E-Mail ersetzen") → Kontakt über GitHub-Issues oder ein Kontaktformular-Dienst; falls Impressum nötig ist, braucht es aber eine erreichbare Kontaktmöglichkeit.
- Keine Cookies/Tracker auf der Landing → kein Cookie-Banner nötig. `localStorage` für Bestzeiten ist „unbedingt erforderlich" für die gewünschte Funktion.
- Lizenzen: CC-BY-Assets müssen namentlich genannt werden (wie PolyTrack es für die Musik macht).

---

## 2. Strecken-Editor im Browser

### 2.1 Wie es andere machen

- **PolyTrack:** Block-basiert (TrackMania-Stil), Teile auf Raster setzen/drehen, Undo/Redo, Kopieren/Einfügen. Teilen per Export-String (kein zentraler Server), Import legt die Strecke unter „Custom Tracks" ab; lokal im Browser gespeichert → Export als Backup empfohlen.
- **Trackmania:** Block-Modus + freier Modus; eine Strecke ist erst „gültig", wenn der Autor sie selbst durchfahren hat (**Validierung**). Die Validierungszeit wird zur **Autorenzeit**, daraus werden Gold/Silber/Bronze berechnet. Offizielle Review-Richtlinien verlangen, dass der Validierungslauf die vorgesehene Strecke fährt.
- **Prozedurale Strecken (gamedeveloper.com „Generating Procedural Racetracks"):** Zufallspunkte → konvexe Hülle (garantiert kreuzungsfrei) → Zwischenpunkte einfügen und verschieben → zu enge Punkte auseinanderdrücken → Spline. Centripetal Catmull-Rom vermeidet Spitzen/lokale Selbstüberschneidungen (Yuksel/Schaefer/Keyser) – **genau die Parametrisierung, die `Track.ts` schon nutzt**. Für die geschlossene Strecke trotzdem globaler Check: Spline in Polylinie abtasten, nicht-benachbarte Segmente auf Schnitt testen.

**Empfehlung für Circuit Rush:** Spline-Editor (passt 1:1 zum Kontrollpunkt-Format), kein Block-System.

### 2.2 Feature-Liste

**MVP (Etappe 1)**
1. Draufsicht (orthografisch, three.js oder Canvas 2D) mit Hintergrundraster (10 m), Zoom/Pan.
2. Kontrollpunkte: ziehen, einfügen (Klick auf Linie), löschen (Entf), Mehrfachauswahl, Snap ans Raster (Shift = frei).
3. Live-Vorschau des Splines inkl. Streckenbreite (Band), Startlinie, Fahrtrichtungspfeile.
4. Seitenpanel „Punkt": Höhe `y` (Slider), lokale Breite (erzeugt `widthOverrides`).
5. Seitenpanel „Strecke": Name, Thema (Dropdown aus den 7 vorhandenen Umgebungen), Grundbreite 10–20 m, Startposition (`startT` per Ziehen der Startlinie).
6. **Zonen-Werkzeug:** auf der Strecke von–bis aufziehen → Typ wählen: Kiesbett (Seite, Tiefe), Asphalt-Auslauf, Mauer, Überhöhung (Grad), Schikane, Überholzone, Kurvengrip-Limit. Zonen erscheinen als farbige Bänder links/rechts.
7. Boxengasse: Einfahrt, Box, Ausfahrt als drei Marker + Seite.
8. Validierung live (siehe 2.3) mit Ampel und klickbaren Fehlern („Kurve bei t=0,42 zu eng → hinspringen").
9. Undo/Redo (Befehlsstapel, Strg+Z/Strg+Y), Autosave in `localStorage`, Export/Import als JSON-Datei und als kompakter Share-Code (JSON → deflate (`CompressionStream`) → base64url).
10. **Testfahrt:** Button „Testen" → lädt die Definition direkt in die bestehende `Race`-Pipeline (ohne Bots oder mit 3 Bots), Esc → zurück in den Editor an dieselbe Stelle. Beste Testrunde = Autorenzeit (Trackmania-Prinzip); nur validierte Strecken dürfen eingereicht werden.

**Später (Etappe 2)**
- 3D-Ansicht/Orbit-Kamera mit Terrain, Höhenprofil-Diagramm unten (x = Streckenmeter, y = Höhe, ziehbar).
- Automatische Vorschläge: „Kies in Kurvenaußenseiten generieren", „Überhöhung aus Kurvenradius ableiten", „Überholzonen = lange Geraden".
- Deko-Sperrzonen sichtbar machen (Bäume/Tribünen nie im Streckenband + Auslauf; Anschluss an Platzierungslogik in `world/`).
- Vorlagen („Oval", „Stadtkurs", „Bergstrecke") und „Zufall" (Hüllen-Algorithmus aus 2.1).

### 2.3 Validierungsregeln (Vorschlag)

| Regel | Grenzwert (Startwert, im Spiel kalibrieren) | Auto-Fix |
|------|------|------|
| Punktanzahl | 8–64 | – |
| Streckenlänge | 1,2–7 km | skalieren |
| Selbstüberschneidung | keine; auch nicht mit Abstand < Breite + 2× Kiestiefe zwischen nicht-benachbarten Abschnitten | Punkte auseinanderschieben / ablehnen |
| Mindestradius | ≥ 15 m (Haarnadel), Warnung < 25 m | Nachbarpunkte glätten |
| Steigung | ≤ 12 % pro Abschnitt | Höhen glätten |
| Kurvenwinkel zwischen Kontrollpunkten | keine Spitzen (> 150° Richtungswechsel) | Punkt entfernen |
| Start-Gerade | ≥ 150 m nahezu gerade vor/nach `startT` (Startaufstellung für 8 Autos) | `startT` verschieben |
| Boxengasse | `entryT`→`exitT` ≥ 120 m, auf gerader Seite, keine Überschneidung mit Kies auf derselben Seite | Seite wechseln |
| Zonen | `0 ≤ from,to < 1`, Wrap erlaubt, gleichartige Zonen gleiche Seite nicht überlappend | zusammenführen |
| Überhöhung | −12°…+12° | clamp |
| Breite | 10–20 m, Overrides 8–24 m | clamp |
| Text | Name 3–32 Zeichen, keine URLs/HTML | trimmen/escapen |

Algorithmen: Spline mit derselben `CatmullRomCurve3(…, true, 'centripetal')` wie `Track.ts` in z. B. 2000 Stützpunkte abtasten; Radius aus drei Nachbarpunkten (Umkreis); Kreuzung über Segment-Segment-Test mit räumlichem Raster (O(n)).
**Wichtig:** Validierung als reine Funktion `validateTrack(def): Issue[]` in `src/tracks/validate.ts`, damit Editor, Prompt-Generator und Admin-Ansicht (und Tests mit vitest) denselben Code nutzen. Die 7 eingebauten Strecken müssen ihn bestehen (Regressionstest).

### 2.4 UI-Skizze

```
┌───────────────────────────────────────────────────────────────────────────┐
│ CIRCUIT RUSH · EDITOR   [Neu][Öffnen][Speichern][Export][Teilen]  ↶ ↷  [▶ TESTEN] [Einreichen]│
├──────────┬──────────────────────────────────────────────┬─────────────────┤
│ WERKZEUGE│                                              │ EIGENSCHAFTEN   │
│ ◉ Punkte │        · · · · · · · · · · · · · ·            │ Strecke         │
│ ▭ Zonen  │      ·   ╭──────────╮       · ·              │  Name [_______] │
│ ⛽ Box    │      · ╭─╯ ▓▓kies   ╰──╮                     │  Thema [Alpen ▾]│
│ ⚑ Start  │      · │  ●            ●──╮                   │  Breite [14 m]  │
│ ⤢ Höhe   │      · ╰─●  START ▶▶   ╭──╯                   │ Punkt #7        │
│          │        ·  ╰────●───────╯                     │  Höhe  [ 3 m ]  │
│ Ebenen   │                                              │  Breite[auto]   │
│ ☑ Kies   │                                              │ Zone            │
│ ☑ Mauern │                                              │  Typ [Kies ▾]   │
│ ☑ Deko   │                                              │  Seite [rechts] │
├──────────┴──────────────────────────────────────────────┴─────────────────┤
│ Höhenprofil ▁▂▃▅▆▅▃▂▁▁▂▃▂▁   Länge 3,14 km · Min-Radius 22 m · ✔ 9  ⚠ 1  ✖ 0 │
└───────────────────────────────────────────────────────────────────────────┘
```

Stil wie im Spiel (Navy, Lime, schräge Buttons). Tastatur: `P` Punkte, `Z` Zonen, `T` Testen, Entf, Strg+Z/Y, Leertaste+Ziehen = Pan.

### 2.5 Track-JSON-Schema (kompatibel mit `TrackDefinition`)

Prinzip: Der Inhalt `track` ist **exakt** eine `TrackDefinition` (Spiel braucht keine Änderung am Loader). Drumherum ein Umschlag mit Version und Metadaten.

```jsonc
{
  "format": "circuit-rush.track",
  "version": 1,
  "meta": {
    "authorName": "Spielername",       // Anzeigename, keine E-Mail
    "createdAt": "2026-12-16T10:00:00Z",
    "authorTimeMs": 84213,             // Validierungsrunde (Pflicht zum Einreichen)
    "source": "editor"                  // "editor" | "prompt" | "builtin"
  },
  "track": {
    "id": "user-7f3a9c",               // vom Server vergeben, ^[a-z0-9-]{3,40}$
    "name": "Seepromenade",
    "theme": "coast",                   // Schlüssel einer vorhandenen Umgebung (Enum), nicht Freitext
    "width": 14,
    "widthOverrides": [{ "from": 0.40, "to": 0.46, "width": 11 }],
    "startT": 0,
    "points": [[-235, 0, 0], [-235, 0, 175], "…8–64 Punkte"],
    "gravel":        [{ "from": 0.10, "to": 0.16, "side": "right", "depth": 30 }],
    "asphaltRunoff": [],
    "walls":         [{ "from": 0.5, "to": 0.6, "side": "both" }],
    "bankedCorners": [{ "from": 0.10, "to": 0.17, "degrees": -3 }],
    "cornerGrip":    [{ "from": 0.28, "to": 0.38, "limit": 1.38 }],
    "chicanes":      [],
    "overtaking":    [{ "from": 0.93, "to": 0.08 }],
    "pitLane":       { "entryT": 0.99, "boxT": 0, "exitT": 0.06, "side": "left" }
  }
}
```

JSON-Schema (gekürzt, für Validierung im Client, in der Edge Function und als LLM-Strukturvorgabe):

```json
{
  "$id": "https://flafliflo.github.io/circuit-rush/schema/track-v1.json",
  "type": "object", "additionalProperties": false,
  "required": ["format", "version", "track"],
  "properties": {
    "format": { "const": "circuit-rush.track" },
    "version": { "const": 1 },
    "meta": { "type": "object" },
    "track": {
      "type": "object", "additionalProperties": false,
      "required": ["id","name","theme","points","width","startT","gravel","asphaltRunoff","bankedCorners","chicanes","overtaking","pitLane"],
      "properties": {
        "id": { "type": "string", "pattern": "^[a-z0-9-]{3,40}$" },
        "name": { "type": "string", "minLength": 3, "maxLength": 32 },
        "theme": { "enum": ["alpenring","speed","street","mountain","country","desert","coast"] },
        "points": { "type": "array", "minItems": 8, "maxItems": 64,
          "items": { "type": "array", "prefixItems": [
            {"type":"number","minimum":-1500,"maximum":1500},
            {"type":"number","minimum":-60,"maximum":60},
            {"type":"number","minimum":-1500,"maximum":1500}], "minItems": 3, "maxItems": 3 } },
        "width": { "type": "number", "minimum": 10, "maximum": 20 },
        "startT": { "$ref": "#/$defs/t" },
        "widthOverrides": { "type": "array", "maxItems": 32, "items": { "allOf": [{"$ref":"#/$defs/range"}],
          "properties": { "width": {"type":"number","minimum":8,"maximum":24} }, "required": ["width"] } },
        "gravel":        { "type": "array", "maxItems": 40, "items": { "$ref": "#/$defs/zone" } },
        "asphaltRunoff": { "type": "array", "maxItems": 40, "items": { "$ref": "#/$defs/zone" } },
        "walls":         { "type": "array", "maxItems": 40, "items": { "$ref": "#/$defs/edge" } },
        "bankedCorners": { "type": "array", "maxItems": 40, "items": { "$ref": "#/$defs/range",
          "properties": { "degrees": {"type":"number","minimum":-12,"maximum":12} }, "required": ["degrees"] } },
        "cornerGrip":    { "type": "array", "maxItems": 20, "items": { "$ref": "#/$defs/range",
          "properties": { "limit": {"type":"number","minimum":0.8,"maximum":2} }, "required": ["limit"] } },
        "chicanes":   { "type": "array", "maxItems": 20, "items": { "$ref": "#/$defs/range" } },
        "overtaking": { "type": "array", "maxItems": 20, "items": { "$ref": "#/$defs/range" } },
        "pitLane": { "type": "object", "additionalProperties": false,
          "required": ["entryT","exitT","side","boxT"],
          "properties": { "entryT": {"$ref":"#/$defs/t"}, "exitT": {"$ref":"#/$defs/t"},
                          "boxT": {"$ref":"#/$defs/t"}, "side": {"enum":["left","right"]} } }
      }
    }
  },
  "$defs": {
    "t": { "type": "number", "minimum": 0, "exclusiveMaximum": 1 },
    "range": { "type": "object", "required": ["from","to"],
      "properties": { "from": {"$ref":"#/$defs/t"}, "to": {"$ref":"#/$defs/t"} } },
    "edge": { "allOf": [{"$ref":"#/$defs/range"}], "required": ["side"],
      "properties": { "side": {"enum":["left","right","both"]} } },
    "zone": { "allOf": [{"$ref":"#/$defs/edge"}], "required": ["depth"],
      "properties": { "depth": {"type":"number","minimum":5,"maximum":60} } }
  }
}
```

Anmerkungen:
- `theme` ist heute ein Anzeige-Text („Alpen · Nachmittag"). Für User-Strecken als **Enum-Schlüssel** führen und im Code auf Umgebung + Anzeigetext mappen; die eingebauten Strecken behalten ihren Text (Loader akzeptiert beides). Das ist die einzige kleine Format-Erweiterung.
- Schema ist die **erste** Prüfstufe (Form), `validateTrack` die **zweite** (Geometrie). Beides clientseitig **und** serverseitig – dem Client nie vertrauen.
- Größenlimit für eingereichte JSON: 64 KB.
- Niemals `eval`/`new Function` und kein `innerHTML` mit Streckennamen (XSS) – Namen nur per `textContent` rendern.

---

## 3. Prompt → Strecke (LLM)

### 3.1 Prior Art

- Keine fertige Lösung „LLM erzeugt Rennstrecken-JSON" gefunden. Am nächsten: Forschung zu LLMs, die statt Code **strukturierte Daten in einer JSON-DSL** erzeugen (arXiv 2510.16952 „Real-Time World Crafting"; „Game Generation via LLMs" arXiv 2404.08706; datenbankgetriebene 3D-Level-Generierung arXiv 2508.18533). Kernaussage: LLM nur Daten erzeugen lassen, nie Code; danach deterministisch prüfen.
- **Strukturierte Ausgabe:** Die Claude-API erzwingt per `output_config.format` mit `type: "json_schema"` eine schema-konforme Antwort (GA; ältere Beta nutzte `output_format`). Strict Tool Use (`strict: true`) ist die Alternative. Unterstützt wird ein Teil von JSON Schema → `prefixItems` u. Ä. ggf. durch Objekte `{x,y,z}` ersetzen und danach umwandeln.
- „Repair-Loop": Bei Validierungsfehlern Fehlerliste an das Modell zurückgeben und neu erzeugen lassen (DEV-Community-Muster).

### 3.2 Empfohlene Pipeline

Ein LLM ist schlecht in exakter Geometrie, aber gut in **Absicht**. Deshalb zweistufig:

1. **Prompt → „Streckenbeschreibung" (LLM, strukturiert):**
   ```json
   { "name": "Nebelwald-Ring", "theme": "country", "lengthKm": 3.4, "character": "technisch",
     "sections": [ {"type":"straight","lengthM":600},
                   {"type":"corner","direction":"right","angleDeg":90,"radiusM":60,"elevationChangeM":4},
                   {"type":"chicane","direction":"left-right"},
                   {"type":"hairpin","direction":"left"} ],
     "pit": {"side":"left"} }
   ```
2. **Beschreibung → Geometrie (deterministischer Code, kein LLM):** „Turtle"-Konstruktor geht die Abschnitte durch (Gerade = vorwärts, Kurve = Kreisbogen mit Radius/Winkel), erzeugt Kontrollpunkte alle ~60–120 m, **schließt die Schleife** (Restwinkel und Restabstand gleichmäßig auf alle Kurven/Geraden verteilen, alternativ letzten Abschnitt einpassen), setzt Höhen.
3. **Auto-Zonen:** Kies an Kurvenaußenseiten (Radius < 120 m), Überhöhung aus Radius, Überholzonen = Geraden > 300 m, Box auf der Start-Geraden, `startT` auf die längste Gerade.
4. **Validieren** (`validateTrack`) → **Auto-Fix** (glätten, skalieren, Punkte auseinanderschieben) → erneut validieren → bei Fehlschlag Fehlerliste zurück an Schritt 1 (max. 2 Wiederholungen).
5. Ergebnis landet **im Editor** zur Nachbearbeitung und Testfahrt – nie direkt öffentlich.

Fallback ohne LLM: Hüllen-Algorithmus (2.1) mit Seed + Parametern aus einfachen Schlüsselwörtern („lang", „kurvig", „Berg").

### 3.3 Sicherheit & Kosten

- **Kein API-Schlüssel im Frontend** (GitHub Pages ist rein statisch, öffentliches Repo). Aufruf nur über eine **Supabase Edge Function**, Schlüssel als Secret.
- Nur eingeloggte Nutzer, Rate-Limit (z. B. 5 Generierungen/Tag/Konto, Tabelle `prompt_usage`), Prompt-Länge ≤ 500 Zeichen, Ausgabe-Token begrenzen.
- Prompt-Injection ist harmlos, weil das Modell nur ein Schema ausfüllen kann und alles danach deterministisch geprüft wird; Namen trotzdem filtern (Länge, Zeichensatz, Schimpfwortliste).
- Laut Briefing soll das Feature zuerst für den **Admin** verfügbar sein („als Prompt für Admin") → Edge Function prüft Admin-Rolle; später für alle mit Limit öffnen.

---

## 4. Moderations-Workflow (Einreichen → Prüfen → Veröffentlichen)

### 4.1 Ablauf

```
Spieler                     Supabase                          Admin
  │ Editor: bauen, testen     │                                  │
  │ (Autorenzeit vorhanden)   │                                  │
  │── Einreichen ────────────▶│ Edge Fn: Schema + validateTrack  │
  │                           │ status = 'pending'               │
  │                           │──────── Liste „Warteschlange" ──▶│ Vorschau 2D + Testfahrt
  │                           │                                  │ [Freigeben] [Ablehnen + Grund]
  │                           │◀──────── RPC moderate_track ─────│
  │◀── Status sichtbar ───────│ status = 'published'/'rejected'  │
  │                           │ published → im Spielmenü         │
  │                           │ „Community-Strecken" sichtbar    │
```

Status: `draft` (nur lokal) → `pending` → `published` | `rejected` → (`archived` durch Admin oder Autor). Änderung an einer veröffentlichten Strecke = neue Version mit `pending`; alte bleibt sichtbar bis zur Freigabe.

### 4.2 Datenmodell & Rechte (Supabase/Postgres)

```sql
create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) default auth.uid(),
  name text not null check (char_length(name) between 3 and 32),
  data jsonb not null check (pg_column_size(data) < 65536),
  author_time_ms int,
  status text not null default 'pending' check (status in ('pending','published','rejected','archived')),
  review_note text,
  reviewed_by uuid, reviewed_at timestamptz,
  created_at timestamptz default now()
);
alter table public.tracks enable row level security;

-- Admin-Rolle: nur serverseitig setzbar (app_metadata) ODER eigene Tabelle
create table public.admins (user_id uuid primary key references auth.users(id));
alter table public.admins enable row level security;     -- keine Policies → für Clients unsichtbar
create function public.is_admin() returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;

-- Lesen: alle sehen veröffentlichte, Autor sieht eigene, Admin sieht alles
create policy read_tracks on public.tracks for select
  using (status = 'published' or author_id = (select auth.uid()) or public.is_admin());
-- Einreichen: nur eigene, nur als pending
create policy insert_own on public.tracks for insert to authenticated
  with check (author_id = (select auth.uid()) and status = 'pending' and reviewed_by is null);
-- Kein direktes UPDATE für normale Nutzer; Moderation nur über RPC
create policy admin_update on public.tracks for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
```

Wichtige Punkte aus der Recherche:
- RLS ist **default-deny**: Ohne Policy kommt nichts durch → gut für unveröffentlichte Inhalte.
- Admin-Prüfung **nie** über `auth.role() = 'authenticated'` (das ist jeder eingeloggte Nutzer) und nie über `user_metadata` (vom Nutzer änderbar). Entweder `app_metadata` (nur serverseitig) oder `admins`-Tabelle + `SECURITY DEFINER`-Funktion.
- Einreichen besser über Edge Function (dort Schema + Geometrie-Validierung + Rate-Limit), Tabelle dann nur `service_role` schreibbar → Clients können keine Müll-JSON direkt einfügen.
- Der `anon`-Key ist öffentlich und darf ins Repo; der `service_role`-Key niemals.
- Rate-Limit Einreichungen (z. B. 3 pending pro Nutzer), Meldefunktion („Strecke melden") für veröffentlichte Strecken → setzt zurück auf `pending` ab N Meldungen.

### 4.3 Admin-Oberfläche (`/admin/`, nur sichtbar wenn `is_admin()`)

- Tabs: *Warteschlange · Veröffentlicht · Abgelehnt · Prompt-Generator*.
- Karte je Strecke: SVG-Umriss, Name, Autor, Länge, Autorenzeit, Validierungsergebnis (erneut im Browser ausgeführt).
- Aktionen: **Testfahrt** (öffnet `/play/?trackId=…`), **Freigeben**, **Ablehnen** (Pflichtfeld Grund), **Archivieren**, **Name ändern**.
- Prompt-Generator-Tab: Textfeld → Edge Function → Ergebnis im Editor öffnen → als Admin direkt `published` setzen (eigene Strecken des Admins dürfen den Review überspringen).
- Freigabe/Ablehnung als RPC `moderate_track(id, action, note)` mit Admin-Prüfung, schreibt `reviewed_by/at` (Audit-Spur).

---

## 5. Umsetzungsreihenfolge (Vorschlag)

1. Multi-Page-Umbau + Landing (statisch, < 300 KB), Impressum/Datenschutz/Credits-Seiten, OG-Bild, Deep-Link `?track=`. → sofort deploybar.
2. `validateTrack` + JSON-Schema + Tests gegen die 7 eingebauten Strecken.
3. Editor-MVP mit lokalem Speichern, Export/Import-Code, Testfahrt.
4. Supabase: Auth, `tracks`-Tabelle, RLS, Einreichen-Edge-Function, Community-Tab im Menü.
5. Admin-Oberfläche + Moderation.
6. Prompt-zu-Strecke (Admin zuerst).

---

## Quellen

- Landing Pages: [Indie Game Marketing Guide Part 1 – Landing Pages (gamedeveloper.com)](https://www.gamedeveloper.com/business/indie-game-marketing-guide-part-1-how-to-create-landing-pages) · [Best Practices: Game Websites and Landing Pages](https://www.gamedeveloper.com/game-platforms/best-practices-game-websites-and-landing-pages) · [Xsolla – Elements of a video game landing page](https://www.xsolla.com/blog/elements-of-a-video-game-landing-page) · [Kenney – Tips for game promotion](https://kenney.nl/knowledge-base/learning/tips-for-game-promotion) · [Buildbox – Marketing your indie game 101](https://buildbox.com/marketing-your-indie-game-101) · [GDQuest – Marketing indie games with 0 budget](https://gdquest.com/news/2017/marketing/marketing-indie-games-with-0-budget/) · [impress.games – Press kit basics](https://impress.games/blog/indie-game-press-kit-master-the-basics)
- Beispiele: [PolyTrack auf itch.io](https://kodub.itch.io/PolyTrack) · [PolyTrack auf Poki](https://poki.com/en/g/polytrack) · [PolyTrack auf CrazyGames](https://www.crazygames.com/game/polytrack) · [PolyTrack-Strecken teilen (commandlinux)](https://commandlinux.com/updates/polytrack-tracks/) · slowroads.io (Abruf blockiert, 403)
- Vite: [Vite Guide – Building for Production / Multi-Page App](https://vite.dev/guide/build.html) · [Vite v7 Build-Doku](https://v7.vite.dev/guide/build) · [Vite Issue #15992](https://github.com/vitejs/vite/issues/15992)
- Trackmania: [Trackmania Wiki – Map Editor](https://wiki.trackmania.io/content-creation/map-editor) · [Weekly Grands Guidelines (Validierung)](https://doc.trackmania.com/create/map-review/weekly-grands-guidelines/) · [Openplanet Medals Editor](https://openplanet.dev/plugin/medals-editor)
- Geometrie: [Generating Procedural Racetracks (gamedeveloper.com)](https://gamedeveloper.com/programming/generating-procedural-racetracks) · [Yuksel/Schaefer/Keyser – Parameterization of Catmull-Rom Curves](https://people.engr.tamu.edu/schaefer/research/catmull_rom.pdf) · [arXiv 2612.14127 (Polylinien-Selbstschnitttest)](https://arxiv.org/pdf/2612.14127) · [DiVA – Road spline intersections](https://www.diva-portal.org/smash/get/diva2:1675311/FULLTEXT02)
- LLM/strukturierte Ausgabe: [Claude – Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) · [arXiv 2510.16952 – Real-Time World Crafting](https://arxiv.org/html/2510.16952v1) · [arXiv 2404.08706 – Game Generation via LLMs](https://arxiv.org/html/2404.08706v2) · [arXiv 2508.18533 – Database-Driven 3D Level Generation](https://arxiv.org/html/2508.18533v1) · [DEV – JSON-first prompting + repair loop](https://dev.to/novaelvaris/json-first-prompting-valid-structured-output-plus-a-repair-loop-2hkb) · [IBM – JSON prompting](https://developer.ibm.com/articles/json-prompting-llms/)
- Supabase/Moderation: [Supabase – Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) · [DEV – RLS user and admin](https://dev.to/shahidkhans/setting-up-row-level-security-in-supabase-user-and-admin-2ac1) · [DEV – Dead simple RBAC in Supabase](https://dev.to/mpasierbski/dead-simple-role-based-access-control-in-supabase-3ffp) · [DEV – RLS design patterns](https://dev.to/mahdi_benrhouma_fe1c6005/supabase-rls-policy-design-patterns-beyond-the-basics-1g1h)
- Recht: [e-recht24 – Impressum private Homepage](https://www.e-recht24.de/impressum/13095-impressum-fuer-die-private-homepage.html) · [IT-Recht Kanzlei – Impressumspflicht nach DDG](https://www.it-recht-kanzlei.de/website-impressumspflicht-digitale-dienste-gesetz.html) · [datenschutz-generator.de – Ratgeber Impressum](https://datenschutz-generator.de/ratgeber-impressum/) · [IHK München – Impressum im Internet](https://www.ihk-muenchen.de/de/Service/Recht-und-Steuern/Internetrecht/Impressum-im-Internet/)
