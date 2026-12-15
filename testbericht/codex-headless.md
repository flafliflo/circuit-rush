# Circuit Rush · Headless-Testbericht

15. Dezember 2026 · Sieben Strecken · Node 22.23.5, Three.js r180 und Rapier · 60 Physikschritte pro Sekunde

**Priorität haben die blockierten Bots und die Kiefern auf der Strecke.** Im freien Rennen kamen alle 49 Bots ins Ziel. Bei einem feststehenden Spieler kamen 16 von 22 Verfolgern in einer Minute nicht vorbei. Auf fünf Strecken liegen echte Modellpunkte von Bäumen in Fahrzeughöhe über der Fahrbahn. Alle Befunde stammen aus lokalen Tests. Am Spiel und an den bestehenden Tests wurde nichts geändert.

| Prüfung | Ergebnis | Messwerte |
|---|---|---|
| Bäume und Palmen | FEHLER | 191 von 1.600 Kieferngruppen mit Hüllbox innerhalb der Leitplanke. 46 mit tiefen Modellpunkten über Asphalt, 5 über der Boxengasse. 0 von 320 Palmen. |
| Übrige Kulisse | AUFFÄLLIG | 353 Reifenstapel am Innenrand der Barriere, 1 Hochhaus und 1 Mast im Auslauf. Keine Treffer bei 147 Pylonen und 1.512 Boxen- und Tribünenteilen. |
| Drei Runden mit sieben Bots je Strecke | AUFFÄLLIG | 49/49 im Ziel, 15 abgeschlossene Stopps, 0 Resets, 0 ungültige Positionen. Zwei lange Langsamfahrphasen. |
| Spieler blockiert Ideallinie | FEHLER | Nur 5/22 Durchfahrten ohne Reset bei fixiertem Spieler. 8/22 bei gehaltener Bremse. |
| Ausrollen ab 100 km/h | OK | Kies bremst auf allen sechs Kiesstrecken stärker als Gras und Asphalt-Auslauf. |
| Anfahren im Kies | FEHLER | 38/39 Zonen ohne Reset. Am Alpenring auf Höhe 0,244 nur 3,5 cm in 30 s ohne Rücksetzung. |
| Seitenaufprall, Vollservice, Weiterfahrt | OK | 7/7 repariert, 6/6 verlorene Räder wiederhergestellt. Keine NaN- oder Infinity-Werte in den geprüften Zuständen. |
| Boden und Barrieren | AUFFÄLLIG | 0 Lücken bei 48.688 Strahlen auf der Mittellinie. 1.236 von 119.479 Randproben ohne Treffer. |

## 1 · Blockierter Verfolger — hoch

**Reproduktion.** In `block.ts` steht ein dynamisches Spielerfahrzeug auf der Ideallinie. Translation und Rotation sind gesperrt, seine Position wird vor jedem Schritt gehalten. Gemessene Verschiebung 0 m. Bot 1 startet 45 m dahinter mit höchstens 90 km/h, begrenzt durch das Geschwindigkeitsprofil. Die Zeit läuft ab Freigabe bis 5 m Vorsprung entlang der Strecke. `brake.ts` wiederholt den Versuch mit voller Bremse und verschiebbarem Spieler. Jeweils eine Einzelverfolgung mit Schaden Voll. Der Scheitel ist das Maximum von Track.curvatureAt an 1.000 Stellen, der dritte Punkt liegt 35 m weiter.

Pro Feld stehen **t · Sekunden fixiert / Sekunden gebremst**. Ein Strich bedeutet kein Vorbeikommen in 60 s. R markiert einen Reset vor dem Erreichen der Messlinie.

| Strecke | Gerade | Scheitel | Nach Kurve |
|---|---|---|---|
| Alpenring | 0,00800 · – / 28,27 | 0,49800 · – / – | 0,51495 · – / – |
| Aurelia Speedbowl | 0,18400 · 1,70 / 1,70 | 0,42000 · – / – | 0,42652 · – / – |
| Porto Lumen | 0,06100 · – / 28,38 | 0,72900 · – / – | 0,73924 · – / – |
| Kesselgrat Bergring | 0,07000 · 1,70 / 1,70 | 0,44000 · – / – | 0,45073 · – / – |
| Hollowmere Park | 0,74500 · 1,70 / 1,70 | 0,41400 · – / – | 0,42379 · 54,37 / – |
| Mirage Flats | 0,09100 · 12,18 / 2,15 | 0,60300 · – / – | 0,61186 · – / – |
| Cala Serena | 0,07600 · – / 47,03 | 0,56700 · 10,03 R / 13,87 | 0,57995 · – / – |

