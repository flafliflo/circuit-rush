# Testbericht: Fahren, Steuerung, Kies, zu Fuß

**Spiel:** Circuit Rush (Vite-Dev-Server, localhost:5173)
**Strecke:** fast nur Aurelia Speedbowl (5,370 km)
**Testart:** Manuell mit simulierten Tasten über das Test-Harness (`H.run`, `H.hold`, `H.k`). Die Spielzeit lief Bild für Bild mit 60 fps. Messwerte stammen aus `__game.player.car` (speed, signed, drive.gear/rpm, surface) und `H.info()`.
**Ton:** auf Wunsch ausgeschaltet. Den Ton habe ich nicht geprüft.
**Dauer:** rund 35 Minuten aktives Testen. Der Spielcode wurde nicht verändert.

## Übersicht

Fahrzeug, Steuerung, Kameras, Aussteigen/Laufen, Pause und Zurücksetzen funktionieren grundsätzlich. Es gab keine JavaScript-Fehler in der Konsole. Die wichtigsten Funde:

1. **Bots rammen ein stehendes Auto auf der Ideallinie ungebremst mit ca. 180 km/h** (hoch). Danach steht ein beschädigter Bot teils 8–12 s direkt hinter dem stehenden Auto. Den gemeldeten Fall mit „~25 s festhängen“ konnte ich teilweise nachstellen (≈12 s).
2. **Bremsen auf Gras ist genauso gut oder besser als auf Asphalt** (mittel): 33,1 m auf Gras gegen 35,0 m auf Asphalt aus 100 km/h.
3. **Im Kiesbett verliert das Auto wenig Tempo**, und Kies bremst beim Bremsen fast wie Asphalt (mittel/niedrig). In der Schikane fährt man geradeaus durchs Kies wieder auf die Strecke und in die Mauer gegenüber. Staub und Steine werden erzeugt, sind aber kaum zu sehen.
4. **Die Lenkhilfe wirkt nur, wenn das Auto rutscht.** Ohne Handbremse lässt sich das Auto praktisch nicht zum Übersteuern bringen (Schwimmwinkel ≤ 3,4°). Es fährt „wie auf Schienen“ (niedrig, Design).
5. **Cockpit-Kamera:** Bei starkem Frontschaden verdeckt ein großer orangefarbener Funkenfleck die Sicht (niedrig).
6. Kleinigkeiten: Die Start-„Gerade“ der Speedbowl ist leicht gebogen. Ein Auto ohne Lenkeingabe kommt nach ca. 10 s von der Strecke ab (niedrig). Dazu kommen WebGL-Warnungen „Framebuffer incomplete“ im Hintergrund-Tab.

## Testfälle

