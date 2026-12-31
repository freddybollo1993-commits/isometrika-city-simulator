/**
 * DEFENSAS CONTRA EL MAL TIEMPO EN PIXEL ART: pararrayos (1×1) y baterías de la red (2×2).
 *
 * Pararrayos: 0 mástil de cobre sobre pedestal · 1 torre de celosía roja y blanca con vientos ·
 *   2 aguja de cristal con el núcleo encendido. Cada nivel la hace más alta y le da más puntas.
 * Baterías: 0 armarios blancos en fila · 1 contenedor de litio con ventiladores · 2 tanques de flujo con
 *   sus tuberías. Cada nivel añade módulos.
 * 4 lotes, con noche, nieve y cierre.
 */

import { hex, mix, ramp, hash01 } from './pixel-canvas.js';
import { SNOW, STEEL } from './lot-kit.js';
import { setup, fenceRing, transformer, warnSign } from './utility-art.js';

const COPPER = '#c8703c';
const PATINA = '#6fb39a';

/** Parte un mástil por la altura `y` (en píxeles reales): lo de arriba queda colgando hacia un lado. */
function snap(body, x, y, side, turn = 2.3) {
  const { pw, data } = body;
  const top = [];
  for (let j = 0; j < y; j++) for (let i = 0; i < pw; i++) {
    const k = (j * pw + i) * 4;
    if (!data[k + 3]) continue;
    top.push([i - x, j - y, data.slice(k, k + 4)]);
    data[k + 3] = 0;
  }
  const [c, s] = [Math.cos(turn), Math.sin(turn) * side];
  const put = (i, j, px) => { if (i >= 0 && j >= 0 && i < pw && j < body.ph) data.set(px, (j * pw + i) * 4); };
  for (const [i, j, px] of top) { // en dos medios pasos, para que al girar no queden huecos
    const [u, v] = [x + i * c - j * s, y + i * s + j * c];
    put(Math.round(u), Math.round(v), px);
    put(Math.round(u + 0.5), Math.round(v), px);
  }
}

/** Chamusca un óvalo: hollín en el centro, manchas en el borde y algún rescoldo. */
function char(body, x, y, rx, ry, seed) {
  const { pw, ph, data } = body;
  for (let j = Math.max(0, Math.floor(y - ry)); j < Math.min(ph, y + ry); j++) for (let i = Math.max(0, Math.floor(x - rx)); i < Math.min(pw, x + rx); i++) {
    const k = (j * pw + i) * 4;
    const d = Math.hypot((i - x) / rx, (j - y) / ry) + (hash01(i >> 2, j >> 2, seed) - 0.5) * 0.5;
    if (!data[k + 3] || d > 1) continue;
    const m = d < 0.62 ? 0.72 : 0.42;
    [38, 34, 40].forEach((q, n) => { data[k + n] += (q - data[k + n]) * m; });
    if (d < 0.5 && hash01(i >> 1, j >> 1, seed + 1) > 0.97) data.set([255, 138, 60, 255], k);
  }
}

