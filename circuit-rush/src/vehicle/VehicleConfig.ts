export const degree = Math.PI / 180
export const config = {
  mass: 1200, radius: .34, base: 2.7, track: 1.64, rest: .36, travel: .23,
  spring: 36, compression: 4.4, relaxation: 5.2, centerDrop: .35,
  inertia: { x: 1789, y: 2125, z: 386 },
  frontGrip: 2, rearGrip: 1.85, side: .9, peak: 7 * degree, fall: 15 * degree,
  frontBar: 10000, rearBar: 8000, downforce: 5, aeroSpeed: 200 / 3.6,
  torque: [260,325,385,430,465,480,470,450,405],
  ratios: [3.1,2.1,1.55,1.21,1,.84], final: 3.65, redline: 7500,
  upshift: .9, downshift: .4, shiftTime: .12, shiftPower: .3,
  reverseDelay: .4, reverseThreshold: .5, reversePower: .3,
  brake: 12800, bias: .6, engineBrake: .07, holdSpeed: 3 / 3.6,
  drag: .53, rolling: 24, grass: .6, gravel: .4, offDrag: 240,
  steerRate: 3.5, centerRate: 6, switchRate: 8, padRate: 22, gasRate: 4,
  assist: [0, 1, 1.45], keyboardGain: .9, padGain: .6, yawGain: .08,
  yawDamping: 3, assistSpeed: 5, yawGrip: 1.85, lineGrip: 1.7, top: 71,
  driftSide: .35, driftGrip: .6, handBrake: .3, recovery: 1.2,
  driftMin: 10 * degree, driftMax: 35 * degree, recoverAngle: 40 * degree,
  driftStability: .3, slideSide: .6, botSteerRate: 9,
  tractionLimit: .1, tractionRange: .2, absLimit: .15, absPower: .6,
  passDistance: 25, passOffset: 4, straightRatio: .85
}

export const steeringLimit = (speed: number) =>
  (35 - 28 * Math.min(1, Math.abs(speed) * 3.6 / 150)) * degree