| # | Testfall | Ergebnis | Messwert | Kommentar |
|---|---|---|---|---|
| 1 | Beschleunigung 0–100 km/h | OK | 3,1 s (gerade), 3,4 s (mit Lenkkorrektur) | sportlich, passt |
| 2 | Beschleunigung 0–200 km/h | OK | 9,8 s | |
| 3 | Gangwechsel (Tacho) | OK | 1→2 bei 77 km/h, 2→3 113, 3→4 153, 4→5 196, 5→6 237 km/h; jeweils bei ca. 6750 U/min | Gang und Drehzahl im Tacho schlüssig, Rückschalten beim Bremsen bis Gang 1 |
| 4 | Höchstgeschwindigkeit (Aurelia, Start-Ziel-Gerade) | OK | 267 km/h nach 22 s, steigt noch (6. Gang, 6390 U/min) | Gerade endet vorher; Endtempo nicht erreicht |
| 5 | Bremsweg 100→0 (Asphalt) | OK | 35,0 m (1,12 g); einmal 42 m mit Lenkkorrektur | |
| 6 | Bremsweg 200→0 (Asphalt) | OK | 134,5 m in 4,9 s (1,18 g) | Abtrieb wirkt |
| 7 | Rückwärtsgang (S im Stand halten) | OK | Rückwärtsgang nach genau 0,4 s; 10 km/h nach 1,6 s, max. ca. 38 km/h rückwärts | W bremst beim Rückwärtsfahren (ca. 9,4 m/s²) |
| 8 | Lenken bei 60 km/h | OK | Gierrate 34°/s, 1,33 g quer, Schwimmwinkel ≤ 2° | |
| 9 | Lenken bei 120 km/h | OK | Gierrate 23°/s, 1,59 g quer, Schwimmwinkel 0,4° | sehr stabil |
| 10 | Handbremsen-Drift 90 km/h | OK | Schwimmwinkel 8–13° nach 0,6 s Handbremse | Bremsspuren und Rauch sichtbar |
| 11 | Lenkhilfe Aus/Normal/Stark (Drift loslassen) | OK | Aus: Winkel wächst auf 42° in 0,6 s; Normal: fällt auf 8°; Stark: auf 0° in 0,3 s | deutlich unterscheidbar, nur beim Rutschen |
| 12 | Lenkhilfe bei normaler Kurvenfahrt | AUFFÄLLIG | Gierrate/Querbeschleunigung bei allen 3 Stufen gleich (±0,2°/s) | Einstellung ohne Drift wirkungslos |
| 13 | Übersteuern/Dreher (Vollgas + volle Lenkung 40 km/h; Lastwechsel 140 km/h) | AUFFÄLLIG | max. Schwimmwinkel 3,4° bzw. 0,3°, kein Dreher | Dreher nur mit Handbremse möglich |
| 14 | Kameras (C) | OK / AUFFÄLLIG | 4 Modi: Verfolger nah, Verfolger weit, Cockpit, Motorhaube; danach wieder Modus 0 | Cockpit: oranger Funkenfleck bei Frontschaden; während des Einsteigens wird C ignoriert |
| 15 | Aussteigen bei hoher Geschwindigkeit | OK | bei 65 km/h und 5,47 km/h abgelehnt | |
| 16 | Aussteigen < 5 km/h | OK | bei 4,6 km/h möglich; Auto bremst danach selbst auf 0 | |
| 17 | Zu Fuß laufen | OK | 3,46 m/s | Hinweis „WASD · Zur Fahrertür“ |
| 18 | Sprinten (Shift) | OK | 6,99 m/s | |
| 19 | Springen (Leertaste) | OK | Sprunghöhe 1,0 m | |
| 20 | Wiedereinsteigen | OK | Hinweis „E · Einsteigen“ ab ca. 2,1 m Abstand; E aus 20 m wirkungslos | Kamerafahrt in 0,8 s |
| 21 | Zurücksetzen mit R | OK | Auto steht danach in Streckenmitte, in Fahrtrichtung, 0 km/h, gleiche Position | keine Zeitstrafe |
| 22 | Automatisches Zurücksetzen bei Festhängen | OK | nach 4 s Gas ohne Bewegung | |
| 23 | Falsche-Richtung-Warnung | OK | erscheint nach 1,5 s; verschwindet nach R | |
| 24 | Pause (Esc) | OK | Zeit steht; Esc schaltet um; „Weiter“ geht | gedrückte Taste W bleibt nach der Pause aktiv |
| 25 | Pause → Neustart | OK | Zustand „Paddock“, Rennzeit 0, man muss wieder einsteigen | |
| 26 | Pause → Hauptmenü | OK | Hauptmenü erscheint; Pause geht auch im Countdown | |
| 27 | Kiesbett geradeaus (Schikane t≈0,24, 138 km/h) | AUFFÄLLIG | Ausrollen ca. 0,4 g (138→100 km/h in ~2,3 s) | Auto quert das Kies, kommt zurück auf die Strecke, prallt mit 83 km/h gegen die Mauer gegenüber |
| 28 | Kies / Gras / Asphalt: Ausrollen aus 100 km/h | OK | Asphalt 170,6 m (0,23 g), Gras 146,8 m (0,27 g), Kies 80–95 m (0,42–0,49 g) | |
| 29 | Kies / Gras / Asphalt: Vollbremsung aus 100 km/h | FEHLER | Asphalt 35,0 m, **Gras 33,1 m**, Kies 42,3–42,8 m | Gras bremst besser als Asphalt |
| 30 | Beschleunigen auf Gras | OK | 0–3 s: 50 km/h (Asphalt 99 km/h) | |
| 31 | Staub/Steine im Kies sichtbar | AUFFÄLLIG | 95 Staub- und 40 Steinpartikel aktiv | im Bild kaum zu sehen; Staubwolke erst beim Verlassen erkennbar |
| 32 | Randsteine | OK | Oberfläche „Curb“ an 2 Rädern erkannt, kein Tempoverlust (66,5 km/h nach 2 s wie auf Asphalt) | Rütteln messbar, aber gering |
| 33 | Bots um ein stehendes Auto (Gerade, Ideallinie) | FEHLER | Bot fährt mit 178 km/h ungebremst auf; eigener Schaden vorne 93–100 %; Massenkarambolage | siehe Fund 1 |
| 34 | Bots um ein stehendes Auto (Gerade, 3 m neben der Linie) | OK | alle 5 Bots fahren mit ~200 km/h sauber vorbei | |
| 35 | Bots um ein stehendes Auto (langsame Kurve, Scheitelpunkt) | OK | Bots stauen sich kurz (max. 3,3 s < 15 km/h je Bot) und fahren vorbei; leichter Kontakt (16 % Schaden) | |
| 36 | Bots um ein quer stehendes Auto (Schikane) | OK | alle vorbei, Mindestabstand 7 m | |
| 37 | Festhängender Bot hinter stehendem Auto (gemeldeter Verdacht) | AUFFÄLLIG | teilweise nachgestellt: ≈12 s, 5–8 m hinter mir, 0–3 km/h | 25 s nicht erreicht |
| 38 | Konsole | OK | 0 Fehler; ca. 260 WebGL-Warnungen „Framebuffer incomplete: zero size“ | vermutlich weil der Tab im Hintergrund war |
| 39 | Ton | nicht geprüft | – | nicht geprüft (Ton auf Wunsch aus) |

