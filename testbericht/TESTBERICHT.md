# Circuit Rush – Testbericht (Stand 15.12.2026, Zwischenstand)

Getestet wurde manuell im Browser von Claude und 4 Test-Agents, dazu ohne Bildschirm von Codex. Die Tests liefen ohne Ton. Gespeichert sind 21 eigene Screenshots (`bilder/01…21`) und über 100 Screenshots der Agents.

## Einzelberichte
- [codex-headless.md](codex-headless.md): lange Simulationen auf allen 7 Strecken
- [schaden-reifen-rennen.md](schaden-reifen-rennen.md): Crash, Schaden, Reifen, Boxenstopp, ganzes Rennen
- [garage-menues.md](garage-menues.md): Garage, Design-Editor, Menüs, Einstellungen
- **Strecken:** Der Agent wurde vom Nutzungslimit gestoppt, bevor sein Bericht fertig war. Seine Bilder liegen als `bilder/strecken-*`.
- **Fahren und Steuerung:** Der Bericht ist noch offen, die Bilder liegen als `bilder/fahren-*`.

## Wichtigste Funde (noch nicht behoben)
| # | Schwere | Fund |
|---|---|---|
| 1 | hoch | Die unsichtbare Spielfigur bleibt nach dem Einsteigen als Hindernis auf der Startaufstellung. Auf Cala Serena stecken danach alle Autos fest (`PlayerController.ts`, `setEnabled(false)`). |
| 2 | hoch | Die Reifen werden nie warm (ca. 27 °C statt 85–140 °C). Dadurch fährt man dauerhaft mit rund 21 % weniger Grip (`Tires.step`). |
| 3 | hoch | Bots kommen an einem stehenden Auto nicht vorbei: In 16 von 22 Fällen schaffen sie es auch in 60 s nicht. Sie weichen nur in den Überholzonen aus. |
| 4 | hoch | Bäume auf bzw. über der Fahrbahn: 191 Baumgruppen stehen innerhalb der Leitplanke, bei 46 ragen Äste in Autohöhe. Geprüft wird nur der Ankerpunkt, nicht die ganze Baumgruppe (`Landscape.ts`). Bild: `bilder/21-baeume-am-rand-aurelia.jpg`. |
| 5 | mittel | Kiesfalle am Alpenring bei t = 0,244: Dort ist das Kiesbett kürzer als das Auto, man kommt nicht mehr heraus. |
| 6 | mittel | Ein Crash mit mehr Tempo kann weniger Schaden machen (130 km/h ergibt 42 Punkte, 100 km/h ergibt 79 Punkte). |
| 7 | mittel | Einstellungen werden nicht gespeichert und sind nach dem Neuladen wieder auf Standard. |
| 8 | mittel | Löschen in der Garage-Sammlung führt beim nächsten Speichern zu einem doppelten Design. |
| 9 | mittel | „Übernehmen“ bei 720p nur halb sichtbar; in kleinen Fenstern verdeckt die Anzeige das Boxen-Menü. |
| 10 | niedrig | Die Cockpit-Kamera zeigt weder Armaturenbrett noch Lenkrad. Der 80-km/h-Begrenzer bremst schlagartig. Kleine Mängel in der Garage-Bedienung. Einzelne Objekte ragen in Auslaufzonen. |

## In Ordnung
- **Bildrate:** 61 FPS bei sichtbarem Fenster.
- **Strecken:** Alle 7 laden.
- **Fahren:** 0–100 km/h in 3,1 s. Bremsen von 113 km/h auf 0 dauert 2,9 s.
- **Steuerung:** Rückwärtsgang, Aussteigen, 4 Kameras, Zurücksetzen, Pause und die Warnung „Falsche Richtung“ funktionieren.
- **Kies:** Er bremst überall stärker als Gras.
- **Schaden:** Teile fallen ab, und der Schaden ist beim Fahren spürbar.
- **Boxenstopp:** Die Reparatur stellt alles wieder her.
- **Rennen:** Rundenzählung, Ergebnis-Bildschirm und Bestzeit stimmen.
- **Garage:** Das eigene Design erscheint im Rennen.
- **Konsole:** keine Fehler.

## Nachtrag: alle Einzelberichte da, Fehler behoben
Inzwischen sind auch [strecken.md](strecken.md) und [fahren.md](fahren.md) fertig. Zusätzliche Funde:
- Bots fahren mit bis zu 178 km/h ungebremst auf ein stehendes Auto auf.
- Auf Gras bremst man besser als auf Asphalt, und Kies bremst zu schwach.
- Die Verfolgerkamera kann hinter Mauern geraten.
- Reifenstapel und Pylonen schweben.

Codex hat die Punkte 1–10 und diese Funde behoben.

**Von Claude geprüft:**
- Build fehlerfrei.
- Alle 78 Tests sind grün. Neu dazugekommen sind Tests für Hindernisse, Einstellungen, Garage und die Fahrzeit auf allen Strecken.
- Im Browser:
  - Auf Cala Serena fahren alle 6 Autos ohne Stau in Runde 2 (`bilder/nachher-01`).
  - Die Reifen liegen im Rennen bei 109 °C.
  - Auf Aurelia, am Alpenring und in Hollowmere stehen die Bäume jetzt hinter der Leitplanke (`bilder/nachher-02…04`).

**Nicht selbst im Browser nachgeprüft:** Garage-Änderungen, Menü bei 720p, Kamera an Mauern, Begrenzer und Cockpit. Diese Punkte decken nur die automatischen Tests ab.
