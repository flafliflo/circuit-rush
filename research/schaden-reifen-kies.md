# Recherche: Schaden, Reifen, Boxenstopp, Kiesbett (three.js r180 + Rapier 0.19)

Werte mit (tune) sind Startwerte zum Abstimmen. Reihenfolge: Untergründe → Aufprall/Zonen → Fahrauswirkung + Einstellung → Dellen → Teile/Effekte → Reifen → Boxen. Alles läuft pro Rad durch EINE Funktion `applyGrip(i)` (Untergrund × Reifen × Schaden), damit sich die Faktoren nicht bekämpfen.

## 1. Aufprall erkennen
- Chassis-Collider: `setActiveEvents(ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(≈ Masse·3g ≈ 36 kN)`; `new EventQueue(true)`, `world.step(queue)`, `queue.drainContactForceEvents(...)`.
- Event: `maxForceMagnitude()`, `maxForceDirection()` (Welt). Stärke besser über Geschwindigkeitsänderung: Δv ≈ maxForce·dt/Masse, gegengeprüft mit |v_jetzt − v_vorher|.
- Schaden: `dmg = max(0, Δv − 2,5 m/s)·4` (tune) → ~0 % unter 9 km/h, ~40 % bei 50 km/h in die Wand.
- Zone: −Richtung ins Fahrzeug-Koordinatensystem; |z|>|x| → vorn/hinten, sonst links/rechts; `zone[4]` 0..100; 0,25 s Sperre pro Zone.
- Kontaktpunkt: `world.contactPair(c1,c2, m => m.solverContactPoint(0))` oder Ray vom Mittelpunkt in Kraftrichtung.

## 2. Dellen (Mesh-Verformung)
- Geometrie pro Auto klonen, Originalpositionen kopieren. Pro Treffer: R 0,4–0,8 m, w = (1 − dist/R)³, v += d·min(0,12 m, k·dmg)·w; |v − orig| ≤ 0,12 m. Danach `needsUpdate`, `computeVertexNormals()` nur einmal pro Treffer. Grobe Low-Poly-Karosserie ggf. einmal unterteilen. Reparatur = Original zurückkopieren.

## 3. Abfallende Teile
- Teile mit HP + Zone: Spiegel 25, Stoßstange 50, Spoiler 60, Haube 70, Tür 85 (tune); ab 50 % hängt das Teil (5–15° um Scharnier).
- Abfallen: Weltmatrix → `scene.attach(part)`, dynamischer Body (Quader aus Bounding Box, Dichte 200–400), Geschwindigkeit = Chassis + Zufall ~2 m/s, 0,3 s keine Kollision mit eigenem Auto; nach 8–10 s ausblenden und entfernen, max. ~20 Trümmer.
- Rad verloren: Mesh weg, Federweg 0, Radius 0,05, frictionSlip 0,3, Schleifkraft 0,6 × Radlast.
- Hinweis: Wenn das glTF keine getrennten Teile hat, Teile als eigene einfache Meshes ergänzen oder aus Geometrie herausschneiden.

## 4. Funken & Rauch
- Funken bei Treffer/Schleifen (Kontakt + Tangentialtempo > 3 m/s): 20–60 additive Punkte, 0,2–0,5 s, Schwerkraft.
- Motorrauch nach Motor-HP: < 60 % hellgrau 2/s, < 30 % dunkel 10/s, < 10 % + gelegentlich Flammen, Leistung weiter gekürzt.

## 5. Schaden beim Fahren (nur Einstellung „Voll“)
- Motor: Kraft × (1 − 0,5·f_vorn); Überhitzungsrauch ab 0,6.
- Spur verzogen: toeFehler += 0,02·dmgSeite rad (max 0,06) auf `setWheelSteering` → Auto zieht.
- Grip: Seitenschaden → sideStiffness × (1 − 0,3·f_seite).
- Spoiler weg: hinterer Abtrieb → 0, +2 % Luftwiderstand.
- Reifenschaden: Chance 0,002·dmg pro Treffer → Radius × 0,85, frictionSlip × 0,5, sideStiffness × 0,4.
- Einstellung: Aus / Nur optisch (Standard) / Voll.

