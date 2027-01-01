/**
 * KIT DE VOLÚMENES CURVOS Y PIEZAS INDUSTRIALES
 *
 * - Cuerpos de revolución (silos, depósitos, torres de refrigeración, cúpulas, bidones) con luz continua
 *   según la normal de cada píxel, tapa, boca abierta con grosor de borde y sombra redonda.
 * - Lo que conecta unas cosas con otras: tuberías con bridas, vigas y torres en celosía, cables con
 *   catenaria, escaleras con jaula, pasarelas.
 * - Suelos de trabajo: grava con manchas y rodadas, losas con grietas y sumideros, franjas de peligro.
 * - Remates pequeños: extractores, sacos, palés, bidones, bolardos, sombra de apoyo.
 *
 * Todo va en coordenadas de parcela (f, l) y altura z en píxeles, como el resto de los kits. Las formas
 * son iguales en las tres densidades; en la más alta cambia el acabado (costillas, remaches, óxido).
 */

import { hex, mix, shade, ramp, hash01, stage, atDepth } from './pixel-canvas.js';
import { toneRamp, toneBand } from './hi-bit.js';
import { smooth } from './ground-hd.js';
import { SUN } from './car-model.js';
import { SNOW } from './lot-kit.js';

const TILE = 22.63; // píxeles de pantalla de una casilla medida en horizontal
const INK = hex('#231f3d');
const RUST = hex('#8a4a24');
// el sol visto desde la pantalla: a la derecha, hacia el espectador y hacia arriba
const LX = (SUN[0] - SUN[1]) / Math.SQRT2;
const LY = (SUN[0] + SUN[1]) / Math.SQRT2;
const LZ = SUN[2];

