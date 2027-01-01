/**
 * SUMINISTROS EN PIXEL ART: parque solar (3×3), central eléctrica (5×5), torre de agua (2×2) y
 * potabilizadora (4×4).
 *
 * Parque solar: filas de placas inclinadas, caseta del inversor, contenedores de baterías y valla.
 *   0 placas fijas · 1 placas flotantes en una balsa · 2 agrovoltaico con ovejas bajo las placas.
 * Central: nave de turbinas, torres de refrigeración (o chimeneas) con vapor, subestación vallada con
 *   transformadores y torres de alta tensión con cables.
 *   0 térmica · 1 hidroeléctrica con el canal de agua · 2 de gas limpio con chimeneas y aerogeneradores.
 * Torre de agua: depósito elevado, caseta de bombas, tuberías y valla.
 *   0 depósito sobre patas · 1 torre hongo moderna · 2 torre clásica de ladrillo con tejado cónico.
 * Potabilizadora: balsas circulares de decantación con puente giratorio, filtros, edificio de control,
 *   tuberías y toma de agua al fondo.
 *   0 balsas circulares · 1 compacta con depósitos cubiertos y cubierta verde · 2 filtros UV y placas.
 *
 * Variación de todas: 3 diseños × 4 lotes × 3 niveles, con noche (balizas, salas encendidas, vapor),
 * nieve, agua helada y estados.
 */

import { PixelCanvas, hex, mix, shade, ramp, hash01 } from './pixel-canvas.js';
import { createLotKit, WHITE, SNOW, STEEL, WOOD } from './lot-kit.js';
import { createCivicKit } from './civic-kit.js';
import { createParkKit } from './park-kit.js';

export const UTILITY_LOT_DESIGNS = ['Sencillo', 'Con focos', 'Con jardín', 'Con señales'];

export function setup(o, w, top) {
  const S = o.S || 1;
  const W = 32 * w + 8;
  const H = 16 * w + top + 6;
  const ox = W / 2;
  const oy = H - 16 * w - 3;
  const front = (o.rotation || 0) % 2 === 0 ? 'u' : 'v';
  const look = o.season || { snow: 0, cover: 1, tint: 0, lawn: [127, 192, 130] };
  const seed = o.seed || 0;
  const ground = new PixelCanvas(W, H, ox, oy, S);
  const body = new PixelCanvas(W, H, ox, oy, S);
  const kit = createLotKit({ ground, body, front, seed, look, night: !!o.night, suspended: o.suspended });
  const ck = createCivicKit(kit, o, { body, ground, front, S, seed, look });
  const pk = createParkKit(kit, o, { body, ground, front, S, seed, look });
  const level = Math.min(o.level || 1, 3);
  return {
    w, S, W, H, ox, oy, front, look, seed, ground, body, kit, ck, pk, sk: ck.sk, rich: S >= 4, level, tier2: level >= 2, tier3: level >= 3,
    kind: (o.kind || 0) % 3, lot: (o.lot || 0) % 4, emitters: [],
  };
}

// ---------------------------------------------------------------------------
// Piezas comunes
// ---------------------------------------------------------------------------