**Alpenring, Zusatzpunkt t = 0,08000.** Nach 1,27 s war der Abstand auf 12 m gesunken. Der Bot blieb in beiden Varianten bis zum Abbruch dahinter. Bei fixiertem Spieler fuhr er insgesamt 51,08 s unter 5 km/h, erlitt 61,9 Schadenspunkte und lag nach 60 s noch 5,02 m zurück. Bei gehaltener Bremse waren es 44,80 s unter 5 km/h und 4,82 m maximale Spielerverschiebung. Der Browserhinweis ist damit qualitativ reproduzierbar. Die dort beobachteten rund 25 s sind keine feste Wartezeit.

**Wahrscheinliche Ursache.** `src/ai/BotDriver.ts:48–57,155–163,172–179` beschränkt geplante Manöver auf schnelle Überholzonen. Ab 5 m Abstand setzt die Folgeregel ein endliches Tempolimit, das die seitliche Ausweichlogik ausschliesst. Unter 5 m wechselt die Strategie, der zentrale Sensor bremst weiter. Kurze Rückwärtsfahrten und erneutes Anrollen unterbrechen den Stillstandszähler in Zeilen 139–141. Das passt zum wiederholten Pendeln um 5 m in der Spuraufzeichnung.

**Vorschlag.** Bei stehendem Hindernis unabhängig von der Überholzone seitlich freien Raum prüfen, rechtzeitig eine Seite wählen und bis zum vollständigen Passieren halten. Fehlenden Nettofortschritt über mehrere Anfahrversuche messen. Beide Varianten als Regressionstest verwenden.

## 2 · Kiefern auf Fahrbahn und Boxengasse — hoch

**Reproduktion.** `geo.ts` lädt die lokalen GLB-Dateien mit GLTFLoader und baut die Environment mit dem Spiel-Seed 78 und maximaler Baumzahl. Pro Mesh werden alle acht Ecken der lokalen Geometriebox mit `matrixWorld × instanceMatrix` transformiert. Die projizierten Kanten werden im Abstand von höchstens 10 cm entlang der Mittellinie mit den Querprofilen beider Seiten geschnitten. Jede Platzierung zählt einmal je Kategorie, auch bei mehreren Teilmeshes. Die Flächenspalten überlappen. Die Boxengasse folgt Track.pitRoad bis 7,5 m ausserhalb des Asphalts. t ist der normierte Streckenparameter, d der Versatz in Metern, positiv nach links.

„Innen“ zählt Hüllboxen innerhalb von Track.barrier. „Mesh“ verlangt zusätzlich mindestens einen echten Modellpunkt innerhalb der Barriere nach closestT. Die beiden letzten Spalten verlangen Modellpunkte **0 bis 1,5 m über dem lokalen Boden**. Keine Baumhüllbox traf einen separaten Asphalt-Auslauf. Mirage Flats verwendet Palmen.

| Strecke | Bäume | Innen | Asphalt | Box | Kies | Gras | Kerb | Mesh | Tief Asphalt | Tief Box |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Alpenring | 320 | 37 | 6 | 0 | 28 | 15 | 6 | 29 | 3 | 0 |
| Aurelia Speedbowl | 320 | 71 | 36 | 3 | 15 | 56 | 37 | 57 | 24 | 3 |
| Porto Lumen | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Kesselgrat Bergring | 320 | 21 | 7 | 1 | 7 | 14 | 8 | 19 | 4 | 1 |
| Hollowmere Park | 320 | 26 | 12 | 1 | 7 | 22 | 14 | 24 | 10 | 1 |
| Mirage Flats | 320 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Cala Serena | 320 | 36 | 8 | 0 | 14 | 23 | 8 | 32 | 5 | 0 |

**Stärkste Überschneidungen.** Jeweils Instanznummer ab 0, t / d am tiefsten Querschnitt und Eindringtiefe ab der Barriere in Metern. Die letzte Spalte nennt separat den tief liegenden Asphaltpunkt mit kleinstem Betrag von d. Bei breiten Kiesbetten kann die Eindringtiefe gross sein, obwohl ein Objekt nur Kies erreicht.

