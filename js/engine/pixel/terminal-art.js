/**
 * TERMINAL DE AUTOBUSES Y TRÁNSITO EN PIXEL ART (3×3)
 *
 * Suelo (explanada de asfalto con las dársenas pintadas, andén, parada de taxis, acera) y volumen
 * (sala de espera con taquilla, marquesina sobre el andén, autobuses urbanos azul y verde, panel de
 * salidas que brilla de noche, bancos, cargadores de pantógrafo y pasajeros esperando de día).
 *
 * Variación: 3 terminales × 4 lotes (jardín, bicicletas compartidas, quiosco, aparcamiento) × 3 niveles.
 *   0. Moderna de cristal con marquesina metálica. 1. Histórica de ladrillo con arcos y reloj.
 *   2. Ecológica de madera con cubierta verde.
 *   Nivel 1: sala pequeña y dos autobuses · Nivel 2: sala mayor, panel de salidas y parada de taxis ·
 *   Nivel 3: autobuses eléctricos con cargadores y placas solares en la marquesina.
 */

import { PixelCanvas, hex, mix, ramp, hash01 } from './pixel-canvas.js';
import { createLotKit, WHITE, PAVE, SNOW, STEEL, WOOD, CAR_COLORS } from './lot-kit.js';
import { createCivicKit } from './civic-kit.js';
import { createParkKit } from './park-kit.js';

export const TERMINAL_LOT_DESIGNS = ['Jardín', 'Bicicletas compartidas', 'Quiosco', 'Aparcamiento'];

