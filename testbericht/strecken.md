# Testbericht: Strecken & Umgebung (Circuit Rush)

Datum: 15.12.2026 · Tester: Claude (manueller Test im Built-in-Browser, eigener Tab) · Build: Vite-Dev-Server, `main` + lokale Änderung an `src/main.ts`

## Übersicht

Ich habe alle 7 Strecken gestartet und mit dem Autopiloten (Bot-KI fährt das Spielerauto) je eine ganze Runde gefahren. Dabei habe ich alle 5 bis 9 Sekunden Spielzeit einen Screenshot gemacht, insgesamt rund 70. Außerdem habe ich gezielte Standbilder mit frei gesetzter Kamera gemacht und Messungen per JavaScript durchgeführt: Baumkronen gegen Leitplanke, Gelände gegen Fahrbahn, Höhe der Deko-Objekte über dem Gelände.

Der Ton war die ganze Zeit aus (AudioContext stummgeschaltet).

**Wichtigste Funde:**

1. **Unsichtbares Hindernis auf der Startgeraden (hoch):** Der Kollisionskörper der Fahrerfigur bleibt nach dem Einsteigen auf der Fahrbahn liegen. Bei t ≈ 0,01 entsteht dadurch auf jeder Strecke am Ende von Runde 1 ein Stau oder eine Massenkollision kurz vor der Ziellinie. Das ist nachgewiesen.
2. **Bäume ragen über Leitplanke und Fahrbahnrand (mittel):** Auf allen Strecken mit Nadelbäumen ist das mit Bildern belegt. Auf Aurelia hängt ein Baum sichtbar über der Fahrbahn.
3. **Verfolgerkamera ohne Kollision (mittel):** Die Kamera kann hinter Mauern geraten. Auf Porto Lumen sieht man dann nur noch die Rückseite der Mauer.
4. **Reifenstapel und Pylonen schweben:** Sie stehen etwa 1,8 bis 2,9 m über dem Gelände (niedrig).
5. **Wechsel der Grafikstufe:** Nach dem Wechsel von Niedrig auf Mittel war das Bild eingefroren, und Einsteigen ging nicht mehr. Das ist nicht sicher reproduziert (mittel). Die Stufe Hoch konnte ich nicht prüfen.

## Testfälle

| # | Testfall | Ergebnis | Kommentar |
|---|---|---|---|
| 1 | Streckenauswahl-Menü (7 Einträge, Name, Ort, Tageszeit, Länge, Bestzeit, Mini-Grundriss) | OK | Alle 7 Strecken vorhanden. Bei 720 px Höhe sind Cala Serena und „Zurück“ erst nach Scrollen sichtbar (Scrollen klappt). |
| 2 | Alpenring: Runde per Autopilot | AUFFÄLLIG | Bäume über der Leitplanke (t 0,72 / 0,78 / 0,83), schwebende Reifenstapel, Massencrash vor dem Ziel |
| 3 | Aurelia Speedbowl: Runde | FEHLER | Baum hängt bei t ≈ 0,726 über die Fahrbahn; starker Dunst bzw. Gegenlicht; Stau vor dem Ziel |
| 4 | Porto Lumen: Runde (Nacht, Mauern) | AUFFÄLLIG | Nachtlicht gut, Runde 1:53,84 gewertet; Kamera hinter der Mauer möglich; Lampenlicht überstrahlt die Mauer |
| 5 | Kesselgrat Bergring: Runde | AUFFÄLLIG | Bäume über der Leitplanke (t 0,288 / 0,317); Felsen ok |
| 6 | Hollowmere Park: Runde | AUFFÄLLIG | Bäume hängen bis an den Fahrbahnrand (t 0,665); stark verwaschener Dunst; Hecken ok; Kollision vor dem Ziel |
| 7 | Mirage Flats: Runde (Flutlicht) | OK / AUFFÄLLIG | Flutlicht, Mond und Palmen gut; Düne ragt bei t ≈ 0,278 über die Leitplanke am Kiesbett |
| 8 | Cala Serena: Runde | AUFFÄLLIG | Bäume über der Leitplanke (t 0,18 / 0,435); Meer wirkt blass bzw. grau; Stau vor dem Ziel |
| 9 | Bäume auf oder über Fahrbahn bzw. Leitplanke | FEHLER | Auf 6 von 7 Strecken belegt (Porto Lumen hat keine Bäume) |
| 10 | Schwebende oder versunkene Objekte | AUFFÄLLIG | Reifenstapel 2,1–2,9 m und Pylonen 1,8 m über dem Gelände. Bäume stehen korrekt auf dem Boden. |
| 11 | Löcher im Boden / Gelände durch die Fahrbahn | OK | Gemessen: Das Gelände liegt nirgends über Fahrbahn oder Schulter. Nur am äußersten Rand großer Kiesbetten und Auslaufzonen steigt es bis zu 5 m über die Leitplanke (Mirage, Aurelia, Hollowmere). |
| 12 | Leitplanken mit Lücken | OK | Keine Lücken gefunden. An Beginn und Ende der Kiesbetten springt die Leitplanke als Diagonale nach außen (Draufsicht Alpenring). |
| 13 | Kamera in Wänden / Gelände | FEHLER | Verfolgerkamera hat keine Kollisionsprüfung (Porto Lumen) |
| 14 | Licht / Nacht-Darstellung | OK / AUFFÄLLIG | Nacht auf Porto und Mirage gut. Aurelia und Hollowmere sind bei Gegenlicht stark überstrahlt. |
| 15 | Boxengasse sichtbar | OK | Boxenmauer und Markierungen sichtbar (Porto Lumen) |
| 16 | Kiesbetten sichtbar | OK | Auf allen Strecken sichtbar (Alpenring, Kesselgrat, Mirage) |
| 17 | Minimap | OK | Grundriss passt zur Strecke, Spielerpunkt bewegt sich passend. Bei Fremdautos auf demselben Punkt ist der Spielerpunkt schwer zu erkennen. |
| 18 | Bestzeit pro Strecke | OK (teilweise) | Porto Lumen: Runde gewertet, HUD zeigt „Letzte/Beste 1:53,84“, gespeichert unter `circuit-rush.street.v1`. Bei den anderen Strecken wurde Runde 1 meist durch Fund 1 verhindert. Die gespeicherten Werte für Alpenring und Cala Serena im localStorage stammen eventuell von anderen Testern. |
| 19 | Grafik Niedrig | OK | Cala Serena: 100 Bäume, keine Schatten, PixelRatio 1, Bild in Ordnung |
| 20 | Grafik Mittel | AUFFÄLLIG | Nach dem Wechsel von Niedrig auf Mittel war das Bild eingefroren und Einsteigen ging nicht (siehe F6) |
| 21 | Grafik Hoch | NICHT GEPRÜFT | Der Tab wurde während des Tests geschlossen |
| 22 | Sound | NICHT GEPRÜFT | Ton auf Wunsch aus |