## 6. Reifen
| Mischung | Grip | Verschleiß/s (tune) | Temperaturfenster | Haltbarkeit |
|---|---|---|---|---|
| Weich | 1,08 | 0,0012 | 85–115 °C | ~8 Runden |
| Mittel | 1,00 | 0,0007 | 95–125 °C | ~14 |
| Hart | 0,94 | 0,0004 | 110–140 °C | ~22 |
| Regen | 0,85 trocken | 0,002 trocken | 60–90 °C | – |
- Temperatur: T += (0,8·Schlupf·v − 0,05·(T − T_Luft)·(1 + 0,02·v))·dt, Kaltstart 40 °C.
- tempF = clamp(1 − 0,004·(Abstand zum Fenster)², 0,75, 1); Verschleiß × (1 + 0,03·max(0, T − Tmax)).
- wearF = wear > 0,3 ? 1 − 0,08·(1 − wear)/0,7 : 0,92 − 0,6·(0,3 − wear) („Klippe“ unter 30 %).
- grip = Mischung · tempF · wearF · Untergrund.

## 7. Boxenstopp
- Boxengasse als Trigger, Tempolimit 80 km/h (Strafe 5 s bei Überschreitung). Halteplatz: v < 1 m/s → Menü (Reifen, Aero-/Karosserie-Reparatur, Komplettreparatur).
- Standzeit: Reifen 2,5 s, Aero +3 s, Komplett +0,1 s pro Schadenspunkt (max. ~15 s). Gesamtverlust auf kurzen Strecken 12–18 s. Bei Reparatur Dellen zurücksetzen, Teile wieder anbauen.

## 8. Kiesbett, Gras, Randsteine
- Real: ungebremst ~0,3–0,5 g im Kies, gebremst bis ~0,9–1,0 g; Gras ~0,1 g.
- Pro Rad im Kies Widerstandskraft gegen Fahrtrichtung: F = 0,40·m·g/4 · min(1, v/3) + 0,004·v² (Pflügen).
| Untergrund | frictionSlip × | Seitensteifigkeit × | μ_Roll | Sonstiges |
|---|---|---|---|---|
| Asphalt | 1,0 | 1,0 | 0,015 | – |
| Randstein flach | 0,85 | 0,9 | 0,02 | Rütteln ±1,5 cm bei 20 Hz + Ton |
| „Sausage“-Randstein | 0,6 | 0,6 | 0,05 | echter Buckel ~8 cm, kann Auto anheben |
| Gras | 0,45 | 0,4 | 0,08 | – |
| Kies | 0,55 | 0,35 | 0,40 | Einsinken + Steinspray |
- Einsinken: Federweg-Ruhelänge über 0,5 s um 4–6 cm senken, Dämpfung erhöhen; auf Asphalt zurück. Motorkraft im Kies × 0,6 (langsam rauskriechen).
- Effekte: Steinpartikel 30–80/s nach hinten/oben, beige Staubwolke 2–4 m, 1,5 s; Kies-Knirschen nach Tempo; vereinzelte Steinschläge.

Quellen: Rapier-Doku (Contact-Force-Events), pcgamer.com/wreckfest-review, cup.acstuff.club (CSP verformbare Hauben), discourse.threejs.org (Verformung), press.pirelli.com + pirelli.com (Temperaturfenster), forums.ea.com (F1-Reifenverschleiß), beamng.com (Reifen-Thermik), formula1.com + the-race.com (Boxengassen-Tempo), mdpi.com/2071-1050/12/5/1761 + TRL/gov.uk + swov.nl (Kiesbett-Verzögerung).
