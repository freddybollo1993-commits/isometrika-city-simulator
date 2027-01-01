/**
 * TERMINAL DE AUTOBUSES (3×3)
 *   0 moderna: vestíbulo de cristal bajo una cubierta blanca curva que vuela sobre el andén, con pilares en Y
 *   1 histórica: estación de ladrillo con arcos y tejado de pizarra; marquesina de hierro fundido con guardamalletas
 *   2 ecológica: vestíbulo de madera laminada con cubierta ondulada plantada y puntales en V
 * Nivel 1: vestíbulo corto y dos autobuses · Nivel 2: torre del reloj, panel de salidas y parada de taxis ·
 * Nivel 3: vestíbulo entero, autobuses eléctricos con cargadores de pantógrafo y placas solares.
 * La entrada de autobuses y las plazas salen de parking-plan.js (entrada en l 2,72; plazas en f 2,36).
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { openPlant } from './factory-mesh.js';
import { shrink } from './wreck-art.js';

export const TERMINAL_LOT_DESIGNS = ['Jardín', 'Bicicletas compartidas', 'Quiosco', 'Aparcamiento'];

const { PI, cos, sin, abs, floor, hypot, max } = Math;
const fr = (v) => v - floor(v);

export function renderTerminal(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderTerminal({ ...o, S: 2 }), S);
  const level = max(1, Math.min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = openPlant(o, { w: 3, top: [[30, 42, 46], [32, 46, 50], [28, 40, 44]][kind][level - 1], walk: 0.24 });
  const { m, A, K, fl, tiles, paint, person, truck, lot, seed, night, lit, quiet } = c;

  // ---- suelo: andén, calzada de autobuses y acera ----
  const stoneC = ['#c9d2da', '#d3c4ae', '#cfc8b4'][kind];
  fl(0.03, 1.5, 0.03, 2.97, tiles(stoneC, 0.2, 0.2, { vary: 0.4 }));
  fl(1.5, 2.5, 0.03, 2.97, c.asphalt);
  fl(2.5, 2.76, 0.03, 2.97, tiles(stoneC, 0.13, 0.26, { bond: 0.5, vary: 0.4 }));
  c.drive();
  fl(2.3, 3, 2.42, 2.98, c.asphalt);
  const white = paint('#f2f4f6');
  const gold = paint('#f0b92e');
  fl(1.53, 1.55, 0.08, 2.94, gold); // borde del andén
  for (let l = 0.12; l < 2.3; l += 0.24) fl(2.02, 2.04, l, l + 0.13, white);
  for (const l of [0.1, 1.24, 2.38]) fl(1.58, 1.98, l - 0.008, l + 0.008, gold);
  for (let f = 1.6; f < 2.48; f += 0.13) fl(f, f + 0.07, 2.12, 2.34, white); // paso de peatones
  for (const [f, l, d] of [[2.26, 0.5, -1], [2.26, 1.5, -1]]) if (lot !== 3) fl(f - 0.06, f + 0.06, l - 0.15, l + 0.15, (a, b, x, y) => { const t = (b - l) * d; return (t < 0.02 && abs(a - f) < 0.014) || (t >= 0.02 && abs(a - f) < (0.14 - t) * 0.45) ? white(a, b, x, y) : null; });
  // andén en alto, con canto claro y baldosa de botones
  const L1 = 2.34;
  const slabM = m.mat(stoneC, (q) => { const g = fr(q.f / 0.16) < 0.07 || fr(q.l / 0.16) < 0.07; q.s = g ? -0.9 : (hash(floor(q.f / 0.16), floor(q.l / 0.16), seed) - 0.5) * 0.7; if (q.f > 1.4 && q.f < 1.46) { q.r = ramp7('#f0b92e'); q.s = hypot(fr(q.f / 0.03) - 0.5, fr(q.l / 0.03) - 0.5) < 0.28 ? 0.8 : -0.2; } });
  m.box(0.98, 1.5, 0.1, L1, 0, 0.045, m.mat('#e8ecef', (q) => { if (q.nz < 0.5 && fr((q.f + q.l) / 0.3) < 0.05) q.s = -1; }), { top: slabM });
  c.z0 = 0.045;

  [glassHall, oldStation, timberHall][kind](c, L1);

  // ---- mobiliario del andén ----
  for (const l of [0.5, 1.32, 2.0]) m.at([0, 0, 0.045], () => A.bench(1.12, l, 'l', kind === 0 ? '#4f6f8f' : '#9a6236'));
  m.at([0, 0, 0.045], () => { bin(c, 1.13, 0.9); if (level > 1) vending(c, 1.06, 1.68); });
  for (const [l, n] of [[0.18, 0], [1.3, 1]]) bayPost(c, 1.42, l, n);
  if (level > 1) board(c, kind);

  // ---- autobuses ----
  const paints = [['#1f5fa8', '#2f8f5a'], ['#a8322c', '#1f6f5a'], ['#2f8f5a', '#3f9fc4']][kind];
  const z = 0;
  truck(1.79, 0.68, 'bus', paints[0], { axis: 'l', lights: lit, scale: 0.92, z });
  if (!quiet || level > 1) truck(1.79, 1.86, 'bus', paints[1], { axis: 'l', lights: lit, scale: 0.92 });
  if (level > 2) {
    for (const l of [0.34, 1.52]) pantograph(c, 1.52, l);
  }
  // ---- parada de taxis ----
  if (level > 1 && lot !== 3) {
    fl(2.14, 2.42, 0.1, 1.32, (f, l, x, y) => (f < 2.16 || f > 2.4 || fr((l - 0.1) / 0.61) < 0.03 ? gold(f, l, x, y) : c.asphalt(f, l, x, y)));
    truck(2.28, 0.4, 'taxi', '#facc15', { axis: 'l' });
    if (!quiet) truck(2.28, 1.0, 'taxi', '#facc15', { axis: 'l' });
  } else if (lot === 3) {
    for (let l = 0.225; l < 1.6; l += 0.31) fl(2.1, 2.56, l - 0.009, l + 0.009, white);
    for (let i = 0; i < 4; i++) if (hash(seed, i, 68) < (night ? 0.4 : 0.9)) c.car(2.36, 0.38 + i * 0.31, c.carColors[floor(hash(seed, i, 67) * 7)]);
  }

  lotStrip(c, kind, level);

  // ---- pasajeros ----
  const coat = ['#d94f46', '#3b6fb5', '#8a5fb0', '#3f9a63', '#e0a13a', '#c95f8a'];
  const wait = [[1.3, 0.34], [1.34, 0.72], [1.26, 1.1], [1.36, 1.56], [1.3, 1.84], [1.24, 2.16]].slice(0, 2 + level * 2 - (level > 2 ? 2 : 0));
  wait.forEach(([f, l], i) => person(f, l, { seed: seed + i * 7, shirt: coat[(i + seed) % 6], bag: i % 2 === 0 }, 0.045));
  person(2.0, 2.24, { seed: 31, shirt: coat[seed % 6], bag: true });
  person(2.62, 2.2, { seed: 37, shirt: coat[(seed + 2) % 6] });
  c.door = [1.5, 2.2];
  return c.finish([20, 20, 18][kind]);
}

/** Papelera con aro. */
function bin({ m }, f, l) { const q = m.mat('#3f5a4a', (p) => { p.s = fr(p.a / 0.018) < 0.35 ? -0.8 : 0.2; }); m.tube([f, l, 0.01], [f, l, 0.11], 0.028, 0.032, q, 10); m.tube([f, l, 0.11], [f, l, 0.122], 0.037, 0.037, m.mat('#9aa6b4', null, { gloss: 0.5 }), 10); }