## Funde im Einzelnen

### F1: Unsichtbarer Kollisionskörper der Fahrerfigur blockiert die Startgerade (hoch)

- **Strecke:** alle; gemessen auf Cala Serena bei t = 0,010, 1,4 m rechts der Mitte. Auf Alpenring, Aurelia und Hollowmere zeigt sich dasselbe Bild bei t ≈ 0,98–0,015.
- **Beobachtung:** Am Ende von Runde 1 bleiben mehrere Autos kurz vor der Ziellinie stehen oder krachen ineinander. Das vorderste Auto hat Vollgas (`gas = 1`) und Tempo 0, vor ihm ist aber nichts sichtbar.
- **Nachweis:** Ein Strahltest (Raycast) quer über die Fahrbahn trifft bei t = 0,010 einen kinematischen Kapsel-Collider. Das ist `player.actor` (Body x = 27,06), deaktiviert (`isEnabled() = false`) und unsichtbar. Das blockierte Auto stand mit seiner Front genau dort. Nachdem ich den Body testweise weggeschoben hatte, fuhren alle wartenden Autos sofort los (0 → 55–88 km/h in 3 s).
- **Ursache (Vermutung):** `PlayerController` ruft beim Einsteigen `actor.body.setEnabled(false)` auf, der Collider wirkt aber weiter.
- **Nachstellen:** Rennen starten, beim Wagen einsteigen (E), Autopilot oder normal fahren. Am Ende von Runde 1 staut es sich an der Einstiegsstelle.

![Stau vor dem Ziel, Cala Serena](bilder/strecken-37-cala-t0004-stau-unsichtbares-hindernis.jpg)
![Kollision vor dem Ziel, Hollowmere](bilder/strecken-28-hollowmere-t0012-kollision-vor-ziel.jpg)
![Stau vor dem Ziel, Aurelia](bilder/strecken-14-aurelia-t0015-stau-vor-ziellinie.jpg)
![Massencrash Alpenring](bilder/strecken-08-alpenring-massencrash-ziel.jpg)

### F2: Bäume ragen über die Leitplanke bis an oder über die Fahrbahn (mittel; bekanntes Problem)

