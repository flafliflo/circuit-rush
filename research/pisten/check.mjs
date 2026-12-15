// Samples closed centripetal Catmull-Rom (three.js algorithm), checks self-intersection & clearance,
// prints length, elevation, grade, min radius, corner list (arc-length t), writes PNG preview.
import fs from 'fs';
import zlib from 'zlib';
import { TRACKS } from './tracks.mjs';

function cr(x0, x1, x2, x3, dt0, dt1, dt2, w) {
  let t1 = (x1 - x0) / dt0 - (x2 - x0) / (dt0 + dt1) + (x2 - x1) / dt1;
  let t2 = (x2 - x1) / dt1 - (x3 - x1) / (dt1 + dt2) + (x3 - x2) / dt2;
  t1 *= dt1; t2 *= dt1;
  const c0 = x1, c1 = t1, c2 = -3 * x1 + 3 * x2 - 2 * t1 - t2, c3 = 2 * x1 - 2 * x2 + t1 + t2;
  return c0 + c1 * w + c2 * w * w + c3 * w * w * w;
}
function getPoint(P, t) {
  const l = P.length, p = l * t;
  let i = Math.floor(p); const w = p - i;
  i = ((i % l) + l) % l;
  const p0 = P[(i - 1 + l) % l], p1 = P[i], p2 = P[(i + 1) % l], p3 = P[(i + 2) % l];
  const d = (a, b) => Math.pow((a[0]-b[0])**2 + (a[1]-b[1])**2 + (a[2]-b[2])**2, 0.25);
  let dt0 = d(p0, p1), dt1 = d(p1, p2), dt2 = d(p2, p3);
  if (dt1 < 1e-4) dt1 = 1; if (dt0 < 1e-4) dt0 = dt1; if (dt2 < 1e-4) dt2 = dt1;
  return [0, 1, 2].map(k => cr(p0[k], p1[k], p2[k], p3[k], dt0, dt1, dt2, w));
}
function segInt(a, b, c, d) {
  const o = (p, q, r) => (q[0]-p[0])*(r[1]-p[1]) - (q[1]-p[1])*(r[0]-p[0]);
  return o(a,b,c)*o(a,b,d) < 0 && o(c,d,a)*o(c,d,b) < 0;
}
function png(file, W, H, pix) {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) { raw[y*(W*3+1)] = 0; pix.copy(raw, y*(W*3+1)+1, y*W*3, (y+1)*W*3); }
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

