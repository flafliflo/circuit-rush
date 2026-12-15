# Codex-Bericht Upgrade v2 (noch nicht von Claude geprüft)

- Laut Codex alle Abschnitte A–E umgesetzt; `npm run build` ok, `npm test` 15/15 grün.
- Bots: Zielzeiten 176,40 / 179,68 / 177,43 / 179,25 / 179,02 s, 0 Resets (vorher Ø 178,59 s, jetzt Ø 178,36 s).
- Neue Dateien u. a.: Handling.ts, SportsCar.ts, Pipeline.ts, TireEffects.ts, Landscape.ts, Assets.ts, GraphicsConfig.ts; neuer Test tests/handling.test.ts.
- Abweichungen: Traktionskontrolle/ABS mit kombinierter Schlupf-Schätzung (Rapier leitet Raddrehung aus Geschwindigkeit ab); Funken weggelassen; Motorbremse erhöht, bis Ausrollen-Test ≥ 2 m/s² erfüllt.
- Nicht geprüft: kein Browser-Test (Optik, Konsolenfehler, 60 FPS offen).

Offen für Claude: Diff gegen Stand vorher, Build/Tests selbst laufen lassen, Browser-Test (Optik, Steuerung, Aussteigen).