/** Máquina de billetes y refrescos con su frente encendido. */
function vending({ m, lit, night }, f, l) {
  [['#2f6fd0', '#9fe0f0'], ['#d9402f', '#ffe2a0']].forEach(([a, b], i) => {
    const y = l + i * 0.13;
    m.box(f - 0.045, f + 0.045, y - 0.055, y + 0.055, 0, 0.27, m.mat(a, null, { gloss: 0.4 }), { f: m.mat(a, (q) => { const [x, z] = [q.a - y, q.b]; if (abs(x) < 0.042 && z > 0.1 && z < 0.24) { q.r = ramp7(b); const g = hash(floor(x / 0.018), floor(z / 0.03), i) * 6; if (lit) q.e = 4 + fr(g); else q.t = night ? 1 : 3 + fr(g) * 1.8; } else if (abs(x) < 0.03 && z > 0.03 && z < 0.065) q.s = -2.4; }) });
  });
  if (lit) m.lamp([f + 0.2, l + 0.06, 0.2], 0.55, 1.6);
}

/** Poste de dársena: disco con el dibujo de un autobús y horario. */
function bayPost({ m, A, lit }, f, l, n) {
  m.tube([f, l, 0.04], [f, l, 0.62], 0.008, 0.008, A.metal('#5a6678', 0.5), 6);
  const blue = m.mat(['#1f5fa8', '#2f8f5a'][n % 2], (q) => {
    const [x, z] = [q.a - l, q.b - 0.55];
    const inBus = abs(x) < 0.034 && z > -0.03 && z < 0.034;
    if (inBus) { const pane = z > 0.002 && z < 0.024 && abs(x) < 0.028; if (!pane) q.r = ramp7('#ffffff'); if (lit) q.e = 5; } else if (abs(x) < 0.03 && z < -0.03 && z > -0.04 && abs(x) > 0.014) q.r = ramp7('#ffffff');
  }, { snow: 0 });
  m.box(f - 0.01, f + 0.012, l - 0.058, l + 0.058, 0.49, 0.61, m.mat('#e8eef4'), { f: blue });
  m.box(f - 0.006, f + 0.014, l - 0.036, l + 0.036, 0.22, 0.34, m.mat('#3b4658'), { f: m.mat('#f4f1e6', (q) => { if (fr(q.b / 0.018) < 0.35 && abs(q.a - l) < 0.026) q.s = -2; }) });
}

