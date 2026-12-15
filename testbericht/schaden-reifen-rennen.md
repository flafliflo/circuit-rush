# Testbericht: Crash & Schaden, Reifen & Boxenstopp, ganzes Rennen

**Spiel:** Circuit Rush (Dev-Server http://localhost:5173, Stand Commit a0c758c plus lokaler `__game`-Hook in `main.ts`)
**Datum:** 15.12.2026
**Tester:** manueller Test im eigenen Browser-Tab, gesteuert über das Test-Harness (`window.H`) mit Bild-für-Bild-Simulation
**Ton:** aus (auf Wunsch des Nutzers stummgeschaltet)

## Übersicht

Ich habe Crashs bei 45 bis 150 km/h frontal, seitlich, ins Heck und gegen ein Bot-Auto gefahren und dabei die Schadenspunkte je Zone, Leistung, Sturz/Spur, verlorene Teile und Trümmer gemessen. Dazu kamen Beschleunigungs- und Höchsttempo-Messungen auf der Geraden von Aurelia Speedbowl, die Schadensmodi Aus, Nur optisch und Voll, Reifenverschleiß mit „Schnell (×3)“, Boxenstopps vom Spieler (Menü) und vom Autopiloten, ein Boxenstopp eines Bots und ein komplettes 2-Runden-Rennen auf Cala Serena mit Ergebnis-Bildschirm und gespeicherter Bestzeit.

**Wichtigste Funde:**

1. **Hoch:** Die unsichtbare Spielfigur bleibt nach dem Einsteigen als Hindernis auf der Startgeraden stehen. Auf Cala Serena blockiert sie am Ende von Runde 1 den Spieler und alle Bots, sodass das Rennen nicht weiterläuft.
2. **Hoch:** Die Reifen werden im normalen Fahren nie warm (etwa 27 °C, Fenster 85 bis 125 °C). Dadurch fehlt dauerhaft rund 20 bis 25 % Grip, und die HUD-Anzeige steht immer auf „kalt“.
3. **Mittel:** Ein härterer Seitencrash kann *weniger* Schaden geben als ein leichter: 130 km/h ergeben 42,5 Punkte, 100 km/h ergeben 79,2. Schuld ist die Abklingzeit, die nur den ersten Kontakt zählt.
4. **Mittel:** Das HUD überlagert das Boxen-Menü und den Fortschrittsbalken (kleines Fenster, 646×363).
5. Dazu einige Auffälligkeiten mit niedrigem Schweregrad (siehe unten).

Konsole: In meinem Tab gab es während des ganzen Tests keine Fehlermeldungen.

## Tabelle der Testfälle

| # | Testfall | Ergebnis | Messwert | Kommentar |
|---|---|---|---|---|
| S1 | Frontal in die Wand, ~50 km/h (Alpenring/Speedbowl) | OK | 48 km/h → 45,5 Pkt. vorne, Leistung 77 %; 60 km/h → 59,4 Pkt., Leistung 70 % | Dellen, Splitter fällt ab, HUD vorne gelb/rot |
| S2 | Frontal ~100 km/h | OK | 100 Pkt. vorne (Maximum), Leistung 50 %, „schwer“; 2 Trümmer (Splitter, Haube) | Rauch und Flammen sichtbar |
| S3 | Frontal ~150 km/h | AUFFÄLLIG | identisch mit 100 km/h: 100 Pkt., Leistung 50 %, kein Rad- oder Reifenschaden, Auto fährt weiter | Frontschaden ist ab ca. 75 km/h gedeckelt (siehe F5) |
| S4 | Frontal 120 km/h, Reifen | OK | Reifenplatzer vorne rechts (flats=1), HUD-Rad rot | zufällig (0,2 % pro Punkt) |
| S5 | Seitlich 80 km/h | OK | 50,4 Pkt. rechts, Spur −0,06 rad (Maximum), Spiegel ab | |
| S6 | Seitlich 100 km/h vs. 130 km/h | FEHLER | 100 km/h → 79,2 Pkt.; 130 km/h → 42,5 Pkt. (reproduzierbar, 2× gleich) | siehe F3 |
| S7 | Zweiter Seitencrash → Rad verloren | OK | Zone links 100, Rad hinten links fällt ab (lost=8), Rad als Trümmer | Funken am Radstumpf laut Code; nicht im Bild festgehalten |
| S8 | Heck in die Wand, 90 km/h (rückwärts) | OK | 86,9 Pkt. hinten, Spoiler und Diffusor ab, „schwer“ | HUD hinten rot |
| S9 | Auffahrunfall auf Bot (+60 km/h Differenz, 213 auf 153 km/h) | OK | Spieler 16,5 Pkt. vorne, Bot 16,7 Pkt. hinten | symmetrisch, plausibel |
| S10 | Trümmer liegen und verschwinden | OK | Alter 0 bis 8 s deckend, ab 8 s Ausblenden (8,1 s → Deckkraft 0,87), bei 9 s entfernt | wie spezifiziert |
| S11 | Funken / Rauch / Flammen | OK (visuell) | Funken beim Aufprall, schwarzer Rauch und kleine Flamme bei schwerem Frontschaden | Bilder schaden-03/04 |
| S12 | Schadensanzeige im HUD | OK | Zonen grün <25, gelb 25–59, rot ≥60; Räder rot = Platten, dunkel = verloren | bei 646 px Breite sehr klein |
| S13 | Weniger Leistung → Beschleunigung | OK | Neu: 0–100 in 3,1 s, 0–200 in 9,4 s, 225 km/h nach 14 s. Nach 45-Pkt.-Frontcrash: 4,0 s / 12,7 s / 204 km/h | deutlich spürbar |
| S14 | Auto zieht zur Seite | OK, aber sehr stark | Nach 50 Pkt. Seitenschaden ohne Lenken nach ca. 4 s 14 m seitlich in der Leitplanke; auch der Autopilot fährt mit 9,6 m Versatz neben der Strecke | siehe F6 |
| S15 | Schaden „Aus“ | OK | 0 Punkte, keine Trümmer, Leistung 100 %, HUD grau | |
| S16 | Schaden „Nur optisch“ | OK mit Anmerkung | Zonen/Dellen/Trümmer ja (nicht physikalisch), Leistung und Fahrverhalten unverändert (3,1 s / 9,4 s) | Platten wird im HUD rot angezeigt, ohne Wirkung (F7) |
| R1 | Startreifen Weich/Mittel/Hart wählen | OK | Menü-Auswahl „Weich“ → compound 0, HUD-Buchstabe „W“ | |
| R2 | Reifenanzeige im HUD | OK | 4 Balken mit Restprofil, Buchstabe der Mischung | Farbe immer „kalt“ (F2) |
| R3 | Verschleiß „Schnell (×3)“, Weich | OK | 0,0036 pro s (=0,0012×3), nach 62 s: 0,784 auf allen 4 Rädern | alle Räder exakt gleich (F8) |
| R4 | Reifentemperatur im Rennen | FEHLER | Start 38 °C, nach 20 s ca. 28 °C, Maximum über 20 s Autopilot: 26,7 °C; Weich-Fenster 85–115 °C | Grip-Faktor 0,785 statt ~1,08 (F2) |
| R5 | Temperatur bei manuellem Driften | AUFFÄLLIG | nur mit Handbremse heizen die Hinterreifen auf max. 84,5 °C, Vorderreifen bleiben ~37 °C | |
| R6 | Grip-Abfall durch Verschleiß | nur rechnerisch | wearGrip: 1,0 bei 100 %, 0,92 bei 30 %, 0,74 bei 0 % | Fahrdynamik nicht separat gemessen |
| B1 | Autopilot fährt bei Reifen <35 % in die Box | OK | Einfahrt ab ca. −320 m, im Boxengasse ≤ 78 km/h, Halt bei Box 161 m | |
| B2 | Tempobegrenzer 80 km/h | OK | Vollgas in der Boxengasse: max. 80 km/h; Einfahrt mit 198 km/h → sofort 80 km/h | abrupt ohne Bremsweg (F9) |
| B3 | Halteplatz und Hinweis | OK | Hinweis „BOX · 80 km/h · 158 m … · Halten … · Service x s“ | |
| B4 | Boxen-Menü | OK | Reifenwahl (Weich/Mittel/Hart), Nur Reifen 2,5 s, Reifen + Aero 5,5 s, Reifen + Komplett 2,5+3+0,1×Punkte (max. 15 s), „Ohne Service weiter“ | Menü wird vom HUD überdeckt (F4) |
| B5 | Fortschrittsbalken | OK | 0,45 nach 2,5 s von 5,5 s; Hinweis zählt herunter | teilweise vom Schadens-Panel verdeckt |
| B6 | Reparatur „Reifen + Aero“ mit Weich | OK | Mischung → Weich („W“), Reifen 100 %, Zonen vorne/hinten → 0 | |
| B7 | Reparatur „Komplett“ | OK | Zonen 0, Spur 0, verlorenes Rad wieder da, Platten weg, Leistung 100 % | Bild reifen-02 |
| B8 | Ausfahrt zurück ins Rennen | OK | Begrenzer bis Boxenende (s=343), dann Rückkehr auf die Ideallinie, Beschleunigung normal | |
| B9 | Bot-Boxenstopp | OK | Bot wartet hinter dem Spieler in der Box (Abstand), danach 2,5 s Service, Mittel, Reifen 0,21 → 1,00 | Bot wartet beliebig lange, solange der Spieler in der Box steht |
| G1 | Ganzes Rennen Cala Serena, 2 Runden, 3 Bots, Autopilot | FEHLER | Alle 4 Autos stehen am Ende von Runde 1 vor der Ziellinie fest (F1) | erst nach Wegschieben der Spielfigur per Konsole lief das Rennen weiter |
| G2 | Rundenzählung / HUD „Runde“ | OK | 1/2 → 2/2 nach der Ziellinie, „Letzte 1:33,11“ | |
| G3 | Positionsanzeige | OK | wechselt korrekt (4/4 → 2/2 am Ende) | |
| G4 | Ergebnis-Bildschirm | OK mit Anmerkung | „2. Platz, Gesamt 2:57,96 / Bestzeit 1:24,85“, Tabelle mit Pl./Fahrer/Gesamt/Beste Rd. | Leon nach 15 s weiter „im Rennen“ (nicht abschließend geprüft) |
| G5 | Bestzeit im Menü | OK | Hauptmenü „Streckenbestzeit 1:24,85“, Streckenliste „Cala Serena … Bestzeit 1:24,85“, localStorage 84,85 | |
| K1 | Konsole (onlyErrors) | OK | keine Fehler | |
| T1 | Crash-Sounds | nicht geprüft | – | Ton auf Wunsch aus |

## Funde im Einzelnen

### F1: Unsichtbare Spielfigur blockiert die Strecke, Rennen bleibt hängen (Schweregrad: hoch)

**Beobachtung:** Nach dem Einsteigen wird die Spielfigur zwar ausgeblendet und ihr Körper mit `body.setEnabled(false)` deaktiviert (`PlayerController.ts`, Zeile 92), der Kapsel-Collider bleibt in der Physik aber wirksam. Raycasts treffen ihn, und Autos prallen davon ab. Die Kapsel steht dort, wo man in das Auto eingestiegen ist, auf der Startaufstellung, auf Cala Serena 1,4 m neben der Mittellinie.
Am Ende von Runde 1 fährt der Spieler (Autopilot) mit Vollgas gegen die unsichtbare Kapsel und steht. Gaspedal 1, Motorkraft 8653 N, Tempo 0. Auch alle drei Bots stauen sich dahinter (Mila 2,5 m vor der Kapsel, Leon 7,2 m, Noah 11,7 m) und kommen nicht mehr weiter. Das Rennen wird nie beendet. Ich habe das zweimal nachgestellt: einmal mit 6 Runden und Verschleiß, einmal mit 2 Runden.
Diagnose per Konsole: `world.castRay` vom Auto nach vorn trifft in 2,25 m einen Collider vom Typ Kapsel an einem kinematischen Körper. Dessen Handle ist identisch mit `__game.player.actor.collider.handle`, obwohl `isEnabled()` sowohl für den Collider als auch für den Körper `false` meldet.

**Nachstellen:**
1. Strecke Cala Serena, 2 Runden, 3 Gegner.
2. Rennen starten, auf dem Startplatz mit E einsteigen.
3. Eine Runde fahren (oder Autopilot). Kurz vor der Start-/Ziellinie (t ≈ 0,007 bis 0,012) prallt das Auto gegen ein unsichtbares Hindernis. Die Bots bleiben dort ebenfalls hängen.
4. Nur als Testumgehung: Wird `__game.player.actor.body` per Konsole 60 m nach unten versetzt, fahren alle Autos weiter, und das Rennen endet normal.

**Folge:** Das Rennen lässt sich auf dieser Strecke nicht beenden. Die gemessene Rundenzeit von Runde 1 (1:33,11) ist durch die Blockade verfälscht. Auf anderen Strecken hängt die Wirkung davon ab, ob die Ideallinie über den Einstiegspunkt führt.

![Spielerauto steht vor der Ziellinie, Vollgas, 0 km/h](bilder/rennen-01-auto-blockiert-am-start.jpg)
![Spieler und alle Bots stauen sich vor der Ziellinie](bilder/rennen-02-alle-autos-blockiert-vor-ziel.jpg)

### F2: Reifen werden nie warm, dadurch dauerhaft ~20–25 % weniger Grip (Schweregrad: hoch)

**Beobachtung:** Die Reifen starten mit 38–40 °C und kühlen dann im Rennen auf etwa 26–28 °C ab, kurz über der Umgebungstemperatur von 25 °C. Über 60 s Autopilot mit Weich lag das Maximum bei 26,7 °C. Das Arbeitsfenster ist 85–115 °C bei Weich, 95–125 °C bei Mittel und 110–140 °C bei Hart. `temperatureGrip` fällt damit auf seinen Mindestwert von 0,75, und `tires.grip()` ergibt 0,785 statt etwa 1,08. Erwärmen lassen sich die Reifen nur mit der Handbremse, und dann auch nur hinten (max. 84,5 °C), weil `skidding` dort fest auf 1 gesetzt wird.
Ursache laut Code (`Tires.step`): Die Kühlung `0,05·(T−25)·(1+0,02·v)` ist bei Renntempo viel stärker als die Erwärmung `0,8·slip·v` bei sauberer Fahrt. Das HUD zeigt deshalb alle vier Reifen ständig als „kalt“ (blau). Das betrifft Spieler und Bots gleichermaßen, das Kräfteverhältnis bleibt also gleich. Die Mischungen unterscheiden sich in der Praxis aber kaum noch, und die Temperaturanzeige hat keinen Informationswert.

**Nachstellen:**
1. Beliebige Strecke, Startreifen Weich, Rennen starten, normal fahren oder Autopilot.
2. Nach 20 s `__game.player.car.tires.temperature` ansehen: etwa 27 °C an allen vier Rädern. Im HUD sind alle Balken im Zustand `data-state="cold"`.

![HUD: alle Reifen dauerhaft „kalt“ (blau), auch bei 104 km/h](bilder/reifen-04-hud-reifen-immer-kalt.jpg)

### F3: Härterer Seitencrash ergibt weniger Schaden als leichterer (Schweregrad: mittel)

**Beobachtung:** Seitlich in die Wand (Aurelia Speedbowl, t=0,3):
- 100 km/h: ein Kontakt mit Δv 22,3 m/s → **79,2 Punkte**
- 130 km/h: erster Kontakt Δv 13,1 m/s → 42,5 Punkte, zweiter Kontakt 0,03 s später mit Δv **19,6 m/s → 0 Punkte**, weil die Zone noch 0,25 s Abklingzeit hat → **insgesamt 42,5 Punkte**

Das Ergebnis ist reproduzierbar (zweimal identisch). Beim 150-km/h-Frontcrash trat dasselbe Muster auf: Nach dem ersten Kontakt wurden zwei weitere mit 18 m/s ignoriert, dort war die Zone aber schon bei 100. `Damage.hit` übernimmt den ersten Kontakt über 2,5 m/s und sperrt die Zone danach. Ein späterer, stärkerer Teil desselben Aufpralls wird verworfen, statt das Maximum zu nehmen oder die Differenz nachzutragen.

**Nachstellen:** Auto quer zur Fahrtrichtung mit 130 km/h gegen die Leitplanke schieben, mit `damage.hit` mitschreiben und dann mit 100 km/h vergleichen.

### F4: HUD überlagert Boxen-Menü und Service-Balken (Schweregrad: mittel)

**Beobachtung:** Im Browserfenster (646×363 CSS-Pixel) liegen Positions-Panel, Minikarte, Schadens-Panel und Tacho *über* dem Boxen-Menü. Die Überschrift „BOX“ ist halb verdeckt, die Minikarte liegt auf dem Button „Reifen + Aero“, und der Text „Reifen + Komplett“ ist teilweise verdeckt. Der Service-Fortschrittsbalken mit Hinweis wird zum Teil vom Schadens-Panel verdeckt. Das HUD bleibt sichtbar, solange das Menü offen ist. In größeren Fenstern ist es vermutlich weniger schlimm; das habe ich nicht geprüft, weil die Größen-Emulation das Canvas falsch skalierte.

**Nachstellen:** Fenster klein, in die Box fahren, halten und das Menü ansehen.

![Boxen-Menü vom HUD überdeckt](bilder/reifen-01-boxenmenue-hud-ueberlappt.jpg)
![Service-Balken teils vom Schadens-Panel verdeckt](bilder/reifen-03-service-fortschrittsbalken.jpg)

### F5: Frontschaden schon bei ~60–75 km/h am Maximum (Schweregrad: niedrig, Balance)

Ein Frontalaufprall mit 60 km/h ergibt bereits 59,4 Punkte (Leistung −30 %), ab etwa 75 km/h ist der Frontschaden mit 100 Punkten gedeckelt (Leistung −50 %). Zwischen 100 und 150 km/h frontal gibt es keinen Unterschied mehr. Bei 150 km/h verliert das Auto weder Räder noch Reifen und bleibt mit halber Leistung fahrbar, denn Räder können nur bei Seitenschaden abfallen. Für ein Arcade-Spiel ist das vertretbar, wirkt aber unrealistisch: Ein Einschlag mit 150 km/h hat dieselben Folgen wie einer mit 80 km/h.

![Frontalcrash 120 km/h: Funken, Splitter, Haube fliegt](bilder/schaden-03-frontal-120kmh-aufprall.jpg)
![Nach Frontalcrash: Rauch, kleine Flamme, Haube liegt vor dem Auto](bilder/schaden-04-frontal-rauch-haube-liegt.jpg)

### F6: Seitenschaden zieht das Auto sehr stark zur Seite, auch Bots kommen nicht zurecht (Schweregrad: niedrig bis mittel)

Nach 50 Punkten Seitenschaden steht die Spur schon auf dem Maximum von ±0,06 rad. Ohne Gegenlenken landet das Auto nach etwa 4 s Vollgas 14 m seitlich in der Leitplanke. Der Autopilot bzw. die Bot-KI gleicht das nicht aus und fährt mit 9,6 m Versatz neben dem Asphalt (Streckenbreite 15 m, also ±7,5 m). Ein beschädigter Bot fährt dadurch dauerhaft über Gras oder Kies. Da Bots nur bei „schwer“ (≥60) oder Platten an die Box gehen, bleiben sie bei 25–59 Punkten seitlich so unterwegs.

![Seitenschaden: Rad verloren](bilder/schaden-07-seite-rad-verloren.jpg)

### F7: Modus „Nur optisch“ zeigt Reifenplatzer im HUD ohne Wirkung (Schweregrad: niedrig)

Im Modus „Nur optisch“ würfelt `Damage.hit` weiterhin Platten (`flats`). Das HUD zeigt den Reifen rot, das Rad wird auf 85 % geschrumpft, aber Grip und Fahrverhalten bleiben unverändert (gemessen: 3,1 s / 9,4 s wie neu). Das kann Spieler verwirren. Ansonsten verhält sich der Modus wie erwartet: Dellen, Trümmer (nicht physikalisch), Rauch, keine Leistungsfolgen.

![Modus Nur optisch: Dellen und Trümmer, volle Leistung](bilder/schaden-08-modus-nur-optisch.jpg)

### F8: Reifen verschleißen exakt gleich an allen vier Rädern (Schweregrad: niedrig)

Der Verschleiß hängt nur von der Zeit ab, und zwar wenn das Rad rollt und das Tempo über 0,1 liegt. Rutschen oder Last spielen keine Rolle, nur Übertemperatur würde zählen, und die tritt nach F2 nie auf. Alle vier Reifen haben deshalb immer genau dasselbe Restprofil (z. B. 0,784 / 0,784 / 0,784 / 0,784). Die vier separaten Balken im HUD sagen dadurch nichts Zusätzliches aus. Werte mit Weich ×3: 0,0036 pro s, also 35 % nach etwa 180 s (gut 2 Runden Cala Serena).

### F9: Tempobegrenzer bremst schlagartig (Schweregrad: niedrig)

Wer mit 198 km/h in die Boxengasse fährt, ist im nächsten Physikschritt bei 80 km/h, weil `PitStop.updateLimit` die Geschwindigkeit hart setzt. Es gibt weder Strafe noch Bremsweg. Das ist funktional korrekt, wirkt aber wie ein Teleport und lässt sich ausnutzen, weil man vor der Box nicht bremsen muss.

### F10: Kleinigkeiten (Schweregrad: niedrig)

- Leitplanken sind von außen unsichtbar (einseitige Darstellung). Spielerisch irrelevant, fiel nur bei Kameraperspektiven außerhalb der Strecke auf.
- Auf Aurelia Speedbowl liegt die Mauer bei t=0,3 außen 63 m hinter dem Streckenrand (großes Kiesbett). Gegen die Wand kommt man dort nur mit Absicht.
- Ergebnis-Bildschirm: „Leon“ stand 15 s nach Rennende noch auf „im Rennen“. Ob er noch auf der Strecke war oder festhing, habe ich nicht weiter verfolgt.
- „Cala Serena“ ist mit 2,703 km nicht die kürzeste Strecke; das ist der Alpenring mit 2,065 km. Das betrifft nur die Testvorgabe, nicht das Spiel.
- Die Lackierung des Spielerautos wechselte zwischen meinen Rennen. Ursache ist vermutlich der Garage-Tester im Nachbartab (gemeinsamer localStorage), also kein Fehler.

## Bilder Schaden

![Frontal 50 km/h, HUD vorne rot](bilder/schaden-01-frontal-50kmh-hud.jpg)
![Heckcrash: Spoiler ab, HUD hinten rot](bilder/schaden-06-heck-spoiler-ab.jpg)
![Kiesbett und Wand auf Aurelia Speedbowl](bilder/schaden-05-150kmh-kiesbett-wand.jpg)
![Nach Komplettreparatur: alle Teile und Räder wieder dran, Ausfahrt](bilder/reifen-02-nach-komplettreparatur-ausfahrt.jpg)
![Ergebnis-Bildschirm Cala Serena](bilder/rennen-03-ergebnis.jpg)

## Was ich nicht oder nur eingeschränkt prüfen konnte

- **Crash-Sounds:** nicht geprüft (Ton auf Wunsch aus).
- **Echtzeit-Fahrgefühl:** Gesteuert habe ich per Harness, also Tastatur-Events und Bild-für-Bild-Simulation, nicht mit echter Hand am Lenkrad. „Spürbare“ Folgen habe ich über Messwerte belegt (Beschleunigung, Spurversatz).
- **Bild „schaden-02“** ist ohne Postprocessing-Pipeline direkt gerendert. Das Auto wirkt darin halbtransparent; das ist ein Effekt dieses Testrenderings und kein Spielfehler.
- **Crash gegen Bot:** Messwerte liegen vor, ein Screenshot nicht, weil der Browserbereich in dem Moment ausgeblendet war.
- **Funken am verlorenen Rad beim Fahren:** im Code vorhanden, nicht im Bild festgehalten.
- **Boxenstopp per Autopilot:** Die Bot-KI startet den Service selbst (Mittel, bei „schwer“ Komplett), noch bevor man im Menü klicken kann. Die Menü-Auswahl (Weich, Hart) habe ich deshalb mit manuell platziertem Auto ohne Autopilot geprüft. Ein Klick während eines bereits laufenden Service wird ignoriert; das entsteht nur durch das Harness.
- **Grip-Abfall durch Verschleiß:** nur aus der Formel abgeleitet, nicht als Rundenzeit-Vergleich gemessen.
- **Größere Fenster:** Die Viewport-Emulation (1280×720) skalierte das Canvas falsch (nur ein Viertel gerendert). Ich habe deshalb im Standardfenster 646×363 getestet. Die HUD-Überlappung (F4) bei großen Fenstern ist ungeprüft.
- **Rennen mit mehr als 2 Runden bis zum Ziel** und alle anderen Strecken für F1: nicht systematisch geprüft.
