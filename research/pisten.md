# Recherche: 6 neue Strecken (erfundene Namen)

Kontrollpunkte: `research/pisten/tracks.mjs` (Array `TRACKS`, je `{id, width, pts}`), Prüfskript `check.mjs` (CatmullRom centripetal, closed; 0 Kreuzungen, Mindestabstand ≥ 58 m bei allen). Vorschaubilder `*.png`. Alle t-Werte = Anteil der Bogenlänge (`getPointAt`).

| id | Name | Thema / Umgebung | Länge | Breite | Höhe |
|---|---|---|---|---|---|
| speed | Aurelia Speedbowl | flacher Park, hohe Kiefern, alte Tribünen, später Nachmittag, goldenes Licht | 5370 m | 15 (Start 17) | 0–3 m |
| street | Porto Lumen | Hafenstadt bei Nacht, Laternen, nass wirkender Asphalt, Häuserblöcke, Wasser bei z<0 | 3419 m | 12 | 0–6 m |
| mountain | Kesselgrat Bergring | Alpental bis Grat, Felsen, Lärchen, Schneegipfel, Mittag, Dunst | 3262 m | 13 | 0–64 m (−12 % / +6 %) |
| country | Hollowmere Park | grüne Hügel, Hecken, Eichen, Bauernhof, Morgensonne | 3574 m | 14 | 4–25 m |
| desert | Mirage Flats | Wüste bei Nacht, Flutlicht, Dünen, Palmen, Sterne, Mond | 3949 m | 16 (T1 18, Infield 13) | flach |
| coast | Cala Serena | Klippe über dem Meer (−z), Leuchtturm, weiße Villen, Pinien, Sonnenuntergang | 2703 m | 13 | 6–32 m |

## Start/Ziel, Überholzonen, Kiesbetten (t = Bogenlängen-Anteil)
- **speed:** Start 0,02. Überholen: Gerade 0,00–0,24 → Schikane 0,24–0,27; 0,49–0,68 → Schikane 0,68–0,72. Kies: geradeaus nach beiden Schikanen (0,24–0,27; 0,68–0,72), außen links 0,29–0,32, Schikane 0,40–0,43, außen links 0,45–0,50, Parabolica außen links 0,80–0,98 (große Auslaufzone).
- **street:** Start 0,02. Überholen: 0,01–0,10 → Schikane; 0,85–0,97 → letzte Kurve; 0,55–0,63 → Haarnadel. KEIN Kies: Mauern mit Notausgängen (geradeaus an Schikane 0,11, Haarnadel 0,71–0,74 außen rechts, letzte Kurve 0,98) und Asphalt-Taschen an den 90°-Kurven 0,20 / 0,27 / 0,33 / 0,40.
- **mountain:** Start 0,02. Überholen: 0,00–0,18 → T1 bergauf. Kies außen: 0,18–0,23 rechts, Haarnadel 0,39–0,45 rechts, Korkenzieher 0,81–0,84 links, letzte Links 0,86–0,94 rechts. Karussell 0,70–0,74 überhöhen; Kuppe 0,53–0,63.
- **country:** Start 0,02. Überholen: 0,00–0,10 → Doppel-Apex; 0,70–0,81 bergab → 0,81–0,86. Kies außen links 0,10–0,15 / 0,37–0,43 / 0,81–0,88, außen rechts an der hängenden Kurve 0,61–0,63.
- **desert:** Start 0,03. Überholen: 0,00–0,22 → Haarnadel; 0,32–0,50 → 0,51–0,54; 0,72–0,88 → 0,90–0,92. Sand/Kies: 0,22–0,28 außen links, 0,50–0,55 außen links, 0,89–0,93 außen rechts, 0,93–0,99 außen links; im Stadion-Teil Asphalt-Auslauf.
- **coast:** Start 0,02. Überholen: 0,00–0,27 → Karussell 0,35–0,50 (überhöhen, Kuppe bei 0,22). Kies: Karussell außen/meerseitig 0,35–0,50 mit hoher Barriere, Schikanen-Kurven 0,51–0,62 abwechselnd außen, 0,95–1,00 außen links. Barriere meerseitig an der Geraden.

## Design-Regeln (Kurzfassung)
- Überholen = lange Gerade in starke Bremszone (Haarnadel/Schikane/90°). Schnelle und langsame Abschnitte abwechseln; einzelne „Fehlerfallen“ (hängende Ausfahrt, Bremsen auf Kuppe, zuziehende Kurve).
- Kurven brauchen 2–4 dichte Kontrollpunkte (ein einzelner Scheitelpunkt ergibt einen Knick, R ≈ 8 m).
- Kurven überhöhen (Karussell 5–10°), Kuppen bei hohem Tempo flacher halten, damit Autos nicht abheben.
- Auslauf/Kies nur außen an Kurven und geradeaus am Ende von Bremszonen, nicht an Geraden. Kiesbett-Tiefe ≈ v²/(2a) mit a 5–8 m/s², begrenzt auf 60–120 m durch Barriere; Länge vom Einlenkpunkt bis 1,5 × Kurvenlänge nach dem Scheitel.
- Breite ≥ 12 m, Startaufstellung ≥ 15 m, ≥ 250 m von Start bis T1.

Quellen: autocarindia.com (Apex Circuit Design), gamedeveloper.com (rationales Track-Design, Arcade-Track-Design), supertuxkart.net (Making Tracks), magnopus.com, planetf1.com + autosport.com (FIA Grade 1), fia.com (Auslauf-Definition), en.wikipedia.org/wiki/Run-off_area, motorsportmagazine.com + motorsport.com (Kies vs. Asphalt).
