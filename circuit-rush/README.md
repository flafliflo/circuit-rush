# Circuit Rush

Fahre auf sieben Strecken gegen bis zu sieben Computergegner. Die Vorgabe sind drei Runden gegen fünf Gegner auf der mittleren Stufe.

## Start unter Windows

Öffne PowerShell im Projektordner. Die Abhängigkeiten sind bereits vorhanden. Verwende Node.js 22.13 oder neuer und einen aktuellen Chrome oder Edge mit aktiviertem WebGL 2.

```powershell
npm run dev
```

Öffne die von Vite angezeigte lokale Adresse. Öffne im Hauptmenü **Strecke**. Jede Karte zeigt den Verlauf, die Länge und deine lokale Bestzeit. Wähle eine Karte und danach **Rennen starten**. Du stehst neben der Fahrertür auf dem letzten Startplatz. Drücke **E** und warte auf **LOS!**. Vor dem Start bleibt das Auto stehen.

## Strecken

| Strecke | Länge | Besonderheit |
| --- | ---: | --- |
| Alpenring | 2,065 km | Kurvenreiche Hausstrecke in den Alpen |
| Aurelia Speedbowl | 5,370 km | Lange Geraden und schnelle Schikanen im Abendlicht |
| Porto Lumen | 3,419 km | Hafen bei Nacht, Mauern und Asphalt-Auslauf |
| Kesselgrat Bergring | 3,262 km | 64 Höhenmeter und überhöhtes Karussell |
| Hollowmere Park | 3,574 km | Grüne Hügel und eine Bergab-Bremszone |
| Mirage Flats | 3,949 km | Nachtfahrt zwischen Dünen und Flutlicht |
| Cala Serena | 2,703 km | Küstenstraße mit Meerblick bei Sonnenuntergang |

## Steuerung

| Aktion | Tastatur und Maus | Gamepad |
| --- | --- | --- |
| Gehen | WASD | Linker Stick |
| Sprinten | Umschalt | LB |
| Springen | Leertaste | A |
| Zu Fuß umsehen | Ins Bild klicken, Maus bewegen | – |
| Einsteigen oder unter 5 km/h aussteigen | E | Y |
| Gas geben | W oder ↑ | RT |
| Bremsen, im Stand 0,4 s für den Rückwärtsgang halten | S oder ↓ | LT |
| Lenken | A / D oder ← / → | Linker Stick |
| Handbremse | Leertaste | A |
| Kamera wechseln | C | RB |
| Auto auf die Strecke setzen | R | Back |
| Pause und Fortsetzen | Esc | Start |

Während du aussteigst, läuft das Rennen weiter. Passiere die acht Sektoren in der richtigen Reihenfolge. Die persönliche Bestzeit bleibt für jede Strecke separat im lokalen Browserspeicher. Unter **Einstellungen** kannst du Runden, Gegnerzahl, Schwierigkeit, Aufholhilfe, Grafik, Lautstärke und Wagenfarbe wählen.

## Crashs und Schaden

Unter **Einstellungen → Schaden** gilt dieselbe Auswahl für dich und alle Bots.

- **Voll** (Standard) bringt Dellen, abfallende Teile und spürbare Folgen. Frontschäden kosten bis zu 50 % Motorleistung. Seitentreffer verziehen die Spur und verringern den Grip. Ohne Heckspoiler fehlt hinten Abtrieb und der Luftwiderstand steigt. Stark beschädigte Bots fahren langsamer.
- **Nur optisch** zeigt die Schäden, lässt das Fahrverhalten aber unverändert.
- **Aus** speichert keinen Schaden. Aufprall, Funken, Ton und Kameraruck bleiben erhalten.

Das Autosymbol neben dem Tacho zeigt Front, Heck und beide Seiten in Grün, ab 25 Punkten in Gelb und ab 60 in Rot. Rote Reifensymbole zeigen einen Platten an, dunkle ein verlorenes Rad. Harte Treffer können Reifen beschädigen. Bei mehr als 90 Punkten Seitenschaden kann ein Rad abreissen und die Achse schleift. Rauch und bei schweren Motorschäden kleine Flammen kommen aus der Haube.