- **Ursache laut Code:** Bäume werden ab Leitplanke + 10 m gesetzt. Die Kronen haben aber einen Radius von etwa 1,13 × Skalierung, also 10–25 m, auf Aurelia (Skalierung 16–29) sogar bis 31 m.
- **Grobe Messung (Kronenradius aus der Bounding Box, eher Obergrenze):** Kronen über der Leitplanke / Krone erreicht den Fahrbahnrand:
  - Alpenring 19 / 2
  - Aurelia 31 / 13
  - Kesselgrat 14 / 2
  - Hollowmere 13 / 5
  - Cala Serena 15 / 2
  - Mirage: Palmen ohne Überhang
  - Porto: keine Bäume
- **Belegte Positionen:**
  - Alpenring: t 0,72 / 0,78 / 0,83 (links)
  - Aurelia: t 0,726–0,73 (rechts); ein Baum hängt sichtbar über der Fahrbahn
  - Kesselgrat: t 0,288 (links), t 0,317
  - Hollowmere: t 0,665 (links); Äste bis auf den Randstein. Dort stehen außerdem zwei Bäume an derselben Stelle (Instanz 105 und 185).
  - Cala Serena: t 0,18 und 0,435 (rechts, Kurveninnenseite)
- **Nachstellen:** Strecke wählen, Autopilot an, an den genannten Stellen nach links oder rechts schauen. Die Standbilder sind mit gesetzter Kamera auf Fahrbahnhöhe gemacht.

![Aurelia t 0,726: Baum über der Fahrbahn](bilder/strecken-11-aurelia-t0726-baum-ueber-fahrbahn.jpg)
![Aurelia t 0,73 Standbild](bilder/strecken-12-aurelia-t073-baeume-standbild.jpg)
![Hollowmere t 0,665](bilder/strecken-29-hollowmere-t0665-baeume-ueber-fahrbahnrand.jpg)
![Alpenring t 0,78](bilder/strecken-06-alpenring-t078-baeume-ueber-leitplanke.jpg)
![Alpenring t 0,83](bilder/strecken-05-alpenring-t083-baum-leitplanke.jpg)
![Alpenring t 0,72](bilder/strecken-04-alpenring-t072-baum-leitplanke.jpg)
![Kesselgrat t 0,288](bilder/strecken-22-kesselgrat-t0288-baeume-standbild.jpg)
![Kesselgrat t 0,317](bilder/strecken-21-kesselgrat-t0317-baum-leitplanke.jpg)
![Cala Serena t 0,435](bilder/strecken-35-cala-t0435-baum-standbild.jpg)
![Cala Serena t 0,435 Draufsicht](bilder/strecken-36-cala-t0435-draufsicht.jpg)
![Cala Serena t 0,18](bilder/strecken-34-cala-t018-baum-leitplanke.jpg)

### F3: Verfolgerkamera gerät hinter Mauern (mittel)

- **Strecke:** Porto Lumen, t = 0,60, linke Mauer.
- **Beobachtung:** Steht das Auto quer mit dem Heck zur Mauer (nach Dreher oder Unfall), liegt die Kamera 12,3 m neben der Mitte, also hinter der Mauer (Leitplanke bei 9 m). Man sieht nur die Mauerrückseite, das Auto ist verdeckt.
- **Ursache:** `CameraRig` macht nur im Fußgänger-Modus einen Raycast, nicht im Verfolger-Modus.
- **Nachstellen:** Auf Porto Lumen nah an die Mauer fahren, quer stellen (Heck zur Mauer) und stehen bleiben.

![Kamera hinter der Mauer](bilder/strecken-19-porto-t060-kamera-hinter-mauer.jpg)

### F4: Reifenstapel und Pylonen schweben über dem Gelände (niedrig)

- **Alle Strecken mit Steilkurven:** Reifenstapel stehen bei Leitplanke + 0,3 m auf Kantenhöhe der Schulter. Das Gelände liegt dort aber 1,8 m unter der Straße.
- **Gemessener Abstand zum Boden:**
  - Alpenring 2,1–2,2 m
  - Aurelia 2,2–2,5 m
  - Kesselgrat 2,2–2,7 m
  - Cala Serena 2,2–2,9 m
  - Pylonen an der Boxengasse: überall 1,8 m
- Von der Fahrbahn aus sieht man das kaum, von außen deutlich.
- **Nachstellen:** Alpenring, t ≈ 0,13, rechts hinter der Leitplanke aus etwa 7 m Abstand schauen.

![Schwebende Reifenstapel Alpenring](bilder/strecken-09-alpenring-t013-reifenstapel-schweben.jpg)

### F5: Licht – Überstrahlung und Dunst (niedrig)