export function createSolidKit(kit, o, c) {
  const { body, ground, front, S, seed, look } = c;
  const rich = S >= 4;
  const { snowAt, prop, box, fl, uv } = kit;
  const fOf = (u, v) => (front === 'u' ? u : v);
  const lOf = (u, v) => (front === 'u' ? v : u);
  const { ox, oy } = body;
  const wear = o.wear || 0;
  /** Punto de pantalla sin redondear. */
  const P = (f, l, z = 0) => { const [u, v] = uv(f, l); return [ox + (u - v) * 16, oy + (u + v) * 8 - z]; };
  const tones = new Map();
  const rampOf = (col) => {
    const key = typeof col === 'string' ? col : col.join();
    if (!tones.has(key)) tones.set(key, toneRamp(typeof col === 'string' ? hex(col) : col));
    return tones.get(key);
  };
  /** Trece pasos entre los cinco tonos: las superficies curvas grandes salen limpias, sin trama. */
  const steps = new Map();
  const fine = (col) => {
    const key = typeof col === 'string' ? col : col.join();
    if (!steps.has(key)) {
      const t = rampOf(col);
      steps.set(key, Array.from({ length: 13 }, (_, i) => mix(t[Math.min(3, Math.floor(i / 3))], t[Math.min(4, Math.floor(i / 3) + 1)], (i % 3) / 3 + (i === 12 ? 1 : 0))));
    }
    return steps.get(key);
  };
  /** Color de un material con luz v (0 sombra – 4 brillo). */
  const tone = (col, v) => (rich ? fine(col)[Math.max(0, Math.min(12, Math.round(v * 3)))] : toneBand(rampOf(col), v));

  // -------------------------------------------------------------------------
  // Cuerpos de revolución
  // -------------------------------------------------------------------------

  /**
   * Cuerpo de revolución de eje vertical. `profile`: [[z, r], …] de abajo arriba (r en casillas).
   * `paint(q)` devuelve el color; q = { ang, z, v, px, py, t, cap, rad, inner }:
   *   ang: 0 a la derecha, π/2 hacia el espectador · v: luz 0–4 · t: posición horizontal −1…1
   *   cap: tapa superior (rad 0–1) · inner: pared interior vista por la boca abierta.
   */
  const revolve = (...a) => body.finished(() => turned(...a));
  const turned = (f, l, z0, profile, paint, opts = {}) => {
    // edificio dañado: tanques y cúpulas apuntan dónde están, para caer con lo que los sostiene
    if (stage.survey && stage.key !== f + l) return atDepth(f + l, () => turned(f, l, z0, profile, paint, opts));
    const [cx, cy] = P(f, l, z0);
    const top = profile[profile.length - 1][0];
    const rAt = (z) => {
      let i = 0;
      while (i < profile.length - 2 && z > profile[i + 1][0]) i++;
      const [za, ra] = profile[i];
      const [zb, rb] = profile[i + 1];
      return ra + (rb - ra) * Math.max(0, Math.min(1, (z - za) / (zb - za || 1)));
    };
    const Rmax = Math.max(...profile.map((p) => p[1])) * TILE;
    const rTop = rAt(top) * TILE;
    const dz = 1 / S;
    const x0 = Math.floor((cx - Rmax) * S);
    const x1 = Math.ceil((cx + Rmax) * S);
    const y0 = Math.floor((cy - top - Rmax / 2) * S);
    const y1 = Math.ceil((cy + Rmax / 2) * S);
    for (let py = y0; py <= y1; py++) {
      const y = (py + 0.5) / S - cy;
      for (let px = x0; px <= x1; px++) {
        const x = (px + 0.5) / S - cx;
        let hit = null;
        // primera rebanada (de arriba abajo) cuya elipse contiene el píxel
        const from = Math.min(top, Math.ceil((-y + Rmax / 2) * S) / S);
        for (let z = from; z >= Math.max(0, -y - Rmax / 2) - 1e-6; z -= dz) {
          const A = rAt(z) * TILE;
          if (Math.abs(x) >= A) continue;
          const dy = (y + z) * 2;
          if (x * x + dy * dy > A * A) continue;
          hit = { z, A, dy };
          break;
        }
        if (!hit) continue;
        const { z, A, dy } = hit;
        const t = x / A;
        const ang = Math.atan2(dy, x);
        const cap = z >= top - 1e-6 && Math.hypot(x, dy) < rTop - 0.9 / S * 2;
        const rad = Math.hypot(x, dy) / A;
        let nx;
        let ny;
        let nz;
        const inner = cap && !!opts.open;
        if (cap && !inner) { nx = 0; ny = 0; nz = 1; } else {
          const slope = (rAt(Math.min(top, z + 0.6)) - rAt(Math.max(0, z - 0.6))) * TILE / (Math.min(top, z + 0.6) - Math.max(0, z - 0.6));
          const len = Math.hypot(1, slope);
          nx = Math.cos(ang) / len;
          ny = Math.sin(ang) / len;
          nz = -slope / len;
          if (inner) { nx = -Math.cos(ang); ny = -Math.sin(ang); nz = 0.1; }
        }
        const lum = nx * LX + ny * LY + nz * LZ;
        let v = 1.25 + lum * 2.15;
        if (!cap && t > 0.86) v += 0.45; // luz rebotada en el canto en sombra
        const col = paint({ ang, z, v, px, py, t, cap, rad, inner, nz });
        if (!col) continue;
        const flake = !inner && nz > 0.3 && snowAt(px, py, 1.1, 7);
        body.setPhys(px, py, flake ? (v < 1.6 ? SNOW.mid : SNOW.light) : col);
      }
    }
    if (body.casters && opts.cast !== false) {
      const [u, v] = uv(f, l);
      const n = Math.min(6, Math.max(1, profile.length - 1));
      for (let i = 0; i < n; i++) {
        const za = (top * i) / n;
        const zb = (top * (i + 1)) / n;
        const r = rAt((za + zb) / 2);
        if (r > 0.02) body.casters.push([u - r, u + r, v - r, v + r, z0 + za, z0 + zb, 1]);
      }
    }
  };

  /** Sombra de apoyo en el suelo alrededor de una base redonda. */
  const contact = (f, l, r, k = 0.42) => {
    const [cx, cy] = P(f, l);
    const A = r * TILE;
    const R = A * 1.22;
    for (let py = Math.floor((cy - R / 2) * S); py <= Math.ceil((cy + R / 2) * S); py++) {
      for (let px = Math.floor((cx - R) * S); px <= Math.ceil((cx + R) * S); px++) {
        const d = Math.hypot((px + 0.5) / S - cx, ((py + 0.5) / S - cy) * 2) / A;
        if (d > 1.22 || !ground.isOpaquePhys(px, py)) continue;
        ground.setPhys(px, py, mix(ground.getPhys(px, py), INK, k * Math.min(1, (1.22 - d) / 0.2)));
      }
    }
  };
  /** Sombra de apoyo de una base rectangular. */
  const contactBox = (f0, f1, l0, l1, k = 0.34, e = 0.07) => {
    fl(Math.max(0, f0 - e), f1 + e, Math.max(0, l0 - e), l1 + e, (u, v, z, x, y) => {
      if (!ground.isOpaquePhys(x, y)) return null;
      const f = fOf(u, v);
      const l = lOf(u, v);
      const d = Math.max(f0 - f, f - f1, l0 - l, l - l1, 0) / e;
      return mix(ground.getPhys(x, y), INK, k * (1 - d));
    });
  };

  /** Depósito o silo de chapa: costillas, anillos, juntas verticales, chorreones y tapa en cono, cúpula o plana. */
  const vat = (f, l, z0, r, h, col, opts = {}) => {
    const { cap = 'cone', ribs = 'corrugated', capH = cap === 'cone' ? r * TILE * 0.62 : cap === 'dome' ? r * TILE * 0.55 : 0, roof = col, band = null } = opts;
    const prof = [[0, r], [h, r]];
    if (cap === 'cone') prof.push([h + 0.01, r * 1.05], [h + 0.6, r * 1.05], [h + capH, r * 0.1]);
    else if (cap === 'dome') for (let i = 1; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2) * 0.94; prof.push([h + capH * Math.sin(a), r * Math.cos(a)]); }
    revolve(f, l, z0, prof, (q) => {
      if (q.z > h + 0.05 || q.cap) {
        // cubierta: gajos de chapa que convergen
        const seg = ((q.ang / (Math.PI * 2)) * 16 + 16) % 1;
        const vv = q.v + (seg < (rich ? 0.08 : 0.16) ? -0.8 : seg < 0.2 && rich ? 0.4 : 0);
        return tone(roof, vv, q.px, q.py);
      }
      let v = q.v;
      let base = col;
      if (ribs === 'corrugated') {
        const w = (q.z * 1.25) % 1;
        if (rich) v += w < 0.28 ? -0.75 : w > 0.72 ? 0.45 : 0;
        else if (S > 1 && w < 0.4) v -= 0.5;
        if (((q.ang * 5) / Math.PI + 20) % 1 < (rich ? 0.05 : 0)) v -= 0.8; // montantes
      } else if (ribs === 'rings') {
        const w = q.z % (h / 3.02);
        if (w < 0.4) v -= 0.9;
        else if (rich && w < 0.75) v += 0.5;
      } else if (ribs === 'concrete') {
        if (q.z % 4 < (rich ? 0.26 : 0.4)) v -= 0.4;
      } else if (ribs === 'boards') {
        if (((q.ang * 14) / Math.PI + 28) % 1 < 0.16) v -= 0.8;
      }
      if (q.z < 1) v -= 0.8;
      if (h - q.z < 1.3 && cap !== 'none') v -= 0.7; // sombra del alero
      if (band && q.z > h * band[0] && q.z < h * band[1]) base = band[2];
      let out = tone(base, v, q.px, q.py);
      if (rich) {
        // chorreones de lluvia y óxido bajo las juntas
        const strip = Math.floor(q.ang * 9);
        const run = hash01(strip, 3, seed + 71);
        if (run < 0.24 + wear / 260 && q.z > h * (0.35 + run) ) out = mix(out, run < 0.09 + wear / 500 ? RUST : INK, 0.13);
      }
      return out;
    }, { cast: opts.cast });
  };

  // -------------------------------------------------------------------------
  // Conexiones
  // -------------------------------------------------------------------------

  /** Trazo de `t` píxeles reales (en densidad 4) entre dos puntos de pantalla. */
  const wire = (a, b, col, t = 1) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * S));
    const w = Math.max(1, Math.round((t * S) / 4));
    for (let i = 0; i <= n; i++) {
      const px = Math.round((a[0] + ((b[0] - a[0]) * i) / n) * S - w / 2);
      const py = Math.round((a[1] + ((b[1] - a[1]) * i) / n) * S - w / 2);
      for (let j = 0; j < w; j++) for (let k = 0; k < w; k++) body.setPhys(px + k, py + j, col);
    }
  };
  /** Tubería de radio `r` (píxeles) por los puntos 3D [[f, l, z], …], con bridas y patas opcionales. */
  const pipe = (pts, r, col, opts = {}) => {
    const scr = pts.map((p) => P(...p));
    if (opts.legs) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i], pts[i + 1]];
        const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / opts.legs));
        for (let k = 0; k <= n; k++) {
          const m = [0, 1, 2].map((q) => a[q] + ((b[q] - a[q]) * k) / n);
          if (m[2] < 2) continue;
          wire(P(m[0], m[1], 0), P(...m), hex('#4b5566'), 2);
          wire(P(m[0] - 0.05, m[1], 0), P(m[0] + 0.05, m[1], 0), hex('#7b8798'), 2);
        }
      }
    }
    for (let i = 0; i < scr.length - 1; i++) {
      const [ax, ay] = scr[i];
      const [bx, by] = scr[i + 1];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      let nx = -(by - ay) / len;
      let ny = (bx - ax) / len;
      if (nx * -0.6 + ny * -0.8 < 0) { nx = -nx; ny = -ny; }
      const R = r + 0.7;
      for (let py = Math.floor((Math.min(ay, by) - R) * S); py <= Math.ceil((Math.max(ay, by) + R) * S); py++) {
        for (let px = Math.floor((Math.min(ax, bx) - R) * S); px <= Math.ceil((Math.max(ax, bx) + R) * S); px++) {
          const X = (px + 0.5) / S - ax;
          const Y = (py + 0.5) / S - ay;
          const s = (X * (bx - ax) + Y * (by - ay)) / len;
          const across = X * nx + Y * ny;
          const flange = opts.flange && ((s + 1) % opts.flange) < (rich ? 0.9 : 1.2) && s > 0.4 && s < len - 0.4;
          const lim = flange ? R : r;
          if (s < 0 || s > len) { if (Math.hypot(X - Math.max(0, Math.min(1, s / len)) * (bx - ax), Y - Math.max(0, Math.min(1, s / len)) * (by - ay)) > r) continue; }
          else if (Math.abs(across) > lim) continue;
          let v = 1.9 + (across / r) * 1.7;
          if (across / r > 0.35 && across / r < 0.62) v = 4;
          if (flange) v -= 0.6;
          body.setPhys(px, py, tone(col, v, px, py));
        }
      }
    }
  };
  /** Cable entre dos puntos 3D con su comba. */
  const cable = (a, b, sag = 3, col = '#2b3040') => {
    const [p, q] = [P(...a), P(...b)];
    const n = 16;
    let prev = p;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const cur = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + 4 * sag * t * (1 - t)];
      wire(prev, cur, hex(col), 1);
      prev = cur;
    }
  };
  /** Viga en celosía entre dos puntos 3D (canto `d` en píxeles y semiancho `w` en casillas). */
  const truss = (a, b, d = 3, w = 0.06, col = '#7f8b9c') => {
    const dirF = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]);
    const n = Math.max(2, Math.round(Math.hypot(P(...b)[0] - P(...a)[0], P(...b)[1] - P(...a)[1]) / (d * 1.3)));
    const t = rampOf(col);
    for (const [side, k] of [[-1, 1], [1, 2]]) {
      const pt = (i, z) => P(a[0] + ((b[0] - a[0]) * i) / n + (dirF ? 0 : side * w), a[1] + ((b[1] - a[1]) * i) / n + (dirF ? side * w : 0), a[2] + ((b[2] - a[2]) * i) / n + z);
      for (let i = 0; i < n; i++) wire(pt(i, i % 2 ? d : 0), pt(i + 1, i % 2 ? 0 : d), t[k], 1);
      wire(pt(0, 0), pt(n, 0), t[k], 2);
      wire(pt(0, d), pt(n, d), t[k + 1], 2);
    }
  };
  /** Torre en celosía de cuatro patas (semiancho s abajo y s1 arriba). */
  const lattice = (f, l, z0, h, s, s1 = s, col = '#8a96a8', step = null, leg = 2) => {
    const t = rampOf(col);
    const half = (z) => s + (s1 - s) * (z / h);
    const n = Math.max(2, Math.round(h / (step || s * TILE * 1.5)));
    const corner = (i, z) => { const k = half(z); const [df, dl] = [[-1, -1], [-1, 1], [1, 1], [1, -1]][i]; return P(f + df * k, l + dl * k, z0 + z); };
    const face = (i, j, tn) => {
      for (let k = 0; k < n; k++) {
        const [za, zb] = [(h * k) / n, (h * (k + 1)) / n];
        wire(corner(i, za), corner(j, zb), t[tn], 1);
        wire(corner(j, za), corner(i, zb), t[tn], 1);
        wire(corner(i, zb), corner(j, zb), t[tn], 1);
      }
    };
    face(0, 1, 0);
    face(0, 3, 0);
    wire(corner(0, 0), corner(0, h), t[0], leg);
    face(1, 2, front === 'u' ? 2 : 1);
    face(2, 3, front === 'u' ? 1 : 2);
    for (const [i, tn] of [[1, 3], [3, 1], [2, 2]]) wire(corner(i, 0), corner(i, h), t[tn], leg);
    if (body.casters) {
      const [u, v] = uv(f, l);
      const k = (s + s1) / 2 * 0.5;
      body.casters.push([u - k, u + k, v - k, v + k, z0, z0 + h]);
    }
  };
  /** Escalera vertical pegada a (f, l), con jaula de protección. */
  const ladder = (f, l, z0, z1, cage = true, col = '#5d6879') => {
    const [x, y] = P(f, l, 0);
    const t = rampOf(col);
    for (let z = z0; z < z1; z += rich ? 0.75 : 2) wire([x - 0.7, y - z], [x + 0.7, y - z], t[3], 1);
    wire([x - 0.8, y - z0], [x - 0.8, y - z1], t[2], 1);
    wire([x + 0.8, y - z0], [x + 0.8, y - z1], t[1], 1);
    if (cage && rich) {
      for (let z = z0 + 6; z <= z1; z += 2.5) {
        wire([x - 1.3, y - z], [x - 0.9, y - z + 0.7], t[2], 1);
        wire([x - 0.9, y - z + 0.7], [x + 0.9, y - z + 0.7], t[2], 1);
        wire([x + 0.9, y - z + 0.7], [x + 1.3, y - z], t[1], 1);
      }
      for (const dx of [-1.2, 0, 1.2]) wire([x + dx, y - z0 - 6 + (dx ? 0 : 0.7)], [x + dx, y - z1 + (dx ? 0 : 0.7)], t[1], 1);
    }
  };
  /** Pasarela con barandilla entre dos puntos 3D. */
  const catwalk = (a, b, w = 0.07, col = '#8a96a8') => {
    const t = rampOf(col);
    const dirF = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]);
    const off = (p, s, z = 0) => P(p[0] + (dirF ? 0 : s * w), p[1] + (dirF ? s * w : 0), p[2] + z);
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.13));
    const mid = (i) => [0, 1, 2].map((q) => a[q] + ((b[q] - a[q]) * i) / n);
    for (let i = 0; i <= n; i++) wire(off(mid(i), -1, 0), off(mid(i), -1, 2.6), t[1], 1);
    wire(off(a, -1, 2.6), off(b, -1, 2.6), t[2], 1);
    // piso de rejilla
    const steps = n * 10;
    for (let i = 0; i <= steps; i++) {
      const p = [0, 1, 2].map((q) => a[q] + ((b[q] - a[q]) * i) / steps);
      wire(off(p, -1), off(p, 1), t[i % 2 ? 2 : 1], 1);
    }
    wire(off(a, 1, -0.5), off(b, 1, -0.5), t[0], 2);
    for (let i = 0; i <= n; i++) wire(off(mid(i), 1, 0), off(mid(i), 1, 2.6), t[2], 1);
    wire(off(a, 1, 1.4), off(b, 1, 1.4), t[2], 1);
    wire(off(a, 1, 2.6), off(b, 1, 2.6), t[3], 1);
  };

  // -------------------------------------------------------------------------
  // Suelos de trabajo
  // -------------------------------------------------------------------------

  /** Grava o tierra compactada con manchas grandes, chinas sueltas y humedad. */
  const gravel = (col, k = 0.95) => (u, v, z, x, y) => {
    if (snowAt(x, y, k)) return hash01(x >> 1, y >> 1, seed + 6) < 0.1 ? hex('#cfe3f3') : SNOW.light;
    if (!rich) { const n = hash01(x, y, seed + 3); return tone(col, n < 0.15 ? 2.6 : n > 0.86 ? 1.4 : 2, x, y); }
    const patch = smooth(u * 1.6 + seed, v * 1.6, seed + 11) * 0.65 + smooth(u * 5, v * 5 + seed, seed + 12) * 0.35;
    let c1 = mix(rampOf(col)[2], rampOf(col)[patch > 0.5 ? 3 : 1], Math.abs(patch - 0.5) * 0.9);
    const n = hash01(x >> 1, y, seed + 3);
    if (n < 0.05) c1 = mix(c1, rampOf(col)[4], 0.55);
    else if (n < 0.1) c1 = mix(c1, rampOf(col)[1], 0.6);
    else if (hash01(x, y, seed + 13) < 0.1) c1 = mix(c1, rampOf(col)[1], 0.25);
    return c1;
  };
  /** Losas de hormigón: juntas, tono propio, grietas, manchas de aceite. `size`: losas por casilla. */
  const slabs = (col, size = 2, k = 0.95) => (u, v, z, x, y) => {
    if (snowAt(x, y, k)) return hash01(x >> 1, y >> 1, seed + 6) < 0.08 ? hex('#cfe3f3') : SNOW.light;
    const [a, b] = [u * size, v * size];
    const e = Math.min(a - Math.floor(a), b - Math.floor(b)) / size * 16;
    const t = rampOf(col);
    if (e < (rich ? 0.26 : 0.4)) return t[1];
    if (!rich) return hash01(x, y, seed + 3) < 0.05 ? t[3] : t[2];
    if (e < 0.52) return mix(t[2], t[4], 0.35);
    const own = hash01(Math.floor(a), Math.floor(b), seed + 4);
    let c1 = own < 0.25 ? mix(t[2], t[1], 0.16) : own > 0.8 ? mix(t[2], t[3], 0.4) : t[2];
    if (own > 0.3 && own < 0.42) {
      // grieta que serpentea por la losa
      const w = (a - Math.floor(a)) - 0.5 - 0.22 * Math.sin((b - Math.floor(b)) * 7 + own * 60);
      if (Math.abs(w) < 0.014) c1 = mix(c1, t[0], 0.45);
    }
    const stain = smooth(u * 2.4 + 7, v * 2.4 + seed, seed + 14);
    if (stain > 0.74) c1 = mix(c1, INK, (stain - 0.74) * 0.7);
    if (hash01(x, y, seed + 15) < 0.03) c1 = mix(c1, t[1], 0.35);
    return c1;
  };
  const nearCells = new WeakMap();
  const CELL = rich ? 14 : 4; // celdas por casilla
  const near = (pts, f, l) => {
    // por celdas: solo se miran los tramos que pueden ser el más cercano dentro de la celda
    let cells = nearCells.get(pts);
    if (!cells) nearCells.set(pts, (cells = new Map()));
    const [cf, cl] = [Math.floor(f * CELL), Math.floor(l * CELL)];
    const key = cf * 4096 + cl;
    let segs = cells.get(key);
    if (!segs) {
      const [mf, ml] = [(cf + 0.5) / CELL, (cl + 0.5) / CELL];
      const all = [];
      for (let i = 0; i < pts.length - 1; i++) all.push([i, segDist(pts, i, mf, ml)]);
      const lim = Math.min(...all.map((s) => s[1])) + 1.43 / CELL; // diagonal de la celda
      cells.set(key, (segs = all.filter((s) => s[1] <= lim).map((s) => s[0])));
    }
    let best = 9;
    for (const i of segs) best = Math.min(best, segDist(pts, i, f, l));
    return best;
  };
  const segDist = (pts, i, f, l) => {
    {
      const af = pts[i][0];
      const al = pts[i][1];
      const df = pts[i + 1][0] - af;
      const dl = pts[i + 1][1] - al;
      const k = Math.max(0, Math.min(1, ((f - af) * df + (l - al) * dl) / (df * df + dl * dl || 1)));
      return Math.hypot(f - af - df * k, l - al - dl * k);
    }
  };
  /** Curva suave por unos puntos (Catmull-Rom). */
  const curve = (pts, n = 7) => {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
      for (let k = 0; k < n; k++) {
        const t = k / n;
        out.push([0, 1].map((q) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * t * t + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * t * t * t)));
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  };
  /** Rodadas de vehículos por el suelo ya pintado. */
  const tracks = (paths, col = '#6b4a2c', k = 0.34, gauge = 0.2) => {
    if (!rich || look.snow > 0.85) return;
    for (const raw of paths) {
      const pts = curve(raw);
      const [fs, ls] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
      fl(Math.min(...fs) - 0.2, Math.max(...fs) + 0.2, Math.min(...ls) - 0.2, Math.max(...ls) + 0.2, (u, v, z, x, y) => {
        const d = Math.abs(near(pts, fOf(u, v), lOf(u, v)) - gauge / 2);
        if (d > 0.036 || !ground.isOpaquePhys(x, y)) return null;
        const n = hash01(x >> 1, y >> 1, seed + 16);
        const tread = d < 0.024 ? 1 : 0.5;
        return n < 0.12 ? null : mix(ground.getPhys(x, y), hex(col), k * tread * (0.7 + n * 0.4));
      });
    }
  };
  /** Mancha irregular (barro, aceite, hojas) sobre el suelo pintado. */
  const stain = (f, l, r, col, k = 0.4) => {
    if (!rich) return;
    fl(f - r, f + r, l - r, l + r, (u, v, z, x, y) => {
      const [df, dl] = [(fOf(u, v) - f) / r, (lOf(u, v) - l) / r];
      const d = Math.hypot(df, dl) + (smooth(u * 6, v * 6, seed + 17) - 0.5) * 0.7;
      if (d > 0.85 || !ground.isOpaquePhys(x, y)) return null;
      return mix(ground.getPhys(x, y), hex(col), k * Math.min(1, (0.85 - d) * 3));
    });
  };
  /** Sumidero de rejilla en el suelo. */
  const drain = (f, l, s = 0.09) => fl(f - s, f + s, l - s, l + s, (u, v, z, x, y) => {
    if (snowAt(x, y, 0.5)) return SNOW.light;
    const e = Math.min(s - Math.abs(fOf(u, v) - f), s - Math.abs(lOf(u, v) - l));
    if (e < 0.02) return hex('#7b8494');
    return (lOf(u, v) * 40 + 80) % 1 < 0.5 ? hex('#242a36') : hex('#5a6474');
  });
  /** Franja amarilla y negra de peligro (color según la posición a lo largo). */
  const hazard = (a) => (((a * 7) % 1) + 1) % 1 < 0.5 ? hex('#f2b705') : hex('#23262f');

  // -------------------------------------------------------------------------
  // Objetos menudos
  // -------------------------------------------------------------------------

  const barrel = (f, l, col = '#3b6ea8', h = 3.6, r = 0.055) => {
    contact(f, l, r, 0.35);
    vat(f, l, 0, r, h, col, { cap: 'none', ribs: 'none', cast: false });
    const [x, y] = P(f, l, 0);
    for (const z of [h * 0.35, h * 0.7]) wire([x - r * TILE, y - z + 0.3], [x + r * TILE, y - z + 0.3], rampOf(col)[1], 1);
  };
  /** Montón de sacos apilados en hiladas cruzadas. */
  const sacks = (f, l, rows = 3, col = '#d3b98a') => {
    contactBox(f - 0.16, f + 0.16, l - 0.18, l + 0.18, 0.25, 0.05);
    for (let k = 0; k < rows; k++) {
      const inset = k * 0.025;
      const [f0, f1, l0, l1] = [f - 0.15 + inset, f + 0.15 - inset, l - 0.17 + inset, l + 0.17 - inset];
      const wavy = (a) => (rich ? 0.5 * Math.abs(Math.sin(a * 16 * 0.75)) : 0);
      const side = (dk, along) => (u, v, z, x, y) => {
        const a = along(u, v) + k * 0.06;
        const m = ((a * 9) % 1 + 1) % 1;
        return tone(col, (dk ? 1.2 : 2.4) - (m < 0.12 ? 1 : 0) + (z - k * 1.7) * 0.5 - wavy(a), x, y);
      };
      box(f0, f1, l0, l1, k * 1.7, (k + 1) * 1.7, ramp(col), {
        left: side(false, front === 'u' ? fOf : lOf),
        right: side(true, front === 'u' ? lOf : fOf),
        top: (u, v, z, x, y) => (snowAt(x, y, 1) ? SNOW.light : tone(col, (((lOf(u, v) * 9 + k * 0.5) % 1 + 1) % 1) < 0.14 || (((fOf(u, v) * 6.4) % 1 + 1) % 1) < 0.1 ? 1.4 : 3, x, y)),
      });
    }
  };
  /** Pila de palés vacíos. */
  const pallets = (f, l, n = 3) => {
    contactBox(f - 0.14, f + 0.14, l - 0.14, l + 0.14, 0.25, 0.05);
    for (let k = 0; k < n; k++) {
      const z = k * 1.25;
      box(f - 0.14, f + 0.14, l - 0.14, l + 0.14, z, z + 1.2, ramp('#a9793f'), {
        left: (u, v, zz, x, y) => (zz - z < 0.75 && (((u * 11) % 1) + 1) % 1 > 0.25 ? hex('#4a2f1c') : tone('#b9884b', 2.2, x, y)),
        right: (u, v, zz, x, y) => (zz - z < 0.75 && (((v * 11) % 1) + 1) % 1 > 0.25 ? hex('#3a2418') : tone('#b9884b', 1.2, x, y)),
        top: (u, v, zz, x, y) => (snowAt(x, y, 1) ? SNOW.light : ((lOf(u, v) * 22) % 1 + 1) % 1 < 0.25 ? hex('#6b4727') : tone('#c69555', 3, x, y)),
      });
    }
  };
  const bollard = (f, l, h = 4) => {
    const [x, y] = P(f, l, 0);
    contact(f, l, 0.04, 0.3);
    for (let j = 0; j < h * S; j++) for (let i = 0; i < Math.max(1, S); i++) {
      const z = j / S;
      const c1 = Math.floor(z * 0.9) % 2 ? '#f2b705' : '#2a2d37';
      body.setPhys(Math.round(x * S) - (S >> 1) + i, Math.round(y * S) - j, tone(c1, 3 - (i / S) * 2, i, j));
    }
  };
  /** Extractor giratorio de cubierta. */
  const turbine = (f, l, z, r = 0.075) => {
    vat(f, l, z, r * 0.75, 1.8, '#9aa5b4', { cap: 'none', ribs: 'none', cast: false });
    revolve(f, l, z + 1.8, [[0, r * 0.8], [0.8, r * 1.05], [1.9, r], [2.6, r * 0.45]], (q) => tone('#c3ccd8', q.v + (((q.ang * 9) / Math.PI + q.z * 0.5 + 40) % 1 < 0.4 ? -1.2 : 0.3), q.px, q.py), { cast: false });
  };
  /** Rejilla con ventilador para la tapa de un equipo: devuelve el color en la tapa cuadrada de semilado s. */
  const fanTop = (f, l, s, col = '#cdd3dc') => (u, v, z, x, y) => {
    if (snowAt(x, y, 1)) return SNOW.light;
    const [a, b] = [(fOf(u, v) - f) / s, (lOf(u, v) - l) / s];
    const d = Math.hypot(a, b);
    if (d > 0.84) return tone(col, Math.max(Math.abs(a), Math.abs(b)) > 0.9 ? 3.6 : 2.8, x, y);
    if (d > 0.72) return hex('#5b6574');
    if (d < 0.16) return hex('#8d98a8');
    return ((Math.atan2(b, a) / Math.PI) * 2.5 + d * 0.5 + 10) % 1 < 0.42 ? hex('#7c8797') : hex('#262c39');
  };

  /**
   * Fuente de piedra: pilón redondo con agua, dos tazas sobre un balaustre y chorros. Helada o sin
   * servicio se queda sin chorros. `bowls`: 0 (solo pilón y surtidor), 1 o 2.
   */
  const fountain = (f, l, r = 0.32, opts = {}) => {
    const { bowls = 2, stone = '#d3cdbf', on = true } = opts;
    const frozen = look.snow > 0.55;
    const jets = on && !frozen;
    (kit.blocked || []).push([f, l, r + 0.06]);
    contact(f, l, r, 0.36);
    prop(f, l, () => {
      const rimH = 2.4;
      revolve(f, l, 0, [[0, r], [0.5, r], [0.51, r * 0.95], [rimH - 0.7, r * 0.95], [rimH - 0.69, r], [rimH, r]], (q) => {
        if (!q.cap) return tone(stone, q.v + (((q.ang * 8) / Math.PI + 16) % 1 < 0.07 ? -0.7 : 0), q.px, q.py);
        if (q.rad > 0.86) return snowAt(q.px, q.py, 0.9) ? SNOW.light : tone(stone, 3.3, q.px, q.py);
        if (q.rad > 0.76 && q.ang < 0) return tone(stone, 0.9, q.px, q.py);
        if (frozen) return hex(hash01(q.px >> 2, q.py, seed + 52) < 0.08 ? '#bfd7ea' : '#dbeafe');
        const ripple = Math.sin(q.rad * (rich ? 26 : 11) + (jets ? 0 : 2));
        const base = mix(hex('#2f7fc0'), hex('#7cc4ea'), Math.max(0, q.rad * 0.7 + (q.t < 0 ? 0.15 : 0)));
        return jets && ripple > 0.7 ? mix(base, hex('#eaf8ff'), 0.55) : base;
      });
      const tiers = bowls === 0 ? [] : bowls === 1 ? [[6, 0.5]] : [[6, 0.56], [10, 0.32]];
      let z = 1.4;
      const water = (x, y, len) => {
        for (let k = 0; k < len * S; k++) if ((k >> 1) % 3) body.setPhys(Math.round(x * S), Math.round(y * S) + k, hex(k > len * S - 3 || k % 5 === 0 ? '#ffffff' : '#bfe0fb'));
      };
      for (const [zb, k] of tiers) {
        revolve(f, l, z, [[0, r * 0.2], [1, r * 0.12], [zb - z - 1.4, r * 0.1], [zb - z - 0.8, r * k * 0.6], [zb - z, r * k]], (q) => {
          if (q.cap && q.rad < 0.8) return frozen ? hex('#dbeafe') : hex('#6fb8e6');
          return tone(stone, q.v + (q.cap ? 0.4 : 0), q.px, q.py);
        }, { cast: z < 2 });
        if (jets) {
          const [x, y] = P(f, l, zb);
          const R = r * k * TILE;
          for (let i = 0; i < 7; i++) { const a = ((i + 0.5) / 7) * Math.PI; water(x + Math.cos(a) * R, y + (Math.sin(a) * R) / 2, 2.6); }
        }
        z = zb;
      }
      const [x, y] = kit.at(f, l, z);
      body.rect(x, y - 2, 1, 2, hex(stone));
      if (!jets) return;
      // surtidor: penacho que sube y cae
      const up = bowls ? 3.5 : 7;
      for (let k = 0; k < up * S; k++) body.setPhys(x * S + 1, (y - 2) * S - k, hex(k % 3 ? '#d7edff' : '#ffffff'));
      for (const s of [-1, 1]) for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const px = x * S + 1 + Math.round(s * t * 3.2 * S);
        const py = Math.round((y - 2 - up + (t * 2 - 0.35) ** 2 * up * 0.55) * S);
        body.setPhys(px, py, hex('#eef8ff'));
        body.setPhys(px, py + 1, hex('#bfe0fb'));
      }
    });
  };
  /** Hiedra sobre un muro: trepa a distinta altura en cada tramo y respeta los cristales. */
  const ivy = (F, a0, a1, h, side, amount = 0.5, salt = 0) => {
    if (!rich) return;
    const autumn = look.tint > 0.45;
    const col = autumn ? '#a8452e' : '#3f7f3a';
    const face = side === 'front' ? [[F, a0], [F, a1]] : [[a0, F], [a1, F]];
    const [p, q] = face.map(([f, l]) => uv(f, l));
    const dark = (side === 'front') === (front === 'u');
    body.surface([[...p, 0], [...q, 0], [...q, h], [...p, h]], (u, v, z, x, y) => {
      const a = side === 'front' ? lOf(u, v) : fOf(u, v);
      const reach = (smooth(a * 3.2 + 3, 2, seed + 91 + salt) * 1.7 - (1 - amount)) * h;
      const n = hash01(x >> 2, y >> 2, seed + 92);
      if (z > reach + (n - 0.5) * 3 || z > h - 0.9) return null;
      if (hash01(x >> 1, y >> 1, seed + 93) > 0.35 + look.cover * 0.55) return null;
      const now = body.getPhys(x, y);
      if (now[2] > now[0] + 14 && z < reach - 1 ? n > 0.25 : now[2] > now[0] + 14) return null; // ventana
      return tone(col, (dark ? 1 : 2.1) + (n - 0.5) * 1.8 + (hash01(x >> 1, y >> 1, seed + 94) - 0.5) * 1.4, x, y);
    });
  };

  return {
    fountain, ivy,
    rich, P, tone, rampOf, revolve, vat, contact, contactBox, wire, pipe, cable, truss, lattice, ladder, catwalk,
    gravel, slabs, tracks, stain, drain, hazard, curve, near,
    barrel, sacks, pallets, bollard, turbine, fanTop, shadeCol: shade, prop,
  };
}