## Funde im Einzelnen

### F1 – Bots rammen ein stehendes Auto auf der Geraden ungebremst (Schweregrad: hoch)

Ein Auto, das auf der Ideallinie einer schnellen Geraden steht (nach Dreher, Unfall oder Aussteigen), wird vom ersten Bot mit ca. 178 km/h ohne Bremsen gerammt. Die nachfolgenden Bots fahren ebenfalls auf, ein Bot überschlägt sich. Gemessen: 0,1 s vor dem Aufprall fuhr der Bot 4 m hinter mir noch 178 km/h. Danach hatte ich vorne 93–100 % Schaden. In 3 von 3 Läufen mit Auto auf der Linie gab es einen Aufprall. Stand das Auto 3 m neben der Linie, gab es 0 von 1 Aufprall.

Ursache laut Code (nur gelesen): Der Vorausstrahl der Bots reicht `12 + 0,3·v` m, bei 50 m/s also ca. 27 m. Zum Bremsen aus 180 km/h braucht man aber ca. 100 m. Die Folgelogik prüft nur `gap ≤ 12 + 0,55·v` (≈ 40 m).

**Nachstellen:** Aurelia Speedbowl starten, nach dem Start das eigene Auto auf der Start-Ziel-Geraden mitten auf der Strecke anhalten (Test: `car.place(0.07, 0)`) und warten, bis die Bots nach ca. 6 s kommen.

![Bot überschlägt sich nach Auffahrunfall auf stehendes Auto](bilder/fahren-16-bot-rammt-stehendes-auto-180kmh.jpg)

### F2 – Bot hängt nach dem Aufprall hinter dem stehenden Auto fest (Schweregrad: mittel)