- Aurelia (Abendgold) und Hollowmere (Morgen): Fährt man Richtung Sonne, ist das Bild fast weiß und Konturen verschwinden (Aurelia t 0,05 und 0,93, Hollowmere t 0,71).
- Cala Serena: Das Meer wirkt grau bzw. weiß statt blau.
- Porto Lumen t ≈ 0,725: Eine Straßenlampe erzeugt einen stark überstrahlten Fleck auf der Mauer.

![Aurelia Dunst](bilder/strecken-10-aurelia-t005-dunst.jpg)
![Aurelia Gegenlicht](bilder/strecken-13-aurelia-t093-gegenlicht.jpg)
![Hollowmere Dunst](bilder/strecken-26-hollowmere-t071-dunst.jpg)
![Cala Meer blass](bilder/strecken-33-cala-t005-meer-blass.jpg)
![Porto Lampe](bilder/strecken-18-porto-t0725-lampe-ueberstrahlt-mauer.jpg)

### F6: Bild eingefroren nach Wechsel der Grafikstufe Niedrig → Mittel (mittel, nicht sicher reproduziert)

- **Strecke:** Cala Serena.
- **Schritte:** Einstellungen → Grafik Niedrig → Übernehmen → Rennen starten (Bild ok). Dann Hauptmenü → Einstellungen → Grafik Mittel → Übernehmen → Rennen starten.
- **Beobachtung:** Einsteigen klappte nicht; der Hinweis „E · Einsteigen“ blieb stehen, Zustand „Paddock“. Weitere Frames änderten das Bild nicht.
- Beim Wechsel zwischen Niedrig und den anderen Stufen wird der Renderer neu erzeugt (`createRenderer`).
- **Einschränkung:** Ich habe das Spiel mit dem Test-Harness Frame für Frame angetrieben. Ein Harness-Effekt ist daher nicht ausgeschlossen. Bitte manuell nachprüfen.

![Grafik Niedrig](bilder/strecken-38-grafik-niedrig-cala.jpg)
![Nach Wechsel auf Mittel](bilder/strecken-39-grafik-mittel-nach-umschalten-eingefroren.jpg)

### F7: Düne ragt über die Leitplanke am großen Kiesbett (niedrig)

- **Strecke:** Mirage Flats, t ≈ 0,278, links, Kiesbett 100 m tief.
- **Beobachtung:** Das Dünengelände steigt am Außenrand bis zu 5,3 m über die Leitplanke, und die Leitplanke verschwindet in der Düne. Ähnlich, aber schwächer, auf Aurelia (t 0,24, rechts) und Hollowmere (t 0,42, links).

![Düne über der Leitplanke](bilder/strecken-32-mirage-t0278-duene-ueber-leitplanke.jpg)

## Weitere Belegbilder (in Ordnung)

![Streckenauswahl](bilder/strecken-01-streckenauswahl.jpg)
![Alpenring Start](bilder/strecken-02-alpenring-start.jpg)
![Alpenring Draufsicht Kiesbett und Leitplanke](bilder/strecken-07-alpenring-t078-draufsicht.jpg)
![Porto Nacht](bilder/strecken-15-porto-t031-nacht.jpg)
![Porto Mauern](bilder/strecken-16-porto-t064-nacht-mauern.jpg)
![Porto Bestzeit und Boxengasse](bilder/strecken-17-porto-bestzeit-boxengasse.jpg)
![Kesselgrat Start](bilder/strecken-20-kesselgrat-t007-start.jpg)
![Kesselgrat Felsen](bilder/strecken-23-kesselgrat-t039-felsen.jpg)
![Hollowmere Start](bilder/strecken-24-hollowmere-t003-start.jpg)
![Hollowmere Hecken](bilder/strecken-27-hollowmere-t036-hecken.jpg)
![Mirage Flutlicht](bilder/strecken-30-mirage-t005-flutlicht.jpg)
![Mirage Palmen](bilder/strecken-31-mirage-t029-palmen-flutlicht.jpg)

## Nicht oder nur teilweise geprüft

- **Grafik Hoch:** nicht geprüft, weil mein Tab während des Tests geschlossen wurde.
- **Grafik Mittel:** nur mit dem fraglichen Ergebnis aus F6.
- **Bestzeit:** nur auf Porto Lumen sicher geprüft. Auf den anderen Strecken verhinderte meist F1 das Ende von Runde 1. Die gespeicherten Werte für Alpenring und Cala Serena im localStorage habe ich nicht eindeutig mir zugeordnet.
- **Sound:** nicht geprüft (Ton auf Wunsch aus).
- **Messmethode:** Standbilder mit frei gesetzter Kamera rendern ohne Bewegung. Der Himmel war beim ersten Versuch schwarz, das lag an meiner Kamera-Methode und ist kein Spielfehler (danach korrigiert).
- **Konsolenfehler:** nicht systematisch ausgewertet.