function fence(c, fa, la, fb, lb) {
  const { kit, body, ck } = c;
  const n = Math.max(1, Math.round(Math.hypot(fb - fa, lb - la) / 0.5));
  for (let i = 0; i < n; i++) {
    const f0 = fa + ((fb - fa) * i) / n;
    const l0 = la + ((lb - la) * i) / n;
    const f1 = fa + ((fb - fa) * (i + 1)) / n;
    const l1 = la + ((lb - la) * (i + 1)) / n;
    kit.prop((f0 + f1) / 2, (l0 + l1) / 2, () => {
      body.surface([kit.sv(f0, l0, 0), kit.sv(f1, l1, 0), kit.sv(f1, l1, 5), kit.sv(f0, l0, 5)], (u, v, z, x, y) => {
        if (z > 4.6) return STEEL.light;
        const m = body.S >= 8 ? 10 : ck.hd ? 4 : 3;
        return ((x + y) % m === 0 || (x - y + 300) % m === 0) ? (kit.snowAt(x, y, 0.4) ? SNOW.light : STEEL.mid) : null;
      });
      for (const [f, l] of i === 0 ? [[f0, l0], [f1, l1]] : [[f1, l1]]) {
        const [x, y] = kit.at(f, l);
        body.rect(x, y - 5, 1, 5, STEEL.dark);
      }
    });
  }
}
export function fenceRing(c, f0, f1, l0, l1, gate) {
  fence(c, f0, l0, f0, l1);
  fence(c, f0, l0, f1, l0);
  fence(c, f0, l1, f1, l1);
  if (gate) {
    fence(c, f1, l0, f1, gate[0]);
    fence(c, f1, gate[1], f1, l1);
    if (c.closed) fence(c, f1, gate[0], f1, gate[1]);
  } else {
    fence(c, f1, l0, f1, l1);
  }
}
/** Transformador sobre losa: cuba con radiadores, depósito de aceite y tres aisladores. */
export function transformer(c, f, l, s = 0.17) {
  const { kit, sk, ck } = c;
  sk.contactBox(f - s * 1.3, f + s * 1.3, l - s * 1.3, l + s * 1.3, 0.25);
  kit.prop(f, l, () => {
    const col = '#8a97a8';
    const fins = (level, q) => (u, v, z, x, y) => sk.tone(col, level - (((q(u, v) * 16) % 1 + 1) % 1 < 0.42 ? 1.1 : 0) - (z > 5.6 ? 0.4 : 0), x, y);
    kit.box(f - s * 1.25, f + s * 1.25, l - s * 1.25, l + s * 1.25, 0, 0.8, ramp('#b9b3a6'));
    kit.box(f - s, f + s, l - s * 0.85, l + s * 0.85, 0.8, 6.4, ramp(col), {
      left: fins(2.5, c.front === 'u' ? ck.fOf : ck.lOf),
      right: fins(1.4, c.front === 'u' ? ck.lOf : ck.fOf),
      top: (u, v, z, x, y) => (kit.snowAt(x, y, 1) ? SNOW.light : sk.tone(col, 3, x, y)),
    });
    sk.pipe([[f - s * 0.7, l - s * 0.7, 8.4], [f - s * 0.7, l + s * 0.4, 8.4]], 1.3, '#a7b2c0');
    for (const dl of [-0.6, 0, 0.6]) bushing(c, f + s * 0.45, l + s * dl, 6.4, 3.4);
  });
  return [-0.6, 0, 0.6].map((dl) => [f + s * 0.45, l + s * dl, 9.8]);
}
/** Aislador de porcelana marrón con platillos. */
function bushing(c, f, l, z, h, col = '#9a5a34') {
  const { sk, rich } = c;
  const [x, y] = sk.P(f, l, z);
  for (let k = 0; k < h * c.S; k++) {
    const wide = rich ? (k % 4 < 2 ? 3 : 2) : 1;
    for (let i = 0; i < wide; i++) c.body.setPhys(Math.round(x * c.S) - (wide >> 1) + i, Math.round(y * c.S) - 1 - k, sk.tone(k > h * c.S - 3 ? '#cbd5e1' : col, 3 - i * 0.9, i, k));
  }
}
/** Torre de alta tensión en celosía con crucetas; devuelve los enganches de los cables. */
function pylon(c, f, l, h = 26) {
  const { kit, sk, ck } = c;
  const arms = [[h - 9, 0.34], [h - 4.5, 0.24]];
  sk.contactBox(f - 0.14, f + 0.14, l - 0.14, l + 0.14, 0.22);
  kit.prop(f, l, () => {
    for (const [df, dl] of [[-1, -1], [-1, 1], [1, 1], [1, -1]]) kit.box(f + df * 0.13 - 0.03, f + df * 0.13 + 0.03, l + dl * 0.13 - 0.03, l + dl * 0.13 + 0.03, 0, 1, ramp('#b9b3a6'));
    sk.lattice(f, l, 0.6, h, 0.13, 0.025, '#7f8c9e', 4);
    const t = sk.rampOf('#7f8c9e');
    for (const [z, a] of arms) for (const s of [-1, 1]) {
      sk.wire(sk.P(f, l, z + 1.8), sk.P(f, l + s * a, z), t[s < 0 ? 1 : 2], 2);
      sk.wire(sk.P(f, l, z - 0.4), sk.P(f, l + s * a, z), t[2], 2);
      sk.wire(sk.P(f, l + s * a * 0.5, z - 0.2), sk.P(f, l + s * a * 0.5, z + 0.9), t[1], 1);
      bushing(c, f, l + s * a, z - 2, 2);
    }
    const [x, y] = kit.at(f, l, h);
    c.body.set(x, y - 1, ck.on ? hex('#ef4444') : hex('#b91c1c'));
  });
  return arms.flatMap(([z, a]) => [-1, 1].map((s) => [f, l + s * a, z - 2]));
}
/** Pórtico de llegada: dos soportes en celosía, dintel y aisladores colgados; devuelve los enganches. */
function gantry(c, f, l0, l1, h = 13) {
  const { kit, sk } = c;
  for (const l of [l0, l1]) sk.contactBox(f - 0.06, f + 0.06, l - 0.06, l + 0.06, 0.25);
  kit.prop(f, (l0 + l1) / 2, () => {
    for (const l of [l0, l1]) {
      kit.box(f - 0.07, f + 0.07, l - 0.07, l + 0.07, 0, 1, ramp('#b9b3a6'));
      sk.lattice(f, l, 1, h, 0.045, 0.045, '#8b98aa', 2.4);
    }
    sk.truss([f, l0, h - 0.6], [f, l1, h - 0.6], 1.9, 0.04, '#8b98aa');
    for (const k of [0.22, 0.5, 0.78]) bushing(c, f, l0 + (l1 - l0) * k, h - 3, 2.4);
  });
  return [0.22, 0.5, 0.78].map((k) => [f, l0 + (l1 - l0) * k, h - 3]);
}
/** Cables con comba entre dos juegos de enganches; se dibujan por encima de todo. */
function lines(c, from, to, sag = 3, col = '#2b3040') {
  c.kit.prop(99, 99, () => from.forEach((a, i) => { if (to[i]) c.sk.cable(a, to[i], sag, col); }));
}
function windTurbine(c, f, l, h = 30) {
  const { kit, body, sk, S, rich } = c;
  sk.contact(f, l, 0.09, 0.3);
  kit.prop(f, l, () => {
    sk.revolve(f, l, 0, [[0, 0.075], [1, 0.075], [1.01, 0.05], [h, 0.026]], (q) => sk.tone('#e6ebf1', q.z < 1 ? q.v - 1 : q.v, q.px, q.py));
    const [x, cy] = sk.P(f, l, h + 0.5);
    const ang = hash01(Math.round(f * 10), Math.round(l * 10), c.seed + 88) * Math.PI;
    for (let k = 0; k < 3; k++) {
      const a = ang + (k * 2 * Math.PI) / 3;
      // pala que se afina hacia la punta
      for (let i = 0; i < 10.5 * S; i++) {
        const r = i / S;
        const wid = Math.max(1, Math.round((r < 1.5 ? 0.35 : 1 - (r - 1.5) / 11) * S * 0.9));
        for (let j = 0; j < wid; j++) {
          const d = (j - wid / 2) / S;
          body.setPhys(Math.round((x + Math.cos(a) * r - Math.sin(a) * d) * S), Math.round((cy + Math.sin(a) * r + Math.cos(a) * d) * S), sk.tone(rich && r > 9 ? '#d94a3a' : '#eef2f6', j < wid / 2 ? 3.4 : 1.8, i, j));
        }
      }
    }
    body.disk(Math.round(x) - 1, Math.round(cy) - 1, 1, STEEL);
    if (c.ck.on) body.set(Math.round(x), Math.round(cy) - 2, hex('#ef4444'));
  });
}
/** Depósito cilíndrico de pie (o sobre una cota z) con tapa en cúpula, cono o plana. */
function tank(c, f, l, z, r, h, rp, cap = 'dome', ribs = 'rings') {
  c.sk.vat(f, l, z, r, h, rp.mid, { cap: cap === 'flat' ? 'none' : cap, ribs, capH: cap === 'dome' ? 13.6 * r : cap === 'cone' ? 18 * r : 0 });
}
/** Torre de refrigeración hiperbólica: patas en V sobre la balsa, cáscara de hormigón y boca abierta. */
function coolingTower(c, f, l, r, h) {
  const { kit, sk, rich } = c;
  sk.contact(f, l, r * 1.04);
  kit.prop(f, l, () => {
    const prof = [];
    for (let i = 0; i <= 14; i++) {
      const q = i / 14;
      const d = q < 0.72 ? (0.72 - q) / 0.72 : (q - 0.72) / 0.28;
      prof.push([q * h, r * (q < 0.72 ? 0.66 + 0.34 * d ** 1.7 : 0.66 + 0.1 * d ** 1.5)]);
    }
    const legs = Math.max(3.2, h * 0.13);
    sk.vat(f, l, 0, r * 1.03, 0.9, '#a7a297', { cap: 'none', ribs: 'none', cast: false });
    sk.revolve(f, l, 0.6, prof, (q) => {
      if (q.inner) {
        if (q.rad > 0.9) return sk.tone('#d8d3c8', 3.3, q.px, q.py); // grosor del borde
        const deep = 1 - q.rad;
        if (c.lit) { // vapor que asoma por la boca
          const puff = 0.5 + 0.5 * Math.sin(q.px * 0.21 + Math.sin(q.py * 0.3 + c.seed) * 1.7);
          return mix(sk.tone('#8d887e', 1.4 + q.t * 0.6, q.px, q.py), hex('#f3f6fa'), Math.min(0.92, 0.35 + deep * 0.9 + puff * 0.2));
        }
        return sk.tone('#6f6a62', 0.6 + q.t * 0.9 + q.rad, q.px, q.py);
      }
      if (q.z < legs) {
        // entrada de aire entre las patas inclinadas
        const k = (((q.ang * 13) / Math.PI) % 1 + 1) % 1;
        const zig = Math.abs(k * 2 - 1);
        const up = q.z / legs;
        return Math.abs(zig - up) < (rich ? 0.17 : 0.3) || up > 0.9 ? sk.tone('#c9c4b8', q.v + 0.2, q.px, q.py) : sk.tone('#2b2f3b', 1.4 + up, q.px, q.py);
      }
      const ring = (q.z - legs) % (h * 0.17);
      let v = q.v + (ring < 0.3 ? -0.65 : ring < 0.6 && rich ? 0.35 : 0);
      if (rich && (((q.ang * 26) / Math.PI) % 1 + 1) % 1 < 0.12) v -= 0.22;
      if (h - q.z < 1.4) v += 0.5;
      else if (h - q.z < 2.2) v -= 0.8;
      let col = sk.tone('#cbc6bb', v, q.px, q.py);
      if (rich) {
        // churretes de humedad que bajan desde el borde
        const strip = Math.floor(q.ang * 12);
        const run = hash01(strip, 1, c.seed + 74);
        if (run < 0.45 && (h - q.z) / h < 0.12 + run * 1.1) col = mix(col, hex('#5d5a52'), 0.16 * (1 - (h - q.z) / h));
      }
      return col;
    }, { open: true });
    sk.ladder(f + r * 0.5, l - r * 0.42, 1, h * 0.96);
    if (c.lit) { const [x, y] = kit.at(f, l, h + 2); c.emitters.push({ x: x - c.ox, y: y - c.oy }); }
  });
}
/** Barandilla circular; solo la mitad que da al espectador. */
function ringRail(c, f, l, z, r, h = 2.4, col = '#a7b2c0') {
  const { sk } = c;
  const R = r * 22.63;
  const [x, y] = sk.P(f, l, z);
  const n = 16;
  const pt = (i, up) => { const a = (i / n) * Math.PI; return [x + Math.cos(a) * R, y + (Math.sin(a) * R) / 2 - up]; };
  const t = sk.rampOf(col);
  for (let i = 0; i < n; i++) {
    sk.wire(pt(i, h), pt(i + 1, h), t[i > n / 2 ? 3 : 2], 1);
    sk.wire(pt(i, h / 2), pt(i + 1, h / 2), t[1], 1);
    sk.wire(pt(i, 0), pt(i, h), t[1], 1);
  }
  sk.wire(pt(n, 0), pt(n, h), t[1], 1);
}
/** Chimenea de acero con bandas rojas y blancas, plataforma y escalera. */
function stack(c, f, l, h, r = 0.12) {
  const { kit, sk, body, ck } = c;
  sk.contact(f, l, r * 1.5);
  kit.prop(f, l, () => {
    kit.box(f - r * 1.4, f + r * 1.4, l - r * 1.4, l + r * 1.4, 0, 2, ramp('#b9b3a6'));
    sk.revolve(f, l, 2, [[0, r], [h * 0.4, r * 0.86], [h - 2, r * 0.8]], (q) => {
      if (q.inner) return q.rad > 0.8 ? sk.tone('#aab4c1', 3, q.px, q.py) : hex('#20232c');
      const top = h - 2 - q.z;
      const base = top < 8 ? (Math.floor(top / 2.7) % 2 ? '#eef1f5' : '#d63a2f') : '#c3cbd6';
      return sk.tone(base, q.v - (top > 8 && q.z % 6 < 0.35 ? 0.9 : 0), q.px, q.py);
    }, { open: true });
    for (const z of [h * 0.45, h * 0.72]) {
      sk.vat(f, l, z, r * 1.35, 0.6, '#77849a', { cap: 'none', ribs: 'none', cast: false });
      ringRail(c, f, l, z + 0.6, r * 1.35, 1.8);
    }
    sk.ladder(f + r * 0.9, l, 2, h - 3, false);
    const [x, y] = kit.at(f, l, h);
    if (c.lit) c.emitters.push({ x: x - c.ox, y: y - c.oy - 2 });
    if (ck.on) body.set(x + 2, y, hex('#ef4444'));
  });
}
/** Esfera de gas a presión sobre patas arriostradas. */
function gasSphere(c, f, l, r) {
  const { kit, sk } = c;
  const R = r * 22.63;
  sk.contact(f, l, r * 0.85, 0.32);
  kit.prop(f, l, () => {
    const legs = 7;
    for (let i = 0; i < legs; i++) {
      const a = (i / legs) * Math.PI * 2 + 0.2;
      const [p, q] = [f + Math.cos(a) * r * 0.85, l + Math.sin(a) * r * 0.85];
      sk.wire(sk.P(p, q, 0), sk.P(p, q, R * 0.9), sk.rampOf('#9aa6b6')[i % 2 ? 1 : 2], 3);
    }
    const prof = [];
    for (let i = 0; i <= 14; i++) { const a = -1.35 + (i / 14) * 2.7; prof.push([R * 0.92 * (1 + Math.sin(a)), r * Math.cos(a)]); }
    sk.revolve(f, l, 3, prof, (q) => sk.tone(Math.abs(q.z - R * 0.92) < 0.9 ? '#2f6fd0' : '#e3e8ee', q.v - ((((q.ang * 6) / Math.PI) % 1 + 1) % 1 < 0.04 ? 0.7 : 0), q.px, q.py));
    sk.ladder(f + r * 0.9, l - r * 0.3, 0, R * 1.5, false);
  });
}
/** Cubeto de retención con depósitos de reactivos y sus tuberías. */
function chemBund(c, f0, l0, f1, l1) {
  const { kit, sk } = c;
  const [fm, lm] = [(f0 + f1) / 2, (l0 + l1) / 2];
  kit.fl(f0, f1, l0, l1, sk.slabs('#8f938f', 3, 0.7));
  sk.contactBox(f0, f1, l0, l1, 0.3);
  const wall = ramp('#c4bfb2');
  kit.prop(f0, l0, () => {
    kit.box(f0, f0 + 0.05, l0, l1, 0, 1.8, wall);
    kit.box(f0, f1, l0, l0 + 0.05, 0, 1.8, wall);
  });
  kit.prop(fm - 0.1, lm - 0.12, () => {
    sk.vat(f0 + 0.2, l0 + 0.22, 0.4, 0.13, 8, '#d3dae2', { cap: 'dome', ribs: 'rings', band: [0.4, 0.55, '#e0a52c'] });
    for (const l of [l1 - 0.42, l1 - 0.16]) {
      kit.box(f0 + 0.18, f0 + 0.23, l - 0.07, l + 0.07, 0, 2.6, ramp('#6b7686'));
      kit.box(f1 - 0.2, f1 - 0.15, l - 0.07, l + 0.07, 0, 2.6, ramp('#6b7686'));
      sk.pipe([[f0 + 0.17, l, 4], [f1 - 0.16, l, 4]], 2, '#c3ccd6', { flange: 7 });
    }
    sk.pipe([[f0 + 0.2, l0 + 0.38, 1.2], [f0 + 0.45, l0 + 0.38, 1.2], [f0 + 0.45, l1 - 0.16, 1.2]], 0.5, '#d9a51f');
  });
  kit.prop(f1, l1, () => {
    kit.box(f1 - 0.05, f1, l0, l1, 0, 1.8, wall);
    kit.box(f0, f1, l1 - 0.05, l1, 0, 1.8, wall);
  });
}
/** Bobina de cable de madera, tumbada de canto. */
function cableDrum(c, f, l) {
  const { kit, sk } = c;
  sk.contact(f, l, 0.12, 0.3);
  kit.prop(f, l, () => {
    sk.vat(f, l, 0, 0.13, 0.8, '#b98a4e', { cap: 'none', ribs: 'none', cast: false });
    sk.vat(f, l, 0.8, 0.09, 2.6, '#2c3340', { cap: 'none', ribs: 'corrugated', cast: false });
    sk.vat(f, l, 3.4, 0.13, 0.8, '#b98a4e', { cap: 'none', ribs: 'none' });
    const [x, y] = kit.at(f, l, 4.2);
    c.body.set(x, y - 1, hex('#5b3d20'));
  });
}
/** Cartel de peligro sobre un poste (lote «con señales»). */
export function warnSign(c, f, l) {
  const { kit, body, S, rich } = c;
  kit.prop(f, l, () => {
    const [x, y] = kit.at(f, l);
    body.rect(x, y - 6, 1, 6, STEEL.dark);
    if (!rich) {
      body.rect(x - 2, y - 9, 5, 3, hex('#facc15'));
      body.set(x, y - 8, hex('#1f2937'));
      return;
    }
    // triángulo amarillo con borde negro y rayo
    for (let j = 0; j < 14; j++) {
      const half = Math.round((j + 1) * 0.62);
      for (let i = -half; i <= half; i++) body.setPhys(x * S + 2 + i, (y - 10) * S + j + 2, half - Math.abs(i) < 1 || j > 12 ? hex('#23262f') : hex('#f6c62c'));
    }
    for (const [i, j] of [[1, 5], [0, 6], [0, 7], [-1, 8], [0, 8], [1, 8], [0, 9], [0, 10], [-1, 11]]) body.setPhys(x * S + 2 + i, (y - 10) * S + j + 2, hex('#23262f'));
  });
}
function water(c, frozen, tint = '#4a86b8') {
  return (u, v, z, x, y) => {
    if (frozen) return hash01(x >> 1, y, c.seed + 52) < 0.06 ? hex('#bfd7ea') : hex('#dbeafe');
    return hash01(x >> 1, y, c.seed + 50) < 0.06 ? hex('#a7cdee') : hex(tint);
  };
}

