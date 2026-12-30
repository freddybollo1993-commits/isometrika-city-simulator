/**
 * COMPLEJO AGROINDUSTRIAL Y PROCESADORA EN PIXEL ART (5×5)
 *
 * Suelo (patio de grava con rodadas o losas con sumideros, báscula, acera) y volumen según la variante:
 *   - Molino de grano: silos de chapa ondulada con escalera, torre elevadora en celosía, pasarela sobre
 *     los silos y cinta entubada hasta la nave, que carga por un muelle con marquesina.
 *   - Lácteos y frío: cámaras frigoríficas blancas con franja azul y muelles, equipos de frío en la
 *     cubierta y tanques de leche de acero unidos por tuberías.
 *   - Empacadora de fruta: granero rojo de tablas con cubierta de madera, cobertizo con cajas de fruta
 *     e invernaderos de cristal con plantas.
 * Comunes: camiones, tractor con remolque, cajas, pacas, palés, valla, farolas, digestor de biogás y
 * placas solares en el nivel 3.
 *
 * Variación: 3 variantes × 4 lotes (grava, báscula y camiones, pacas de heno, huerto) × 3 niveles.
 */

import { PixelCanvas, hex, mix, shade, ramp, hash01 } from './pixel-canvas.js';
import { stampCar } from './car-model.js';
import { createSolidKit } from './solid-kit.js';
import { createDiorama } from './diorama-kit.js';
import { createLotKit, WHITE, WOOD, PAVE, ASPHALT, SNOW, STEEL } from './lot-kit.js';

export const AGRO_LOT_DESIGNS = ['Patio de grava', 'Báscula y camiones', 'Pacas de heno', 'Huerto'];
const PRODUCE = ['#ef4444', '#f97316', '#facc15', '#84cc16'].map(hex);