export function renderTerminal(o) {
  const w = 3;
  const level = Math.min(o.level || 1, 3);
  const tier2 = level >= 2;
  const tier3 = level >= 3;
  const seed = o.seed || 0;
  const kind = (o.kind || 0) % 3;
  const lotDesign = (o.lot || 0) % 4;
  const look = o.season || { snow: 0, cover: 1, tint: 0, lawn: [127, 192, 130] };
  const front = (o.rotation || 0) % 2 === 0 ? 'u' : 'v';

  const W = 32 * w + 8;
  const H = 16 * w + 34 + 26;
  const ox = W / 2;
  const oy = H - 16 * w - 3;
  const S = o.S || 1;
  const ground = new PixelCanvas(W, H, ox, oy, S);
  const body = new PixelCanvas(W, H, ox, oy, S);
  const kit = createLotKit({ ground, body, front, seed, look, night: !!o.night, suspended: o.suspended });
  const { at, snowAt, pave, fl, box, lightPool, prop } = kit;
  const ck = createCivicKit(kit, o, { body, ground, front, S, seed, look });
  const pk = createParkKit(kit, o, { body, ground, front, S, seed, look });
  const { on, lit, lOf, fOf, sk } = ck;
  const rich = S >= 4;

  // -------------------------------------------------------------------------
  // SUELO
  // -------------------------------------------------------------------------

  const asphalt = (u, v, z, x, y) => {
    if (snowAt(x, y, 0.7)) return SNOW.light;
    const f = fOf(u, v);
    const l = lOf(u, v);
    // dársenas: líneas discontinuas a lo largo de los carriles
    if ((Math.abs(f - 2.05) < 0.018 || (l < 1.35 && Math.abs(f - 0.36) < 0.018)) && (l * 4) % 1 < 0.5 && (l < 2.05 || l > 2.55)) return WHITE.light;
    if (Math.abs(f - 2.64) < 0.014 || Math.abs(f - 1.49) < 0.014) return hex('#e2b13c'); // borde amarillo junto a los andenes
    // paso de peatones desde la sala hasta la acera
    if (l > 2.12 && l < 2.44 && f > 1.53 && f < 2.61 && ((f * 7.4) % 1) < 0.55) return hash01(x, y, seed + 4) < 0.05 ? hex('#aab0b8') : hex('#eceff2');
    // flechas de sentido
    for (const [af, dir] of [[1.78, 1], [2.33, -1]]) {
      const p = (l - 2.72) * dir;
      const q = Math.abs(f - af);
      if (l > 2.52 && l < 2.92 && ((p > -0.15 && p < 0.02 && q < 0.022) || (p >= 0.02 && p < 0.15 && q < (0.15 - p) * 0.55))) return hex('#e6e9ec');
    }
    const n = hash01(x >> 1, y >> 1, seed + 3);
    const oil = rich && Math.hypot(f - 1.75, l - 1.1) < 0.2 + n * 0.12 ? 0.6 : 0;
    return sk.tone('#555c68', 2 - oil + (n - 0.5) * 0.7, x, y);
  };
  ground.floor(0, w, 0, w, 0, asphalt);
  const curb = pave(ramp('#d4d4d8'), (u, v) => (lOf(u, v) * 4) % 1 < 0.05, 0.9);
  fl(0, 1.47, kind === 1 ? 0 : 1.38, w, sk.slabs('#c6c9d0', 3, 0.9)); // explanada peatonal de la sala
  fl(1.0, 1.47, 0.08, 1.95, curb); // andén central
  // franjas podotáctiles
  const tactile = (u, v, z, x, y) => (snowAt(x, y, 0.8) ? SNOW.light : sk.tone('#e0a52c', (fOf(u, v) * 30) % 1 < 0.5 && (lOf(u, v) * 30) % 1 < 0.5 ? 3.4 : 2, x, y));
  fl(1.39, 1.44, 0.12, 1.9, tactile);
  fl(1.36, 1.44, 2.1, 2.46, tactile);
  const taxi = tier2 && kind !== 1 && lotDesign === 2;
  if (taxi) {
    // parada de taxis
    fl(2.15, 2.6, 2.0, 2.85, (u, v, z, x, y) => {
      const e = Math.min(fOf(u, v) - 2.15, 2.6 - fOf(u, v), lOf(u, v) - 2.0, 2.85 - lOf(u, v));
      return e < 0.03 && !snowAt(x, y, 0.6) ? hex('#facc15') : null;
    });
  }
  if (lotDesign === 3) ck.parking(2.15, 2.66, 0.12, 1.8, true);
  fl(2.68, w, 0, w, pave(PAVE, (u, v) => (lOf(u, v) * 3) % 1 < 0.07, 0.9));
  fl(2.7, 2.76, 2.1, 2.46, tactile);
  fl(w - 0.05, w, 0, w, () => hex('#e9edf2'));
  kit.apron();

  // -------------------------------------------------------------------------
  // EDIFICIOS
  // -------------------------------------------------------------------------

  const floorH = 4.5;
  const base = (over) => ({
    floorH, wall: ramp('#e2e8f0'), tex: 'panel', win: 'curtain', pitch: 3, frame: ramp('#94a3b8'), cornice: ramp('#f8fafc'),
    roofColor: ramp('#cbd2da'), feats: [], bands: [], ...over,
  });
  // panel de salidas con letras encendidas
  const board = (p, z, dk, ft) => {
    const e = Math.min(p - ft.p0, ft.p1 - p) * 16;
    if (e < 0.5 || z > ft.z1 - 0.4 || z < ft.z0 + 0.4) return hex('#1f2937');
    const row = Math.floor((z - ft.z0) * 1.6);
    const col = Math.floor(e * (ck.hd ? 1.5 : 1));
    if (row % 2 === 0 && hash01(col, row, seed + 99) < 0.6) return lit ? (row % 4 === 0 ? hex('#facc15') : hex('#4ade80')) : hex('#334155');
    return hex('#0f172a');
  };
  let hall;
  if (kind === 1) {
    // estación histórica: arcadas de ladrillo a lo largo del fondo, con reloj en el centro
    hall = base({ key: 1, F0: 0.25, F1: 1.0, L0: 0.25, L1: 2.8, h: tier2 ? 11 : 9, wall: ramp('#a3533f'), tex: 'brick', win: 'none', cornice: ramp('#e7e0d0'), roofColor: ramp('#57534e'), solar: tier3 ? [0.35, 0.9, 0.4, 2.65] : null });
    hall.feats.push({
      face: 'front', p0: 0.3, p1: 2.75, z0: 0, z1: 7, draw: (p, z, dk) => {
        const k = ((p - 0.3) * 16) % 7;
        const cx = 3.5;
        const inArch = Math.abs(k - cx) < 2.4 && (z < 4.5 || Math.hypot(k - cx, (z - 4.5) * 1.2) < 2.4);
        if (!inArch) return null;
        if (Math.abs(k - cx) > 2 || (z >= 4.5 && Math.hypot(k - cx, (z - 4.5) * 1.2) > 2)) return dk ? ramp('#e7e0d0').mid : ramp('#e7e0d0').light;
        return on ? hex('#f5c96a') : hex('#3b2a1e');
      },
    });
    hall.feats.push({
      face: 'front', p0: 1.3, p1: 1.75, z0: hall.h - 0.5, z1: hall.h + 4, draw: (p, z, dk, ft) => {
        const dx = (p - 1.525) * 16;
        const dz = (z - (hall.h + 1.8)) * 1.15;
        const r = Math.hypot(dx, dz);
        if (r > 2.1) return null;
        if (r > 1.6) return hex('#57534e');
        if ((Math.abs(dx) < 0.25 && dz > 0 && dz < 1.2) || (Math.abs(dz) < 0.25 && dx > 0 && dx < 0.9)) return hex('#1f2937');
        return on ? hex('#fef3c7') : WHITE.light;
      },
    });
  } else {
    const big = tier2;
    hall = base({
      key: 1, F0: 0.25, F1: big ? 1.15 : 0.95, L0: big ? 1.45 : 1.95, L1: 2.85, h: big ? 10 : 8,
      wall: ramp(kind === 2 ? '#c8a165' : '#e0d8c8'), tex: 'panel', cornice: ramp('#eee8da'), roofColor: ramp('#a9abb0'), win: kind === 2 ? 'band' : 'curtain',
      frame: ramp(kind === 2 ? '#7c5a3a' : '#5b6b7a'), green: kind === 2, solar: tier3 && kind !== 2 ? [0.35, 0.85, 1.6, 2.7] : null,
    });
    hall.feats.push({ face: 'front', p0: big ? 2.3 : 2.35, p1: big ? 2.65 : 2.7, z0: 0, z1: 5, draw: ck.gdoor(ramp('#64748b')) });
    if (tier2) hall.feats.push({ face: 'front', p0: 1.55, p1: 2.15, z0: 6, z1: 9, draw: board });
    if (kind === 0) hall.bands.push([0, 0.9, hex('#8f8c85')]);
  }
  sk.contactBox(hall.F0, hall.F1, hall.L0, hall.L1);
  const stoneT = ramp(kind === 1 ? '#a3533f' : kind === 2 ? '#c8a165' : '#dcd6c8');
  // la sala tapa la esquina del fondo: se ancla ahí para dibujarse antes que lo que tiene delante
  prop(hall.F0 + 0.2, hall.L0 + 0.2, () => {
    if (tier2 && kind !== 1) {
      // torre del reloj detrás de la sala
      const Tw = { key: 5, F0: 0.28, F1: 0.62, L0: 1.02, L1: 1.36, h: 24, floorH: 24, wall: stoneT, tex: kind === 2 ? 'panel' : 'stone', win: 'none', cornice: ramp('#eee9dc'), roofColor: ramp('#7b8696'), frame: STEEL, bands: [[16.6, 17.4, hex('#5b6b7a')], [23, 24, hex('#5b6b7a')]], feats: [] };
      const slit = (p, z, dk) => (((p * 16) % 2) < 0.7 ? sk.tone('#5b6b7a', dk ? 1.2 : 2.2, 0, 0) : on && hash01(Math.floor(z / 4), 3, seed) < 0.6 ? hex('#ffe3a0') : sk.tone('#7fb0cc', (dk ? 1.4 : 2.4) + ((z + p * 20) % 9 < 2 ? 1 : 0), 0, 0));
      const clock = (mid) => (p, z, dk) => {
        const dx = (p - mid) * 16;
        const dz = z - 20;
        const r = Math.hypot(dx, dz);
        if (r > 2.3) return null;
        if (r > 1.9) return hex('#39434f');
        if (r > 1.45 && Math.abs(((Math.atan2(dz, dx) * 6) / Math.PI + 12.5) % 1 - 0.5) < 0.13) return hex('#39434f');
        if ((Math.abs(dx) < 0.18 && dz > -0.2 && dz < 1.4) || (Math.abs(dz) < 0.18 && dx > -0.2 && dx < 1)) return hex('#1f2937');
        return on ? hex('#fff1c0') : dk ? hex('#dfe3e8') : hex('#f6f7f4');
      };
      Tw.feats.push({ face: 'front', p0: 1.04, p1: 1.34, z0: 17.5, z1: 22.6, draw: clock(1.19) }, { face: 'side', p0: 0.3, p1: 0.6, z0: 17.5, z1: 22.6, draw: clock(0.45) });
      Tw.feats.push({ face: 'front', p0: 1.1, p1: 1.28, z0: 2, z1: 15.6, draw: slit }, { face: 'side', p0: 0.36, p1: 0.54, z0: 2, z1: 15.6, draw: slit });
      ck.block(Tw);
    }
    ck.block(hall);
    if (kind === 0 && !tier3) {
      // lucernario en pirámide y climatización
      const [f0, f1, l0, l1, z] = [hall.F0 + 0.2, hall.F1 - 0.2, (hall.L0 + hall.L1) / 2 - 0.25, (hall.L0 + hall.L1) / 2 + 0.25, hall.h];
      box(f0 - 0.03, f1 + 0.03, l0 - 0.03, l1 + 0.03, z, z + 0.8, ramp('#5b6b7a'));
      const apex = kit.sv((f0 + f1) / 2, (l0 + l1) / 2, z + 5);
      const pane = (v) => (u, vv, zz, x, y) => ((zz * 0.8) % 1 < 0.16 || (((fOf(u, vv) + lOf(u, vv)) * 9) % 1) < 0.12 ? sk.tone('#5b6b7a', v, x, y) : on ? hex('#ffe9ad') : sk.tone('#7fb6cf', v + ((x + y * 2) % 30 < 6 ? 1 : 0), x, y));
      const c4 = [kit.sv(f0, l0, z + 0.8), kit.sv(f1, l0, z + 0.8), kit.sv(f1, l1, z + 0.8), kit.sv(f0, l1, z + 0.8)];
      body.surface([c4[0], c4[1], apex], pane(3));
      body.surface([c4[3], c4[0], apex], pane(3));
      body.surface([c4[1], c4[2], apex], pane(front === 'u' ? 1.3 : 2.4));
      body.surface([c4[2], c4[3], apex], pane(front === 'u' ? 2.4 : 1.3));
      ck.hvac(hall.F0 + 0.16, hall.L1 - 0.18, hall.h, 0.1);
      sk.turbine(hall.F1 - 0.12, hall.L1 - 0.14, hall.h, 0.06);
    } else if (kind === 1 && !tier3) { ck.hvac(0.6, 2.45, hall.h, 0.12); sk.turbine(0.6, 0.6, hall.h, 0.08); }
    if (kind !== 1) {
      // marquesina de la entrada y máquinas de billetes
      const lc = tier2 ? 2.48 : 2.53;
      box(hall.F1, hall.F1 + 0.2, lc - 0.3, lc + 0.3, 5.4, 6, ramp('#5b6b7a'), { top: (u, v, z, x, y) => (snowAt(x, y, 1) ? SNOW.light : sk.tone('#8a9aa8', (lOf(u, v) * 12) % 1 < 0.1 ? 1.4 : 3, x, y)) });
    }
    if (kind === 1) {
      const [x, y] = at(0.62, 1.52, hall.h + 4);
      body.rect(x, y - 3, 1, 3, STEEL.light);
    }
  });
  // máquinas de billetes junto a la entrada y barandilla de la explanada
  for (const l of tier2 ? [2.05, 2.18] : [2.12]) {
    if (kind === 1) break;
    prop(hall.F1 + 0.08, l, () => box(hall.F1 + 0.02, hall.F1 + 0.1, l - 0.045, l + 0.045, 0, 4.4, ramp('#5d7388'), {
      [front === 'u' ? 'right' : 'left']: (u, v, z, x, y) => (z > 2.6 && z < 3.8 ? (lit ? hex('#8fe3ff') : hex('#33465f')) : z > 1.6 && z < 2 ? hex('#1f2937') : sk.tone('#5d7388', 1.6, x, y)),
    }));
  }
  for (const l of [2.02, 2.54]) for (const f of [1.41, 2.73]) { sk.contact(f, l, 0.03, 0.3); prop(f, l, () => sk.bollard(f, l)); }
  // marquesina de cristal ondulado sobre el andén
  if (kind === 0) {
    prop(1.24, 1.0, () => {
      const [l0, l1] = [0.12, 1.92];
      const zAt = (t) => 9 + 3.4 * (1 - t) ** 2.2 + 1.1 * Math.max(0, t - 0.72) * 3; // sube hacia el fondo y remata en labio
      for (const l of [0.3, 1.02, 1.74]) {
        box(1.2, 1.28, l - 0.04, l + 0.04, 0, 8.6, ramp('#b9b7b0'));
        sk.wire(sk.P(1.24, l, 8.4), sk.P(1.02, l, 10.6), hex('#5b6b7a'), 3);
        sk.wire(sk.P(1.24, l, 8.4), sk.P(1.5, l, 9), hex('#5b6b7a'), 3);
      }
      for (const l of [0.62, 1.38]) pk.bench(1.26, l);
      // pantallas de horarios colgadas
      for (const l of tier2 ? [0.5, 1.5] : [1.0]) {
        box(1.36, 1.39, l - 0.13, l + 0.13, 6, 8, ramp('#1f2937'), { [front === 'u' ? 'right' : 'left']: (u, v, z) => (Math.floor(z * 3) % 2 && hash01(Math.floor(lOf(u, v) * 40), Math.floor(z * 3), seed + 99) < 0.6 ? (lit ? hex('#ffb834') : hex('#475569')) : hex('#141b26')) });
      }
      if (on) for (const l of [0.65, 1.38]) sk.wire(sk.P(1.3, l - 0.2, 8.6), sk.P(1.3, l + 0.2, 8.6), hex('#fff3c4'), 3);
      const n = rich ? 14 : 7;
      for (let i = 0; i < n; i++) {
        const [t0, t1] = [i / n, (i + 1) / n];
        const [fa, fb] = [0.94 + t0 * 0.66, 0.94 + t1 * 0.66];
        const v = 2.2 + (i / n < 0.7 ? 0.9 - i / n : 1.2);
        body.surface([kit.sv(fa, l0, zAt(t0)), kit.sv(fa, l1, zAt(t0)), kit.sv(fb, l1, zAt(t1)), kit.sv(fb, l0, zAt(t1))], (u, vv, z, x, y) => {
          const l = lOf(u, vv);
          if (snowAt(x, y, 0.75, 7)) return SNOW.light;
          const edge = i === 0 || i === n - 1 || l - l0 < 0.03 || l1 - l < 0.03;
          if (edge || (((l - l0) * 5) % 1) < 0.1) return sk.tone('#5b6b7a', edge ? 2.8 : 1.8, x, y);
          if (tier3 && i > 2 && i < n * 0.65) return ((x + y * 2) % 14) < 2 ? hex('#3b5bb0') : hex('#22408a'); // células solares
          const under = body.isOpaquePhys(x, y) ? body.getPhys(x, y) : ground.getPhys(x, y);
          const glint = ((x + y * 2) % (S * 26)) < S * 2;
          return mix(under, sk.tone('#8fc6dc', v, x, y), glint ? 0.85 : 0.52);
        });
      }
      if (body.casters) { const [a, b] = [kit.uv(0.96, l0), kit.uv(1.58, l1)]; body.casters.push([Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1]), 9, 9.8]); }
    });
  } else if (kind === 2) {
    prop(1.3, 1.0, () => {
      const posts = tier3 ? [0.3, 0.95, 1.6] : [0.35, 1.05, 1.75];
      for (const l of posts) box(1.27, 1.33, l - 0.03, l + 0.03, 0, 8.5, WOOD);
      box(1.0, 1.6, 0.15, 1.9, 8.5, 9.3, WOOD, {
        top: (u, v, z, x, y) => {
          if (snowAt(x, y, 1.1)) return SNOW.light;
          return kit.lawnShade(u, v, z, x, y);
        },
      });
      for (const l of [0.6, 1.4]) pk.bench(1.3, l);
    });
  }
  if (tier2 && kind === 1) {
    prop(1.3, 0.5, () => {
      const [x, y] = at(1.3, 0.5);
      body.rect(x, y - 10, 1, 10, STEEL.dark);
      // panel de salidas de la estación histórica, en un poste
      for (let i = 0; i < 4; i++) body.rect(x - 3, y - 13 + i, 7, 1, i % 2 ? hex('#0f172a') : (lit ? hex('#facc15') : hex('#334155')));
    });
  }

  // -------------------------------------------------------------------------
  // AUTOBUSES Y PATIO
  // -------------------------------------------------------------------------

  const busCol = kind === 1 ? ['#b91c1c', '#16a34a'] : kind === 2 ? ['#16a34a', '#0d9488'] : ['#2563eb', '#16a34a'];
  const electric = tier3 || kind === 2;
  const runs = !o.night || lit;
  if (kind === 1) {
    if (runs) ck.bus(1.75, 0.8, true, busCol[0], { city: true, electric: tier3 });
    if (tier2) ck.bus(1.75, 1.95, true, busCol[1], { city: true, electric: tier3 });
  } else {
    // los dos autobuses en la dársena de delante del andén, a la vista
    if (runs) ck.bus(1.75, 0.6, true, busCol[0], { city: true, electric });
    ck.bus(1.75, 1.56, true, busCol[1], { city: true, electric });
    if (tier2 && runs) ck.bus(0.66, 0.68, true, '#e2b13c', { city: true, electric }); // tercera línea, detrás del andén
  }
  if (tier3 && kind !== 1) {
    // cargadores de pantógrafo
    for (const [f, l] of [[2.02, 0.95], [2.02, 1.95]]) {
      prop(f, l, () => {
        const [x, y] = at(f, l);
        body.rect(x, y - 13, 1, 13, STEEL.mid);
        const [x2, y2] = at(f - 0.2, l, 12);
        body.line(x, y - 12, x2, y2, STEEL.dark);
        body.rect(x2 - 1, y2, 3, 1, STEEL.dark);
      });
    }
  }
  if (taxi && runs) kit.car(2.38, 2.42, '#facc15', true); // taxi
  if (lotDesign === 3) for (let i = 0; i < 4; i++) if (hash01(o.seed || 0, i, 77) < 0.6) kit.car(2.36, 0.31 + i * 0.38, CAR_COLORS[Math.floor(hash01(o.seed || 0, i, 78) * CAR_COLORS.length)]);
  ck.people(1.18, 1.42, 0.25, 1.8, tier2 ? 6 : 4, 1);
  if (lotDesign === 1) {
    // bicicletas compartidas
    prop(2.72, 0.5, () => box(2.7, 2.74, 0.15, 1.35, 0, 1.4, ramp('#2f8fb0')));
    kit.bikeRack(2.8, 0.42);
    kit.bikeRack(2.8, 1.0);
    prop(2.8, 1.45, () => box(2.76, 2.84, 1.42, 1.48, 0, 6, ramp('#2f8fb0'), { [front === 'u' ? 'right' : 'left']: (u, v, z) => (z > 3.4 && z < 5.2 ? (lit ? hex('#c8f4ff') : hex('#475569')) : ramp('#2f8fb0').mid) }));
  }
  if (lotDesign === 2) pk.kiosk(2.42, 0.45, '#2563eb');
  if (lotDesign === 0) {
    // jardineras largas de piedra con árboles, matas y flores, y bancos hacia la acera
    for (const [l0, l1] of [[0.12, 0.98], [1.08, 1.94]]) {
      prop(2.74, l0 + 0.1, () => box(2.7, 2.86, l0, l1, 0, 1.8, ramp('#cfc8b8'), {
        top: (u, v, z, x, y) => {
          const e = Math.min(fOf(u, v) - 2.7, 2.86 - fOf(u, v), lOf(u, v) - l0, l1 - lOf(u, v));
          return snowAt(x, y, 1) ? SNOW.light : e < 0.025 ? sk.tone('#cfc8b8', 3.2, x, y) : pk.gk.bloom(['#e8578a', '#f8fafc', '#8a5ac2', '#e2b13c'][Math.floor(lOf(u, v) * 5) % 4], x, y);
        },
      }));
      kit.tree(2.79, l0 + 0.24, 4, false);
      kit.tree(2.79, l1 - 0.26, 3, false);
      pk.bench(2.92, (l0 + l1) / 2);
    }
  } else if (lotDesign !== 1) for (const l of [0.9, 1.6]) pk.planter(2.8, l, 0.08, 0.22, 2);
  if (kind !== 1) pk.gk.topiary(1.25, 2.86, 8);
  kit.lamp(2.62, 0.08, 15);
  kit.lamp(2.62, 1.95, 15);
  if (on) { lightPool(1.3, 1.0, 20, 0.35); lightPool(0.6, 2.4, 12, 0.3); }

  ck.people(1.15, 1.35, 2.1, 2.7, 2, 4);
  if (!o.closed) ck.people(1.6, 2.5, 2.2, 2.38, 2, 5); // cruzando

  kit.drawProps(() => true);
  return ck.finish(W, H, ox, oy, [], hall.h + 4);
}