// ---------------------------------------------------------------------------
// Parque solar (3×3)
// ---------------------------------------------------------------------------

export function renderSolar(o) {
  const c = setup(o, 3, 30);
  c.closed = !!o.closed;
  c.lit = !o.suspended && !o.closed;
  const { kit, ck, pk, body, sk, rich } = c;
  const { at, sv, snowAt, fl, box, prop } = kit;
  const frozen = c.look.snow > 0.55;
  c.ground.floor(0, 3, 0, 3, 0, kit.lawnShade);
  fl(2.12, 2.9, 0.06, 2.94, sk.gravel('#c3b89f', 0.9)); // explanada de mantenimiento
  sk.tracks([[[2.9, 2.1], [2.2, 1.95], [2.2, 0.3]]], '#7a5f3e', 0.25, 0.16);
  if (c.kind !== 1) {
    // bajo las filas, grava clara y la zanja de los cables hasta el inversor
    for (let r = 0; r < (c.tier2 ? 4 : 3); r++) fl(0.33 + r * 0.42, 0.55 + r * 0.42, 0.4, 2.55, (u, v, z, x, y) => (c.kind === 2 ? null : sk.gravel('#b9b29c', 0.9)(u, v, z, x, y)));
    fl(0.3, 2.35, 2.6, 2.66, (u, v, z, x, y) => (snowAt(x, y, 0.8) ? null : (ck.fOf(u, v) * 9) % 1 < 0.12 ? hex('#59616e') : hex('#8a929e')));
  }
  if (c.kind === 1) {
    fl(0.3, 2.1, 0.25, 2.75, water(c, frozen));
    fl(0.25, 2.15, 0.2, 2.8, (u, v, z, x, y) => {
      const f = ck.fOf(u, v);
      const l = ck.lOf(u, v);
      return Math.min(f - 0.25, 2.15 - f, l - 0.2, 2.8 - l) < 0.06 ? (snowAt(x, y, 0.8) ? SNOW.light : hex('#8a7a55')) : null;
    });
  }
  // placas: filas que miran al sur (hacia la calle), cada una un plano inclinado sobre su soporte
  const tracker = c.tier3;
  const rows = c.tier2 ? 4 : 3;
  const perRow = c.tier2 ? 5 : 4;
  const panelH = c.kind === 2 ? 5 : 1.5;
  for (let r = 0; r < rows; r++) {
    const f = 0.45 + r * 0.42;
    for (let i = 0; i < perRow; i++) {
      const l = 0.45 + i * (2.1 / perRow) + (c.kind === 1 ? 0 : 0);
      const wl = 2.1 / perRow - 0.08;
      prop(f, l + wl / 2, () => {
        const z0 = panelH + (c.kind === 1 ? 0 : 0);
        const tilt = tracker ? 3.5 : 2.5;
        if (c.kind === 1) {
          // flotadores blancos sobre el agua
          box(f - 0.16, f + 0.16, l, l + wl, 0, 0.7, ramp('#f1f5f9'), { top: ck.roofTop(ramp('#f1f5f9')) });
        }
        // patas
        for (const ll of [l + 0.05, l + wl - 0.05]) {
          const [x, y] = at(f + 0.05, ll);
          body.rect(x, y - Math.round(z0 + 1), 1, Math.round(z0 + 1), STEEL.dark);
        }
        body.surface([sv(f - 0.14, l, z0 + tilt), sv(f - 0.14, l + wl, z0 + tilt), sv(f + 0.14, l + wl, z0), sv(f + 0.14, l, z0)], (u, v, z, x, y) => {
          if (snowAt(x, y, 1.1, 7)) return SNOW.light;
          const a = (ck.lOf(u, v) - l) * 16;
          const b = (ck.fOf(u, v) - (f - 0.14)) * 16;
          if (rich) {
            // marco de aluminio, células con sus hilos y el cielo reflejado en diagonal
            const e = Math.min(a, wl * 16 - a, b, 4.48 - b);
            if (e < 0.22) return hex('#dbe3ec');
            const [ca, cb] = [a % 1.12, b % 1.12];
            if (ca < 0.14 || cb < 0.14) return hex('#5a76b8');
            const d = ((a + b * 1.4 + i * 3) % 12 + 12) % 12;
            let col = mix(hex('#152c66'), hex('#2f56a8'), 1 - b / 4.5);
            if (d < 1.8) col = mix(col, hex('#cfe4ff'), 0.6);
            else if (d < 4) col = mix(col, hex('#7fa6e0'), 0.3);
            return Math.abs(ca - 0.62) < 0.07 ? mix(col, hex('#8fa9da'), 0.35) : col;
          }
          if (a % 2.6 < 0.35 || b % 2.2 < 0.35) return hex('#94a3b8');
          return (x + y) % 6 === 0 ? hex('#3b5bdb') : hex('#1e3a8a');
        });
      });
    }
  }
  if (c.kind === 2 && !frozen) {
    // ovejas pastando bajo las placas
    for (let i = 0; i < 4; i++) {
      const f = 0.6 + hash01(i, 1, c.seed + 89) * 1.3;
      const l = 0.5 + hash01(i, 2, c.seed + 89) * 2.0;
      prop(f, l, () => {
        const [x, y] = at(f, l);
        body.rect(x - 2, y - 3, 4, 2, hex('#f1f5f9'));
        body.set(x - 2, y - 1, hex('#334155'));
        body.set(x + 1, y - 1, hex('#334155'));
        body.rect(i % 2 ? x + 2 : x - 3, y - 3, 1, 2, hex('#334155'));
      });
    }
  }
  // caseta del inversor y baterías
  const cab = { key: 1, F0: 2.3, F1: 2.65, L0: 2.35, L1: 2.85, h: 6, floorH: 6, wall: ramp('#e2e8f0'), tex: 'panel', win: 'none', frame: STEEL, cornice: ramp('#e5e7eb'), roofColor: ramp('#94a3b8'), feats: [] };
  cab.feats.push({ face: 'front', p0: 2.5, p1: 2.7, z0: 0, z1: 4.5, draw: (p, z, dk) => (z > 3.2 ? (ck.on ? hex('#fde68a') : hex('#94a3b8')) : dk ? ramp('#64748b').dark : ramp('#64748b').mid) });
  if (ck.on) kit.lightPool(2.8, 2.6, 10, 0.35); // farol sobre la puerta del inversor
  sk.contactBox(2.3, 2.65, 2.35, 2.85);
  prop(2.45, 2.6, () => { ck.block(cab); sk.turbine(2.42, 2.5, 6, 0.06); });
  if (c.tier2) transformer(c, 2.5, 2.15, 0.1);
  // estación meteorológica
  prop(0.25, 0.3, () => {
    sk.wire(sk.P(0.25, 0.3, 0), sk.P(0.25, 0.3, 11), hex('#8a96a8'), 2);
    const [tx, ty] = kit.at(0.25, 0.3, 11);
    c.body.rect(tx, ty - 2, 1, 2, hex('#8a96a8'));
    sk.wire(sk.P(0.25, 0.18, 10.5), sk.P(0.25, 0.42, 10.5), hex('#c3ccd6'), 1);
    sk.vat(0.25, 0.42, 9.6, 0.04, 1.6, '#eef2f6', { cap: 'none', ribs: 'corrugated', cast: false });
    sk.vat(0.25, 0.18, 10.5, 0.03, 1, '#2b3040', { cap: 'dome', ribs: 'none', cast: false });
  });
  for (let i = 0; i < (c.tier2 ? (c.tier3 ? 3 : 2) : 1); i++) sk.contactBox(2.3, 2.62, 0.4 + i * 0.6, 0.9 + i * 0.6);
  const batteries = c.tier2 ? (c.tier3 ? 3 : 2) : 1;
  for (let i = 0; i < batteries; i++) {
    const l = 0.4 + i * 0.6;
    prop(2.45, l + 0.25, () => {
      // contenedor de baterías: chapa ondulada, puertas con rejilla y dos ventiladores en el techo
      const skin = (dk, q0) => (u, v, z, x, y) => {
        const q = ((c.front === 'u') === dk ? ck.lOf(u, v) - l : ck.fOf(u, v) - 2.3) * 16;
        if (z < 0.5) return hex('#4a5566');
        if (z > 3.9 && z < 4.5) return sk.tone('#2f9e6a', dk ? 1.3 : 2.4, x, y);
        if (q0 && Math.abs((q % 4) - 2) < 1.2 && z > 1 && z < 3.4) return sk.tone('#7f8b9c', (z * 2.4) % 1 < 0.45 ? 0.6 : dk ? 1.6 : 2.6, x, y);
        return sk.tone('#e3e8ee', (dk ? 1.3 : 2.5) - ((q % 0.8 + 0.8) % 0.8 < 0.3 ? 0.6 : 0), x, y);
      };
      box(2.3, 2.62, l, l + 0.5, 0, 5, ramp('#f1f5f9'), { left: skin(false, c.front !== 'u'), right: skin(true, c.front === 'u'), top: (u, v, z, x, y) => {
        if (snowAt(x, y, 1)) return SNOW.light;
        const ll = ck.lOf(u, v) - l;
        const cl = ll < 0.25 ? l + 0.125 : l + 0.375;
        return Math.abs(ck.fOf(u, v) - 2.46) < 0.1 && Math.abs(ck.lOf(u, v) - cl) < 0.1 ? sk.fanTop(2.46, cl, 0.1)(u, v, z, x, y) : sk.tone('#e3e8ee', (ll * 16) % 1 < 0.2 ? 2.2 : 3.2, x, y);
      } });
      // piloto de carga de las baterías
      const [x, y] = at(2.62, l + 0.1, 3);
      body.set(x, y, ck.on ? hex('#4ade80') : hex('#166534'));
    });
  }
  fenceRing(c, 0.1, 2.75, 0.1, 2.92, [1.95, 2.85]);
  if (c.lot === 1) pk.lamp(2.65, 1.9, 11);
  if (c.lot === 2) kit.tree(2.55, 0.25, 3, false);
  if (c.lot === 3) warnSign(c, 2.6, 1.6);
  kit.drawProps(() => true);
  return ck.finish(c.W, c.H, c.ox, c.oy, c.emitters, 10);
}

