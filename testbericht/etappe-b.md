# Etappe B – Physik, Wetter und Bots

## Messverfahren

Im Ordner `circuit-rush` führen `npm run build` und `npm test` den Build und die Regressionstests aus. Die Fahrtests verwenden Rapier bei 60 Hz, echte Streckenkollisionen, normale Reifenabnutzung, mittlere Schwierigkeit und Seed 42. Zufällige Fahrfehler und Aufholhilfe sind für die Vergleichsfahrten ausgeschaltet. Mit der Umgebungsvariable `VITE_ALL_WEATHER=1` fahren die Tests zusätzlich bei Starkregen, Nebel und Nacht.

Die Zeiten sind Sekunden pro Runde, gemittelt über die ersten zwei Startplätze und je drei Runden inklusive stehendem Start. Das Trockenfeld umfasst wie bisher fünf Bots. Bei Regen und Schnee fahren zwei Bots auf Regenreifen, um die Testlaufzeit zu begrenzen. Vor Etappe B gab es nur trockene Fahrbahnen. Die letzte Spalte zeigt die höchste gemeldete Federkraft eines einzelnen Rads im alten Fünferfeld.

| Strecke | Vorher trocken | Trocken | Regen | Schnee | Vorher N |
| --- | ---: | ---: | ---: | ---: | ---: |
| Alpenring | 58,61 | 58,63 | 65,91 | 84,80 | 8 993 |
| Aurelia Speedbowl | 110,40 | 110,71 | 122,97 | 162,24 | 12 026 |
| Porto Lumen | 105,99 | 106,23 | 119,48 | 154,74 | 4 801 |
| Kesselgrat Bergring | 85,95 | 86,16 | 95,61 | 124,74 | 12 443 |
| Hollowmere Park | 93,53 | 93,74 | 104,91 | 136,54 | 6 040 |
| Mirage Flats | 104,58 | 104,83 | 116,26 | 149,82 | 4 922 |
| Cala Serena | 64,11 | 64,30 | 71,47 | 94,06 | 13 789 |

Fünf der sieben Strecken überschritten 6 000 N. Alle gemessenen Spitzen lagen unter der neuen Grenze von 15 000 N.

## Änderungen an den Prüfungen

- Die normierte Magic Formula löst die lineare Kennlinie ab. Der Lenkungstest prüft deshalb Anfangssteifigkeit, Symmetrie, Abfall und Untergrenze. Ein zusätzlicher Test simuliert einen kurzen vollen Tastendruck bei 28 m/s und prüft, ob sich Gier- und Seitengeschwindigkeit wieder beruhigen.
- Die früheren Streckentests fuhren teilweise nur eine oder zwei Runden. Die neue Zeitgrenze von 600 simulierten Sekunden lässt auch drei Schneerunden auf der längsten Strecke zu. Für den trockenen Alpenring gelten weiterhin 185 Sekunden. Auf jeder Strecke gilt zusätzlich eine Toleranz von 5 % gegenüber der trockenen Referenz.
- Die Temperaturfenster bleiben unverändert. Bei Niederschlag verschleissen Regenreifen mit 55 % der trockenen Rate. Im ersten Test hatten die Bots auf langen Strecken unmittelbar vor dem Ziel neue Reifen aufgezogen und die Ziellinie mit rund 40 °C überquert.
- Die Speichertests berücksichtigen die neue Wetterwahl und den vierten Startreifen. Alte Einstellungen ohne Wetterfeld starten mit ausgeschalteter Aufholhilfe, weil die frühere Version den aktivierten Standardwert mitgespeichert hat.

## Grenzen

Die Bremskorrekturen gelten pro Bot für das laufende Rennen. Zur Reproduktion der Nässekarte braucht es neben dem Seed dieselben Fahrzeugbewegungen bei identischen Simulationsschritten. Die beiden bisherigen Nachtstrecken behalten ihre Beleuchtung auch bei trockenem Wetter. Die Wahl Nacht aktiviert Nachtbeleuchtung auf weiteren Strecken.

Die Prüfung ohne WebGL deckt weder Bildrate noch Sichtbarkeit von Gischt, Reflexionen und Scheinwerfern ab. Auf Niedrig entfallen Niederschlagspartikel, Gischt und der zusätzliche Fahrbahnshader. Für das Tastaturgefühl sind insbesondere Lastwechsel auf nassen Randsteinen und das Abfangen nach einer Pfütze im Spiel zu prüfen.