export function renderRod(o) {
  const c = setup(o, 1, 66);
  const { kit, ck, sk, pk, body, rich, level, lot } = c;
  const { at, fl, prop } = kit;
  const mid = 0.46;
  const broken = (o.damage || 0) >= 2;
  c.ground.floor(0, 1, 0, 1, 0, kit.lawnShade);
  fl(0.1, 0.84, 0.1, 0.84, sk.gravel('#c3b89f', 0.95));
  fl(0.84, 1, 0.36, 0.58, sk.slabs('#cfcabd', 3, 0.95));
  // pletina de cobre enterrada: del pie a las tres picas de tierra
  const stakes = [[0.18, 0.2], [0.2, 0.76], [0.74, 0.76]];
  for (const [f, l] of stakes) {
    sk.wire(sk.P(mid, mid, 0), sk.P(f, l, 0), hex('#a35a2e'), rich ? 2 : 1);
    prop(f, l, () => { const [x, y] = at(f, l); body.rect(x, y - 2, 1, 2, hex(COPPER)); body.set(x, y - 3, hex('#f0a870')); });
  }
  const top = [34, 43, 52][level - 1];
  const spike = (f, l, z, h, col = COPPER) => {
    sk.revolve(f, l, z, [[0, 0.03], [h * 0.6, 0.016], [h, 0.003]], (q) => sk.tone(col, q.v + 0.5, q.px, q.py), { cast: false });
  };
  const ball = (f, l, z, r, col) => sk.revolve(f, l, z, [[0, r * 0.35], [r * 6, r * 0.9], [r * 14, r], [r * 22, r * 0.9], [r * 28, r * 0.3]], (q) => sk.tone(col, q.v + 0.4, q.px, q.py), { cast: false });
  // cuadro con el contador de rayos
  sk.contactBox(0.68, 0.82, 0.2, 0.36);
  prop(0.75, 0.28, () => {
    kit.box(0.69, 0.81, 0.21, 0.35, 0, 5, ramp('#dfe5ec'), { top: ck.roofTop(ramp('#eef2f6')) });
    const [x, y] = at(0.81, 0.28, 3.2);
    body.rect(x - 1, y - 1, 2, 1, ck.on ? hex('#8dffb8') : hex('#27583f'));
  });
  sk.contact(mid, mid, 0.17, 0.34);
  prop(mid, mid, () => {
    if (c.kind === 1) {
      // torre de celosía, a franjas rojas y blancas
      for (const [df, dl] of [[-1, 1], [1, -1], [1, 1], [-1, -1]]) kit.box(mid + df * 0.13 - 0.04, mid + df * 0.13 + 0.04, mid + dl * 0.13 - 0.04, mid + dl * 0.13 + 0.04, 0, 1.6, ramp('#b9b3a6'));
      const parts = 5;
      const h = top - 9;
      for (let i = 0; i < parts; i++) {
        const s = (k) => 0.13 - 0.085 * (k / parts);
        sk.lattice(mid, mid, 1.4 + (h * i) / parts, h / parts, s(i), s(i + 1), i % 2 ? '#eef2f6' : '#d8402f', h / parts / 2, rich ? 3 : 2);
      }
      sk.revolve(mid, mid, h + 1, [[0, 0.1], [0.8, 0.1], [0.81, 0.03], [2, 0.03]], (q) => sk.tone('#a7b2c0', q.v, q.px, q.py), { cast: false });
      spike(mid, mid, h + 3, top - h - 3);
      if (level >= 2) for (const s of [-1, 1]) { sk.wire(sk.P(mid, mid, h + 1.5), sk.P(mid, mid + s * 0.17, h + 2.5), hex('#8a96a8'), 2); spike(mid, mid + s * 0.17, h + 2, 5); }
      if (level >= 3) ball(mid, mid, h + 4.5, 0.07, PATINA);
      for (const [f, l] of stakes) sk.wire(sk.P(mid, mid, h * 0.72), sk.P(f, l, 0.5), hex('#7c8799'), 1);
    } else if (c.kind === 2) {
      // aguja de cristal: facetas azules con el núcleo encendido y un anillo que lo sujeta
      sk.revolve(mid, mid, 0, [[0, 0.2], [2, 0.2], [2.01, 0.16], [4, 0.13], [5, 0.12]], (q) => sk.tone('#33405c', q.v, q.px, q.py));
      const h = top - 8;
      sk.revolve(mid, mid, 5, [[0, 0.08], [h * 0.28, 0.125], [h * 0.82, 0.07], [h, 0.012]], (q) => {
        const facet = ((q.ang * 3) / Math.PI + 12) % 1;
        const t = q.z / h;
        const v = Math.floor(q.v * 1.2 + 0.5) + (facet < 0.1 ? 1 : 0);
        const near = [0.32, 0.55, 0.75].slice(0, level).some((k) => Math.abs(q.z - h * k) < 0.8);
        if (near) return sk.tone('#d8e0ea', q.v, q.px, q.py); // aros de metal que lo sujetan
        let col = sk.tone(ck.on ? '#58d2ea' : '#6bb9dc', v, q.px, q.py);
        const core = q.z % (h * 0.18) < 1 && facet > 0.3; // hilos de luz a intervalos
        if (core && t < 0.8) col = ck.on ? hex('#9ff3ff') : mix(col, hex('#e9fdff'), 0.3);
        return col;
      });
      spike(mid, mid, 4 + h, top - h - 4, '#dfe7f0');
    } else {
      // pedestal de piedra en dos peldaños y mástil que se afina, con abrazaderas de cobre
      sk.revolve(mid, mid, 0, [[0, 0.24], [2, 0.24], [2.01, 0.18], [4.4, 0.17], [4.41, 0.19], [5.2, 0.19]], (q) => sk.tone('#cbc3b3', q.v + (hash01(q.px >> 1, q.py >> 1, c.seed + 3) < 0.12 ? -0.6 : 0), q.px, q.py));
      const h = top - 14;
      sk.revolve(mid, mid, 5, [[0, 0.075], [3, 0.06], [h * 0.55, 0.048], [h * 0.551, 0.036], [h, 0.026]], (q) => {
        const band = q.z % (h / 4);
        if (band < 1.2) return sk.tone(COPPER, q.v + 0.4, q.px, q.py);
        return sk.tone('#c4ced9', q.v + 0.2, q.px, q.py);
      });
      ball(mid, mid, 4.5 + h, 0.075, COPPER);
      spike(mid, mid, 6 + h, top - h - 6);
      const arms = level >= 3 ? 4 : level >= 2 ? 2 : 0;
      for (let k = 0; k < arms; k++) {
        const [df, dl] = [[0, 0.16], [0, -0.16], [0.16, 0], [-0.16, 0]][k];
        sk.wire(sk.P(mid, mid, 5 + h), sk.P(mid + df, mid + dl, 7 + h), hex('#a35a2e'), rich ? 3 : 1);
        spike(mid + df, mid + dl, 7 + h, 5.5);
      }
      if (level >= 3) sk.revolve(mid, mid, 7.5 + h, [[0, 0.02], [1.4, 0.11], [2, 0.11], [2.6, 0.02]], (q) => sk.tone(PATINA, q.v + 0.4, q.px, q.py), { cast: false });
    }
    const [x, y] = at(mid, mid, top);
    if (broken) return;
    if (ck.on) { // baliza de noche, en la punta y a media altura
      const lamp = hex(c.kind === 2 ? '#9ff3ff' : '#ff8a7a');
      body.rect(x - 1, y - 1, 2, 2, lamp);
      if (c.kind !== 2) { const [hx, hy] = at(mid + 0.05, mid, top * 0.5); body.rect(hx, hy, 1, 2, lamp); }
    } else body.set(x, y, hex('#fff0dc'));
  });
  if (lot === 2) { pk.shrub(0.16, 0.5, 2); pk.shrub(0.5, 0.14, 2); }
  if (lot === 3) warnSign(c, 0.4, 0.9);
  kit.drawProps(() => true);
  if (broken) {
    const [x, y] = at(mid, mid, top * 0.58).map((v) => Math.round(v * c.S));
    snap(body, x, y, (lot + c.kind) % 2 ? 1 : -1, [2.3, 1.7, 2.7][c.kind]);
    char(body, x, y + 3 * c.S, 5 * c.S, 9 * c.S, c.seed);
  }
  return ck.finish(c.W, c.H, c.ox, c.oy, c.emitters, 10);
}