Nach dem Aufprall aus F1 stand ein schwer beschädigter Bot in einem Lauf von ca. 6 s bis 18 s nur 5–8 m hinter meinem Auto, mit 0–3 km/h. In einem anderen Lauf waren es ca. 6–8 s. Die gemeldeten ~25 s habe ich nicht erreicht. Es scheint aber derselbe Mechanismus zu sein. Laut Code setzt der Bot sein Wunschtempo auf `v − 5 + Aggression`, wenn der mittlere Strahl das Hindernis trifft und die Seitenstrahlen (±15°) nicht freier sind. Aus dem Stand heißt das: weiter bremsen. Nur der Festhänge-Zähler (rückwärts nach 2 s, neu setzen nach 6 s) löst die Lage.

**Zur Vermutung des anderen Testers (unsichtbare Spielfigur in der Startaufstellung):** In meinen Läufen war die Figur **nicht** die Ursache. Das Festhängen geschah ca. 250–300 m hinter der Startaufstellung (t = 0,07 gegenüber Start t ≈ 0,015) und direkt hinter meinem Auto, das der Bot vorher gerammt hatte. Ob die Figur in der Startaufstellung ein eigenes Hindernis ist, konnte ich nicht mehr prüfen: Mein Tab war beim Nachtest schon geschlossen. Laut Code wird der Körper der Figur beim Einsteigen mit `setEnabled(false)` abgeschaltet.

**Nachstellen:** wie F1, danach 20–25 s weiterlaufen lassen und den Abstand und das Tempo der Bots beobachten.

![Bots stauen sich hinter dem stehenden Auto in der langsamen Kurve](bilder/fahren-17-bots-stauen-sich-in-kurve.jpg)

### F3 – Auf Gras bremst man besser als auf Asphalt (Schweregrad: mittel)

Bei gleichem Auto und gleichem Schaden, jeweils aus 100 km/h mit gehaltener S-Taste:

| Untergrund | Bremsweg | Mittlere Verzögerung |
|---|---|---|
| Asphalt | 35,0 m | 1,12 g |
| Gras | **33,1 m** | **1,19 g** |
| Kies | 42,3–42,8 m | 0,92–0,93 g |

Beim Beschleunigen wirkt Gras wie erwartet bremsend (nach 3 s 50 statt 99 km/h). Beim Bremsen wirkt die geringere Haftung (Grip-Faktor 0,45) offenbar nicht. Rapier wendet den Bremsimpuls wohl unabhängig von der Reibung an. Wer neben die Strecke kommt, kann dort also besser bremsen als auf dem Asphalt.

**Nachstellen:** Auto auf Gras neben der Geraden mit 100 km/h fahren lassen (Test: `place(0.16, -12)` + Geschwindigkeit setzen), S halten und den Weg messen. Dasselbe auf Asphalt `place(0.12, 0)` wiederholen.

### F4 – Kiesbett bremst wenig; Schikanen-Kies wird durchquert (Schweregrad: mittel)

- Ausrollen im Kies: ca. 0,4–0,5 g. Das ist doppelt so stark wie auf Asphalt (0,23 g), aber ein Auto mit 138 km/h kommt nach ca. 60–70 m Kies noch mit ~100 km/h heraus.
- Vollbremsung im Kies: 0,93 g. Das ist nur ca. 17 % schwächer als auf Asphalt. In echt bremst man im Kies deutlich schlechter, dafür „frisst“ das Kies das Tempo.
- In der Schikane (t ≈ 0,24–0,27) liegt das Kiesbett so, dass ein Auto, das geradeaus fährt, quer durchs Kies wieder auf den Asphalt kommt. Dann prallt es mit 83 km/h gegen die Mauer gegenüber, die direkt am Streckenrand steht (Abstand 15,5 m zur Mitte). Das Kiesbett schützt hier also nicht vor dem Einschlag.
- Staub und Steine werden erzeugt (95 bzw. 40 aktive Partikel), sind aber im Bild kaum zu sehen: Die Steine haben 8,5 cm Punktgröße in Kiesfarbe. Eine Staubwolke sieht man erst beim Verlassen des Kiesbetts.