**R** setzt das Auto auf die Strecke zurück. Der Schaden bleibt bis zum Neustart des Rennens bestehen.

## Reifen und Boxenstopp

Wähle im Hauptmenü die **Startreifen**. Unter **Einstellungen** kannst du 1 bis 20 Runden und den **Verschleiß** einstellen. **Normal** ist voreingestellt. **Schnell** verdreifacht den Abrieb für kurze Rennen. Bei **Aus** bleibt das Profil erhalten, die Temperatur beeinflusst weiterhin die Haftung.

| Mischung | Temperaturfenster | Einsatz |
| --- | --- | --- |
| W · Weich | 85–115 °C | Höchster Grip, schnellster Abrieb |
| M · Mittel | 95–125 °C | Ausgewogen |
| H · Hart | 110–140 °C | Weniger Grip, längste Haltbarkeit |

Neue Reifen starten bei 40 °C. Die vier Balken am Autosymbol zeigen das Restprofil jedes Reifens. Blau bedeutet zu kalt, Grün im Temperaturfenster und Rot zu heiss. Unter 30 % Restprofil fällt der Grip stärker ab. Bots starten auf verschiedenen Mischungen und steuern bei weniger als 35 % Restprofil oder schwerem Schaden die Box an.

Folge an der Start-Ziel-Geraden der gelben Markierung zur Boxengasse. In Porto Lumen und Cala Serena liegt sie rechts, sonst links. Der Begrenzer hält automatisch höchstens **80 km/h**. Bremse im gelben Rechteck mit grünem Mittelstreifen bis zum Stillstand. Wähle die Mischung und den Service, während das Rennen weiterläuft.

- **Nur Reifen** dauert 2,5 Sekunden und behebt Platten.
- **Reifen + Aero** dauert 5,5 Sekunden und repariert Dellen sowie Front- und Heckteile.
- **Reifen + Komplett** kostet zusätzlich 0,1 Sekunden pro Schadenspunkt, insgesamt höchstens 15 Sekunden. Auch Seiten, Spur und verlorene Räder werden wiederhergestellt.

Sobald der Fortschrittsbalken verschwindet, gib Gas und folge der Markierung zurück auf die Strecke.

## Fahrgefühl und Grafik

Ohne Gas bremst der Motor mit. Unter 3 km/h hält das Auto selbstständig an. Zum Driften in die Kurve einlenken, kurz die Handbremse ziehen und wieder Gas geben. Nach dem Loslassen baut sich die Haftung hinten über 1,2 Sekunden wieder auf. Auf Gras und Kies haben die Reifen weniger Grip.

Die **Lenkhilfe** in den Einstellungen regelt das automatische Gegenlenken und stabilisiert das Auto bei zu starker Drehung. **Aus** deaktiviert beide Hilfen, **Normal** ist voreingestellt, **Stark** greift kräftiger ein. Die Tastatur baut Lenkeinschlag und Gas allmählich auf. Am Gamepad reagiert der Stick direkter.

**Niedrig** nutzt MSAA ohne Nachbearbeitung oder Schatten. **Mittel** ergänzt dynamische Schatten, SMAA und Bloom. **Hoch** erhöht die Sichtweite der Schatten und ergänzt Umgebungsverdeckung. Die Stufe bestimmt auch Auflösung, Baumzahl und Partikelmenge.

## Prüfung

```powershell
npm run build
npm test
```

Vite schreibt die statische Ausgabe nach `dist`. Über einen lokalen HTTP-Server bereitstellen. Die Tests umfassen auch eine Simulation der Fahrzeuge mit Rapier ohne Grafikausgabe. Die CC0-Modelle, Texturen und das HDR-Panorama liegen lokal unter `public/assets/`. [Quellen und Lizenzen](public/assets/CREDITS.md) sind dort dokumentiert. Fehlen Dateien, verwendet das Spiel prozedurale Ersatzgrafiken oder lässt einzelne Dekorationen weg. Der Klang entsteht im Spiel.