/** Panel de salidas colgado de la cubierta: filas de letras ámbar. */
function board({ m, A, lit, night }, kind) {
  const [f, l, z] = [1.47, 1.12, 0.47 + (kind === 1 ? 0.02 : 0)];
  const g = m.mat('#1b2230', (q) => {
    const [x, y] = [(q.a - l + 0.19) / 0.38, (q.b - z) / 0.15];
    if (y > 0.82) { q.r = ramp7('#2f6fd0'); if (lit) q.e = 3.6; return; }
    const row = floor(y / 0.2);
    const k = floor(x * 26);
    if (fr(y / 0.2) > 0.28 && fr(y / 0.2) < 0.8 && x > 0.04 && x < 0.96 && ![4, 5, 15, 16, 20].includes(k) && hash(k, row, 4) > 0.25) { q.r = ramp7(k > 20 ? (row % 3 ? '#7fe08a' : '#ff7a5a') : '#ffc23a'); q.e = night ? (lit ? 5.4 : 0) : 4.2; }
  }, { snow: 0 });
  m.box(f - 0.03, f, l - 0.2, l + 0.2, z - 0.01, z + 0.16, m.mat('#2b3342'), { f: g });
  for (const s of [-0.15, 0.15]) m.tube([f - 0.015, l + s, z + 0.16], [f - 0.015, l + s, z + 0.27], 0.005, 0.005, A.iron, 4);
  if (lit) m.lamp([f + 0.15, l, z], 0.6, 1.5);
}

/** Cargador de techo: mástil con brazo y contactos sobre el autobús. */
function pantograph({ m, A, lit }, f, l) {
  const w = m.mat('#eef2f6', null, { gloss: 0.4 });
  m.box(f - 0.035, f + 0.035, l - 0.045, l + 0.045, 0, 0.3, w, { f: m.mat('#eef2f6', (q) => { const z = q.b; if (z > 0.17 && z < 0.25 && abs(q.a - l) < 0.03) { q.r = ramp7('#3fd08a'); q.e = lit ? 5.6 : 4.4; } }) });
  m.box(f - 0.022, f + 0.022, l - 0.022, l + 0.022, 0.3, 0.84, w);
  m.box(f - 0.02, f + 0.3, l - 0.02, l + 0.02, 0.84, 0.875, w);
  m.box(f + 0.16, f + 0.32, l - 0.06, l + 0.06, 0.8, 0.84, m.mat('#3f9a63'));
  for (const s of [-0.03, 0.03]) m.tube([f + 0.24, l + s, 0.8], [f + 0.24, l + s, 0.7], 0.007, 0.007, A.iron, 4);
  m.box(f + 0.17, f + 0.31, l - 0.045, l + 0.045, 0.69, 0.703, m.mat('#4a5262'));
}

/** Torre del reloj con caras a la calle y al costado. Devuelve la altura de remate. */
function clockTower({ m, K, level }, f, l, s, h, wall, trim, face = '#3b4658') {
  m.mass(f - s, f + s, l - s, l + s, 0, h);
  m.box(f - s, f + s, l - s, l + s, 0, h, wall);
  for (const z of [h - s * 2.7, h]) m.box(f - s - 0.02, f + s + 0.025, l - s - 0.02, l + s + 0.025, z - 0.018, z + 0.022, trim);
  K.clock('f', f + s, l, h - s * 1.28, s * 0.82, face);
  K.clock('l', l + s, f, h - s * 1.28, s * 0.82, face);
  void level;
  return h + 0.022;
}

// ---------------------------------------------------------------------------
// Estaciones
// ---------------------------------------------------------------------------