// ---------------------------------------------------------------------------
// Central eléctrica y subestación (5×5)
// ---------------------------------------------------------------------------

export function renderPowerPlant(o) {
  const c = setup(o, 5, 70);
  c.closed = !!o.closed;
  c.lit = !o.suspended && !o.closed;
  const { kit, ck, pk, body, sk, rich } = c;
  const { snowAt, fl, box, prop, lightPool } = kit;
  const frozen = c.look.snow > 0.55;
  c.ground.floor(0, 5, 0, 5, 0, sk.slabs('#b4b7bd', 1.6, 0.95));
  for (const [f, l] of [[2.55, 2.9], [2.6, 1.0], [4.3, 1.7], [1.2, 4.6]]) sk.drain(f, l);
  sk.stain(3.2, 1.2, 0.3, '#2b2a33', 0.22);
  sk.stain(2.45, 4.2, 0.35, '#6b5a3c', 0.2);
  sk.tracks([[[4.7, 1.9], [3.7, 1.9], [3.0, 1.6], [2.5, 0.9]]], '#3b3a44', 0.16, 0.18);
  // subestación: grava dentro de la valla
  fl(2.7, 4.6, 2.6, 4.75, sk.gravel('#c2b9a6', 1));
  // plaza de carga pintada delante del portón
  fl(2.3, 3.35, 0.55, 1.45, (u, v, z, x, y) => {
    if (snowAt(x, y, 0.6)) return null;
    const [f, l] = [ck.fOf(u, v), ck.lOf(u, v)];
    if (c.kind === 1) return null;
    return Math.min(f - 2.3, 3.35 - f, l - 0.55, 1.45 - l) < 0.03 || ((f + l) * 4) % 1 < 0.1 ? hex('#e8bd3a') : null;
  });
  if (c.kind === 1) {
    // canal de la hidroeléctrica que cruza la parcela, con cajeros de hormigón
    fl(0.2, 4.72, 0.22, 1.03, sk.slabs('#cfcabd', 2, 0.9));
    fl(0.2, 4.72, 0.3, 0.95, (u, v, z, x, y) => {
      const f = ck.fOf(u, v);
      const l = ck.lOf(u, v);
      if (frozen) return water(c, true)(u, v, z, x, y);
      if (l < 0.37) return sk.tone('#7d8a86', 0.8, x, y); // pared mojada
      const run = hash01(Math.floor(l * 60), Math.floor(f * 5 - l * 2), c.seed + 16);
      const fury = Math.max(0, 1 - (f - 2.55) / 1.3);
      if (f > 2.5 && run < 0.12 + fury * 0.75) return mix(hex('#4f8fc0'), hex('#f4fbff'), 0.35 + fury * 0.6);
      return water(c, false, l < 0.5 ? '#2f6796' : '#3f7fb2')(u, v, z, x, y);
    });
  }
  fl(4.72, 5, 0, 5, kit.pave(ramp('#d6d0c4'), (u, v) => (ck.lOf(u, v) * 3) % 1 < 0.07, 0.9));

  // nave de turbinas: zócalo, ventanales altos de taller y franja de color de la compañía
  const accent = ['#2f6fd0', '#1f8a9a', '#3f9a53'][c.kind];
  const Hall = {
    key: 1, F0: 0.45, F1: 2.25, L0: c.kind === 1 ? 1.1 : 0.4, L1: 2.45, h: 13, floorH: 10, wall: ramp('#d3d0c8'), tex: 'concrete', win: 'tall', pitch: 5,
    frame: ramp('#4f5f76'), cornice: ramp('#eceae4'), roofColor: ramp('#a3aab4'), feats: [], bands: [[0, 1.4, hex('#8f8c85')], [10.4, 12, hex(accent)]],
  };
  const gate = [Hall.L0 + (c.kind === 1 ? 0.15 : 0.35), Hall.L0 + (c.kind === 1 ? 0.7 : 0.95)];
  Hall.feats.push({ face: 'front', p0: gate[0], p1: gate[1], z0: 0, z1: 8.4, draw: (p, z, dk, ft) => (z > 7.4 ? sk.hazard(p * 1.4) : ck.garage(STEEL, false)(p, z, dk, { ...ft, z1: 7.4 })) });
  Hall.feats.push({ face: 'front', p0: Hall.L1 - 0.42, p1: Hall.L1 - 0.22, z0: 0, z1: 5, draw: ck.gdoor(STEEL) });
  if (c.tier3) Hall.solar = [0.6, 2.1, Hall.L0 + 0.15, Hall.L1 - 0.6];
  if (c.kind === 1) prop(0.1, 0.1, () => {
      // embalse detrás y presa: compuertas con cortinas de agua, pasarela y mecanismos de izado
      const face = (level) => (u, v, z, x, y) => {
        const p = (ck.lOf(u, v) - 0.22) * 16;
        const m = p % 4.4;
        if (z < 9 && m > 0.7 && m < 3.9 && p < 13.4) {
          if (z > 6.4) return sk.tone('#4a5a70', level + ((z * 1.2) % 1 < 0.3 ? -0.8 : 0.6), x, y);
          if (frozen) return hex('#dbeafe');
          return mix(hex('#5fa0cc'), hex('#ffffff'), 0.3 + 0.6 * hash01(Math.floor(p * 5), Math.floor(z * 0.6), c.seed + 17));
        }
        return sk.tone('#c4c1b8', level - (z % 4 < 0.25 ? 0.6 : 0) - (z < 3 ? 0.6 : 0), x, y);
      };
      box(0.2, 1.8, 0.2, 1.05, 0, 10.5, ramp('#c4c1b8'), { top: (u, v, z, x, y) => {
        const [f, l] = [ck.fOf(u, v), ck.lOf(u, v)];
        return Math.min(f - 0.2, l - 0.2, 1.05 - l) < 0.06 ? (snowAt(x, y, 1) ? SNOW.light : sk.tone('#c4c1b8', 3, x, y)) : water(c, frozen, '#2f6796')(u, v, z, x, y);
      } });
      box(1.8, 2.55, 0.2, 1.05, 0, 13, ramp('#c4c1b8'), {
        left: (u, v, z, x, y) => (c.front === 'u' ? sk.tone('#c4c1b8', 2.4 - (z % 4 < 0.25 ? 0.7 : 0), x, y) : face(2.4)(u, v, z, x, y)),
        right: (u, v, z, x, y) => (c.front === 'u' ? face(1.4)(u, v, z, x, y) : sk.tone('#c4c1b8', 1.3 - (z % 4 < 0.25 ? 0.7 : 0), x, y)),
        top: (u, v, z, x, y) => (snowAt(x, y, 1) ? SNOW.light : sk.tone('#c4c1b8', (ck.lOf(u, v) * 5) % 1 < 0.05 ? 1.6 : 3, x, y)),
      });
      for (const l of [0.36, 0.64, 0.91]) box(2.3, 2.4, l - 0.06, l + 0.06, 13, 15.6, ramp('#e0a52c'));
      sk.catwalk([2.5, 0.22, 13], [2.5, 1.03, 13], 0.02);
    for (const f of [1.9, 2.5]) sk.wire(sk.P(f, 1.05, 13), sk.P(f, 1.05, 15.6), hex('#8a96a8'), 1);
    sk.wire(sk.P(1.85, 1.05, 15.6), sk.P(2.52, 1.05, 15.6), hex('#a7b2c0'), 1);
  });
  sk.contactBox(Hall.F0, Hall.F1, Hall.L0, Hall.L1);
  prop(Hall.F0 + 0.2, Hall.L0 + 0.2, () => {
    ck.block(Hall);
    // lucernarios corridos sobre la cubierta y extractores
    if (!c.tier3) for (let f = Hall.F0 + 0.3; f < Hall.F1 - 0.45; f += 0.45) {
      box(f, f + 0.2, Hall.L0 + 0.2, Hall.L1 - 0.5, Hall.h, Hall.h + 1.6, ramp('#e2e6ec'), {
        top: (u, v, z, x, y) => {
          if (snowAt(x, y, 1.1)) return SNOW.light;
          const [a, b] = [(ck.lOf(u, v) - Hall.L0 - 0.2) * 16, (ck.fOf(u, v) - f) * 16];
          if (a % 3 < 0.3 || Math.min(b, 3.2 - b) < 0.35) return hex('#eef1f5');
          return ((a + b * 1.6) % 11) < 2 ? hex('#e6f5ff') : ck.glassAt(0);
        },
      });
    }
    for (const f of [0.75, 1.2]) sk.turbine(f, Hall.L1 - 0.22, Hall.h, 0.1);
    ck.hvac(1.9, Hall.L1 - 0.25, Hall.h, 0.15);
  });
  // refrigeración, chimeneas o obra hidráulica, siempre unidas a la nave por tuberías
  if (c.kind === 0) {
    coolingTower(c, 0.95, 3.45, 0.58, 34);
    if (c.tier2) coolingTower(c, 1.95, 3.95, 0.5, 29);
    prop(1.3, 2.75, () => { for (const df of [0, 0.16]) sk.pipe([[1.2 + df, 2.45, 7], [1.2 + df, 2.95 + df * 0.4, 7]], 1.25, '#a9b5c4', { flange: 4, legs: 0.35 }); });
  } else if (c.kind === 1) {
    const V = { key: 3, F0: 0.45, F1: 1.35, L0: 2.95, L1: 4.4, h: 8, floorH: 8, wall: ramp('#d3d0c8'), tex: 'concrete', win: 'tall', pitch: 5, frame: ramp('#4f5f76'), cornice: ramp('#eceae4'), roofColor: ramp('#a3aab4'), feats: [], bands: [[6, 7.2, hex(accent)]] };
    sk.contactBox(V.F0, V.F1, V.L0, V.L1);
    prop(V.F0 + 0.2, V.L0 + 0.2, () => { ck.block(V); ck.hvac(0.8, 3.3, V.h, 0.15); ck.hvac(0.8, 3.75, V.h, 0.15); sk.turbine(1.1, 4.1, V.h, 0.09); });
    sk.contact(1.95, 3.35, 0.3);
    prop(1.95, 3.35, () => {
      sk.vat(1.95, 3.35, 0, 0.3, c.tier2 ? 20 : 16, '#c9c4b8', { cap: 'dome', ribs: 'concrete', band: [0.8, 0.9, accent] });
      sk.ladder(2.24, 3.25, 0, c.tier2 ? 22 : 18);
    });
    prop(1.95, 2.8, () => sk.pipe([[1.95, 2.45, 3], [1.95, 3.05, 3]], 2, '#6f9fb8', { flange: 4 }));
  } else {
    // caldera de recuperación con sus conductos, chimeneas y esferas de gas
    sk.contactBox(0.5, 1.45, 2.65, 3.1);
    prop(0.7, 2.8, () => {
      box(0.5, 1.45, 2.65, 3.1, 0, 11, ramp('#b4bdc9'), {
        left: (u, v, z, x, y) => sk.tone('#b4bdc9', 2.4 - ((ck.fOf(u, v) * 16) % 2.4 < 0.4 || z % 3.6 < 0.35 ? 0.9 : 0), x, y),
        right: (u, v, z, x, y) => sk.tone('#b4bdc9', 1.4 - ((ck.lOf(u, v) * 16) % 2.4 < 0.4 || z % 3.6 < 0.35 ? 0.9 : 0), x, y),
        top: ck.roofTop(ramp('#b4bdc9')),
      });
      sk.pipe([[1.2, 2.45, 9], [1.2, 2.7, 9]], 2, '#8d9aab', { flange: 3 });
    });
    stack(c, 0.75, 2.86, 37, 0.12);
    if (c.tier2) stack(c, 1.2, 2.88, 37, 0.12);
    gasSphere(c, 0.85, 4.05, 0.36);
    if (c.tier2) gasSphere(c, 1.75, 4.3, 0.3);
    prop(1.8, 3.4, () => sk.pipe([[0.95, 3.75, 2], [1.65, 3.75, 2], [1.65, 2.47, 2]], 0.8, '#e0a52c', { flange: 5, legs: 0.5 }));
  }
  if (!c.tier2 && c.kind !== 1) chemBund(c, 1.72, 3.2, 2.42, 4.5);
  if (c.tier2 && c.kind !== 1) chemBund(c, 2.75, 1.65, 3.4, 2.4);
  // subestación con transformadores, pórtico, torre de alta tensión y cables
  fenceRing(c, 2.7, 4.6, 2.6, 4.75, [3.4, 3.9]);
  const tr = [transformer(c, 3.35, 3.05), transformer(c, 3.35, 4.3)];
  if (c.tier2) transformer(c, 4.2, 3.0);
  const g1 = gantry(c, 2.95, 2.8, 3.35, 13);
  const g2 = gantry(c, 2.95, 4.0, 4.55, 13);
  const p1 = pylon(c, 3.95, 3.7, 27);
  lines(c, [[2.26, 2.0, 9.4], [2.26, 2.15, 9.4], [2.26, 2.3, 9.4]], g1, 3);
  lines(c, g1, tr[0], 1.5, '#a5562b');
  lines(c, g2, tr[1], 1.5, '#a5562b');
  lines(c, tr[0], [p1[0], p1[2]], 2.5);
  lines(c, tr[1], [p1[1], p1[3]], 2.5);
  if (c.tier2) {
    const p2 = pylon(c, 4.35, 2.2, 27);
    lines(c, p1, p2, 4);
    if (c.tier3) lines(c, p2, pylon(c, 4.35, c.kind === 1 ? 1.25 : 0.6, 27), 4);
  }
  if (c.tier3) {
    for (const [f, l, h] of c.kind === 1 ? [[3.3, 1.45, 36], [0.25, 4.72, 32]] : [[3.75, 0.35, 36], [3.75, 1.45, 32]]) windTurbine(c, f, l, h);
  }
  // vehículo de mantenimiento, bobinas y topes
  if (c.kind !== 1) {
    if (!ck.night || c.lit) kit.car(2.85, 1.0, '#f3f5f8');
    for (const [f, l] of [[2.4, 0.62], [2.4, 1.5], [3.42, 0.5], [3.42, 1.5]]) prop(f, l, () => sk.bollard(f, l));
  }
  if (c.tier3 !== true) {
    const q = c.kind === 1 ? 0.75 : 0;
    cableDrum(c, 4.35, 0.6 + q);
    cableDrum(c, 4.35, 0.95 + q);
    prop(4.05, 0.6 + q, () => sk.pallets(4.05, 0.6 + q, 3));
  }
  if (!ck.night) for (const [f, l] of [[2.5, 1.75], [3.0, 3.7], [3.75, 2.1], [1.6, 4.75]]) kit.customer(f, l, { hat: '#f6c62c', shirt: f < 3 ? '#f07a1f' : '#d3e04a' }, 0.6);
  warnSign(c, 4.62, 2.95);
  warnSign(c, 4.62, 4.4);
  if (ck.on) { lightPool(2.45, 1.4, 16, 0.35); lightPool(3.6, 3.6, 14, 0.25); }
  if (c.lot === 1 || c.tier2) pk.lamp(4.6, 2.4, 13);
  if (c.lot === 2) { kit.tree(4.5, 0.3, 4, false); kit.tree(4.55, 4.85, 4, false); }
  if (c.lot === 3) { warnSign(c, 3.2, 4.78); warnSign(c, 4.55, 4.1); }
  kit.drawProps(() => true);
  return ck.finish(c.W, c.H, c.ox, c.oy, c.emitters, 40);
}

