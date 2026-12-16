# Circuit Rush – Änderungen und Nachtests

Alle zwölf Punkte sind umgesetzt. Der letzte Durchlauf von `npm test` meldete 78 bestandene Tests in 18 Dateien in 115,02 s. Alle 35 Fahrzeuge erreichten das Ziel ohne Reset. `npm run build` lief mit Exitcode 0 durch. TypeScript meldete keine Fehler, Vite baute 72 Module in 1,93 s. Rapier gibt im Testlauf einen Hinweis auf die veraltete Initialisierungssignatur aus.

| Nr. | Umsetzung | Dateien unter src |
|---|---|---|
| 1 | Erledigt. Beim Einsteigen werden Kapsel und Körper deaktiviert und unter die Welt versetzt. Beim Aussteigen werden beide wiederhergestellt. Strahltest und zwei Runden mit eingestiegenem Fahrer auf Cala Serena bestanden. | player/Character.ts, player/PlayerController.ts |
| 2 | Erledigt. Rollwärme und Schlupf erwärmen die Reifen. Kälte kostet höchstens 8 % Grip. Die drei Trockenmischungen lagen bei allen geprüften Rundenabschlüssen im Fenster. Alle vier Mischungen inklusive Regen bestanden den simulierten Temperaturtest. | vehicle/Tires.ts |
| 3 | Erledigt. Bremswegabhängige Vorausschau entlang der Strecke, feste Ausweichseite und Bergung nach Nettofortschritt. 22 von 22 Durchfahrten in höchstens 10 s ohne Reset. Auch der separate 180-km/h-Anlauf auf dem Speedbowl bestand. Kein geprüfter Kontakt bei 40 km/h oder mehr. | ai/BotDriver.ts |
| 4 | Erledigt. Transformierte Modellgrenzen werden gegen ein Raster aller Streckenabschnitte geprüft. Stapel und Kegel stehen auf den Geländedreiecken. Gebäude, Felsen, Hecken und Lampen wurden versetzt oder ausgelassen, Dünen am Rand abgesenkt. Der GLB-Test auf sieben Kursen fand 0 unerwünschte Überschneidungen, darunter 0 bei 1.600 Kieferngruppen und 320 Palmen. Starttor und Werbetafeln sind absichtliche Ausnahmen. | world/Clearance.ts, world/Landscape.ts, world/Scenery.ts, world/Environment.ts |
| 5 | Erledigt. Das 4,13 m kurze Kiesbett bei 0,244 entfällt. Die Barriere bleibt bei 15 m. | tracks/alpenring.ts |
| 6 | Erledigt. Pro Zone zählt der stärkste Treffer im 250-ms-Fenster. Frontschaden steigt im Wandtest von 75 über 100 bis 130 km/h weiter. | vehicle/Damage.ts |
| 7 | Erledigt. Aus 100 km/h betrug der Bremsweg im Vergleichstest auf Asphalt 36,86 m, auf Gras 59,90 m. Kies verzögerte beim Rollen mit 8,59 m/s² und mit Bremse mit 13,44 m/s². Anfahren im Kies bestanden. | vehicle/Vehicle.ts, world/Track.ts |
| 8 | Erledigt. Strecke und alle Menüoptionen werden lokal unter circuit-rush.settings.v1 gespeichert und beim Laden validiert. | ui/Menus.ts, core/Game.ts |
| 9 | Erledigt. Geladener und aktiver Speicherplatz werden getrennt nachgeführt. Lösch- und Verwerfbestätigung, Rückgängig, Wiederholen und Hinweis zur Serienfarbe ergänzt. | garage/Garage.ts, ui/Menus.ts |
| 10 | Erledigt. Kompaktes Layout unter 820 px, Scrollposition zurückgesetzt, HUD während der Boxenauswahl ausgeblendet und Serviceanzeige verschoben. | ui/styles.css, ui/Menus.ts, core/Game.ts |
| 11 | Erledigt. Beide Verfolgerkameras ziehen vor statische Hindernisse. Test mit einer festen Wand bestanden. | camera/CameraRig.ts |
| 12 | Erledigt. Der Begrenzer bremst ab der Einfahrt schrittweise. Bei zu schneller Einfahrt liegt die Geschwindigkeit vorübergehend über 80 km/h. Cockpit mit Armaturenbrett und beweglichem Lenkrad ergänzt, Emission der eigenen Haubeneffekte dort gestoppt. | vehicle/PitStop.ts, vehicle/Vehicle.ts, camera/CameraRig.ts, render/CrashEffects.ts |

## Zielzeiten in Sekunden

| Strecke | Runden | Bot 1 | Bot 2 | Bot 3 | Bot 4 | Bot 5 | Resets insgesamt |
|---|---:|---:|---:|---:|---:|---:|---:|
| Alpenring | 3 | 175,57 | 176,07 | 181,65 | 182,15 | 182,72 | 0 |
| Aurelia Speedbowl | 1 | 113,17 | 113,75 | 116,83 | 117,53 | 118,15 | 0 |
| Porto Lumen | 1 | 107,72 | 108,33 | 111,85 | 112,43 | 113,08 | 0 |
| Kesselgrat Bergring | 1 | 88,90 | 89,42 | 92,07 | 92,55 | 93,15 | 0 |
| Hollowmere Park | 1 | 95,93 | 96,43 | 99,63 | 100,13 | 100,72 | 0 |
| Mirage Flats | 1 | 107,22 | 107,75 | 110,90 | 111,42 | 112,05 | 0 |
| Cala Serena | 2 | 129,10 | 129,70 | 133,08 | 133,72 | 134,33 | 0 |

## Prüfumfang

Die Fahrtests nutzen fünf Fahrzeuge ohne zufällige Fahrfehler. Der vollständige Sieben-Bot-Langzeittest und die Variante mit beweglich gebremstem Hindernis wurden nicht erneut ausgeführt. Die Geometrieprüfung läuft separat über tests/sweep/geo.ts. Das Gelände selbst gehört nicht zu deren Modellgrenzentest. Die Darstellung der Düne, der Menüs bei 720 px und des Cockpits wurde nicht im Browser nachgeprüft.

Die eigenständigen Node-Skripte unter tests/sweep bleiben erhalten. Wegen fehlender Node-Typen und vorhandener Typfehler sind sie in tsconfig.json vom Spiel-Build ausgenommen. Die normalen Vitest-Dateien werden weiterhin typgeprüft. package.json begrenzt Vitest auf zwei Worker. README.md ist aktualisiert, der Entwicklungshook window.__game bleibt erhalten.