/** Moderna: caja de cristal y cubierta blanca en ola, de la trasera al borde de la calzada. */
function glassHall(c, L1) {
  const { m, A, K, Q, level, lit, look } = c;
  const white = m.mat('#f2f5f8', null, { gloss: 0.25 });
  const end = [1.66, 2.06, 2.3][level - 1];
  const [f0, f1, l0] = [0.14, 1.0, 0.16];
  const h = 0.7;
  m.mass(f0, f1, l0, end, 0, h);
  const gm = Q.curtain({ z0: 0.06, fh: h - 0.06, cell: 0.17, tint: '#74b4dc', frame: '#eef3f7', band: 0.02, share: 1, hall: true, rows: 2 });
  m.box(f0, f1, l0, end, 0, 0.07, A.stone('#7d8794', 0.07));
  for (const l of [l0, (l0 + end) / 2, end]) m.box(f1 - 0.03, f1 + 0.015, l - 0.02, l + 0.02, 0, 0.84, white);
  Q.entrance('f', f1, end - 0.34, 0.045, 0.36, 0.36, '#2f6fd0');
  Q.entrance('l', end, 0.6, 0.0, 0.3, 0.36, '#2f6fd0');
  // cubierta: perfil en ola que sube hacia el andén
  const prof = [[0.02, 0.8], [0.24, 0.94], [0.52, 0.99], [0.82, 0.93], [1.08, 0.86], [1.34, 0.86], [1.58, 0.93]];
  const n = prof.length;
  const roofAt = (f) => { let i = 0; while (i < n - 2 && prof[i + 1][0] < f) i++; const [p, q] = [prof[i], prof[i + 1]]; return p[1] + ((q[1] - p[1]) * (f - p[0])) / (q[0] - p[0]) - 0.03; };
  const fs = [f0, 0.24, 0.38, 0.52, 0.67, 0.82, f1 - 0.01];
  m.poly([[f1 - 0.01, l0, 0.06], [f1 - 0.01, end - 0.01, 0.06], [f1 - 0.01, end - 0.01, roofAt(f1)], [f1 - 0.01, l0, roofAt(f1)]], gm, [[l0, 0.06], [end, 0.06], [end, roofAt(f1)], [l0, roofAt(f1)]], [1, 0, 0]);
  m.group(() => { for (let i = 0; i + 1 < fs.length; i++) { const [a, b] = [fs[i], fs[i + 1]]; m.poly([[a, end - 0.01, 0.06], [b, end - 0.01, 0.06], [b, end - 0.01, roofAt(b)], [a, end - 0.01, roofAt(a)]], gm, [[a, 0.06], [b, 0.06], [b, roofAt(b)], [a, roofAt(a)]], [0, 1, 0]); } });
  m.box(f0, f1 - 0.02, l0, l0 + 0.03, 0.06, 0.8, white); m.box(f0, f0 + 0.03, l0, end - 0.02, 0.06, 0.8, white);
  const seam = m.mat('#eef2f6', (q) => { const k = fr(q.a / 0.12); q.s = k < 0.07 ? -1 : k < 0.14 ? 0.7 : 0; if (q.a < l0 - 0.02 || q.a > L1 + 0.02) q.s += 0.3; }, { gloss: 0.45 });
  const sky = m.mat('#5f9fc8', null, { glass: (q, dark) => (dark ? [lit ? [250, 214, 140] : [90, 120, 170], lit ? 0.42 : 0.3] : fr((q.a + q.b) * 2.6) < 0.2 ? [[236, 248, 253], 0.62] : [[138, 200, 228], 0.42]) });
  const [e0, e1] = [l0 - 0.08, L1 + 0.06];
  const solid = (i) => i < 3 || i === n - 2;
  m.group(() => {
    for (let i = 0; i + 1 < n; i++) {
      const [p, q] = [prof[i], prof[i + 1]];
      const stop = i < 3 ? end + 0.1 : e1;
      const nrm = [-(q[1] - p[1]), 0, q[0] - p[0]];
      if (solid(i)) {
        m.poly([[p[0], e0, p[1]], [q[0], e0, q[1]], [q[0], stop, q[1]], [p[0], stop, p[1]]], seam, [[e0, 0], [e0, 1], [stop, 1], [stop, 0]], nrm);
      } else if (look.snow < 0.55) m.poly([[p[0], e0, p[1]], [q[0], e0, q[1]], [q[0], stop, q[1]], [p[0], stop, p[1]]], sky, [[e0, p[0]], [e0, q[0]], [stop, q[0]], [stop, p[0]]], nrm);
      else m.poly([[p[0], e0, p[1]], [q[0], e0, q[1]], [q[0], stop, q[1]], [p[0], stop, p[1]]], seam, [[e0, 0], [e0, 1], [stop, 1], [stop, 0]], nrm);
      for (const y of [stop]) m.poly([[p[0], y, p[1] - 0.05], [q[0], y, q[1] - 0.05], [q[0], y, q[1]], [p[0], y, p[1]]], white, null, [0, 1, 0]);
    }
  });
  const tip = prof[n - 1];
  m.box(tip[0] - 0.01, tip[0] + 0.02, e0, e1, tip[1] - 0.055, tip[1] + 0.008, m.mat('#2f6fd0', (q) => { if (lit) q.e = 3.8; }));
  for (let l = e0 + 0.06; l < e1; l += 0.285) for (let i = 3; i + 2 < n; i++) m.tube([prof[i][0], l, prof[i][1] + 0.008], [prof[i + 1][0], l, prof[i + 1][1] + 0.008], 0.011, 0.011, white, 5);
  // pilares en Y
  for (const l of [0.34, 1.16, 1.98]) {
    m.tube([1.3, l, 0.045], [1.3, l, 0.44], 0.03, 0.022, white, 9);
    for (const [df, dl] of [[-0.2, -0.16], [-0.2, 0.16], [0.2, -0.16], [0.2, 0.16]]) m.tube([1.3, l, 0.42], [1.3 + df, l + dl, df < 0 ? 0.85 : 0.87], 0.014, 0.011, white, 6);
  }
  K.sign('f', 1.6, 0.86, 0.93, 0.92, 0.15, 'TERMINAL', { bg: '#1e4f9a', ink: '#ffffff', glow: true, d: 0.03 });
  if (lit) for (const l of [0.5, 1.2, 1.9]) m.lamp([1.26, l, 0.74], 1.0, 1.9);
  if (level > 1) {
    const t = clockTower(c, 0.5, 2.52, 0.15, 1.62, Q.curtain({ z0: 0, fh: 0.3, cell: 0.1, tint: '#6fb0e0', frame: '#eef3f7', band: 0.1, share: 1 }), white, '#2f6fd0');
    m.box(0.35, 0.65, 2.37, 2.67, 1.16, 1.6, white); K.clock('f', 0.65, 2.52, 1.4, 0.125, '#2f6fd0'); K.clock('l', 2.67, 0.5, 1.4, 0.125, '#2f6fd0');
    A.antenna(0.5, 2.52, t, 0.3);
  } else { A.tree(0.5, 2.36, 0.95, 'tall'); A.hedge(0.16, 0.9, 2.66, 2.76, 0.13); }
  if (level > 2) panels(c, 0.28, 0.5, l0 + 0.02, end, 0.965, 0.997); else K.hvac(0.36, 0.6, 0.97, 2);
  if (level < 2) return;
  A.hedge(0.16, 0.9, 2.78, 2.88, 0.13);
}