// ---------------------------------------------------------------------------
// Torre de agua (2×2)
// ---------------------------------------------------------------------------

export function renderWaterTower(o) {
  const c = setup(o, 2, 60);
  c.closed = !!o.closed;
  c.lit = !o.suspended && !o.closed;
  const { kit, ck, pk, body, sk, rich } = c;
  const { at, fl, prop } = kit;
  c.ground.floor(0, 2, 0, 2, 0, kit.lawnShade);
  fl(0.32, 1.72, 0.32, 1.78, sk.gravel('#c3b89f', 0.95));
  fl(1.6, 2, 0.72, 1.08, sk.slabs('#cfcabd', 3, 0.95));
  const tall = c.tier2 ? 1.2 : 1;
  const beacon = (x, y) => body.set(x, y, ck.on ? hex('#ef4444') : hex('#c23b33'));
  // caseta de bombas
  const pump = { key: 1, F0: 1.2, F1: 1.6, L0: 1.2, L1: 1.75, h: 6, floorH: 6, wall: ramp(c.kind === 2 ? '#a3533f' : '#d9d3c4'), tex: c.kind === 2 ? 'brick' : 'concrete', win: 'none', frame: STEEL, cornice: ramp('#e5e7eb'), roofColor: ramp('#7b8696'), feats: [], solar: c.tier3 ? [1.25, 1.55, 1.25, 1.7] : null };
  pump.feats.push({ face: 'front', p0: 1.45, p1: 1.65, z0: 0, z1: 4.6, draw: (p, z, dk) => (z > 4.1 ? STEEL.mid : ck.on && z > 2.6 ? hex('#fde68a') : sk.tone('#2f6fa8', (dk ? 1.3 : 2.3) - (Math.abs(p - 1.55) < 0.008 ? 1 : 0), 0, 0)) });
  pump.feats.push({ face: 'front', p0: 1.25, p1: 1.4, z0: 2, z1: 4.4, draw: (p, z, dk) => sk.tone('#8d99a9', (z * 2) % 1 < 0.45 ? 0.5 : dk ? 1.7 : 2.7, 0, 0) });
  sk.contactBox(1.2, 1.6, 1.2, 1.75);
  prop(1.4, 1.5, () => { ck.block(pump); if (!c.tier3) sk.turbine(1.35, 1.35, 6, 0.06); });
  const fc = 0.82;
  const lc = 0.85;
  if (c.kind === 0) {
    // depósito de acero sobre cuatro patas arriostradas, con tubería central y pasarela en anillo
    const legH = 27 * tall;
    const r = 0.42;
    sk.contact(fc, lc, 0.12, 0.3);
    prop(fc, lc, () => {
      for (const [df, dl] of [[-1, -1], [-1, 1], [1, -1]]) kit.box(fc + df * 0.3 - 0.05, fc + df * 0.3 + 0.05, lc + dl * 0.3 - 0.05, lc + dl * 0.3 + 0.05, 0, 1.4, ramp('#b9b3a6'));
      sk.revolve(fc, lc, 0, [[0, 0.09], [2, 0.09], [2.01, 0.055], [legH, 0.055]], (q) => sk.tone('#8fa3b8', q.v - (q.z % 7 < 0.5 ? 0.8 : 0), q.px, q.py));
      kit.box(fc + 0.25, fc + 0.35, lc + 0.25, lc + 0.35, 0, 1.4, ramp('#b9b3a6'));
      sk.lattice(fc, lc, 1, legH, 0.3, 0.25, '#93a6ba', 9, 4);
      // cubeta: fondo abombado, cuerpo con anillos remachados y tejado cónico
      const h = 9 * tall;
      sk.revolve(fc, lc, legH - 3, [[0, r * 0.35], [1.2, r * 0.72], [2.6, r * 0.93], [4, r], [4 + h, r], [4.01 + h, r * 1.06], [4.7 + h, r * 1.06], [9.6 + h, r * 0.12], [10.6 + h, r * 0.1]], (q) => {
        if (q.z > 4 + h) return sk.tone('#6f8fae', q.v + ((((q.ang * 8) / Math.PI) % 1 + 1) % 1 < 0.07 ? -0.8 : 0.1), q.px, q.py);
        let v = q.v - (q.z < 3.5 ? 0.7 : 0);
        const ring = (q.z - 4) % (h / 2);
        if (q.z > 3.9 && ring < 0.35) v -= 0.9;
        else if (rich && ring < 1 && (((q.ang * 34) / Math.PI) % 1 + 1) % 1 < 0.25 && ring > 0.6) v -= 0.5; // remaches
        const stripe = q.z > 4 + h * 0.36 && q.z < 4 + h * 0.66;
        let col = sk.tone(stripe ? '#2f77b8' : '#d5dde5', v, q.px, q.py);
        const run = hash01(Math.floor(q.ang * 10), 4, c.seed + 75);
        if (rich && run < 0.25 && q.z < 4 + h * (0.4 + run)) col = mix(col, hex('#8a4a24'), 0.16);
        return col;
      });
      ringRail(c, fc, lc, legH + 1, r + 0.04, 2.4, '#c3ccd6');
      sk.ladder(fc + 0.3, lc + 0.06, 1, legH + h + 2);
      const [x, y] = at(fc, lc, legH + h + 7);
      beacon(x, y - 1);
    });
  } else if (c.kind === 1) {
    // torre hongo de hormigón: fuste estriado que se abre en copa
    const colH = 20 * tall;
    const r = 0.5;
    const cup = 11 * tall;
    sk.contact(fc, lc, 0.24);
    prop(fc, lc, () => {
      sk.revolve(fc, lc, 0, [[0, 0.24], [1, 0.24], [1.01, 0.17], [colH * 0.8, 0.13], [colH, 0.16], [colH + cup * 0.3, r * 0.66], [colH + cup * 0.55, r * 0.95], [colH + cup * 0.62, r], [colH + cup * 0.92, r], [colH + cup, r * 0.95], [colH + cup + 2.6, r * 0.2]], (q) => {
        const on = q.z > colH + cup * 0.62 && q.z < colH + cup * 0.92;
        const rib = (((q.ang * 12) / Math.PI) % 1 + 1) % 1;
        let v = q.v + (rib < 0.14 && q.z < colH + cup * 0.6 ? -0.7 : rib < 0.3 && q.z < colH + cup * 0.6 ? 0.35 : 0);
        if (q.z > colH && q.z < colH + cup * 0.5) v -= 0.6;
        if (on) {
          // mirador corrido con el color del agua
          const m = (((q.ang * 9) / Math.PI) % 1 + 1) % 1;
          return m < 0.1 ? sk.tone('#e9e6de', v, q.px, q.py) : c.tier3 && ck.on ? hex('#7dd3fc') : sk.tone('#3f86b8', v + (m < 0.3 ? 1.2 : 0), q.px, q.py);
        }
        return sk.tone('#d9d5ca', v, q.px, q.py);
      });
      kit.box(fc + 0.12, fc + 0.24, lc - 0.08, lc + 0.08, 0, 4.6, ramp('#d9d5ca'), { [c.front === 'u' ? 'right' : 'left']: () => hex('#3f5f80') });
      ringRail(c, fc, lc, colH + cup, r * 0.93, 2, '#c3ccd6');
      const [x, y] = at(fc, lc, colH + cup + 2);
      body.rect(x, y - 5, 1, 5, STEEL.mid);
      beacon(x, y - 6);
    });
  } else {
    // torre clásica de ladrillo: arquerías ciegas, cornisa de piedra y tejado cónico de pizarra
    const h = 25 * tall;
    const r = 0.33;
    sk.contact(fc, lc, r * 1.1);
    prop(fc, lc, () => {
      sk.revolve(fc, lc, 0, [[0, r * 1.14], [2, r * 1.14], [2.01, r], [h - 7, r * 0.94], [h - 6, r * 1.2], [h - 5.4, r * 1.2], [h - 5.39, r * 1.12], [h, r * 1.12], [h + 0.01, r * 1.3], [h + 0.8, r * 1.3], [h + 13, r * 0.06], [h + 14, r * 0.05]], (q) => {
        if (q.z > h) {
          const row = Math.floor((q.z - h) / 1.3);
          const k = (((q.ang * 18) / Math.PI + (row % 2) * 0.5) % 1 + 1) % 1;
          return sk.tone('#4f6076', q.v + ((q.z - h) % 1.3 < 0.3 ? -0.8 : 0) + (rich && k < 0.12 ? -0.5 : 0) + (hash01(row, Math.floor((q.ang * 18) / Math.PI), c.seed) - 0.5) * 0.5, q.px, q.py);
        }
        if (q.z < 2 || (q.z > h - 6.2 && q.z < h - 5.2) || q.z > h - 0.8) return sk.tone('#ded5c0', q.v, q.px, q.py);
        const bay = (((q.ang * 4) / Math.PI) % 1 + 1) % 1;
        const w = Math.abs(bay - 0.5);
        // ventanas en arco: alternas en el fuste y seguidas en la cuba
        const inWin = (z0, hh, half) => q.z > z0 && q.z < z0 + hh && w < half * (q.z > z0 + hh - 1.2 ? Math.sqrt(Math.max(0, 1 - ((q.z - z0 - hh + 1.2) / 1.2) ** 2)) : 1);
        const rows = [h - 4.4, 7 * tall, 14 * tall];
        for (let i = 0; i < 3; i++) {
          if (i && (Math.floor((q.ang * 4) / Math.PI) + i) % 2) continue;
          if (inWin(rows[i], 3.4, 0.17)) return ck.on ? hex('#fde68a') : sk.tone('#33465f', w < 0.03 ? 3 : q.v - 0.2, q.px, q.py);
          if (rich && inWin(rows[i] - 0.4, 4.3, 0.24)) return sk.tone('#ded5c0', q.v, q.px, q.py);
        }
        const row = Math.floor(q.z / 1.1);
        const brick = (((q.ang * 20) / Math.PI + (row % 2) * 0.5) % 1 + 1) % 1;
        const joint = q.z % 1.1 < 0.24 || brick < 0.1;
        return sk.tone('#a9553f', q.v + (rich ? (joint ? 0.7 : (hash01(row, Math.floor((q.ang * 20) / Math.PI + (row % 2) * 0.5), c.seed + 3) - 0.5) * 0.9) : 0), q.px, q.py);
      });
      const [x, y] = at(fc, lc, h + 13);
      body.rect(x, y - 4, 1, 4, STEEL.light);
      beacon(x, y - 5);
    });
  }
  // tubería de impulsión con codo, brida y válvula de volante
  prop(1.12, 1.25, () => {
    sk.pipe([[fc, 1.42, 1.8], [1.2, 1.42, 1.8]], 0.9, '#3f7fb2', { flange: 4 });
    sk.pipe([[fc, lc + 0.1, 1.8], [fc, 1.42, 1.8]], 0.9, '#3f7fb2', { flange: 4 });
    const [x, y] = at(1.0, 1.42, 3.6);
    body.rect(x, y - 1, 1, 2, STEEL.dark);
    body.rect(x - 1, y - 2, 3, 1, hex('#d63a2f'));
  });
  fenceRing(c, 0.1, 1.9, 0.1, 1.9, [0.7, 1.1]);
  if (c.lot === 2) kit.tree(1.75, 0.3, 3, false);
  if (c.lot === 1 || c.tier3) pk.lamp(1.8, 1.0, 10);
  if (c.lot === 3) warnSign(c, 1.8, 0.4);
  kit.drawProps(() => true);
  return ck.finish(c.W, c.H, c.ox, c.oy, c.emitters, 44);
}