| Strecke | Grösste Tiefe | Zweite Tiefe | Echter Punkt t / d / Höhe |
|---|---|---|---|
| Alpenring | #186 0,77797 / 1,24 (36,76 m) | #247 0,32205 / -5,30 (32,70 m) | #53 0,75883 / 2,04 / 1,47 |
| Aurelia Speedbowl | #28 0,71720 / 0,00 (108,50 m) | #233 0,91398 / 0,00 (108,50 m) | #79 0,58829 / 0,04 / 1,05 |
| Porto Lumen | – | – | – |
| Kesselgrat Bergring | #175 0,87304 / -41,40 (16,10 m) | #162 0,28641 / 0,00 (14,50 m) | #162 0,28510 / -0,25 / 1,29 |
| Hollowmere Park | #178 0,87998 / 38,19 (44,81 m) | #143 0,61000 / -15,58 (32,42 m) | #105 0,66128 / 0,05 / 0,55 |
| Mirage Flats | – | – | – |
| Cala Serena | #168 0,42929 / 0,00 (92,50 m) | #97 0,49521 / 32,13 (60,37 m) | #168 0,43075 / -0,13 / 0,37 |

Auf dem Speedbowl liegt ein Modellpunkt bei t = 0,04246 und d = +11,95 m nur 0,09 m über der Boxengasse. Ankerkoordinaten, betroffene Flächen und Einzelpunkte stehen in `geo0.json` bis `geo6.json`.

**Wahrscheinliche Ursache.** `src/world/Landscape.ts:12–22,78–91` normalisiert das Gruppenmodell nach Höhe. Der Abstandstest prüft nur den Anker mit 10 bzw. 30 m Reserve. Drehung und Skalierung auf bis zu 29 m Höhe folgen danach. Auch eine benachbarte Kurve oder ein verbreitertes Kiesbett kann die Gruppe treffen.

**Vorschlag.** Erst die Transformation festlegen, dann die gesamte gedrehte Grundfläche gegen alle nahen Streifen einschliesslich Boxengasse prüfen. Bei Überschneidung neu platzieren. Für enge Stellen kleinere Einzelbäume verwenden.

## 3 · Weitere Kulisse am Streckenrand — niedrig

**Reproduktion mit geo.ts.** Die Tabelle zeigt Treffer innerhalb der Barriere / geprüfte Instanzen. Die Gebäude am Start ergeben auf jeder Strecke 0/216, die Pylonen 0/21. Die beiden Torstützen pro Strecke liegen auf Gras. Alle acht Werbetafeln pro Strecke stehen planmässig knapp innerhalb der Barriere. Fahrbahnmarkierungen, der Torquerbalken, Himmel, Wasser und das Gelände selbst sind ausgeklammert.

| Strecke | Reifenstapel | Sonstige Objekte |
|---|---|---|
| Alpenring | 70/70 | Bergteile 11/70 |
| Aurelia Speedbowl | 179/179 | – |
| Porto Lumen | – | Leuchten 23/106, Hochhäuser 1/405, Masten 0/106 |
| Kesselgrat Bergring | 19/19 | Bergteile 6/70, Felsen 2/100 |
| Hollowmere Park | – | Gebäudeteile 0/2, Hecken 4/120 |
| Mirage Flats | – | Leuchten 73/73, Masten 1/73 |
| Cala Serena | 85/85 | Turmteile 0/5, Leuchtfeuer 0/1, Gebäudeteile 0/72 |