**Nachstellen:** Aurelia, auf der Start-Ziel-Geraden ca. 5 m rechts der Mitte mit ~140 km/h geradeaus in die erste Schikane fahren und Gas wegnehmen.

![Im Kiesbett bei 128 km/h, kaum Staub](bilder/fahren-04-kiesbett-128kmh.jpg)
![Ausschnitt: keine sichtbaren Steine](bilder/fahren-05-kiesbett-zoom-kaum-staub.png)
![Kies durchquert, Einschlag in die Mauer gegenüber](bilder/fahren-06-kies-durchquert-mauer-gegenueber.jpg)

### F5 – Fahrverhalten „auf Schienen“; Lenkhilfe ohne Drift wirkungslos (Schweregrad: niedrig, Design)

- Bei 120 km/h hält das Auto 1,6 g Querbeschleunigung bei nur 0,4° Schwimmwinkel. Bei 60 km/h sind es 1,33 g bei 2°.
- Vollgas mit voller Lenkung im 1. Gang (40 km/h) ergibt höchstens 3,4°. Gas wegnehmen in der Kurve bei 140 km/h ergibt 0,3°. Ohne Handbremse habe ich keinen Dreher erreicht.
- Die drei Lenkhilfe-Stufen unterscheiden sich nur, sobald das Auto rutscht (Fall 11). Bei normaler Kurvenfahrt (Fall 12) sind die Werte gleich. Spieler mit „Aus“ merken also im normalen Fahren keinen Unterschied.

![Handbremsdrift mit Lenkhilfe Aus](bilder/fahren-03-handbremsdrift-lenkhilfe-aus.jpg)

### F6 – Cockpit-Kamera: Funkenfleck bei Frontschaden verdeckt die Sicht (Schweregrad: niedrig)

Ab über 90 % Frontschaden sprühen Funken an der Motorhaube. In der Cockpit-Kamera (Modus 2) erscheinen sie als großer, heller, orangefarbener Fleck mitten im Bild. In den anderen Kameras ist das nur ein kleiner Lichtpunkt auf dem Dach/der Haube.

**Nachstellen:** Auto vorne stark beschädigen (z. B. in eine Mauer fahren), C bis zur Cockpit-Ansicht drücken.

![Cockpit mit orangem Fleck](bilder/fahren-09-kamera2-cockpit-oranger-fleck.jpg)

### F7 – Start-„Gerade“ ist leicht gebogen; Auto ohne Lenkung kommt von der Strecke ab (Schweregrad: niedrig)

Die Streckenrichtung ändert sich von t = 0 bis 0,1 von 97,9° auf 88,6°. Das liegt am Spline-Überschwinger am Übergang zur Zielkurve. Mit Vollgas ohne Lenkung wandert das Auto ca. 10 m seitlich und landet nach ~10 s im Gras und in den Bäumen. Für eine Strecke namens „Speedbowl“ ist das eher unerwartet, aber kein Fehler.

![Ohne Lenkung von der Geraden abgekommen](bilder/fahren-02-abgedriftet-gras-baeume.jpg)

### F8 – WebGL-Warnungen in der Konsole (Schweregrad: niedrig)

Es gab ca. 260 Warnungen `GL_INVALID_FRAMEBUFFER_OPERATION … Attachment has zero size`. Danach meldet der Browser „too many errors“. Es gab keine echten Fehler. Wahrscheinlich kommen die Warnungen daher, dass der Tab im Hintergrund lief und 0 Pixel groß war. Bitte im sichtbaren Fenster gegenprüfen.

## Weitere Bilder

| Kamera 0 (Verfolger nah) | Kamera 1 (Verfolger weit) | Kamera 3 (Motorhaube) |
|---|---|---|
| ![](bilder/fahren-07-kamera0-verfolger-nah.jpg) | ![](bilder/fahren-08-kamera1-verfolger-weit.jpg) | ![](bilder/fahren-10-kamera3-motorhaube.jpg) |

