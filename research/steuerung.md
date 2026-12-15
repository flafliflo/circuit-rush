# Recherche: Bessere Steuerung (Rapier DynamicRayCastVehicleController)

## 0. Was Rapier intern macht (aus ray_cast_vehicle_controller.rs)
- `frictionSlip` wirkt wie Reibungskoeffizient μ (Grip-Limit = Federkraft·dt·frictionSlip). Default 10,5 = fast unbegrenzter Grip → zappelig, Überschläge, abrupte Dreher.
- Seitenreibung ist ein Constraint (Querbewegung → 0) × `sideFrictionStiffness`; keine Schräglaufkurve → selbst nachbauen.
- **Ursache Endlos-Rollen:** Rollreibung wirkt nur, wenn Motorkraft oder Bremse ≠ 0. Bremse 0 = kein Widerstand.
- Roll-Einfluss fest 0,1 → Stabilisatoren selbst bauen.

## 1. Grip
- frictionSlip vorn 1,6–2,2, hinten 1,5–2,0.
- Pacejka-light pro Achse: α = atan2(v_quer, |v_längs|); `sideStiff = base·clamp(1 − max(0,|α|−α_peak)/α_fall·0,35, 0,65, 1)`, α_peak 6–8°, α_fall 15°.
- Stabilisatoren (Edy): pro Achse F = (FederwegL − FederwegR)·K, K ≈ 10000 N, an den Radaufstandspunkten entlang Chassis-oben. Vorn steifer = sicherer.
- Abtrieb F = Masse·5·Kurve(v), 0 → 100 % bei 0 → 200 km/h, nur mit Bodenkontakt.

## 2. Lenkung
- Tastatur-Rampe: einlenken 3–4/s, zurück 5–6/s, Richtungswechsel 8/s.
- Max-Winkel 35° (0 km/h) → 5–8° (100+ km/h); Lenkgeschwindigkeit ebenfalls tempoabhängig.
- Ziel-Gierrate statt Rohwinkel: `r_ziel = input·min(v·tan(δmax)/L, μ·g/v·0,9)`, `δ = atan(r_ziel·L/v) + kp·(r_ziel − r_ist)`, kp 0,05–0,1.
- Gegenlenk-Hilfe: β = atan2(v_quer, v_längs); `δ_hilfe = −kc·β`, kc 0,6 (Gamepad) / 0,9 (Tastatur), ab 5 m/s, zum Spieler-Input addieren.
- Stabilitätskontrolle: wenn |r_ist| > r_ziel + Marge → Giermoment −kd·I·(r_ist − r_ziel), kd 2–4/s; beim Driften auf 30 %.

## 3. Längsdynamik
- Luftwiderstand + Rollwiderstand: F = −Cdrag·v|v| − Crr·v (Monster: Cdrag 0,4257, Crr 12,8); für Arcade so erhöhen, dass Ausrollen ca. 2–3 m/s² verzögert.
- Motorbremse: ohne Gas Hinterrad-Bremse 5–10 % von max. → behebt auch das Endlos-Rollen.
- ABS: Bremse kurz auf 60 % bei Schlupf > 0,15; Traktionskontrolle: Motorkraft · (1 − clamp((Schlupf−0,1)/0,2, 0, 0,7)); Gas-Rampe 3–5/s.
- Rückwärts (ArcadeCarPhysics): Bremse bremst bis v ≤ 0,5 m/s, dann rückwärts; Sperre 0,1–0,2 s abhängig von Stillstand; Rückwärtskraft 20–40 %.
- Schalten: Moment 0,1–0,15 s auf 30 %, hoch bei 90 % Drehzahl, runter bei 40 %, Hysterese.

## 4. Handbremse/Drift
- Hinten sideFrictionStiffness ×0,3–0,4, frictionSlip ×0,6, Hinterradbremse 30 %; nach Loslassen Grip über 1–1,5 s per smootherstep x³(x(6x−15)+10) zurück. Lenkung ×0,4, Gas ×0,8 während Handbremse.
- Drift halten: bei |β| 10–35° und Gas → hinten 0,55–0,7 Seitensteifigkeit + Gegenlenk-Hilfe; über 40° Stabilitätsmoment wieder einblenden.

## 5. Kamera
- Kritisch gedämpfte Feder (ω 6–8), 5–6 m hinter, 2 m über dem Auto; seitlich weicher (ω ≈ 4).
- Gier: 60 % Geschwindigkeitsrichtung / 40 % Fahrzeugnase (Drifts gut im Bild).
- Vorausblick 0,3 s·v + 0,5 m·Lenkung seitlich; FOV 60 → 75° geglättet, leichtes Wackeln nahe Höchsttempo.

## Reihenfolge
frictionSlip ≈ 2 → Motorbremse + Luftwiderstand → Gierraten-Lenkung + Gegenlenken → Schräglaufkurve → Stabilisatoren + Abtrieb → Handbremse → Kamera.

Quellen: github.com/dimforge/rapier (ray_cast_vehicle_controller.rs), github.com/spacejack/carphysics2d, github.com/SergeyMakeev/ArcadeCarPhysics, rsms.me/etc/car-physics (Marco Monster), edy.es (Stabilisatoren), Bullet-Tuning-Notizen, GDC „Vehicle Feel Masterclass“, BeamNG-Forum (Tastatur-Lenkhilfe, Kamera).