- **Porto Lumen.** Hochhaus 280 ragt bei t = 0,26154, d = −22,49 m um 0,51 m in den Asphalt-Auslauf. `src/world/Scenery.ts:81–90` prüft den Mittelpunkt eines 31 × 32 m grossen Blocks. Die Ecken gegen benachbarte Auslaufzonen testen.
- **Hollowmere Park.** Hecke bei t = 0,61000, d = −17,52 m mit 30,48 m nomineller Überschneidung im Kies. `src/world/Scenery.ts:126–129` setzt 24 m lange Quader mit 4 m Abstand an einen abrupten Breitenwechsel. Hecken dort teilen und der Aussenkante folgen lassen.
- **Mirage Flats.** Mast bei t = 0,60696 und d = −25,20 m mit 0,30 m Überstand im Auslauf. Zwei Leuchten projizieren auf die Boxengasse, liegen aber rund 17 m hoch. In `src/world/Environment.ts:121–129` den Abstand auch gegen den benachbarten Kurvenabschnitt prüfen.
- **Reifenstapel.** 321 schneiden Kies, 32 Gras, keiner Fahrbahn oder Boxengasse. Die Boxen reichen bis rund 0,80 m hinein. In `src/world/Landscape.ts:120–130` sind nur 0,30 m Reserve eingeplant. Falls der Überstand unerwünscht ist, den transformierten Halbmesser verwenden.
- **Bergkulisse.** Sieben Bergboxen am Alpenring projizieren auf Asphalt. Das sind konservative Verdachtsfälle bei den grossen Kegeln aus `src/world/Scenery.ts:96–106`. Vor einer Verschiebung die tatsächlichen Dreiecke auf Fahrbahnhöhe prüfen. Für die übrige Kulisse ergab sich kein weiterer bodennaher Hinweis auf der Hauptfahrbahn oder Boxengasse.

## 4 · Lange Langsamfahrphasen im Rennen — mittel

**Reproduktion.** `race.ts` startet sieben Gegner auf den Plätzen 0 bis 6, ohne menschliches Fahrzeug. Drei Runden, Schaden Voll, Verschleiss Schnell, normale Schwierigkeit, kein Gummiband, Botfehler aktiv. Start unmittelbar nach Freigabe. Die Rundenwertung nutzt RaceManager mit der Fahrtrichtung aus `src/core/Game.ts:219–228`. Die Spalte „langsam“ summiert vollständige Episoden von mehr als 180 aufeinanderfolgenden Schritten unter 5 km/h vor Zieleinlauf, ohne aktive Servicezeit. Ein Reset bei der Initialisierung zählt nicht.

| Strecke | Ziel | Resets | Langsam s | Stopps | NaN/∞ Position | Erstes Ziel s | Letztes Ziel s |
|---|---:|---:|---:|---:|---:|---:|---:|
| Alpenring | 7 | 0 | 17,18 | 0 | 0 | 176,02 | 194,18 |
| Aurelia Speedbowl | 7 | 0 | 4,73 | 4 | 0 | 343,50 | 421,05 |
| Porto Lumen | 7 | 0 | 0,00 | 3 | 0 | 323,13 | 343,72 |
| Kesselgrat Bergring | 7 | 0 | 0,00 | 1 | 0 | 261,63 | 280,22 |
| Hollowmere Park | 7 | 0 | 0,00 | 3 | 0 | 282,98 | 308,82 |
| Mirage Flats | 7 | 0 | 0,00 | 3 | 0 | 313,48 | 341,62 |
| Cala Serena | 7 | 0 | 0,00 | 1 | 0 | 194,53 | 210,28 |

**Alpenring.** Bot 2 begann nach 146,57 s bei t = 0,51716 und d = +14,91 m eine 17,18 s lange Episode mit 50,29 Schadenspunkten. Zwei Räder meldeten Kies. Das nächste Auto war rund 44 m entfernt. Genau dort endet das linke Kiesbett in `src/tracks/alpenring.ts:19`. **Aurelia Speedbowl.** Bot 3 geriet nach 321,47 s bei t = 0,82954 und d = −11,99 m mit 103,27 Schadenspunkten auf Gras und blieb 4,73 s langsam.

**Wahrscheinliche Ursache und Vorschlag.** Die Bergung in `src/ai/BotDriver.ts:139–141,166–179` reagiert auf Vorwärtsgeschwindigkeit und Orientierung. 1 m/s ist bereits genug, um den Zähler unter bestimmten Bedingungen zu löschen. Bei Kies wird direkt die Mitte angesteuert. Eine freie Rückkehrlinie entlang der Barriere und ein Zeitfenster für tatsächlichen Streckengewinn testen. Die Daten belegen die Verzögerung, die genaue Ursache des ursprünglichen Abkommens bleibt offen.

## 5 · Kiesfalle am Alpenring — mittel