/** Placas sobre un faldón casi plano. */
function panels({ A }, f0, f1, l0, l1, z0, z1) {
  const n = floor((l1 - l0) / 0.17);
  A.solar([f1, l0, z1 + 0.02], [0, (l1 - l0) / n, 0], [f0 - f1, 0, z0 - z1], n, 2);
}

/** Histórica: cuerpo de ladrillo con pabellón central, arcos de medio punto, pizarra y marquesina de hierro. */
function oldStation(c, L1) {
  const { m, A, K, Q, level, lit } = c;
  const brick = A.brick('#a94f3c', '#d9bda4');
  const cream = m.mat('#efe5d0');
  const slate = A.shingles('#566580', 0.05, 0.06);
  const green = A.metal('#2f6a58', 0.4);
  const end = [1.72, 2.02, 2.3][level - 1];
  const [f0, f1, l0] = [0.16, 0.98, 0.16];
  const H = 0.82;
  A.block(f0, f1, l0, end, 0, H, brick, { base: A.stone('#8f8878', 0.06), baseH: 0.09, quoins: cream });
  const q = { z0: 0.09, fh: 0.73, rows: 1, W: 0.17, H: 0.5, y: 0.1, arch: true, frame: '#f4ead6', share: 0.9, bars: 0.55, drapes: false };
  const n = [5, 6, 7][level - 1];
  m.box(f0 + 0.01, f1 + 0.004, l0 + 0.1, end - 0.1, 0.09, H, brick, { f: Q.facade(brick, { ...q, a0: l0 + 0.1, a1: end - 0.1, n, skip: (k) => k === n - 2 }) });
  m.box(f0 + 0.1, f1 - 0.1, l0 + 0.01, end + 0.004, 0.09, H, brick, { l: Q.facade(brick, { ...q, a0: f0 + 0.1, a1: f1 - 0.1, n: 3, key: 2 }) });
  K.cornice([[f0, l0], [f1, l0], [f1, end], [f0, end]], H - 0.06, cream, 0.9);
  const a = l0 + 0.1 + ((end - l0 - 0.2) * (n - 1.5)) / n;
  A.door('f', f1, a, 0.045, 0.2, 0.42, { color: '#2f5a4a', glass: true, frame: cream, fan: true, lamp: false });
  A.hip(f0, f1, l0, end, H + 0.02, 0.36, slate, { e: 0.07, edge: cream, ridge: '#3a485c' });
  // pabellón central con frontón y reloj
  const mid = (l0 + end) / 2;
  m.box(f1 - 0.3, f1 + 0.05, mid - 0.26, mid + 0.26, H - 0.02, H + 0.3, brick); m.box(f1 - 0.3, f1 + 0.065, mid - 0.275, mid + 0.275, H + 0.27, H + 0.31, cream);
  A.gable(f1 - 0.36, f1 + 0.05, mid - 0.26, mid + 0.26, H + 0.3, 0.2, 'f', slate, brick, { e: 0.05, g: 0.05, edge: cream, gutter: false });
  K.clock('f', f1 + 0.05, mid, H + 0.17, 0.12);
  for (const l of [l0 + 0.22, end - 0.24]) A.chimney(0.42, l, H + 0.18, H + 0.52, 0.11, 0.11, brick, cream, 2, l > 1);
  for (const l of [mid - 0.5, mid + 0.5]) if (l > l0 + 0.15 && l < end - 0.15) A.dormer('f', f1 - 0.02, l, H + 0.07, 0.17, 0.15, 0.24, slate, cream, { edge: cream });
  // marquesina: dos aguas de chapa verde con claraboya, columnas de hierro y guardamalleta
  const [zc, e0, e1] = [0.7, 0.12, L1 + 0.04];
  const tin = A.seam('#3f7f6c', 0.09);
  const pane = m.mat('#8fc6dc', null, { glass: (p, dark) => (dark ? [lit ? [250, 214, 140] : [90, 120, 170], 0.4] : fr(p.a / 0.11) < 0.1 ? [[236, 240, 232], 1] : [[166, 214, 226], 0.5]) });
  const N = [0.35, 0, 1];
  m.group(() => {
    m.poly([[1.0, e0, zc + 0.08], [1.3, e0, zc + 0.11], [1.3, e1, zc + 0.11], [1.0, e1, zc + 0.08]], pane, [[e0, 0], [e0, 0.3], [e1, 0.3], [e1, 0]], [-0.1, 0, 1]);
    m.poly([[1.3, e0, zc + 0.11], [1.6, e0, zc], [1.6, e1, zc], [1.3, e1, zc + 0.11]], tin, [[e0, 0], [e0, 0.32], [e1, 0.32], [e1, 0]], N);
    m.poly([[1.6, e0, zc], [1.3, e0, zc + 0.11], [1.0, e0, zc + 0.08], [1.0, e0, zc]], green, null, [0, -1, 0]);
    m.poly([[1.6, e1, zc], [1.3, e1, zc + 0.11], [1.0, e1, zc + 0.08], [1.0, e1, zc]], green, null, [0, 1, 0]);
  });
  const val = m.mat('#f4ead6', (p) => { const k = fr(p.a / 0.05); if (p.b < zc - 0.045 + abs(k - 0.5) * 0.045) return false; p.s = p.b > zc - 0.016 ? -1.2 : hypot((k - 0.5) * 0.05, p.b - zc + 0.032) < 0.007 ? -1.8 : 0; return undefined; }, { holes: 1, edge: 0.6 });
  m.poly([[1.605, e0, zc - 0.06], [1.605, e1, zc - 0.06], [1.605, e1, zc + 0.006], [1.605, e0, zc + 0.006]], val, [[e0, zc - 0.06], [e1, zc - 0.06], [e1, zc + 0.006], [e0, zc + 0.006]], [1, 0, 0]);
  m.poly([[1.0, e1 + 0.004, zc - 0.06], [1.6, e1 + 0.004, zc - 0.06], [1.6, e1 + 0.004, zc + 0.006], [1.0, e1 + 0.004, zc + 0.006]], val, [[1.0, zc - 0.06], [1.6, zc - 0.06], [1.6, zc + 0.006], [1.0, zc + 0.006]], [0, 1, 0]);
  for (const l of [0.28, 0.94, 1.6, 2.24]) {
    m.tube([1.38, l, 0.045], [1.38, l, 0.12], 0.03, 0.02, green, 8); m.tube([1.38, l, 0.12], [1.38, l, zc], 0.014, 0.012, green, 7); m.tube([1.38, l, 0.46], [1.38, l, 0.485], 0.022, 0.022, m.mat('#d9a441', null, { gloss: 0.8 }), 7);
    for (const d of [-1, 1]) m.path([[1.38, l, 0.5], [1.38, l + d * 0.06, 0.58], [1.38, l + d * 0.15, zc - 0.02]], 0.008, green, 4);
    m.path([[1.38, l, 0.5], [1.46, l, 0.58], [1.57, l, zc - 0.02]], 0.008, green, 4);
  }
  K.sign('f', 1.6, 0.93, zc - 0.02, 0.86, 0.15, 'TERMINAL', { bg: '#24463c', ink: '#ffe2a0', glow: true, d: 0.03, rim: '#d9a441' });
  if (lit) for (const l of [0.5, 1.2, 1.9]) m.lamp([1.3, l, 0.58], 1.0, 1.9);
  if (level > 1) {
    const [tf, tl, s] = [0.48, 2.56, 0.17];
    const t = clockTower(c, tf, tl, s, 1.42, brick, cream);
    for (const z of [0.3, 0.68]) { A.win('f', tf + s, tl, z, 0.09, 0.2, { arch: true, frame: cream }); A.win('l', tl + s, tf, z, 0.09, 0.2, { arch: true, frame: cream }); }
    m.box(tf - s - 0.03, tf + s + 0.03, tl - s - 0.03, tl + s + 0.03, 0, 0.09, A.stone('#8f8878', 0.06));
    A.hip(tf - s, tf + s, tl - s, tl + s, t, 0.42, slate, { e: 0.05, edge: cream, ridge: false, gutter: false });
    const gold = m.mat('#e0b040', null, { gloss: 0.9 }); m.ball([tf, tl, t + 0.45], 0.022, gold, 6); m.tube([tf, tl, t + 0.45], [tf, tl, t + 0.6], 0.006, 0.003, gold, 4);
  } else { A.tree(0.5, 2.36, 0.95, 'round'); A.hedge(0.16, 0.9, 2.7, 2.8, 0.13); }
  if (level > 2) { const zr = H + 0.08; A.solar([f1 - 0.03, l0 + 0.12, zr], [0, 0.16, 0], [-0.24, 0, 0.17], 3, 1); A.solar([f1 - 0.03, end - 0.6, zr], [0, 0.16, 0], [-0.24, 0, 0.17], 3, 1); }
}