![Start Speedbowl](bilder/fahren-01-start-speedbowl.jpg)
![Zu Fuß auf der Strecke](bilder/fahren-11-zu-fuss-auf-strecke.jpg)
![Zurück an der Fahrertür, Hinweis „E · Einsteigen“](bilder/fahren-12-zurueck-an-tuer-einsteigen.jpg)
![Falsche Richtung](bilder/fahren-13-falsche-richtung.jpg)
![Pausemenü](bilder/fahren-14-pausemenue.jpg)
![Hauptmenü nach Pause](bilder/fahren-15-hauptmenue-nach-pause.jpg)
![Randstein](bilder/fahren-18-randstein.jpg)

## Fahrgefühl in Zahlen

- **Antrieb:** 0–100 in 3,1 s, 0–200 in 9,8 s, Vmax über 267 km/h. Das liegt auf GT3-/Supersportwagen-Niveau. Die Schaltpunkte sind gleichmäßig, ein Schaltvorgang dauert 0,12 s mit kurzem Leistungseinbruch.
- **Bremsen:** 1,12 g aus 100 km/h, 1,18 g aus 200 km/h. Das ist glaubwürdig für ein Auto mit Abtrieb.
- **Kurven:** 1,3–1,6 g Querbeschleunigung bei fast ohne Schwimmwinkel. Das ist sehr gutmütig und gut für Tastatur-Spieler. Grenzbereich, Übersteuern und Lastwechsel spürt man kaum, und Drifts gehen nur mit der Handbremse.
- **Lenkung:** volle Lenkung nach ca. 0,3 s. Der Lenkeinschlag sinkt von 35° (Stand) auf 7° (≥ 150 km/h). Bei 60 km/h dreht das Auto mit 34°/s, bei 120 km/h mit 23°/s. Eine Wende auf 17 m Streckenbreite dauerte ca. 4 s.
- **Untergründe:** Gras halbiert die Beschleunigung, bremst aber nicht schlechter (F3). Kies bremst beim Ausrollen doppelt so stark wie Asphalt und beim Bremsen nur wenig schlechter (F4).
- **Schaden:** Bei schwerem Schaden sinkt die Motorleistung auf 50 %. Nach einem Einschlag mit 205 km/h waren 0–67 km/h nur noch in mehr als 3 s statt 2 s möglich.

## Nicht geprüft / Einschränkungen

- **Ton:** nicht geprüft (Ton auf Wunsch aus).
- Gamepad und analoge Eingaben: nicht geprüft, nur Tastatur.
- Mausblick zu Fuß (Pointer Lock): nicht geprüft. Die Kamera zu Fuß habe ich nicht gedreht.
- Andere Strecken als die Aurelia Speedbowl: in diesem Bereich nicht gefahren. Die Kiesbetten anderer Strecken habe ich nicht geprüft.
- Höchstgeschwindigkeit: Die Gerade war zu kurz für das echte Endtempo.
- Bildrate und Ruckeln: Mit dem Harness ist das nicht aussagekräftig, weil die Spielzeit künstlich weiterläuft.
- Ob die unsichtbare Figur in der Startaufstellung ein Hindernis ist: nicht mehr geprüft, weil mein Tab geschlossen war (siehe F2).
- Einige Tests habe ich zur Wiederholbarkeit mit `car.place()` und gesetzter Anfangsgeschwindigkeit gemacht, also ohne echte Anfahrt. Die Lenkhilfe habe ich über `__game.menus.settings.assist` gesetzt. Die Auswahl im Menü „Einstellungen“ ist vorhanden (Aus/Normal/Stark).
- Die Lackierung des Spielerautos stammte aus dem gemeinsamen localStorage (Garage eines anderen Testers). Das hat die Messungen nicht beeinflusst.
- Harness-Hinweis (kein Spielfehler): Ist beim Aufruf von `H.start()` noch W gedrückt, läuft die Figur von der Tür weg, und das Einsteigen schlägt fehl.