// ---------------------------------------------------------------------------
// Potabilizadora (4×4)
// ---------------------------------------------------------------------------

export function renderWaterPlant(o) {
  const c = setup(o, 4, 34);
  c.closed = !!o.closed;
  c.lit = !o.suspended && !o.closed;
  const { kit, ck, pk, body, sk, rich } = c;
  const { at, snowAt, fl, box, prop, lightPool } = kit;
  const frozen = c.look.snow > 0.55;
  const conc = '#cbc7bc';
  // toma de agua al fondo, talud de piedra y explanada de hierba con calles de servicio
  c.ground.floor(0, 4, 0, 4, 0, (u, v, z, x, y) => {
    const f = ck.fOf(u, v);
    const edge = 0.4 + (rich ? (hash01(Math.floor(ck.lOf(u, v) * 9), 1, c.seed + 18) - 0.5) * 0.05 : 0);
    if (f < edge) return water(c, false, f < 0.16 ? '#2f6796' : f < 0.3 ? '#3f7fb2' : '#5a9cc4')(u, v, z, x, y);
    if (f < edge + 0.11) {
      if (snowAt(x, y, 0.8)) return SNOW.light;
      const n = hash01(Math.floor(ck.lOf(u, v) * 14), Math.floor(f * 18), c.seed + 19);
      return sk.tone('#9a9488', 1 + n * 2.4, x, y);
    }
    return kit.lawnShade(u, v, z, x, y);
  });
  const road = sk.slabs('#c9c5ba', 2.4, 0.95);
  fl(0.5, 3.74, 1.72, 2.1, road);
  fl(2.02, 2.2, 0.3, 1.72, road);
  fl(0.56, 1.3, 2.1, 2.85, road);
  fl(3.76, 4, 0, 4, kit.pave(ramp('#d6d0c4'), (u, v) => (ck.lOf(u, v) * 3) % 1 < 0.07, 0.9));
  sk.drain(1.6, 1.91);
  sk.drain(2.9, 1.91);

  /** Decantador circular: vaso de hormigón elevado, canal perimetral, puente giratorio y pasarela. */
  const H = 3.4;
  const basin = (f, l, r, tint) => {
    kit.blocked.push([f, l, r + 0.05]);
    fl(f - r - 0.12, f + r + 0.12, l - r - 0.12, l + r + 0.12, (u, v, z, x, y) => (Math.hypot(ck.fOf(u, v) - f, ck.lOf(u, v) - l) < r + 0.11 ? sk.gravel('#c3b89f', 0.95)(u, v, z, x, y) : null));
    sk.contact(f, l, r, 0.4);
    prop(f, l, () => {
      const ang = hash01(Math.round(f * 10), Math.round(l * 10), c.seed + 90) * 1.6 - 0.4;
      const arm = (q) => { const d = q.ang - ang; return Math.abs(Math.sin(d)) * q.rad; };
      sk.revolve(f, l, 0, [[0, r], [H, r]], (q) => {
        if (!q.cap) {
          const run = hash01(Math.floor(q.ang * 14), 2, c.seed + 76);
          const col = sk.tone(conc, q.v - (q.z > H - 0.8 ? -0.6 : 0) - ((((q.ang * 7) / Math.PI) % 1 + 1) % 1 < 0.05 ? 0.6 : 0), q.px, q.py);
          return rich && run < 0.3 ? mix(col, hex('#5f7a4a'), 0.22) : col;
        }
        if (q.rad > 0.93) return snowAt(q.px, q.py, 0.9) ? SNOW.light : sk.tone(conc, 3.4, q.px, q.py);
        const back = q.ang < 0; // la pared del fondo se ve por dentro
        if (q.rad > 0.86 && back) return sk.tone('#8f8d84', 1 + q.t * 0.4, q.px, q.py);
        if (frozen) return hash01(q.px >> 2, q.py, c.seed + 52) < 0.06 ? hex('#bfd7ea') : hex('#dbeafe');
        if (q.rad > 0.8 && q.rad < 0.835) return sk.tone(conc, 2.6, q.px, q.py); // vertedero dentado
        if (q.rad < 0.13) return sk.tone('#8b97a8', 2.4 - q.t, q.px, q.py);
        // agua: más clara hacia el borde, ondas que siguen al puente y estela
        const wave = Math.sin(q.rad * (rich ? 34 : 14) + q.ang * 2.2);
        let col = mix(hex(tint), hex('#bfe9ec'), Math.max(0, q.rad - 0.45) * 0.55 + (wave > 0.82 ? 0.22 : 0));
        if (q.rad > 0.835) col = mix(col, hex('#e9fbff'), 0.4);
        const trail = Math.cos(q.ang - ang + 0.35);
        if (trail > 0.86 && hash01(q.px >> 1, q.py, c.seed + 54) < 0.2) col = mix(col, WHITE.light, 0.5);
        if (arm(q) < 0.05 && Math.cos(q.ang - ang) > 0) col = mix(col, hex('#17324a'), 0.45);
        return col;
      });
      // puente giratorio con barandilla y su motor
      const [cf, cl] = c.front === 'u' ? [Math.sin(ang), Math.cos(ang)] : [Math.cos(ang), Math.sin(ang)];
      const [df, dl] = [(cf + cl) / Math.SQRT2 * 0.9, (cf - cl) / Math.SQRT2 * 0.9];
      sk.catwalk([f, l, H + 1.3], [f + df * r, l + dl * r, H + 1.3], 0.045);
      sk.vat(f, l, H, 0.05, 3.4, '#e0a52c', { cap: 'dome', ribs: 'none', cast: false });
      ringRail(c, f, l, H, r * 0.97, 1.9, '#c3ccd6');
      sk.ladder(f + r * 0.86, l - r * 0.5, 0, H + 1.5, false);
    });
  };
  /** Batería de filtros: vasos de hormigón con pasarela central y agua cada vez más limpia. */
  const filter = (f0, f1, l0, l1, tint) => {
    kit.blocked.push([(f0 + f1) / 2, (l0 + l1) / 2, 0.36]);
    sk.contactBox(f0, f1, l0, l1);
    prop((f0 + f1) / 2, (l0 + l1) / 2, () => {
      const wall = (level) => (u, v, z, x, y) => sk.tone(conc, level - (z > 2.3 ? -0.6 : 0) - (z < 0.6 ? 0.7 : 0), x, y);
      box(f0, f1, l0, l1, 0, 3, ramp(conc), {
        left: wall(2.2),
        right: wall(1.2),
        top: (u, v, z, x, y) => {
          const f = ck.fOf(u, v);
          const l = ck.lOf(u, v);
          const e = Math.min(f - f0, f1 - f, l - l0, l1 - l);
          const mid = Math.abs(f - (f0 + f1) / 2);
          if (e < 0.045 || mid < 0.03) return snowAt(x, y, 0.8) ? SNOW.light : sk.tone(conc, 3.3, x, y);
          if (f - f0 < 0.09 || l - l0 < 0.09 || (f > (f0 + f1) / 2 && mid < 0.075)) return sk.tone('#7f8a86', 1, x, y);
          if (frozen) return water(c, true)(u, v, z, x, y);
          const n = hash01(Math.floor(u * 40), Math.floor(v * 40), c.seed + 55);
          return n < 0.16 ? mix(hex(tint), hex('#ffffff'), 0.55) : (l * 9) % 1 < 0.12 ? mix(hex(tint), hex('#173a55'), 0.3) : hex(tint);
        },
      });
      const lm = l1 - 0.03;
      sk.wire(sk.P(f0, lm, 5), sk.P(f1, lm, 5), hex('#c3ccd6'), 1);
      for (let k = 0; k <= 4; k++) { const f = f0 + ((f1 - f0) * k) / 4; sk.wire(sk.P(f, lm, 3), sk.P(f, lm, 5), hex('#8a96a8'), 1); }
      box((f0 + f1) / 2 - 0.05, (f0 + f1) / 2 + 0.05, (l0 + l1) / 2 - 0.05, (l0 + l1) / 2 + 0.05, 3, 5, ramp('#3f7fb2'));
    });
  };
  /** Válvula de volante sobre una tubería. */
  const valve = (f, l, z) => prop(f + 0.05, l + 0.05, () => {
    const [x, y] = at(f, l, z);
    body.rect(x, y - 2, 1, 2, STEEL.dark);
    body.rect(x - 1, y - 3, 3, 1, hex('#d63a2f'));
  });
  if (c.kind === 1) {
    // compacta: depósitos cubiertos con tapa y una sola balsa
    basin(1.3, 3.15, 0.55, '#4a9a8a');
    const tanks = [[0.95, 0.75], [1.55, 0.75], [0.95, 1.3]];
    for (const [f, l] of tanks.slice(0, c.tier2 ? 3 : 2)) {
      sk.contact(f, l, 0.27);
      prop(f, l, () => { sk.vat(f, l, 0, 0.26, 8, '#d3dae2', { cap: 'dome', ribs: 'rings', roof: '#7fa6bd', band: [0.72, 0.88, '#2f77b8'] }); sk.ladder(f + 0.24, l - 0.1, 0, 9.5, false); });
    }
    basin(2.75, 3.1, 0.48, '#3f8f9a');
  } else {
    basin(1.25, 1.02, 0.58, '#4a9a8a');
    basin(2.55, 3.08, 0.58, '#3f8f9a');
    if (c.tier2 || c.kind === 2) basin(1.2, 3.4, 0.46, '#5aa6b5');
  }
  // filtros rectangulares
  const filters = [[2.35, 2.85, 0.5, 1.0, '#4ea8b8'], [2.35, 2.85, 1.08, 1.58, '#3f9a8a']];
  if (c.tier2) filters.push([2.97, 3.47, 0.5, 1.0, '#6cc3d3'], [2.97, 3.47, 1.08, 1.58, '#4ea8b8']);
  for (const [a, b, d, e, col] of filters) filter(a, b, d, e, col);
  // edificio de control (cubierta verde en la compacta, placas en el nivel 3)
  const ctrl = {
    key: 1, F0: 0.6, F1: 1.3, L0: 2.1, L1: 2.75, h: 10, floorH: 5, wall: ramp('#e6e1d4'), tex: 'concrete', win: 'band', pitch: 4,
    frame: ramp('#4f6d86'), cornice: ramp('#f3f1ea'), roofColor: ramp('#a3aab4'), feats: [], bands: [[0, 1.1, hex('#8f8c85')], [8.4, 9.2, hex('#2f8fb0')]], green: c.kind === 1, solar: c.tier3 && c.kind !== 1 ? [0.7, 1.2, 2.2, 2.65] : null,
  };
  if (c.kind === 1) { ctrl.L0 = 2.05; ctrl.L1 = 2.5; }
  ctrl.feats.push({ face: 'front', p0: ctrl.L0 + 0.16, p1: ctrl.L0 + 0.36, z0: 0, z1: 4.6, draw: ck.gdoor(STEEL) });
  sk.contactBox(ctrl.F0, ctrl.F1, ctrl.L0, ctrl.L1);
  prop(0.92, (ctrl.L0 + ctrl.L1) / 2, () => {
    ck.block(ctrl);
    if (c.kind !== 1 && !c.tier3) { ck.hvac(0.8, ctrl.L0 + 0.2, ctrl.h, 0.12); sk.turbine(1.1, ctrl.L1 - 0.15, ctrl.h, 0.08); }
  });
  if (c.tier3 || c.kind === 2) {
    // nave de luz ultravioleta y depósitos de reactivos
    const uv = { key: 2, F0: 3.2, F1: 3.66, L0: 2.35, L1: 3.6, h: 7, floorH: 7, wall: ramp('#eef0f4'), tex: 'panel', win: 'band', pitch: 3, frame: ramp('#7c3aed'), cornice: ramp('#f8fafc'), roofColor: ramp('#94a3b8'), feats: [], solar: [3.24, 3.62, 2.45, 3.5] };
    sk.contactBox(uv.F0, uv.F1, uv.L0, uv.L1);
    prop(3.45, 3.0, () => ck.block(uv));
    for (const l of [0.32, 0.62]) { sk.contact(3.6, l, 0.12); prop(3.6, l, () => sk.vat(3.6, l, 0, 0.12, 9, '#eef2f6', { cap: 'dome', ribs: 'rings', band: [0.4, 0.6, '#e0a52c'] })); }
  }
  // casa de bombas en la toma, con rejas y las tuberías que recorren la planta
  sk.contactBox(0.42, 0.72, 1.72, 2.05);
  prop(0.5, 1.8, () => {
    box(0.22, 0.44, 1.7, 2.05, 0, 2.2, ramp(conc), { [c.front === 'u' ? 'left' : 'right']: (u, v, z, x, y) => ((ck.fOf(u, v) * 40) % 1 < 0.5 ? hex('#3b4656') : sk.tone('#8b97a8', 2, x, y)) });
    box(0.42, 0.7, 1.72, 2.03, 0, 6, ramp('#e6e1d4'), {
      left: (u, v, z, x, y) => sk.tone(z > 4.6 && z < 5.4 ? '#2f8fb0' : '#e6e1d4', 2.3, x, y),
      right: (u, v, z, x, y) => sk.tone(z > 4.6 && z < 5.4 ? '#2f8fb0' : z < 4 && Math.abs((c.front === 'u' ? v : u) - (c.front === 'u' ? 1.87 : 0.56)) < 0.07 ? '#3f5f80' : '#e6e1d4', 1.4, x, y),
      top: ck.roofTop(ramp('#a3aab4')),
    });
  });
  const main = '#3f7fb2';
  prop(0.72, 1.8, () => sk.pipe([[0.7, 1.78, 1.6], [1.4, 1.78, 1.6]], 1, main, { flange: 5 })); // detrás del control
  prop(1.9, 1.78, () => sk.pipe([[1.35, 1.78, 1.6], [2.1, 1.78, 1.6]], 1, main, { flange: 5 }));
  if (c.kind !== 1) prop(1.4, 1.72, () => sk.pipe([[1.35, 1.58, 1.6], [1.35, 1.78, 1.6]], 1, main));
  prop(2.12, 1.4, () => sk.pipe([[2.1, 1.78, 1.6], [2.1, 0.75, 1.6], [2.35, 0.75, 1.6]], 1, main, { flange: 5 }));
  prop(2.6, 2.2, () => sk.pipe([[2.6, 1.58, 1.4], [2.6, 2.52, 1.4]], 1, '#3f9a8a', { flange: 5 }));
  valve(1.7, 1.78, 2.6);
  valve(2.1, 1.1, 2.6);
  valve(2.6, 2.2, 2.4);
  // vida de la planta: operarios, farolas, árboles y seto hacia la calle
  if (!ck.night) for (const [f, l] of [[1.5, 1.95], [3.2, 1.9], [1.75, 2.5], [3.45, 2.2]]) kit.customer(f, l, { hat: '#f3f5f8', shirt: '#2f8fb0' }, 0.6);
  if (ck.on) lightPool(1.3, 2.4, 14, 0.35);
  if (ck.on || c.tier2 || c.lot === 1) for (const [f, l] of [[1.9, 2.18], [3.3, 2.18]]) pk.lamp(f, l, 10);
  for (const [l0, l1] of [[0.1, 1.55], [2.25, 3.9]]) for (let q = l0; q < l1 - 0.1; q += 0.42) kit.hedge(3.68, 3.75, q, Math.min(l1, q + 0.4), 2.4);
  kit.tree(3.3, 3.85, 4, false);
  kit.tree(0.75, 0.25, 4, false);
  if (c.lot === 2) { kit.tree(2.3, 3.85, 4, false); kit.tree(2.2, 0.2, 4, false); kit.tree(1.75, 3.85, 4, false); }
  if (c.lot === 3) warnSign(c, 3.6, 2.2);
  if (c.closed) prop(3.6, 1.95, () => { const [x, y] = at(3.6, 1.95); body.rect(x, y - 6, 1, 6, STEEL.dark); body.disk(x - 1, y - 9, 2, ramp('#ef4444')); body.rect(x - 1, y - 9, 3, 1, WHITE.light); });
  kit.drawProps(() => true);
  void WOOD;
  return ck.finish(c.W, c.H, c.ox, c.oy, c.emitters, 12);
}