**Reproduktion.** `physical.ts` setzt den Wagen in die Längsmitte jeder Kieszone, 40 % der Tiefe hinter der Kerbkante. Nach 1,5 s Bremsen stehen jeweils alle vier Räder auf Kies. Mit Vollgas geradeaus erreichen 38 von 39 Starts 10 m Luftlinie ohne Reset in 3,02 bis 4,08 s. Die Ausnahme liegt rechts bei **t = 0,244 und d = −20 m**. Der Spieler wird nach 4,02 s zurückgesetzt. Beim Nachtest in `verify.ts` blieb der Wagen ohne Spieler-Automatik nach 30 s Vollgas nur 0,035 m vom Ausgangsort entfernt. Der Bot wurde zwischen Sekunde 6 und 7 zurückgesetzt und fuhr danach weiter. Ein dauerhafter Stillstand mit aktiver Bergung wurde nicht beobachtet.

**Wahrscheinliche Ursache.** Das 30 m tiefe Bett in `src/tracks/alpenring.ts:14` ist entlang der Mittellinie nur 4,13 m lang. Das Chassis misst 4,20 m in `src/vehicle/Vehicle.ts:61`. Die rechte Barriere springt an drei aufeinanderfolgenden Stützstellen von 15 auf 38 und zurück auf 15 m. Die Dreiecksform lässt kaum Rangierraum. Sie entsteht durch `src/world/Track.ts:93–101` und `src/world/TrackBuilder.ts:88–99,112–123`. Die automatische Rücksetzung greift in `src/vehicle/Vehicle.ts:262–263`.

**Vorschlag.** Die kurze Zone entfernen oder längs erweitern und die Tiefe mit Übergängen aufbauen. Die freie Breite zwischen beiden Enden in mehreren Tiefen gegen die Fahrzeugabmessungen testen. Der Versuch startet innerhalb der Tasche. Ob sie bei normaler Fahrt bis zu diesem Punkt erreichbar ist, bleibt offen.

### Verzögerung ohne Eingaben

Mittlere Verzögerung in m/s² ab 100 km/h. Die erste Dreiergruppe vergleicht 1 s auf derselben Startgeraden mit im Testobjekt vorgegebenem Surface-Wert, damit Steigung und Kurvenverlauf gleich bleiben. Die zweite Gruppe misst 0,5 s auf echten Flächen ohne Überschreibung. Alle vier Räder meldeten während der gesamten Messung den gewünschten Belag. Die Boxengasse ist wegen des Tempolimits ausgeschlossen. Ein Strich bedeutet fehlende geeignete Messfläche. Nur Mirage Flats hat sowohl Kies als auch eigenen Asphalt-Auslauf.

| Strecke | Kontrolliert Kies / Gras / Auslauf | Real Kies / Gras / Auslauf | Kiesstarts |
|---|---|---|---:|
| Alpenring | 4,22 / 2,75 / 2,12 | 4,15 / 2,77 / – | 16 |
| Aurelia Speedbowl | 4,22 / 2,76 / 2,13 | 4,25 / 2,77 / – | 6 |
| Porto Lumen | 4,22 / 2,76 / 2,13 | – / – / 2,14 | 0 |
| Kesselgrat Bergring | 4,22 / 2,75 / 2,12 | 4,42 / 2,77 / – | 4 |
| Hollowmere Park | 4,24 / 2,77 / 2,14 | 4,27 / 2,77 / – | 4 |
| Mirage Flats | 4,22 / 2,76 / 2,13 | 4,25 / 2,77 / 2,14 | 4 |
| Cala Serena | 4,24 / 2,77 / 2,14 | 4,22 / 2,77 / – | 5 |

Die Reihenfolge entspricht dem Rollwiderstand und dem zusätzlichen Kieswiderstand in `src/vehicle/Vehicle.ts:17,207–208`. Gemessen wurde die gesamte Verzögerung einschliesslich Antriebsstrang und Luftwiderstand.

## 6 · Bodenabdeckung an der Leitplanke — mittel, Verdacht

**Reproduktion.** `verify.ts` prüft alle 0,5 m senkrecht die Mittellinie und beide Seiten 2 m innerhalb der nominellen Barriere. `edge.ts` rekonstruiert zusätzlich jedes gerade Zaunsegment und prüft in höchstens 0,5 m Abstand jeweils 1 m auf der Innenseite seiner lokalen Normalen. Rapier-Strahlen reichen von 2 m über bis 2 m unter der Bezugshöhe.