const only = process.argv[2];
let allOk = true;
for (const T of TRACKS) {
  if (only && T.id !== only) continue;
  const P = T.pts, N = 4000;
  const S = []; for (let i = 0; i < N; i++) S.push(getPoint(P, i / N));
  const cum = [0]; for (let i = 1; i <= N; i++) { const a = S[i-1], b = S[i % N]; cum.push(cum[i-1] + Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2])); }
  const L = cum[N];
  const tA = i => cum[i] / L;
  // intersections
  const xz = S.map(p => [p[0], p[2]]);
  let inter = [];
  for (let i = 0; i < N; i++) for (let j = i + 2; j < N; j++) {
    if (i === 0 && j === N - 1) continue;
    if (segInt(xz[i], xz[(i+1)%N], xz[j], xz[(j+1)%N])) inter.push([tA(i).toFixed(3), tA(j).toFixed(3)]);
  }
  // clearance between parts separated by > 200 m arc (or > ~ hairpin)
  let minC = 1e9, minAt = null; const step = 4;
  for (let i = 0; i < N; i += step) for (let j = i + step; j < N; j += step) {
    let ds = Math.abs(cum[j] - cum[i]); ds = Math.min(ds, L - ds);
    if (ds < 200) continue;
    const dd = Math.hypot(xz[i][0]-xz[j][0], xz[i][1]-xz[j][1]);
    if (dd < minC) { minC = dd; minAt = [tA(i).toFixed(3), tA(j).toFixed(3)]; }
  }
  // curvature (radius) on ~10 m chords, grade
  const rad = [], grade = [];
  const step10 = Math.max(1, Math.round(10 / (L / N)));
  for (let i = 0; i < N; i++) {
    const a = xz[(i - step10 + N) % N], b = xz[i], c = xz[(i + step10) % N];
    const ab = Math.hypot(b[0]-a[0], b[1]-a[1]), bc = Math.hypot(c[0]-b[0], c[1]-b[1]), ac = Math.hypot(c[0]-a[0], c[1]-a[1]);
    const cross = (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
    const R = (ab * bc * ac) / (2 * Math.abs(cross) + 1e-9);
    // right turn (y-up, driver's right = (-fz, fx)) => cross>0 in x/z as computed
    rad.push({ R, dir: cross > 0 ? 'R' : 'L' });
    const s0 = S[(i - step10 + N) % N], s1 = S[(i + step10) % N];
    const h = Math.hypot(s1[0]-s0[0], s1[2]-s0[2]);
    grade.push((s1[1] - s0[1]) / h * 100);
  }
  const minR = Math.min(...rad.map(r => r.R));
  const ys = S.map(p => p[1]);
  // corners: contiguous runs with R < 250
  const corners = []; let cur = null;
  for (let i = 0; i < N; i++) {
    const c = rad[i].R < 250;
    if (c && (!cur || cur.dir !== rad[i].dir)) { if (cur) corners.push(cur); cur = { s: i, e: i, minR: rad[i].R, dir: rad[i].dir }; }
    else if (c) { cur.e = i; cur.minR = Math.min(cur.minR, rad[i].R); }
    else if (cur) { corners.push(cur); cur = null; }
  }
  if (cur) corners.push(cur);
  const cs = corners.filter(c => cum[c.e] - cum[c.s] > 8).map(c => `${c.dir}${Math.round(c.minR)}@${tA(c.s).toFixed(2)}-${tA(c.e).toFixed(2)}`);
  // straights: runs R>400 longer than 250m
  const st = []; let s0 = null;
  for (let i = 0; i <= N; i++) { const ok = i < N && rad[i].R > 400; if (ok && s0 === null) s0 = i; if (!ok && s0 !== null) { const len = cum[i] - cum[s0]; if (len > 250) st.push(`${Math.round(len)}m@${tA(s0).toFixed(2)}-${tA(i).toFixed(2)}`); s0 = null; } }
  const ok = inter.length === 0 && minC > 40;
  allOk &&= ok;
  console.log(`\n== ${T.id} (${P.length} pts) L=${Math.round(L)} m  y=[${Math.min(...ys).toFixed(0)},${Math.max(...ys).toFixed(0)}]  grade=[${Math.min(...grade).toFixed(1)}%,${Math.max(...grade).toFixed(1)}%]  minR=${minR.toFixed(1)} m`);
  console.log(`   intersections=${inter.length}${inter.length ? ' ' + JSON.stringify(inter.slice(0, 4)) : ''}  minClearance(>200m arc)=${minC.toFixed(1)} m at t=${minAt}  ${ok ? 'PASS' : 'FAIL'}`);
  console.log(`   corners(R<250): ${cs.join(' ')}`);
  console.log(`   straights(>250m): ${st.join(' ')}`);
  // control point t (arc) positions
  const cpT = P.map((_, k) => tA(Math.round(k / P.length * N) % N).toFixed(3));
  console.log(`   cpT: ${cpT.join(',')}`);
  // PNG
  const W = 800, H = 800; const pix = Buffer.alloc(W * H * 3, 255);
  const xs = S.map(p => p[0]), zs = S.map(p => p[2]);
  const mnx = Math.min(...xs), mxx = Math.max(...xs), mnz = Math.min(...zs), mxz = Math.max(...zs);
  const sc = 700 / Math.max(mxx - mnx, mxz - mnz);
  const mny = Math.min(...ys), mxy = Math.max(...ys) + 1e-6;
  const dot = (x, z, r, col) => { const px = 50 + (x - mnx) * sc, pz = 50 + (z - mnz) * sc; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (dx*dx+dy*dy > r*r) continue; const X = Math.round(px+dx), Y = Math.round(pz+dy); if (X<0||Y<0||X>=W||Y>=H) continue; const o = (Y*W+X)*3; pix[o]=col[0]; pix[o+1]=col[1]; pix[o+2]=col[2]; } };
  const hw = Math.max(1, Math.round((T.width / 2) * sc));
  for (let i = 0; i < N; i++) { const f = (S[i][1] - mny) / (mxy - mny); dot(S[i][0], S[i][2], hw, [Math.round(60 + 180 * f), 60, Math.round(200 - 160 * f)]); }
  for (let k = 1; k < 10; k++) { const i = cum.findIndex(c => c >= k / 10 * L); dot(S[i][0], S[i][2], hw + 4, [0, 160, 0]); }
  for (let k = 0; k < 6; k++) { const i = cum.findIndex(c => c >= k / 100 * L); dot(S[i][0], S[i][2], 3, [0, 0, 0]); }
  dot(S[0][0], S[0][2], hw + 6, [255, 0, 0]);
  P.forEach(p => dot(p[0], p[2], 2, [0, 0, 0]));
  png(`C:/Users/flavio.zaccardi/AppData/Local/Temp/claude/s/241466622203/scratchpad/tracks/${T.id}.png`, W, H, pix);
}
console.log(allOk ? '\nALL PASS' : '\nSOME FAIL');