/** Ecológica: madera laminada, cubierta ondulada con pradera y flores, y puntales en V. */
function timberHall(c, L1) {
  const { m, A, K, Q, level, lit, seed, look } = c;
  const glu = A.wood('#c98f4f', 30);
  const end = [1.66, 2.06, 2.3][level - 1];
  const [f0, f1, l0] = [0.14, 1.0, 0.16];
  m.mass(f0, f1, l0, end, 0, 0.72);
  const slats = m.mat('#b87f45', (q) => { q.s = fr(q.a / 0.036) < 0.22 ? -1.7 : (hash(floor(q.a / 0.036), 3, seed) - 0.5) * 0.9; });
  m.box(f0, f1, l0, end, 0, 0.09, A.stone('#a39a86', 0.07));
  m.box(f0 + 0.01, f1 - 0.005, l0 + 0.01, end - 0.005, 0.08, 0.8, slats, { f: Q.curtain({ z0: 0.08, fh: 0.72, cell: 0.16, tint: '#86bfd0', frame: '#b9854f', band: 0.02, share: 1, hall: true, rows: 2 }) });
  const z = (f, l) => 0.905 + 0.085 * sin(l * 3.1 + 0.6) + 0.1 * sin((f - 0.2) * 1.5) - (f > 1.2 ? (f - 1.2) * 0.1 : 0);
  m.onWall('l', end, () => { m.box(0.3, 0.84, 0, 0.012, 0.2, 0.6, Q.curtain({ z0: 0.2, fh: 0.4, cell: 0.135, tint: '#86bfd0', frame: '#8a5a34', band: 0.02, share: 1 })); });
  Q.entrance('f', f1, end - 0.36, 0.045, 0.34, 0.36, '#8a5a34');
  // cubierta plantada
  const top = m.mat(A.leafTone('#6fa851', 2), (q) => { const n = noise(q.f * 22, q.l * 22, seed + 3); const k = hash(floor(q.f * 44), floor(q.l * 44), seed + 8); q.s = (n - 0.5) * 1.8 + (k > 0.9 ? 0.9 : k < 0.1 ? -0.9 : 0); if (look.snow < 0.3 && look.cover > 0.5 && noise(q.f * 5, q.l * 5, 21) > 0.55 && k > 0.86) { q.r = ramp7(['#f4d03f', '#f5f2ea', '#e8709a'][floor(k * 300) % 3]); q.s = 0.6; } });
  const under = m.mat('#b9854f', (q) => { q.s = fr(q.l / 0.05) < 0.2 ? -0.8 : 0; });
  const [e0, e1] = [l0 - 0.08, L1 + 0.05];
  const NL = 16; const NF = 6;
  const [a0, a1] = [0.04, 1.62];
  const P = (i, j, d = 0) => { const [f, l] = [a0 + ((a1 - a0) * i) / NF, e0 + ((e1 - e0) * j) / NL]; return [f, l, z(f, l) + d]; };
  const nrm = (p) => { const e = 0.02; return [-(z(p[0] + e, p[1]) - z(p[0] - e, p[1])) / (2 * e), -(z(p[0], p[1] + e) - z(p[0], p[1] - e)) / (2 * e), 1]; };
  const over = (i, j) => i < 4 && P(0, j)[1] > end + 0.06 - 0.1; // sobre el patio no hay cubierta
  m.group(() => {
    for (let i = 0; i < NF; i++) for (let j = 0; j < NL; j++) {
      if (over(i, j)) continue;
      const R = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
      m.poly(R, top, null, R.map(nrm));
      if (i === NF - 1) { m.poly([P(NF, j, -0.07), P(NF, j + 1, -0.07), P(NF, j + 1), P(NF, j)], glu, null, [1, 0, 0]); m.poly([P(NF, j, -0.008), P(NF, j + 1, -0.008), P(NF, j + 1, 0.016), P(NF, j, 0.016)].map(([f, l, h]) => [f + 0.004, l, h]), m.mat('#e9dcc0'), null, [1, 0, 0]); }
      if (j === NL - 1 || over(i, j + 1)) m.poly([P(i, j + 1, -0.07), P(i + 1, j + 1, -0.07), P(i + 1, j + 1), P(i, j + 1)], glu, null, [0, 1, 0]);
    }
  });
  void under;
  for (const l of [0.34, 1.16, 1.98]) for (const d of [-1, 1]) { m.tube([1.3, l, 0.05], [1.42, l + d * 0.24, z(1.42, l + d * 0.24) - 0.06], 0.02, 0.017, glu, 7); m.tube([1.3, l, 0.05], [1.12, l + d * 0.2, z(1.12, l + d * 0.2) - 0.06], 0.02, 0.017, glu, 7); }
  for (const l of [0.34, 1.16, 1.98]) m.tube([1.3, l, 0.04], [1.3, l, 0.1], 0.045, 0.04, A.metal('#5a6678', 0.4), 9);
  K.sign('f', 1.62, 0.9, z(1.62, 0.9) - 0.16, 0.9, 0.14, 'TERMINAL', { bg: '#6b4427', ink: '#fff3d6', glow: true, d: 0.03 });
  if (lit) for (const l of [0.5, 1.2, 1.9]) m.lamp([1.26, l, 0.66], 1.0, 1.9);
  for (const [f, l] of [[0.4, 0.5], [0.36, 1.3]]) { m.tube([f, l, z(f, l)], [f, l, z(f, l) + 0.1], 0.05, 0.05, A.metal('#dfe6ec', 0.6), 9); m.ball([f, l, z(f, l) + 0.1], [0.052, 0.052, 0.03], m.mat('#a9d4e6', (q) => { if (lit) q.e = 5; }, { gloss: 0.9 }), 6); }
  if (level > 1) {
    const [tf, tl, s] = [0.48, 2.54, 0.15];
    const t = clockTower(c, tf, tl, s, 1.5, slats, glu, '#6b4427');
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(tf + x * s - 0.018, tf + x * s + 0.018, tl + y * s - 0.018, tl + y * s + 0.018, 0, 1.5, glu);
    m.onWall('f', tf + s, () => A.ivy && 0); A.ivy('l', tl + s, tf - s + 0.02, tf + s - 0.02, 0, 0.8, 0.8);
    m.box(tf - s - 0.03, tf + s + 0.03, tl - s - 0.03, tl + s + 0.03, t, t + 0.05, glu, { top });
    for (let i = 0; i < 4; i++) A.bush(tf - 0.09 + (i % 2) * 0.17, tl - 0.09 + (i >> 1) * 0.17, 0.05, '#6fae4c'); // al pie
    m.at([0, 0, t + 0.05], () => { A.bush(tf - 0.06, tl - 0.05, 0.07, '#6fae4c', { bloom: '#f4d03f', flowers: 8 }); A.bush(tf + 0.07, tl + 0.06, 0.06, '#4f9a4c'); });
  } else { A.tree(0.5, 2.36, 0.95, 'blossom'); A.hedge(0.16, 0.9, 2.7, 2.8, 0.13); }
  if (level > 2) { A.solar([0.66, 0.66, z(0.66, 0.9) + 0.03], [0, 0.165, 0], [-0.3, 0, 0.05], 5, 1); }
}