| Strecke | Proben am Zaun | Ohne Treffer am Zaun | Ohne Treffer am nominellen Rand |
|---|---:|---:|---:|
| Alpenring | 11061 | 355 | 24 |
| Aurelia Speedbowl | 26452 | 267 | 7 |
| Porto Lumen | 15737 | 136 | 10 |
| Kesselgrat Bergring | 15741 | 34 | 3 |
| Hollowmere Park | 17260 | 129 | 5 |
| Mirage Flats | 19722 | 218 | 5 |
| Cala Serena | 13506 | 97 | 7 |

**Beispiel.** Alpenring, rechtes Segment 81, t = 0,09855 und d = −20,01 m. Der Punkt liegt auf der Innenseite des schrägen Zaunsegments, aber bereits 5,01 m ausserhalb der dort definierten Schulter. `src/world/TrackBuilder.ts:32,53–61,82–90,112–123` tastet den Boden in etwa 0,8-m-Schritten und den Zaun in etwa 2,5-m-Schritten ab. Sprunghafte Tiefenänderungen erzeugen unterschiedliche schräge Übergänge. Die Randproben sind keine Anzahl unabhängiger Löcher. An scharfen Ecken kann eine lokale Normale auch jenseits eines Nachbarsegments enden. Kein Rennwagen fiel unter y = −10 m, ein vollständiger Durchsturz ist nicht nachgewiesen.

**Vorschlag.** Boden und Zaun aus derselben Kantenfolge samt Zonenübergängen bauen. Die auffälligen Stellen zusätzlich von der Fahrbahn aus mit Radaufstandspunkten und quer zur Barriere prüfen.

## 7 · Schaden und Vollservice — OK

`physical.ts` erzeugt pro Strecke einen seitlichen Rapier-Aufprall mit 120 km/h gegen eine Testwand oberhalb der Strecke. Danach wird das beschädigte Auto direkt zur eigenen Box versetzt und der Vollservice mit Medium-Reifen über echte Physikschritte ausgeführt. Sechs Autos verloren bei 100 Schadenspunkten ein Rad. In Porto Lumen entstanden 85,56 Punkte ohne Radverlust. Nach 14,07 bis 15,00 s waren alle vier Räder sichtbar, Radius 0,34 m, Federweg 0,23 m, Spurfehler 0, Leistung 1 und Restschaden 0.

Nach einer Sekunde Beruhigungszeit folgten 1,5 s Vollgas mit Lenkeingabe 0,25 während der letzten 0,5 s. Gegenüber dem unbeschädigten Kontrollwagen betrug die Differenz unter 0,002 km/h und unter 0,00003 rad/s Gierrate. Position, Rotation, Geschwindigkeiten, Federung, Reifenzustand, Schadenszonen und numerische Felder von Fahrzeug, Antrieb, Box und Reifen blieben endlich. Geprüft wurde die Weiterfahrt aus der Box, keine vollständige Runde mit dem reparierten Fahrzeug und keine Anfahrt mit fehlendem Rad.

## Ausführung und Grenzen

Alle Skripte und Messdateien liegen in `circuit-rush/tests/sweep/`. Die Ziffern 0–6 entsprechen der Tabellenreihenfolge. `run.cjs` transpiliert die TypeScript-Dateien mit der lokal installierten TypeScript-Version im Speicher. Denselben Lauf aus dem Projektverzeichnis in PowerShell ohne Profil starten.

```powershell
foreach ($suite in 'race','block','brake','geo','physical','verify','edge') {
  node --preserve-symlinks --preserve-symlinks-main tests/sweep/run.cjs $suite 0 1 2 3 4 5 6
}
```

Ein Seed je Strecke (4721 + Index), ein Botprofil pro Blockade und ein Starterfeld pro Strecke. Die Zahlen sind Einzelmessungen, keine statistischen Fehlerquoten. Die Geometrieprüfung verwendet lokale Modelle und einen Canvas-Ersatz ohne Bildausgabe. Hüllboxen können leere Bereiche einschliessen. Einzelne Modellpunkte belegen Geometrie, keine Kollisionswirkung oder sichtbare Verdeckung aus einer bestimmten Kamera. Die Querprofile folgen der definierten Strecke, bei abrupten Übergängen kann der physische Zaun abweichen. Es gab keinen Browserlauf, keinen gezielten Versuch zum Überspringen von Checkpoints und keinen vollständigen Nachweis der Dichtigkeit aller Barrieren. Die bestehenden Vitest-Tests und der Produktionsbuild wurden nicht ausgeführt.
