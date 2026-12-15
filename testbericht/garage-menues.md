# Testbericht: Garage & Design-Editor, Menüs & Einstellungen

**Spiel:** Circuit Rush (Dev-Server http://localhost:5173, Stand Commit a0c758c + lokale Änderung an `main.ts`)
**Datum:** 15.12.2026, ca. 14:09–14:20 Uhr aktives Testen, danach der Bericht
**Umgebung:** eingebauter Browser (eigener Tab), Viewport 1280×720 (DPR 1,25), zusätzlich 1920×1080 und 1024×768 emuliert. Ton auf Wunsch stumm (AudioContext angehalten).
**Vorgehen:** echte Maus-Klicks, Ziehen und Mausrad in der Garage. Formulare teils per `form_input`/JS. Spielzeit lief über das Test-Harness (`H.run`). Spielcode wurde nicht verändert.

## Übersicht

Garage und Editor funktionieren im Kern zuverlässig. Alle Lackarten, Farben, Ebenen-Typen (außer Bild), Werkzeuge, Bodykit-Regler, Vorlagen, Speichern/Laden und die Vorschaubilder tun, was sie sollen. Das Design erscheint im Rennen und im Menü-Schaufenster. Die Lackierung bleibt nach einem Crash auf den verformten Blechen, und die Bots haben eigene Lackierungen. Fehler in der Konsole gab es keine.

Die wichtigsten Funde:
1. **Einstellungen werden nicht gespeichert.** Nach einem Neuladen stehen alle Optionen wieder auf Standard.
2. **Sammlung:** Wird ein anderes Design gelöscht, geht die Zuordnung zum gerade geladenen Platz verloren. „Speichern & aktivieren“ legt dann ein Duplikat an, statt den Platz zu überschreiben.
3. **„Übernehmen“** ist bei 1280×720 nur halb sichtbar (bestätigt, Ursache unten). Außerdem bleibt die Scroll-Position zwischen den Menüs erhalten.
4. **Serienfarbe** wirkt nur, wenn kein Design aktiv ist. Dafür gibt es keinen Hinweis und keinen Knopf, um zur Serie zurückzukehren.
5. Mehrere kleine UX-Punkte: Verlassen der Garage ohne Rückfrage verwirft Änderungen, Löschen ohne Rückfrage, doppeltes „Zurück“, keine Tastenkürzel, keine Namen für Designs.

## Tabelle der Testfälle

| # | Testfall | Ergebnis | Kommentar |
|---|---|---|---|
| G1 | Garage öffnen aus dem Hauptmenü | OK | Studio mit Drehteller, Panel mit 5 Reitern |
| G2 | Karosserie Sport → GT | OK | Modell wechselt sofort ([Bild](bilder/garage-02-karosserie-gt.jpg)) |
| G3 | Lackarten Glanz, Metallic, Matt, Satin, Perleffekt, Chrom | OK / AUFFÄLLIG | Alle wechseln. Glanz, Matt und Satin sehen im Studio-Licht kaum unterschiedlich aus, Chrom ist deutlich anders (F10) |
| G4 | Grundfarbe, Zweifarbig, Dach, Felgen, Felgen-Metallic, Zierteile, Scheibentönung | OK | Alle sichtbar wirksam ([Bild](bilder/garage-06-zweifarbig-felgen-zierteile.jpg)) |
| G5 | Drehteller an/aus | OK | Kamera dreht sich bzw. steht. Ziehen schaltet den Drehteller automatisch aus |
| G6 | Kamera mit der Maus ziehen (horizontal und vertikal) | OK | Rundumsicht und Draufsicht möglich, Kamera kann knapp unter die Bühnenkante |
| G7 | Mausrad-Zoom | OK | Grenzen ca. 2,6–15 m, wirkt |
| G8 | Ebenen hinzufügen: Rechteck, Streifen, Kreis, Text, Startnummer | OK / AUFFÄLLIG | Alle werden angelegt, landen aber genau übereinander (F9) |
| G9 | Platzieren durch Ziehen auf dem Auto | OK | Ebene folgt dem Mauszeiger auf dem Lack, legt sich über den Kotflügel |
| G10 | Drehen durch Ziehen (horizontal) | OK | 1 px = 1° |
| G11 | Skalieren durch Ziehen (vertikal) | OK | Exponentiell, Begrenzung 0,03–6 |
| G12 | Fläche Links/Rechts/Oben/Front/Heck | OK | Kreis auf der Front, Text auf dem Dach geprüft |
| G13 | Spiegeln an/aus | OK | Ohne Spiegeln nur auf einer Seite, mit Spiegeln ist die „07“ auf der Gegenseite lesbar (nicht seitenverkehrt) |
| G14 | Text eingeben (Umlaute, ß, Länge) | OK / AUFFÄLLIG | Höchstens 32 Zeichen. Langer Text wird in die feste Box gestaucht und ist kaum lesbar (F12) |
| G15 | Reihenfolge ↑/↓ | OK | |
| G16 | Duplizieren | OK | Kopie wird oben eingefügt, um 0,1 versetzt |
| G17 | Löschen einer Ebene | OK | |
| G18 | Undo/Redo (Knöpfe) | OK / AUFFÄLLIG | Funktioniert, die Auswahl wird beim Undo aber nicht wiederhergestellt. Kein Strg+Z (F7) |
| G19 | Bodykit: Spoilergröße, Tieferlegung, Verbreiterung, Spoiler entfernen/montieren | OK | ([Bild](bilder/garage-16-bodykit-max.jpg), [Bild](bilder/garage-17-ohne-spoiler-spiegeln.jpg)) |
| G20 | Vorlagen Apex, Polar, Neon, Rosso | OK | Karosserie bleibt erhalten |
| G21 | Vorlage Serie | AUFFÄLLIG | Setzt die Karosserie auf Sport zurück und nutzt nicht die eingestellte Serienfarbe (F5) |
| G22 | Vorlagen Rennstreifen, Seitennummer, Zweifarbig | OK | Seitennummer springt in den Reiter „Ebenen“ |
| G23 | Sammlung: mehrere Designs speichern, Vorschaubilder | OK | 3 Designs mit Vorschau |
| G24 | Sammlung: Design wechseln (laden) | OK | Status „Design 1 geladen“, Laden ist rückgängig machbar |
| G25 | Sammlung: Design löschen | FEHLER | Kein Bestätigungsdialog. Nach dem Löschen eines anderen Designs entsteht beim Speichern ein Duplikat (F2) |
| G26 | Sammlung: umbenennen | nicht vorhanden | Designs heißen nur „Design 1..n“ und werden nach dem Löschen neu nummeriert (F8) |
| G27 | Speichern & aktivieren → im Rennen sichtbar | OK | ([Bild](bilder/garage-29-rennen-design-seite.jpg)) |
| G28 | Design im Menü-Schaufenster | OK | Das aktive Design steht im Hauptmenü |
| G29 | Design nach Crash: bleibt die Lackierung auf den Dellen? | OK / AUFFÄLLIG | Ja, die Lackierung bleibt auf den Blechen und verformt sich mit. Bei starkem Frontschaden wird sie stark verzerrt (F11) |
| G30 | Bot-Autos mit eigenen Designs | OK | Nummern und Farben je Bot verschieden ([Bild](bilder/garage-34-bot-eigenes-design.jpg)) |
| G31 | Garage per „Zurück“ verlassen mit ungespeicherten Änderungen | AUFFÄLLIG | Änderungen werden ohne Rückfrage verworfen (F6) |
| G32 | Garage 20× öffnen und schließen (WebGL-Kontexte) | OK | Kein Kontextverlust, keine Kontext-Warnung |
| G33 | Esc / Strg+Z in der Garage | AUFFÄLLIG | Keine Wirkung (F7) |
| M1 | Hauptmenü, Darstellung | OK / AUFFÄLLIG | Bei 1280×720 um 44 px scrollbar (Scrollbalken rechts) |
| M2 | Startreifen-Wahl | OK | „Weich“ ergibt im Rennen compound 0, die Auswahl bleibt erhalten |
| M3 | Streckenwahl | OK / AUFFÄLLIG | 7 Strecken mit Bestzeiten, Auswahl wirkt (Menü-Szene wechselt). Hover sieht genauso aus wie „ausgewählt“ (F13) |
| M4 | Einstellungen: Runden 1 | OK | HUD „Runde 1/1“, Rennen endet nach 1 Runde |
| M5 | Einstellungen: Gegner 7 bzw. 1 | OK | 8/8 bzw. 2/2 Fahrzeuge am Start sichtbar |
| M6 | Einstellungen: Schwierigkeit | OK | Bot-Skill bei Leicht 0,91–0,93, bei Schwer 0,98–1,0 |
| M7 | Einstellungen: Grafik Niedrig | OK | `pipeline.quality = 0`, keine Schatten sichtbar |
| M8 | Einstellungen: Aufholhilfe Aus | OK (nur Wert) | Wert übernommen, die Auswirkung auf das Fahrverhalten konnte ich nicht messen |
| M9 | Einstellungen: Verschleiß, Schaden, Lenkhilfe | OK | Verschleiß 2 und Schaden-Modus 1 kommen im Auto an |
| M10 | Einstellungen: Lautstärke | OK (nur Regler) | Regler lässt sich ziehen, danach auf 0. Ton selbst nicht geprüft (Ton auf Wunsch aus) |
| M11 | Einstellungen: Serienfarbe | OK / AUFFÄLLIG | Wirkt nur ohne aktives Design (F4) |
| M12 | „Übernehmen“ bei 1280×720 | FEHLER (niedrig–mittel) | Nur halb sichtbar, erst nach Scrollen klickbar (F3) |
| M13 | Steuerung-Seite | OK | Vollständig. Titel „Tasten“ statt „Steuerung“ (F14) |
| M14 | Pause-Menü (Esc), Weiter | OK | Rennzeit steht während der Pause, „Weiter“ setzt fort |
| M15 | Neustart | OK | Schaden zurückgesetzt, Countdown läuft neu |
| M16 | Hauptmenü aus Pause/Ergebnis | OK | |
| M17 | Ergebnis-Bildschirm | OK | Platz, Zeiten, Tabelle. Titel oben angeschnitten durch geerbte Scroll-Position (F3) |
| M18 | 1920×1080: Menüs, HUD | OK | Alles passt, Schrift klein, aber lesbar ([Bild](bilder/menue-10-optionen-1920.jpg)) |
| M19 | 1024×768: Menüs, HUD, Pause, Garage | OK / AUFFÄLLIG | „Übernehmen“ ganz sichtbar. Garage-Reiter und Aktionsleiste brechen um, das Auto ist links angeschnitten (F15) |
| P1 | Persistenz Designs nach Neuladen | OK | 2 Designs mit Vorschauen, Design 1 aktiv |
| P2 | Persistenz Bestzeiten nach Neuladen | OK | Alpenring 1:10,93 |
| P3 | Persistenz Einstellungen nach Neuladen | FEHLER | Alles wieder auf Standard (F1) |
| P4 | Persistenz Streckenwahl nach Neuladen | AUFFÄLLIG | Zurück auf Alpenring (Teil von F1) |
| K1 | Konsole | OK | Keine Fehler. Nur WebGL-Warnungen „Framebuffer … zero size“ beim Laden im versteckten Tab (F16) |

## Funde im Einzelnen

### F1 – Einstellungen werden nicht gespeichert (Schweregrad: mittel)
Alle Optionen (Runden, Gegner, Schwierigkeit, Grafik, Aufholhilfe, Lenkhilfe, Verschleiß, Schaden, Lautstärke, Serienfarbe) und die gewählte Strecke gehen beim Neuladen verloren. Designs und Bestzeiten bleiben dagegen erhalten. Laut Code legt `Menus.settings` nur `{ ...defaults }` an, `localStorage` wird nur für Garage und Bestzeiten genutzt.
**Schritte:** Einstellungen öffnen, z. B. Runden 1 und Gegner 7 wählen, Übernehmen klicken (das Hauptmenü zeigt „1 Rd. / 8 Fahrzeuge / Schwer“) und dann die Seite neu laden. Danach steht dort „3 Rd. / 6 Fahrzeuge / Mittel“.
![Nach Neuladen zurückgesetzt](bilder/menue-18-nach-reload-einstellungen-zurueckgesetzt.jpg)

### F2 – Sammlung: nach dem Löschen eines anderen Designs wird beim Speichern dupliziert (Schweregrad: mittel)
Ist Design 1 geladen und man löscht Design 2, setzt der Code `this.slot = -1`. Der Editor zeigt weiter Design 1, aber „Speichern & aktivieren“ legt ein neues Design 3 an (Kopie von Design 1), statt Platz 1 zu überschreiben. Gleichzeitig rücken die Nummern nach („Design 3“ wird zu „Design 2“). Weil Designs keine Namen haben, verliert man leicht den Überblick. Löschen hat außerdem keine Rückfrage.
**Schritte:** In der Sammlung drei Designs speichern. Design 1 anklicken (Status „Design 1 geladen“) und bei Design 2 auf „Löschen“ klicken. Danach „Speichern & aktivieren“ klicken: Die Sammlung hat wieder 3 Einträge, Design 3 ist eine Kopie von Design 1.
![Nach Löschen](bilder/garage-25-sammlung-nach-loeschen.jpg)
![Duplikat statt Überschreiben](bilder/garage-26-sammlung-duplikat-statt-ueberschreiben.jpg)

### F3 – „Übernehmen“ bei 1280×720 halb sichtbar, Scroll-Position wird zwischen Menüs vererbt (Schweregrad: niedrig–mittel)
**Bestätigt.** Bei 1280×720 liegt der Knopf bei y = 695–745 px, sichtbar sind also nur 25 von 50 px. `main` ist 73 px zu hoch. Man kann scrollen, aber der Scrollbalken ist unauffällig. Ursache ist die Summe aus `section{padding:6vh 0 6vh; min-height:88vh}`, der großen Überschrift (`clamp(48px,6.8vw,114px)`, bei 1280 px Breite also ca. 87 px) und 10 Zeilen. Die Media-Query `max-height:600px` greift bei 720 px nicht.
- Bei 1024×768 passt der Knopf (683–733 px), weil die Überschrift dort kleiner ist. Bei 1920×1080 ist alles gut sichtbar.
- Auch das Hauptmenü ist bei 1280×720 um 44 px scrollbar.
- **Folgefehler:** Wer in den Optionen nach unten scrollt, um „Übernehmen“ zu erreichen, landet im Hauptmenü und auf dem Ergebnis-Bildschirm mit derselben Scroll-Position. Die Kopfzeile (Streckenname, Titel) ist dann oben angeschnitten.

**Schritte:** Fenster auf 1280×720 stellen und die Einstellungen öffnen: Der Knopf ist halb abgeschnitten. Dann nach unten scrollen und „Übernehmen“ klicken: Das Hauptmenü ist oben angeschnitten.
![Übernehmen halb sichtbar](bilder/menue-02-optionen-uebernehmen-halb-1280.jpg)
![Hauptmenü nach Übernehmen angeschnitten](bilder/menue-04-hauptmenue-nach-uebernehmen-gescrollt.jpg)
![Ergebnis angeschnitten](bilder/menue-06-ergebnis.jpg)

### F4 – Serienfarbe wirkt nur ohne aktives Design (Schweregrad: mittel, UX)
`playerDesign()` nimmt das aktive Garage-Design und erst ohne aktives Design `stock(Serienfarbe)`. Sobald man einmal in der Garage gespeichert hat, ändert die Serienfarbe in den Einstellungen nichts mehr. Es gibt keinen Hinweis darauf und keinen Knopf „Serienlack verwenden“. Zurück zur Serie kommt man nur, indem man das aktive Design löscht. Ohne aktives Design funktioniert die Farbe (Orange im Menü und im Rennen geprüft).
**Schritte:** In der Garage ein Design speichern und aktivieren. Dann in den Einstellungen die Serienfarbe auf Orange stellen und ein Rennen starten: Das Auto trägt weiter das Garage-Design.
![Serienfarbe ohne Design](bilder/menue-15-serienfarbe-ohne-design.jpg)

### F5 – Vorlage „Serie“ ist uneinheitlich (Schweregrad: niedrig)
„Serie“ ruft `stock()` mit festem Lindgrün `#caff28` auf. Die eingestellte Serienfarbe (hier `#ff6600`) wird dabei ignoriert, und die Karosserie springt auf Sport zurück. Apex, Polar, Neon und Rosso behalten dagegen die gewählte Karosserie.
**Schritte:** Karosserie GT wählen und unter Vorlagen auf „Serie“ klicken: Das Auto ist Sport und lindgrün.
![Serie](bilder/garage-22-serie-streifen-nummer-zweifarbig.jpg)

### F6 – Garage verlassen verwirft Änderungen ohne Rückfrage (Schweregrad: niedrig–mittel)
Bei „Ungespeicherte Änderungen“ schließt „Zurück“ die Garage sofort, und beim nächsten Öffnen ist der Entwurf weg. Verwechslungsgefahr: Undo heißt „↶ Zurück“, der Knopf zum Verlassen oben rechts heißt ebenfalls „Zurück“.
**Schritte:** In der Garage die Grundfarbe ändern (Status „Ungespeicherte Änderungen“). Oben rechts auf „Zurück“ klicken und die Garage erneut öffnen: Die alte Farbe ist wieder da.
![Doppeltes Zurück](bilder/garage-01-start.jpg)

### F7 – Keine Tastenkürzel in der Garage, Undo stellt die Auswahl nicht wieder her (Schweregrad: niedrig)
Strg+Z, Strg+Y und Esc tun in der Garage nichts. Wer eine Ebene löscht und das rückgängig macht, sieht wieder die Ebene, die vorher ausgewählt war, nicht die wiederhergestellte. Der Verlauf ist auf 40 Schritte begrenzt, und jeder Regler-Loslass ist ein Schritt.
**Schritte:** Ebene „Text“ auswählen, Löschen klicken (die Auswahl springt auf Startnummer), dann „↶ Zurück“ klicken: Der Text ist wieder da, ausgewählt bleibt aber Startnummer.

### F8 – Designs lassen sich nicht benennen (Schweregrad: niedrig, Funktionswunsch)
Die Sammlung zeigt nur „Design n“ und nummeriert nach dem Löschen neu. Ein Umbenennen gibt es nicht.
![Sammlung](bilder/garage-23-sammlung-3-designs.jpg)

### F9 – Neue Ebenen landen alle an derselben Stelle (Schweregrad: niedrig)
Kreis, Text und Startnummer werden alle bei Links x=0, y=−0,06 angelegt, in Weiß. Der weiße Kreis verschwindet so hinter der Startnummer, die man erst wegziehen muss.
![Übereinander](bilder/garage-13-ebenen-uebereinander.jpg)

### F10 – Glanz, Matt und Satin sind im Studio kaum zu unterscheiden (Schweregrad: niedrig)
Mit Rot `#c8102e` wirken Glanz, Matt und Satin fast gleich (leicht rosa). Metallic, Perleffekt und vor allem Chrom heben sich ab. Möglicherweise sind die Reflexionen der RoomEnvironment zu schwach.
![Glanz](bilder/garage-03-lack-glanz.png) ![Matt](bilder/garage-04-lack-matt.png) ![Chrom](bilder/garage-05-lack-chrom.png)

### F11 – Lackierung bei starkem Frontschaden stark verzerrt (Schweregrad: niedrig)
Die Lackierung bleibt nach dem Crash erhalten und folgt den Dellen. Das ist so gewollt und funktioniert. Bei ca. 35–100 % Frontschaden verziehen sich Haubenstreifen und Zierteil-Quadrat aber zu großen schrägen Flächen. Ob das gewünscht ist („zerknittertes Blech“), sollte das Design-Team entscheiden.
**Schritte:** Design mit Haubenstreifen aktivieren, im Rennen frontal in die Mauer fahren und das Auto von vorne ansehen.
![Unbeschädigt](bilder/garage-31-rennen-front-unbeschaedigt.jpg)
![Beschädigt](bilder/garage-32-rennen-front-beschaedigt.jpg)
![Haube Zoom](bilder/garage-33-rennen-haube-delle-zoom.png)

### F12 – Langer Text wird in die Box gestaucht (Schweregrad: niedrig)
Text-Ebenen haben eine feste Breite von 1,4. Bei 20 bis 32 Zeichen wird die Schrift horizontal so stark gestaucht, dass man sie nicht mehr lesen kann. Die Box wächst nicht mit.
![Text gestaucht](bilder/garage-14-text-lang-gestaucht.jpg)

### F13 – Hover und Auswahl sehen gleich aus (Schweregrad: niedrig)
In Hauptmenü und Streckenliste bekommt der Knopf unter dem Mauszeiger dasselbe Lindgrün wie der ausgewählte bzw. fokussierte Knopf. Dann sind zwei Einträge gleichzeitig „aktiv“ (z. B. „Rennen starten“ und „Steuerung“, oder „Alpenring“ und „Mirage Flats“).
![Zwei hervorgehoben](bilder/menue-07-streckenwahl.jpg)

### F14 – Uneinheitliche Bezeichnungen (Schweregrad: niedrig)
Der Knopf „Einstellungen“ öffnet eine Seite mit dem Titel „Optionen“, der Knopf „Steuerung“ eine Seite mit dem Titel „Tasten“. Außerdem gibt es „Zurück“ doppelt in der Garage (siehe F6).

### F15 – Garage bei 1024×768 (Schweregrad: niedrig)
Der Reiter „Sammlung“ rutscht in eine zweite Zeile, „Speichern & aktivieren“ ebenfalls. Bedienbar bleibt alles. Das Auto ist in der verkleinerten Studio-Ansicht (664 px breit) links angeschnitten.
![Garage 1024](bilder/garage-35-garage-1024.jpg)

### F16 – WebGL-Warnungen beim Laden im versteckten Tab (Schweregrad: niedrig, Hinweis)
260× `GL_INVALID_FRAMEBUFFER_OPERATION … Attachment has zero size`. Sie treten auf, wenn die Seite in einem versteckten Tab (innerWidth 0) lädt, und verschwinden nach dem ersten Resize. Ein Schutz gegen Größe 0 im Resize-/Render-Pfad wäre sauberer. Kein sichtbarer Fehler im Spiel.

### Nebenbeobachtung (anderer Testbereich)
Nach dem Crash in der Boxengasse von Alpenring steckte das Auto sichtbar halb in der Betonmauer ([Bild](bilder/garage-32-rennen-front-beschaedigt.jpg)). Das gehört zur Physik und sollte dort gegengeprüft werden.

## Nicht geprüft bzw. Einschränkungen
- **Ton:** nicht geprüft (Ton auf Wunsch aus). Den Lautstärkeregler habe ich nur bewegt und dann auf 0 gestellt.
- **Ebene „+ Bild“** (Datei-Upload): nicht geprüft, das Testwerkzeug kann den Datei-Dialog nicht bedienen.
- **Aufholhilfe und Lenkhilfe:** nur geprüft, dass der Wert übernommen wird. Die Wirkung auf das Fahren wurde nicht gemessen.
- **Grafik Hoch vs. Niedrig:** nur der Wert und die fehlenden Schatten bei Niedrig, kein Leistungsvergleich.
- **Gamepad-Steuerung:** nicht geprüft.
- **Fenstergrößen:** über Viewport-Emulation. Bei 1920×1080 und 1024×768 zeigte das Screenshot-Werkzeug die Seite teils verkleinert in einer Ecke an. Die Lage der Knöpfe habe ich zusätzlich per `getBoundingClientRect` gemessen.
- **Gemeinsamer localStorage:** Bestzeiten anderer Strecken (Porto Lumen, Cala Serena) stammen von parallelen Testern. Der Garage-Speicher war beim Start leer, mein Stand am Ende: 2 Designs, Design 1 aktiv.
- Die Rennen liefen schrittweise über das Harness (`H.run`), nicht in Echtzeit. Ruckeln oder FPS konnte ich deshalb nicht beurteilen.