// ---------------------------------------------------------------------------
// Franja de la acera: cambia con la parcela
// ---------------------------------------------------------------------------

function lotStrip(c, kind, level) {
  const { m, A, K, lot, seed, person } = c;
  const stone = A.stone('#c6beae', 0.06);
  const free = (f, l, r) => c.free(f, l, r);
  if (lot === 0) {
    for (const [a, b] of [[0.14, 0.86], [1.16, 1.94]]) { m.box(2.54, 2.74, a, b, 0, 0.07, stone, { top: m.mat('#7a5336') }); A.flowers(2.56, 2.72, a + 0.03, b - 0.03, [['#ef4d5a', '#ffd23f', '#f7f5ee'], ['#a78bfa', '#f7f5ee', '#f9a8d4'], ['#f2a93a', '#f7f5ee', '#e5533d']][kind], 110, 0.07); m.at([0, 0, 0.07], () => A.tree(2.64, (a + b) / 2, 0.74, ['blossom', 'round', 'tall'][kind])); }
    A.bench(2.64, 1.01, 'l');
  } else if (lot === 1) {
    for (let i = 0; i < 6; i++) { const l = 0.5 + i * 0.16; A.bike(2.6, l, PI / 2, ['#16a34a', '#16a34a', '#2f6fd0'][(i + seed) % 3]); m.box(2.72, 2.745, l - 0.02, l + 0.02, 0, 0.13, m.mat('#4a5568')); }
    m.box(2.55, 2.63, 0.22, 0.32, 0, 0.42, m.mat('#16a34a', null, { gloss: 0.4 }), { f: m.mat('#16a34a', (q) => { const [x, z] = [q.a - 0.27, q.b]; if (abs(x) < 0.036 && z > 0.25 && z < 0.36) { q.r = ramp7('#bff0d8'); q.e = 4.6; } else if (abs(x) < 0.03 && z > 0.1 && z < 0.16) q.r = ramp7('#ffffff'); }) });
    A.tree(2.62, 1.66, 0.76, 'tall');
  } else if (lot === 2) {
    K.booth(2.58, 0.62, [['#2f6fd0', '#f7f5ee'], ['#a8322c', '#f7f5ee'], ['#2f8f5a', '#f7f5ee']][kind], ['books', 'fruit', 'flowers'], { W: 0.62, D: 0.3 });
    K.easel(2.68, 1.06, 0.3); A.table(2.62, 1.36, 0.07); A.chair(2.62, 1.24, -PI / 2); A.chair(2.62, 1.48, PI / 2); A.tree(2.6, 1.78, 0.74, 'round');
    person(2.8, 0.52, { seed: 41, shirt: '#8a5fb0', bag: true });
  } else {
    for (const l of [0.14, 1.72]) { m.box(2.55, 2.73, l - 0.1, l + 0.1, 0, 0.07, stone, { top: m.mat('#7a5336') }); A.bush(2.64, l, 0.1, '#4f9a4c'); }
  }
  for (const l of [0.08, 2.06]) if (free(2.62, l, 0.03)) K.streetLamp(2.56, l, 1.0, [-1, 0]);
  for (const f of [2.56, 2.72]) { K.bollard(f, 2.36); }
  A.hedge(0.06, 0.13, 0.14, 2.9, 0.16);
  if (level > 1) { m.box(2.5, 2.54, 2.0, 2.02, 0, 0.01, m.mat('#4a5568')); }
  void hash; void cos;
}