export function renderBattery(o) {
  const c = setup(o, 2, 34);
  c.closed = !!o.closed;
  const { kit, ck, sk, pk, body, rich, level, lot, kind } = c;
  const { at, fl, prop, snowAt } = kit;
  c.ground.floor(0, 2, 0, 2, 0, kit.lawnShade);
  fl(0.14, 1.78, 0.14, 1.86, sk.slabs('#c9ccd2', 4, 0.95));
  fl(1.78, 2, 0.78, 1.22, sk.slabs('#b7bac1', 3, 0.95));
  // canaleta de los cables, con su tapa a rayas
  fl(1.2, 1.3, 0.24, 1.6, (u, v, z, x, y) => (snowAt(x, y, 0.8) ? null : (ck.lOf(u, v) * 9) % 1 < 0.14 ? hex('#59616e') : hex('#8a929e')));
  const accent = ['#22a55b', '#2f6fd6', '#7c4fd0'][kind];
  const led = (f, l, z, n, side) => {
    // columna de carga: verde de abajo arriba
    for (let i = 0; i < 4; i++) {
      const [x, y] = at(f + (side ? 0 : 0.002), l, z + i * 1.5);
      const lit = i < n;
      const col = ck.lit === false || o.closed || o.suspended ? '#38414f' : lit ? (ck.on ? '#8dffb8' : '#36d07a') : '#2a4a3a';
      body.rect(x, y, ck.on && lit ? 2 : 1, 1, hex(col));
    }
  };
  /** Armario: puerta con marco, rejilla abajo, franja de color y aspas en el techo. */
  const cabinet = (f0, f1, l0, l1, h, charge) => {
    sk.contactBox(f0, f1, l0, l1, 0.4);
    prop((f0 + f1) / 2, (l0 + l1) / 2, () => {
      const skin = (dk, isFront) => (u, v, z, x, y) => {
        const p = (isFront ? ck.lOf(u, v) - l0 : ck.fOf(u, v) - f0) * 16;
        const w = (isFront ? l1 - l0 : f1 - f0) * 16;
        const lum = dk ? 1.4 : 2.7;
        if (z < 0.8) return hex('#4a5566');
        if (z > h - 1.7 && z < h - 0.7) return ck.on ? hex('#8dffb8') : sk.tone(accent, lum, x, y); // la franja se enciende de noche
        if (!isFront) return z > 2 && z < h * 0.45 && p > 1 && p < w - 1 ? sk.tone('#8d99a9', (z * 1.6) % 1 < 0.45 ? 0.4 : lum, x, y) : sk.tone('#eef2f6', lum - (Math.min(p, w - p) < 0.3 ? 0.8 : 0), x, y);
        const e = Math.min(p, w - p, z - 0.8, h - 2.2 - z);
        if (e < 0.3) return sk.tone('#eef2f6', lum - 1.1, x, y);
        if (z < h * 0.38 && p > 1 && p < w - 1) return sk.tone('#7f8b9c', (z * 1.6) % 1 < 0.45 ? 0.4 : lum, x, y);
        if (Math.abs(p - (w - 1.2)) < 0.22 && Math.abs(z - h * 0.55) < 1) return hex('#5b6678');
        return sk.tone('#eef2f6', lum, x, y);
      };
      kit.box(f0, f1, l0, l1, 0, h, ramp('#eef2f6'), {
        left: skin(false, c.front !== 'u'), right: skin(true, c.front === 'u'),
        top: (u, v, z, x, y) => {
          if (snowAt(x, y, 1)) return SNOW.light;
          const [cf, cl] = [(f0 + f1) / 2, (l0 + l1) / 2];
          const r = Math.min(f1 - f0, l1 - l0) * 0.34;
          return Math.hypot(ck.fOf(u, v) - cf, ck.lOf(u, v) - cl) < r ? sk.fanTop(cf, cl, r)(u, v, z, x, y) : sk.tone('#eef2f6', 3.4, x, y);
        },
      });
      led(f1, l0 + 0.08, h * 0.45, charge);
    });
  };
  if (kind === 0) {
    const n = [3, 4, 4][level - 1];
    for (let i = 0; i < n; i++) cabinet(0.86, 1.16, 0.26 + i * 0.36, 0.55 + i * 0.36, 13, 4 - (i % 2));
    if (level >= 2) for (let i = 0; i < (level >= 3 ? 4 : 2); i++) cabinet(0.3, 0.6, 0.26 + i * 0.36, 0.55 + i * 0.36, 15, 3);
  } else if (kind === 1) {
    // contenedor largo de chapa ondulada; con el nivel llega otro, y luego uno encima
    const box = (f0, z0, charge) => {
      const [f1, l0, l1, h] = [f0 + 0.44, 0.24, 1.66, 9];
      if (!z0) sk.contactBox(f0, f1, l0, l1, 0.42);
      prop((f0 + f1) / 2, 0.95 + z0 * 0.001, () => {
        const skin = (dk, isFront) => (u, v, z, x, y) => {
          const zz = z - z0;
          const p = (isFront ? ck.lOf(u, v) - l0 : ck.fOf(u, v) - f0) * 16;
          const w = (isFront ? l1 - l0 : f1 - f0) * 16;
          const lum = dk ? 1.3 : 2.6;
          if (ck.on && zz > h - 1.7 && zz < h - 0.9 && Math.min(p, w - p) > 0.8) return hex('#8dffb8'); // tira de estado, de noche
          if (zz < 0.6 || zz > h - 0.6 || Math.min(p, w - p) < 0.5) return sk.tone('#1f4f9e', lum, x, y);
          if (isFront && Math.abs((p % 7.4) - 3.7) < 2.2 && zz > 2 && zz < 7) return sk.tone('#c3ccd8', (zz * 1.5) % 1 < 0.4 ? 0.6 : lum, x, y); // rejillas
          if (!isFront && Math.abs(p - w / 2) < 0.18) return sk.tone('#1f4f9e', lum - 1.2, x, y); // las dos hojas de la puerta
          return sk.tone(accent, lum - ((p % 1.1 + 1.1) % 1.1 < 0.45 ? 0.7 : 0), x, y);
        };
        kit.box(f0, f1, l0, l1, z0, z0 + h, ramp(accent), {
          left: skin(false, c.front !== 'u'), right: skin(true, c.front === 'u'),
          top: (u, v, z, x, y) => {
            if (snowAt(x, y, 1)) return SNOW.light;
            const l = ck.lOf(u, v);
            const cl = l0 + 0.2 + Math.round((l - l0 - 0.2) / 0.34) * 0.34;
            return cl < l1 - 0.1 && Math.hypot(ck.fOf(u, v) - f0 - 0.22, l - cl) < 0.13 ? sk.fanTop(f0 + 0.22, cl, 0.13)(u, v, z, x, y) : sk.tone('#4c86e0', 3.1 - ((l * 16) % 1.1 < 0.4 ? 0.6 : 0), x, y);
          },
        });
        led(f1, l0 + 0.06, z0 + 2.2, charge);
      });
    };
    box(0.72, 0, 4);
    if (level >= 2) box(0.2, 0, 3);
    if (level >= 3) box(0.46, 9, 4);
  } else {
    // tanques de electrolito, violeta y ámbar, unidos por tuberías a la celda central
    const pairs = [[0.52, 0.5], [0.52, 1.14], ...(level >= 2 ? [[1.0, 0.5], [1.0, 1.14]] : [])];
    const h = level >= 3 ? 17 : 13;
    for (const [i, [f, l]] of pairs.entries()) {
      const tint = i % 2 ? '#e9962f' : '#8357d6';
      sk.contact(f, l, 0.23, 0.36);
      prop(f, l, () => {
        sk.revolve(f, l, 0, [[0, 0.24], [1, 0.24], [1.01, 0.21], [h, 0.21], [h + 1.8, 0.13], [h + 2.4, 0.05]], (q) => {
          if (q.z < 1) return sk.tone('#8f8a80', q.v, q.px, q.py);
          if (q.z > h) return snowAt(q.px, q.py, 0.9) ? SNOW.light : sk.tone('#dfe5ec', q.v + 0.4, q.px, q.py);
          const ring = q.z % (h / 3);
          if (ck.on && Math.abs(q.z - h * 0.71) < 0.5) return hex('#8dffb8'); // aro de estado, de noche
          // mirilla vertical: se ve el nivel del líquido
          const a = q.ang - (c.front === 'u' ? 0.35 : 1.2);
          if (Math.abs(a) < 0.16 && q.z > 2.5 && q.z < h - 1.5) return q.z < h * 0.72 ? mix(sk.tone(tint, 3.4, q.px, q.py), hex(ck.on ? '#ffffff' : tint), ck.on ? 0.35 : 0) : hex('#dce9f2');
          return sk.tone(q.z > h * 0.62 && q.z < h * 0.8 ? '#f3f5f8' : tint, q.v - (ring < 0.4 ? 0.9 : 0), q.px, q.py);
        });
      });
    }
    sk.pipe([[1.0, 0.5, 2.5], [1.42, 0.5, 2.5], [1.42, 1.14, 2.5], [1.0, 1.14, 2.5]], 1.6, '#aab5c3');
    cabinet(1.36, 1.6, 0.66, 0.98, 9, 4);
  }
  transformer(c, 1.5, 1.5, 0.11);
  fenceRing(c, 0.08, 1.86, 0.08, 1.92, [0.76, 1.24]);
  if (lot === 2) { pk.shrub(1.7, 0.24, 2); pk.shrub(1.7, 0.5, 2); }
  if (lot === 3) warnSign(c, 1.74, 0.5);
  kit.drawProps(() => true);
  if (o.damage) {
    const r = (o.damage >= 2 ? 11 : 6) * c.S; // un armario quemado y después todos
    const [x, y] = at(...[[1.0, 0.9, 8], [0.95, 1.2, 6], [0.55, 1.1, 10]][kind]).map((v) => Math.round(v * c.S));
    char(body, x, y, r, r, c.seed);
  }
  return ck.finish(c.W, c.H, c.ox, c.oy, c.emitters, 10);
}