export function renderAgro(o) {
  const w = 5;
  const level = Math.min(o.level || 1, 3);
  const tier2 = level >= 2;
  const tier3 = level >= 3;
  const night = !!o.night;
  const seed = o.seed || 0;
  const wear = o.wear || 0;
  const kind = (o.kind || 0) % 3;
  const lotDesign = (o.lot || 0) % 4;
  const look = o.season || { snow: 0, cover: 1, tint: 0, lawn: [127, 192, 130] };
  const front = (o.rotation || 0) % 2 === 0 ? 'u' : 'v';
  const lit = !o.suspended && !o.closed;
  const fenceF = 4.55;
  const sidewalkF = 4.72;
  const siloH = 31;

  const W = 32 * w + 8;
  const H = 16 * w + 48 + 26;
  const ox = W / 2;
  const oy = H - 16 * w - 3;
  const S = o.S || 1;
  const hd = S >= 2;
  const ground = new PixelCanvas(W, H, ox, oy, S);
  const body = new PixelCanvas(W, H, ox, oy, S);
  const emitters = [];
  const kit = createLotKit({ ground, body, front, seed, look, night, suspended: o.suspended });
  const { sv, at, snowAt, pave, paint, fl, box, frontBox, lightPool, prop } = kit;
  const sk = createSolidKit(kit, o, { body, ground, front, S, seed, look });
  const { tone } = sk;
  const rich = S >= 4;
  const fOf = (u, v) => (front === 'u' ? u : v);
  const lOf = (u, v) => (front === 'u' ? v : u);
  const glassDay = [hex('#a9d4f2'), hex('#7fb4dd')];
  const glassLit = [hex('#fde68a'), hex('#f5c96a')];

  // -------------------------------------------------------------------------
  // SUELO
  // -------------------------------------------------------------------------

  const dirt = kind === 1 ? '#a9aeb8' : kind === 2 ? '#bfa77f' : '#bfae8c';
  ground.floor(0, w, 0, w, 0, kind === 1 ? sk.slabs(dirt, 1.7, 0.9) : sk.gravel(dirt, 0.9));
  if (kind === 1) {
    for (let l = 2.85; l < 4.6; l += 0.36) fl(3.55, 4.3, l - 0.014, l + 0.014, paint(hex('#f2c230')));
    for (const [f, l] of [[2.9, 2.6], [3.3, 1.4], [4.3, 3.6]]) sk.drain(f, l);
  } else {
    sk.stain(3.1, 3.4, 0.5, '#6b4a2c', 0.3);
    sk.stain(1.3, 1.0, 0.4, '#6b4a2c', 0.22);
    sk.stain(3.9, 1.5, 0.45, '#6b4a2c', 0.25);
    sk.stain(0.5, 2.2, 0.35, '#5f7a35', 0.28);
    sk.stain(4.2, 4.3, 0.4, '#5f7a35', 0.3);
    // rodadas: de la entrada al muelle, alrededor de los silos y vuelta
    sk.tracks([
      [[4.6, 2.55], [3.6, 2.7], [2.9, 2.9], [2.5, 3.5], [2.6, 4.4], [3.3, 4.55], [3.9, 4.0], [4.6, 2.75]],
      [[4.6, 2.5], [3.8, 2.5], [2.7, 2.6], [1.6, 2.55], [0.4, 2.5]],
      [[3.4, 2.7], [3.75, 1.9], [3.8, 0.9]],
    ]);
  }
  fl(sidewalkF, w, 0, w, pave(PAVE, (u, v) => (lOf(u, v) * 3) % 1 < 0.07, 0.9));
  fl(w - 0.05, w, 0, w, () => hex('#e9edf2'));
  kit.apron();
  fl(fenceF, sidewalkF, 2.1, 3.1, pave(ASPHALT, (u, v) => (lOf(u, v) * 3) % 1 < 0.02, 0.6));
  // Báscula de camiones junto a la entrada: plataforma de acero con bordes de peligro
  fl(3.5, 4.5, 2.27, 2.93, (u, v, z, x, y) => {
    if (snowAt(x, y, 0.7)) return SNOW.light;
    const [f, l] = [fOf(u, v), lOf(u, v)];
    if (Math.min(l - 2.27, 2.93 - l) < 0.05) return sk.hazard(f * 1.6);
    if (((f - 3.5) * 3) % 1 < 0.04) return STEEL.dark;
    if (f < 3.58 || f > 4.42) return tone('#8b95a4', 1, x, y);
    return tone('#8b95a4', rich && ((x + y) % 6 === 0 || (x - y + 6000) % 6 === 0) ? 2.7 : 2, x, y);
  });
  // Huerto (lote 3): hileras de cultivo
  if (lotDesign === 3) {
    for (let i = 0; i < 4; i++) {
      fl(3.65 + i * 0.2, 3.77 + i * 0.2, 0.2, 1.7, (u, v, z, x, y) => (snowAt(x, y, 0.9) ? SNOW.light : look.cover > 0.4 && hash01(x, y, seed + 17) < 0.45 ? ramp('#4ba35d').mid : ramp('#7a5638').mid));
    }
  }

  // -------------------------------------------------------------------------
  // PIEZAS
  // -------------------------------------------------------------------------

  /** Silo de chapa ondulada sobre anillo de hormigón, con escalera y bocas de inspección. */
  const silo = (f, l, r, h) => {
    sk.contact(f, l, r + 0.03);
    prop(f, l, () => {
      sk.vat(f, l, 0, r + 0.035, 1.6, '#b9b3a6', { cap: 'none', ribs: 'none', cast: false });
      sk.vat(f, l, 1.6, r, h, '#b4bfcc', { cap: 'cone', ribs: 'corrugated', roof: '#c3ccd6' });
      sk.ladder(f + r * 0.98, l - r * 0.2, 1.6, h + 3);
      if (rich) {
        for (const [df, z] of [[0.55, h * 0.12], [0.5, h * 0.62]]) {
          const [x, y] = sk.P(f + r * df, l + r * 0.86, z);
          for (let j = -5; j <= 5; j++) for (let i = -4; i <= 4; i++) {
            const d = Math.hypot(i / 4, j / 5);
            if (d <= 1) body.setPhys(Math.round(x * S) + i, Math.round(y * S) + j, tone('#8995a6', d > 0.72 ? 1 : 2.6 - i * 0.15, i, j));
          }
        }
      }
    });
  };
  /** Digestor de biogás: vaso de hormigón y membrana verde hinchada. */
  const digester = (f, l, r) => {
    sk.contact(f, l, r);
    prop(f, l, () => {
      sk.vat(f, l, 0, r, 5, '#c8c4ba', { cap: 'none', ribs: 'concrete' });
      sk.vat(f, l, 5, r * 1.02, 0.8, '#2c6b45', { cap: 'dome', ribs: 'none', capH: r * 15 });
      sk.pipe([[f + r * 0.6, l - r * 0.75, 2], [f + r * 1.3, l - r * 0.75, 2], [f + r * 1.3, l - r * 0.75, 0.3]], 0.6, '#d9b13b');
    });
  };
  /** Depósito horizontal de leche en acero pulido sobre cunas, con boca y válvula. */
  const tank = (f, l) => {
    sk.contactBox(f - 0.12, f + 0.12, l - 0.36, l + 0.36);
    prop(f, l, () => {
      for (const dl of [-0.24, 0.24]) box(f - 0.13, f + 0.13, l + dl - 0.03, l + dl + 0.03, 0, 3, ramp('#6b7686'));
      sk.pipe([[f, l - 0.32, 5], [f, l + 0.32, 5]], 3.1, '#c9d3de');
      for (const dl of [-0.2, 0.2]) sk.pipe([[f, l + dl, 5], [f, l + dl + 0.012, 5]], 3.25, '#8b97a6');
      const [x, y] = at(f, l, 8.2);
      body.rect(x - 1, y - 1, 2, 1, STEEL.light);
      if (body.casters) { const [u, v] = kit.uv(f, l); const [a, b] = front === 'u' ? [0.12, 0.36] : [0.36, 0.12]; body.casters.push([u - a, u + a, v - b, v + b, 1, 8]); }
    });
  };
  /** Tanque vertical de leche con cúpula, escalera y salida de tubería. */
  const milkSilo = (f, l, h, r = 0.21) => {
    sk.contact(f, l, r);
    prop(f, l, () => {
      for (const [df, dl] of [[-1, 1], [1, 1], [1, -1]]) sk.wire(sk.P(f + df * r * 0.6, l + dl * r * 0.6, 0), sk.P(f + df * r * 0.6, l + dl * r * 0.6, 2), hex('#5b6574'), 3);
      sk.vat(f, l, 1.8, r, h, '#d3dce6', { cap: 'dome', ribs: 'rings', band: [0.62, 0.74, '#2f6fd0'] });
      sk.ladder(f + r * 0.95, l - r * 0.3, 0, h + 3, false);
    });
  };
  const crate = (f, l, h = 2.5) => prop(f, l, () => box(f - 0.08, f + 0.08, l - 0.08, l + 0.08, 0, h, WOOD, {
    left: (u, v, z, x, y) => tone('#a8713a', ((z * 1.3) % 1) < 0.28 ? 0.8 : 2.3, x, y),
    right: (u, v, z, x, y) => tone('#a8713a', ((z * 1.3) % 1) < 0.28 ? 0.3 : 1.3, x, y),
    top: (u, v, z, x, y) => {
      if (snowAt(x, y, 0.9)) return SNOW.light;
      if (!rich) return PRODUCE[Math.floor(hash01(x, y, seed + 18) * PRODUCE.length)];
      const [a, b] = [(fOf(u, v) - f) / 0.08, (lOf(u, v) - l) / 0.08];
      if (Math.max(Math.abs(a), Math.abs(b)) > 0.84) return tone('#a8713a', 3.3, x, y);
      // frutas redondas, una clase por caja
      const kindOf = hex(['#d9382c', '#f0862a', '#f2c230', '#7cb342'][Math.floor(hash01(Math.round(f * 100), Math.round(l * 100), seed + 18) * 4)]);
      const [p, q] = [(a + 1) * 1.7, (b + 1) * 1.7];
      const d = Math.hypot(p - Math.floor(p) - 0.45, q - Math.floor(q) - 0.45);
      return tone(kindOf, d < 0.2 ? 3.6 : d < 0.42 ? 2.2 : 0.7, x, y);
    },
  }));
  const hay = (f, l) => prop(f, l, () => box(f - 0.1, f + 0.1, l - 0.14, l + 0.14, 0, 3, ramp('#e4c76b'), {
    top: (u, v, z, x, y) => (snowAt(x, y, 1) ? SNOW.light : (x + y) % 3 === 0 ? ramp('#e4c76b').dark : ramp('#e4c76b').light),
  }));
  const truck = (f, l, cab, load) => prop(f, l, () => {
    if (body.S >= 2) {
      stampCar(body, ...kit.uv(f, l), { type: load === 'grain' ? 'grain' : 'truck', dir: front === 'u' ? 0 : 1, color: cab, night: o.night, lights: false, snow: look.snow > 0.4, scale: 0.88 });
      return;
    }
    const c = ramp(cab);
    box(f - 0.4, f + 0.12, l - 0.16, l + 0.16, 0.8, 5, ramp(load === 'grain' ? '#9ca3af' : '#f1f5f9'), {
      top: (u, v, z, x, y) => (snowAt(x, y, 1.1) ? SNOW.light : load === 'grain' ? ramp('#e4c76b').mid : WHITE.light),
    });
    box(f + 0.12, f + 0.34, l - 0.15, l + 0.15, 0.8, 6, c, { top: () => c.light, [front === 'u' ? 'right' : 'left']: (u, v, z) => (z > 3.6 ? hex('#9fc9e8') : c.mid) });
    box(f - 0.36, f + 0.3, l - 0.14, l + 0.14, 0, 0.9, ramp('#1f2937'));
  });
  const tractor = (f, l, load = 'crates', color = '#16a34a') => prop(f, l, () => {
    if (body.S >= 2) {
      stampCar(body, ...kit.uv(f, l), { type: 'tractortrailer', load, dir: front === 'u' ? 0 : 1, color, night: o.night, lights: false, snow: look.snow > 0.4, scale: 0.9 });
      return;
    }
    box(f - 0.12, f + 0.12, l - 0.1, l + 0.1, 1, 4, ramp('#16a34a'), { top: () => ramp('#16a34a').light });
    box(f - 0.1, f + 0.02, l - 0.08, l + 0.08, 4, 7, ramp('#16a34a'), { top: () => WHITE.light });
    const [x, y] = at(f - 0.08, l + 0.1);
    body.disk(x, y - 2, 2, ramp('#1f2937'));
    box(f - 0.55, f - 0.18, l - 0.14, l + 0.14, 0.8, 3, WOOD, { top: (u, v, z, x2, y2) => (snowAt(x2, y2, 1) ? SNOW.light : PRODUCE[Math.floor(hash01(x2, y2, seed + 19) * 4)]) });
  });
  const fenceLine = (fa, la, fb, lb) => prop((fa + fb) / 2, (la + lb) / 2, () => {
    const n = Math.max(1, Math.round(Math.hypot(fb - fa, lb - la) / 0.3));
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const [x, y] = at(fa + ((fb - fa) * i) / n, la + ((lb - la) * i) / n);
      body.rect(x, y - 4, 1, 4, WOOD.dark);
      if (prev) { body.line(prev[0], prev[1] - 3, x, y - 3, WOOD.mid); body.line(prev[0], prev[1] - 1, x, y - 1, WOOD.mid); }
      prev = [x, y];
    }
  });

  // Valla, farolas y árboles
  fenceLine(fenceF, 0.1, fenceF, 2.1);
  fenceLine(fenceF, 3.1, fenceF, 4.9);
  fenceLine(0.1, 4.9, fenceF, 4.9);
  fenceLine(0.1, 0.1, fenceF, 0.1);
  kit.lamp(fenceF - 0.1, 2.0, 18);
  kit.lamp(fenceF - 0.1, 3.2, 18);
  kit.tree(fenceF - 0.2, 4.65, 5, false);
  kit.tree(0.35, 0.3, 5, false);
  // Garita de la báscula y semáforo de paso
  sk.contactBox(3.72, 4.0, 3.06, 3.32);
  prop(3.86, 3.19, () => {
    const cab = ramp('#d8cfb8');
    const pane = (dk) => (u, v, z, x, y) => {
      if (z > 2.6 && z < 5.4) return night ? (lit ? glassLit[dk ? 1 : 0] : hex('#2a3856')) : glassDay[dk ? 1 : 0];
      return tone('#d8cfb8', dk ? 1.2 : 2.3, x, y);
    };
    box(3.72, 4.0, 3.06, 3.32, 0, 7, cab, { left: pane(false), right: pane(true), top: () => cab.light });
    box(3.68, 4.04, 3.02, 3.36, 7, 7.8, ramp('#7d8794'), { top: (u, v, z, x, y) => (snowAt(x, y, 1.1) ? SNOW.light : tone('#9aa4b1', 2.6, x, y)) });
  });
  sk.bollard(3.46, 2.22);
  sk.bollard(3.46, 2.98);
  // Camiones, tractor y género en el patio
  const cabs = ['#16a34a', '#ef4444', '#f59e0b', '#2563eb'];
  truck(4.02, 2.6, cabs[(seed + kind) % 4], kind === 0 ? 'grain' : 'box');
  if (tier2 || lotDesign === 1) truck(4.0, 3.75, cabs[(seed + kind + 1) % 4], kind === 0 ? 'grain' : 'box');
  if (kind === 2) tractor(4.15, 1.45, 'crates');
  else if (kind === 0) {
    tractor(3.05, 3.35, 'grain', '#2f9e44');
    if (tier2) tractor(3.2, 4.15, 'grain', '#c92a2a');
  }
  for (const [f, l] of [[3.75, 0.4], [3.75, 0.6], [3.95, 0.42], [3.95, 0.62], [4.15, 0.4]]) crate(f, l, kind === 2 ? 3.5 : 2.5);
  if (kind !== 1) {
    prop(3.72, 0.95, () => sk.pallets(3.72, 0.95, 4));
    prop(4.2, 0.85, () => sk.sacks(4.2, 0.85, 3));
    for (const [f, l] of [[4.32, 0.3], [4.32, 0.44], [4.4, 0.37]]) prop(f, l, () => sk.barrel(f, l, '#3b6ea8'));
  } else {
    for (const [f, l] of [[3.8, 1.0], [3.8, 1.34]]) prop(f, l, () => sk.pallets(f, l, 5));
    for (const [f, l] of [[4.3, 0.3], [4.3, 0.46]]) prop(f, l, () => sk.barrel(f, l, '#c9d3de', 4.6, 0.065));
  }
  if (rich && !o.closed && look.snow < 0.6) prop(4.15, 1.15, () => { const [x, y] = at(4.18, 1.18); createDiorama(ground, body).handTruck(x, y); });
  // la plantilla, repartida por el patio
  if (!night) for (const [f, l] of [[3.45, 2.1], [2.75, 2.55], [3.6, 3.45], [4.3, 1.9]]) kit.customer(f, l, { hat: f > 3.5 ? '#f3f5f8' : '#f6c62c', shirt: ['#f07a1f', '#d3e04a', '#2f6fd0'][Math.round(f * 20) % 3] }, 0.55);

  if (kind === 2) for (const [f, l] of [[3.55, 1.6], [3.55, 1.8], [3.73, 1.7], [3.4, 2.0]]) crate(f, l, 3);
  if (lotDesign === 2) for (const [f, l] of [[3.5, 4.2], [3.5, 4.5], [3.75, 4.35]]) hay(f, l);

  // -------------------------------------------------------------------------
  // VOLUMEN
  // -------------------------------------------------------------------------

  // los edificios van juntos, detrás de lo que esté a más profundidad que este punto
  const KB = 3.9;

  /** Nave con cubierta a dos aguas (cumbrera a lo largo de f o de l). */
  const gableHall = (F0, F1, L0, L1, wallH, peak, alongF, walls, roofRp, opts = {}) => {
    const wl = ramp(walls[1]);
    const wr = ramp(walls[2]);
    const trim = ramp(opts.trim || walls[0]);
    const wallFn = (rp, dark) => (u, v, z, x, y) => {
      const a = dark ? (fOf(u, v) - F0) * 16 : (front === 'u' ? L1 - v : u - L0) * 16;
      const len = dark ? (F1 - F0) * 16 : (L1 - L0) * 16;
      // puertas grandes y ventanas
      if (!dark && Math.abs(a - len * 0.55) < 3.5 && z < 9) return o.closed ? WOOD.dark : (z > 8.4 || Math.abs(a - len * 0.55) > 3 ? trim.mid : (Math.floor(z * (hd ? 2 : 1)) % 2 ? STEEL.mid : STEEL.dark));
      if (z > 5 && z < 8 && a % 6 > 2 && a % 6 < 4.5 && !(Math.abs(a - len * 0.55) < 4.5 && !dark)) return night ? (lit ? glassLit[0] : hex('#2a3856')) : glassDay[1];
      let col = opts.boards ? (a % 2.5 < (hd ? 0.35 : 0.6) ? rp.dark : rp.mid) : (a % 2 < (hd ? 0.5 : 0.8) ? rp.light : rp.mid);
      if (z < 1.3 || z > wallH - 1.2) col = trim.mid;
      if (a < 0.8 || a > len - 0.8) col = trim.light; // esquineras
      if (wear >= 50 && hash01(Math.floor(a / 2), Math.floor(z / 2), seed + 61) < (wear >= 75 ? 0.08 : 0.04)) col = shade(rp.mid, 0.7);
      return dark ? shade(col, 0.95) : col;
    };
    frontBox(F0, F1, L0, L1, 0, wallH, wl, { front: wallFn(front === 'u' ? wr : wl, false), side: wallFn(front === 'u' ? wl : wr, true), top: () => roofRp.mid });
    const e = 0.08;
    const roofFn = (k, solarFace = false) => (u, v, z, x, y) => {
      if (snowAt(x, y, 1.15, 7)) return SNOW.light;
      const along = alongF ? fOf(u, v) : lOf(u, v);
      if (tier3 && opts.solar && solarFace) {
        const g = alongF ? lOf(u, v) : fOf(u, v);
        if ((along * 4) % 1 > 0.15 && (g * 5) % 1 > 0.1) return ((x + y) % 3 === 0) ? ramp('#3b5bdb').light : ramp('#1e3a8a').mid;
      }
      if (rich) {
        const rib = ((along * 16) % 1.6 + 1.6) % 1.6;
        const down = alongF ? Math.abs(lOf(u, v) - (L0 + L1) / 2) : Math.abs(fOf(u, v) - (F0 + F1) / 2);
        const level = k === 'light' ? 2.7 : k === 'mid' ? 2 : 1.2;
        let vv = level + (rib < 0.3 ? -0.9 : rib < 0.6 ? 0.7 : 0);
        if ((down * 16) % 6.5 < 0.35) vv -= 1; // solapes de las planchas
        const a16 = Math.floor((along * 16) / 1.6);
        if (opts.skylights && solarFace && a16 % 7 === 3 && down > 0.18 && down < 0.62) return tone('#b9d3d6', vv + 0.5, x, y);
        const col = tone(roofRp.mid, vv, x, y);
        const rust = hash01(a16, Math.floor(down * 2.4), seed + 72);
        const run = ((down * 2.4) % 1);
        return rust < 0.16 + wear / 300 && run > hash01(a16, 5, seed + 73) * 0.6 ? mix(col, hex('#8a4a24'), 0.16 + rust) : col;
      }
      return (along * 16) % 2 < (hd ? 0.45 : 0.75) ? roofRp.dark : roofRp[k];
    };
    if (alongF) {
      const c = (L0 + L1) / 2;
      body.surface([sv(F0 - e, L0 - e, wallH), sv(F1 + e, L0 - e, wallH), sv(F1 + e, c, wallH + peak), sv(F0 - e, c, wallH + peak)], roofFn('mid'));
      body.surface([sv(F0 - e, L1 + e, wallH), sv(F1 + e, L1 + e, wallH), sv(F1 + e, c, wallH + peak), sv(F0 - e, c, wallH + peak)], roofFn(front === 'u' ? 'light' : 'dark', true));
      body.surface([sv(F1, L0, wallH), sv(F1, L1, wallH), sv(F1, c, wallH + peak)], (u, v, z, x, y) => {
        const a = (front === 'u' ? L1 - v : u - L0) * 16;
        if (Math.abs(a - (L1 - L0) * 8) < 2 && z > wallH + 2 && z < wallH + 5) return night && lit ? glassLit[0] : glassDay[0];
        return (a % 2 < 0.8 ? trim.light : (front === 'u' ? wr : wl).mid);
      });
    } else {
      const c = (F0 + F1) / 2;
      body.surface([sv(F0 - e, L0 - e, wallH), sv(F0 - e, L1 + e, wallH), sv(c, L1 + e, wallH + peak), sv(c, L0 - e, wallH + peak)], roofFn('mid'));
      body.surface([sv(F1 + e, L0 - e, wallH), sv(F1 + e, L1 + e, wallH), sv(c, L1 + e, wallH + peak), sv(c, L0 - e, wallH + peak)], roofFn(front === 'u' ? 'mid' : 'light', true));
      body.surface([sv(F0, L1, wallH), sv(F1, L1, wallH), sv(c, L1, wallH + peak)], (u, v, z) => ((fOf(u, v) * 16) % 2.5 < 0.6 ? trim.mid : (front === 'u' ? wl : wr).mid));
    }
  };
  /** Extractores y conductos sobre una cubierta a dos aguas de cumbrera a lo largo de f. */
  const roofGear = (L0, L1, wallH, peak, list) => {
    const cl = (L0 + L1) / 2;
    for (const [f, l] of list) sk.turbine(f, l, wallH + peak * (1 - Math.abs(l - cl) / (cl - L0)) - 0.6, 0.1);
  };
  /** Muelle de carga lateral (cara l = L1) con marquesina, borde de peligro y escalerilla. */
  const dock = (F0, F1, L1, depth) => {
    const conc = '#b3aea3';
    sk.contactBox(F0, F1, L1, L1 + depth);
    box(F0, F1, L1, L1 + depth, 0, 2.6, ramp(conc), {
      left: (u, v, z, x, y) => (z > 1.9 ? sk.hazard(fOf(u, v)) : tone(conc, 1.9, x, y)),
      right: (u, v, z, x, y) => (z > 1.9 ? sk.hazard(lOf(u, v)) : tone(conc, 1, x, y)),
      top: (u, v, z, x, y) => (snowAt(x, y, 0.7) ? SNOW.light : tone(conc, 3, x, y)),
    });
    if (rich) {
      for (const [f, l] of [[F0 + 0.18, L1 + depth * 0.45], [F1 - 0.14, L1 + depth * 0.5]]) box(f - 0.07, f + 0.07, l - 0.07, l + 0.07, 2.6, 5, ramp('#c08a48'), { top: () => hex('#d9a866') });
      kit.guest((F0 + F1) / 2, L1 + depth * 0.6, 2.6, { hat: '#f6c62c', shirt: '#f07a1f', carry: 'box' }, 0.8);
    }
    for (let i = 0; i < 3; i++) box(F1 + i * 0.05, F1 + (i + 1) * 0.05, L1 + 0.03, L1 + depth - 0.03, 0, 2.2 - i * 0.7, WOOD, { top: () => WOOD.light });
    // marquesina inclinada con tirantes
    const [z0, z1] = [10.5, 8.6];
    const lip = L1 + depth + 0.08;
    body.surface([sv(F0 - 0.04, L1, z0), sv(F1 + 0.04, L1, z0), sv(F1 + 0.04, lip, z1), sv(F0 - 0.04, lip, z1)], (u, v, z, x, y) => (snowAt(x, y, 1.1, 7) ? SNOW.light : tone('#c2b594', ((fOf(u, v) * 16) % 1.6) < 0.35 ? 1.2 : 2.7, x, y)));
    body.surface([sv(F0 - 0.04, lip, z1), sv(F1 + 0.04, lip, z1), sv(F1 + 0.04, lip, z1 - 0.8), sv(F0 - 0.04, lip, z1 - 0.8)], (u, v, z, x, y) => tone('#2f855a', 2, x, y));
    for (const f of [F0 + 0.1, (F0 + F1) / 2, F1 - 0.1]) sk.wire(sk.P(f, lip - 0.02, z1), sk.P(f, L1, z0 + 2.2), hex('#6b7686'), 1);
  };
  /** Bloque frigorífico de paneles blancos con franja azul y equipos de frío en la cubierta. */
  const coldBox = (F0, F1, L0, L1, h) => {
    const wl = ramp('#e2e8f0');
    const wr = ramp('#c3cbd6');
    const blue = ramp('#2563eb');
    const fn = (rp, dark) => (u, v, z) => {
      const a = dark ? (fOf(u, v) - F0) * 16 : (front === 'u' ? L1 - v : u - L0) * 16;
      const len = dark ? (F1 - F0) * 16 : (L1 - L0) * 16;
      if (!dark) {
        // muelles: portón seccional con abrigo negro y topes amarillos
        const bays = Math.max(1, Math.round(len / 11));
        const m = Math.abs((a % (len / bays)) - len / bays / 2);
        if (m < 3.7 && z < 8.6) {
          if (m > 2.9 || z > 7.8) return hex('#2b303b');
          if (z < 1.8) return m > 2.1 ? hex('#f2b705') : hex('#3a404d');
          if (z > 5.6 && z < 6.6 && m < 1.6) return night ? (lit ? glassLit[1] : hex('#2a3856')) : hex('#56789a');
          return o.closed ? STEEL.dark : z % 1.5 < 0.25 ? STEEL.mid : WHITE.mid;
        }
      }
      if (z > h - 3 && z < h - 1.5) return blue.mid;
      if (z < 1.2) return blue.dark;
      return a % 4 < (hd ? 0.4 : 0.7) ? rp.dark : rp.mid;
    };
    frontBox(F0, F1, L0, L1, 0, h, wl, { front: fn(front === 'u' ? wr : wl, false), side: fn(front === 'u' ? wl : wr, true), top: (u, v, z, x, y) => (snowAt(x, y, 1.15, 7) ? SNOW.light : WHITE.light) });
    // condensadores con ventiladores y tubería de refrigerante
    const units = Math.max(2, Math.round((L1 - L0) / 0.55));
    for (let i = 0; i < units; i++) {
      const cl = L0 + ((i + 0.5) * (L1 - L0)) / units;
      for (const cf of tier3 ? [F0 + 0.32] : [F0 + 0.32, F0 + 0.85]) {
        box(cf - 0.17, cf + 0.17, cl - 0.17, cl + 0.17, h, h + 3, ramp('#c5cdd8'), {
          left: (u, v, z, x, y) => tone('#c5cdd8', z > h + 0.6 && z < h + 2.5 && (z * 2.2) % 1 < 0.4 ? 0.8 : 2.4, x, y),
          right: (u, v, z, x, y) => tone('#c5cdd8', z > h + 0.6 && z < h + 2.5 && (z * 2.2) % 1 < 0.4 ? 0.2 : 1.3, x, y),
          top: sk.fanTop(cf, cl, 0.17),
        });
      }
    }
    sk.pipe([[F0 + 0.6, L0 + 0.15, h + 1], [F0 + 0.6, L1 - 0.15, h + 1]], 0.55, '#d7dee7', { flange: 6 });
    if (tier3) {
      body.surface([sv(F1 - 0.6, L0 + 0.15, h + 0.3), sv(F1 - 0.15, L0 + 0.15, h + 0.3), sv(F1 - 0.15, L1 - 0.15, h + 0.3), sv(F1 - 0.6, L1 - 0.15, h + 0.3)], (u, v, z, x, y) => ((lOf(u, v) * 6) % 1 < 0.1 ? ramp('#1e3a8a').light : ramp('#1e3a8a').mid));
    }
  };
  /** Invernadero de cristal con plantas dentro. */
  const greenhouse = (F0, F1, L0, L1) => {
    const plants = ramp(look.tint > 0.6 ? '#a3a33a' : '#3f9e55');
    // de cerca se ven los bancales tras el vidrio: hileras de plantas, montantes finos y reflejos
    const inside = (a, z, x, y, dark) => {
      const bush = 3.4 + 1.5 * Math.abs(Math.sin(a * 1.05)) + hash01(x >> 2, 3, seed + 24) * 0.8;
      let col = z < 1.1 ? tone('#8a6a44', dark ? 1.2 : 2, x, y) : z < bush
        ? tone(plants.mid, 1.1 + (z / bush) * 1.8 + (hash01(x >> 1, y >> 1, seed + 25) - 0.5) * 1.4 - (dark ? 0.6 : 0), x, y)
        : dark ? hex('#7fb0b4') : hex('#a9d3d3');
      if (z >= 1.1 && z < bush && hash01(x >> 1, y >> 1, seed + 26) < 0.06) col = hex('#e2483b');
      if (((a + z * 0.8) % 11 + 11) % 11 < 1.6) col = mix(col, WHITE.light, 0.4);
      return night && lit ? mix(col, hex('#ffe08a'), 0.45) : col;
    };
    const glassFn = (dark) => (u, v, z, x, y) => {
      if (rich) {
        const a = dark ? (fOf(u, v) - F0) * 16 : (lOf(u, v) - L0) * 16;
        if (z < 0.9) return tone('#b9b3a6', dark ? 1 : 2, x, y);
        if (a % 3.2 < 0.3 || Math.abs(z - 3.4) < 0.16 || z > 5.7) return tone('#dfe8ec', dark ? 1.4 : 3, x, y);
        return mix(inside(a, z - 0.6, x, y, dark), look.snow > 0.5 ? WHITE.light : hex('#d7f0ee'), 0.18);
      }
      const a = dark ? (fOf(u, v) - F0) * 16 : lOf(u, v) * 16;
      if (a % 3 < (hd ? 0.4 : 0.7) || z < 0.8) return STEEL.light;
      if (z < 3.5 && hash01(x >> 1, y >> 1, seed + 24) < 0.7) return plants[hash01(x, y, seed + 25) < 0.5 ? 'mid' : 'light'];
      if (night && lit) return hex('#fef3c7');
      return look.snow > 0.5 ? hex('#e8f1f8') : (dark ? hex('#bfe3d0') : hex('#d4efe0'));
    };
    frontBox(F0, F1, L0, L1, 0, 6, STEEL, { front: glassFn(false), side: glassFn(true), top: () => STEEL.light });
    const c = (F0 + F1) / 2;
    const roofFn = (u, v, z, x, y) => (snowAt(x, y, 1.1, 7) ? SNOW.light : rich ? (() => {
      const a = (lOf(u, v) - L0) * 16;
      const b = Math.abs(fOf(u, v) - c) * 16;
      if (a % 3.2 < 0.3 || b % 4.1 < 0.3 || z > 8.75) return tone('#eef4f6', 3, x, y);
      const row = (b % 3.4) / 3.4; // hileras vistas desde arriba, veladas por el vidrio
      let col = row < 0.62 ? tone(plants.mid, 1.6 + hash01(x >> 1, y >> 1, seed + 27) * 1.6, x, y) : hex('#b79a74');
      col = mix(col, hex('#cfeaf0'), 0.42);
      if ((a * 0.7 + b) % 13 < 2.2) col = mix(col, WHITE.light, 0.45);
      return night && lit ? mix(col, hex('#ffe08a'), 0.45) : col;
    })() : ((lOf(u, v) * 16) % 3 < 0.6 ? STEEL.light : (night && lit ? hex('#fde68a') : hex('#cdeedd'))));
    body.surface([sv(F0, L0, 6), sv(F0, L1, 6), sv(c, L1, 9), sv(c, L0, 9)], roofFn);
    body.surface([sv(F1, L0, 6), sv(F1, L1, 6), sv(c, L1, 9), sv(c, L0, 9)], roofFn);
    if (night && lit) lightPool(F1 + 0.2, (L0 + L1) / 2, 16, 0.3);
  };

  // Digestor de biogás (nivel 3) al fondo
  if (tier3) digester(...[[2.0, 4.35], [2.75, 4.4], [0.75, 4.35]][kind], 0.42);

  const [tf, tl] = [tier2 ? 0.95 : 0.85, 2.3]; // torre elevadora
  const towerH = siloH + 9;
  if (kind === 0) {
    const topZ = siloH + 9.5;
    const silos = tier3 ? [[0.7, 3.05], [0.7, 3.9], [1.55, 3.45]] : tier2 ? [[0.7, 3.05], [0.7, 3.9], [1.55, 3.05], [1.55, 3.9]] : [[0.8, 3.05], [0.8, 3.95]];
    silos.forEach(([f, l]) => silo(f, l, 0.36, siloH));
    // pasarela sobre los silos y tubos de caída a cada boca
    prop(2.2, 4.0, () => {
      const [f0, l1] = [silos[0][0], silos[1][1]];
      for (const [f, l] of silos) sk.pipe([[f0, l, topZ - 0.6], [f, l, siloH + 5.8]], 0.8, '#9aa7b8');
      sk.catwalk([f0, tl + 0.12, topZ], [f0, l1 + 0.12, topZ], 0.06);
    });
    if (tier2 && body.S >= 2) {
      sk.contactBox(0.4, 1.1, 0.8, 1.3, 0.2);
      prop(0.8, 1.05, () => stampCar(body, ...kit.uv(0.8, 1.05), { type: 'combine', dir: front === 'u' ? 0 : 1, color: '#d9a21b', night: o.night, lights: false, snow: look.snow > 0.4, scale: 0.9 }));
    }
  } else if (kind === 1) {
    const tall = tier2 ? [[2.7, 3.05], [2.7, 3.6]] : [[1.1, 3.05], [1.1, 3.65], [1.75, 3.05]];
    for (const [f, l] of tall) milkSilo(f, l, 15);
    const lying = tier2 ? [[3.25, 3.35], [3.25, 4.25]] : [[1.85, 3.95], [2.5, 3.3], [2.5, 4.15]];
    for (const [f, l] of lying) tank(f, l);
    // tubería elevada de los tanques a la nave y colector entre depósitos
    const [tf0, tl0] = tall[tall.length - (tier2 ? 2 : 1)];
    prop(tf0, tl0 - 0.2, () => sk.pipe([[tier2 ? 2.35 : tf0, 2.45, 7], [tf0, tl0 - 0.18, 7]], 0.8, '#d3dce6', { flange: 4 }));
    prop(tf0 + 0.35, tl0 + 0.1, () => sk.pipe([[tf0 + 0.18, tl0, 1.6], [lying[tier2 ? 0 : 1][0], tl0, 1.6], [lying[tier2 ? 0 : 1][0], lying[tier2 ? 0 : 1][1] - 0.3, 2.6]], 0.7, '#8fa3b8', { flange: 4 }));
    if (!tier2) for (const l of [2.9, 3.3, 3.7]) sk.contactBox(0.3, 0.5, l, l + 0.2, 0.2);
  } else {
    // frutales en hilera con su alcorque
    const rows = tier3 ? [2.75, 3.3, 3.85] : [2.75, 3.3, 3.85, 4.4];
    for (const l of rows) for (const f of tier2 ? [0.4, 0.95] : [0.4, 0.95, 1.5]) {
      sk.stain(f, l, 0.24, '#4f6b2c', 0.4);
      kit.tree(f, l, 5, false);
    }
  }
  prop(KB / 2, KB / 2, () => {
  if (kind === 0) {
    // Molino: silos, torre elevadora con pasarela, cinta entubada y nave con el muelle al patio
    sk.contactBox(tf - 0.15, tf + 0.15, tl - 0.15, tl + 0.15);
    const hall = [1.75, 3.35, 0.45, 1.95];
    const ridge = (hall[2] + hall[3]) / 2;
    const conveyor = () => {
      const a = [tf + 0.1, tl - 0.12, towerH - 9];
      const b = [hall[0] + 0.25, ridge, 19];
      const under = (p) => [p[0], p[1], p[2] - 3.4];
      sk.truss(under(a), under(b), 2.4, 0.06);
      sk.pipe([a, b], 1.7, '#b4bfcc', { flange: 5 });
    };
    // la torre y la cinta quedan detrás de la nave
    kit.box(tf - 0.16, tf + 0.16, tl - 0.16, tl + 0.16, 0, 1.2, ramp('#b9b3a6'), { top: () => hex('#cfcabd') });
    sk.lattice(tf, tl, 1.2, towerH, 0.12, 0.12);
    sk.ladder(tf + 0.12, tl - 0.02, 1.2, towerH, false);
    box(tf - 0.17, tf + 0.17, tl - 0.17, tl + 0.17, towerH, towerH + 1, ramp('#7f8b9c'), { top: () => hex('#a3aebc') });
    box(tf - 0.1, tf + 0.1, tl - 0.1, tl + 0.1, towerH + 1, towerH + 7, ramp('#b4bfcc'), {
      left: (u, v, z, x, y) => tone('#b4bfcc', (z * 1.2) % 1 < 0.2 ? 1.2 : 2.5, x, y),
      right: (u, v, z, x, y) => tone('#b4bfcc', (z * 1.2) % 1 < 0.2 ? 0.4 : 1.2, x, y),
      top: (u, v, z, x, y) => (snowAt(x, y, 1.1) ? SNOW.light : tone('#c3ccd6', 3, x, y)),
    });
    conveyor();
    gableHall(...hall, 12, 8, true, ['#f5ecd7', '#e6d6b0', '#c9b98f'], ramp('#c9bf9f'), { trim: '#2f855a', solar: true, skylights: true });
    if (!tier3) roofGear(hall[2], hall[3], 12, 8, [[2.1, ridge + 0.3], [2.75, ridge + 0.32]]);
    roofGear(hall[2], hall[3], 12, 8, [[2.95, ridge]]);
    dock(2.0, 2.95, hall[3], 0.3);
  } else if (kind === 1) {
    // Lácteos: cámaras frigoríficas, tanques verticales y horizontales, y tubería elevada entre ellos
    coldBox(0.5, 2.5, 0.45, 2.45, 13);
    if (tier2) coldBox(0.5, 2.1, 2.6, 3.95, 11);
  } else {
    // Fruta: granero rojo, cobertizo con cajas e invernaderos
    gableHall(1.6, 3.2, 0.45, 2.4, 11, 7, false, ['#f1f5f9', '#b91c1c', '#8f1717'], ramp('#a0703d'), { trim: '#f1f5f9', boards: true, solar: true });
    sk.turbine(2.4, 0.9, 17.2, 0.1);
    sk.turbine(2.4, 1.9, 17.2, 0.1);
    if (tier2) {
      // cobertizo abierto delante del granero
      frontBox(3.2, 3.62, 0.5, 2.3, 6.5, 7.3, ramp('#a0703d'), { front: () => ramp('#a0703d').mid, side: () => ramp('#a0703d').dark, top: (u, v, z, x, y) => (snowAt(x, y, 1.1, 7) ? SNOW.light : ramp('#a0703d').light) });
      for (const l of [0.55, 1.4, 2.25]) {
        const [x, y] = at(3.58, l);
        body.rect(x, y - 7, 1, 7, WOOD.dark);
      }
    }
    greenhouse(tier2 ? 1.6 : 2.0, 3.0, 2.8, tier2 ? 4.4 : 3.9);
  }
  });
  kit.drawProps(() => true);

  if (night && lit) lightPool(3.7, 1.4, 26, 0.3);
  if (o.suspended) {
    for (let i = 0; i < body.data.length; i += 4) {
      if (body.data[i + 3] === 0) continue;
      const g = (body.data[i] + body.data[i + 1] + body.data[i + 2]) / 3;
      for (let k = 0; k < 3; k++) body.data[i + k] = Math.round((body.data[i + k] * 0.45 + g * 0.55) * 0.82);
    }
  }
  body.outline(0.62);

  const comp = new PixelCanvas(W, H, ox, oy, S);
  comp.draw(ground);
  comp.draw(body);
  return { ground, body, comp, ox, oy, W, H, S, emitters, wallH: 13 };
}
