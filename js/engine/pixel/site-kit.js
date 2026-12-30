/**
 * PIEZAS DE UNA OBRA
 * Vallas, casetas, acopios, encofrados, andamios, grúas y focos para site-art.js. Posiciones en casillas
 * de la parcela (u, v) y alturas en píxeles, como el resto de los kits. Con S = 4 cada pieza lleva su
 * detalle (ladrillos, tablones, malla, barandillas); con menos densidad se queda en sus volúmenes.
 */

import { hex, mix, ramp, hash01, atDepth, stage as scene } from './pixel-canvas.js';
import { SNOW } from './lot-kit.js';
import { createDiorama } from './diorama-kit.js';

export const FLOOR_H = 7; // altura de una planta en la estructura
const LIFT = 7; // altura de cada cuerpo de andamio
const INK = hex('#231f3d');
const GALV = '#aeb9c6'; // acero galvanizado
const YELLOW = '#f2b705';
const PLY = '#d2a868'; // tablero
const TIMBER = '#d9b27a';
const CONC = '#b9bdc4';
const PRIMER = '#b0523a'; // imprimación roja de las vigas
const BRICK = '#c4623f';
const NET = hex('#2f9e6a');

const frac = (x) => ((x % 1) + 1) % 1;

/** @param {object} c { kit, sk, body, ground, S, seed, look, night, idle } */
export function createSitePieces(c) {
  const { kit, sk, body, ground, S, seed, look, night, idle } = c;
  const { tone, wire, P } = sk;
  const rich = S >= 4;
  const snowy = look.snow > 0.3;
  const dio = rich ? createDiorama(ground, body) : null;
  const lit = night && !idle;

  // --- herramientas ---
  /** Trazo entre dos puntos 3D, a su profundidad. */
  const rod = (a, b, col, t = 1) => atDepth((a[0] + a[1] + b[0] + b[1]) / 2, () => wire(P(...a), P(...b), typeof col === 'string' ? hex(col) : col, t));
  const grain = (x, y, s = 0) => hash01(x, y, seed + 200 + s);
  /** Las tres caras de un material: a la izquierda le da el sol. */
  const faces = (col, o = {}) => {
    const cap = (fn, lvl) => (u, v, z, x, y) => {
      const own = fn && fn(u, v, z, x, y);
      if (Array.isArray(own)) return own;
      return tone(col, lvl + (own || 0) + (rich && o.rough ? (grain(x >> 1, y >> 1) - 0.5) * o.rough : 0), x, y);
    };
    return {
      left: cap(o.left || o.side, 2.5),
      right: cap(o.right || o.side, 1.3),
      top: (u, v, z, x, y) => (o.dry !== true && kit.snowAt(x, y, 1) ? SNOW.light : cap(o.top, 3.1)(u, v, z, x, y)),
    };
  };
  const box = (u0, u1, v0, v1, z0, z1, col, o) => body.box(u0, u1, v0, v1, z0, z1, ramp(col), faces(col, o));
  /** Caja en ejes propios: `a` a lo largo de `ax` ('u' o 'v'), `b` a lo ancho. */
  const along = (ax, u, v) => (a0, a1, b0, b1, z0, z1, col, o) => (ax === 'u' ? box(u + a0, u + a1, v + b0, v + b1, z0, z1, col, o) : box(u + b0, u + b1, v + a0, v + a1, z0, z1, col, o));
  const spot = (ax, u, v) => (a, b, z) => (ax === 'u' ? [u + a, v + b, z] : [u + b, v + a, z]);
  const shadow = (u0, u1, v0, v1, k = 0.3) => sk.contactBox(u0, u1, v0, v1, k, 0.06);

  // --- operarios ---
  const worker = (u, v, z = 0, k = 0, o = {}) => {
    if (idle) return;
    const [x, y] = body.project(u, v, z);
    if (rich) {
      dio.person(x, y, { seed: (seed + k * 5) % 23, shirt: k % 2 ? '#d3e04a' : '#f07a1f', hat: k % 3 === 2 ? '#f3f5f8' : '#f6c62c', vest: true, mirror: k % 2 === 1, ...(z ? { shade: false } : {}), ...o });
      return;
    }
    if (scene.on) return;
    atDepth(u + v, () => {
      body.rect(x, y - 2, 1, 2, hex('#2f4a7a'));
      body.rect(x, y - 4, 1, 2, hex(k % 2 ? '#d3e04a' : '#f07a1f'));
      body.set(x, y - 5, hex('#e0ac85'));
      body.set(x, y - 6, hex(k % 3 === 2 ? '#f3f5f8' : '#f6c62c'));
    });
  };

  // --- cierres ---
  const POST = 0.5;
  /** Tramos de una valla entre dos puntos; `each(p, q, i, n)` los dibuja de atrás adelante. */
  const spans = (a, b, each) => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / POST));
    for (let i = 0; i < n; i++) each([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], [a[0] + ((b[0] - a[0]) * (i + 1)) / n, a[1] + ((b[1] - a[1]) * (i + 1)) / n], i, n);
  };
  const HOARD = ['#3f7fc4', '#e9edf2', '#2f8f6a', '#d9772e'][seed % 4];
  /** Cerramiento trasero de chapa plegada, visto por dentro: montantes y largueros de madera. */
  const hoarding = (a, b) => spans(a, b, (p, q) => {
    const h = 6;
    const lv = a[0] === b[0] ? 1.7 : 2.5; // la cara que da a u recibe menos sol
    body.surface([[...p, 0], [...q, 0], [...q, h], [...p, h]], (u, v, z, x, y) => {
      const t = (a[0] === b[0] ? v - p[1] : u - p[0]) / POST;
      if (z > h - 0.5) return snowy ? SNOW.light : tone(HOARD, 3.8, x, y);
      if (t < 0.08) return tone(PLY, lv + 0.6, x, y);
      if (rich && (Math.abs(z - 4.6) < 0.4 || Math.abs(z - 1.5) < 0.4)) return tone(PLY, lv, x, y);
      const rib = frac(t * 5);
      return tone(HOARD, lv - (rib < 0.3 ? 0.7 : rib > 0.8 ? -0.4 : 0) - (z < 0.8 ? 0.7 : 0), x, y);
    });
  });
  /** Valla de malla sobre pies de hormigón: deja ver la obra. `sign`: 0 nada, 1–3 cartel. */
  const mesh = (p, q, sign = 0) => {
    const h = 5.5;
    const onU = p[1] === q[1];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const bar = tone(GALV, onU ? 3 : 2.2, 0, 0);
    const thin = mix(bar, INK, 0.12);
    body.surface([[...p, 0], [...q, 0], [...q, h], [...p, h]], (u, v, z, x, y) => {
      const a = (onU ? u - p[0] : v - p[1]) / len;
      const m = a * len * 16; // a lo largo, en píxeles lógicos
      if (sign && a > 0.2 && a < 0.82 && z > 1.5 && z < 4.9) return poster(sign, (a - 0.2) / 0.62, (z - 1.5) / 3.4, onU ? 0 : 0.18);
      if (z > h - 0.5) return snowy ? SNOW.light : bar;
      if (m < 0.45 || m > len * 16 - 0.3 || z < 0.45) return bar;
      if (!rich) return S > 1 ? (Math.floor(m) % 2 ? thin : null) : (x + y) % 2 ? thin : null;
      const weave = frac((m + z) / 1.25) < 0.2 || frac((m - z) / 1.25) < 0.2;
      if (!weave) return null;
      const under = body.isOpaquePhys(x, y) ? body.getPhys(x, y) : ground.getPhys(x, y);
      return under[3] ? mix(under, bar, 0.62) : bar;
    });
    const f = 0.045;
    box(p[0] - f, p[0] + f, p[1] - f, p[1] + f, 0, 1, '#e8742c');
  };
  const poster = (k, a, z, dim) => {
    const c1 = (s) => mix(hex(s), INK, dim);
    if (a < 0.06 || a > 0.94 || z < 0.08 || z > 0.92) return c1('#e5e9ef');
    if (k === 1) { // cartel de la obra: cabecera y renglones
      if (z > 0.62) return c1('#2563c9');
      return z > 0.4 && z < 0.5 && a < 0.8 ? c1('#475569') : z > 0.2 && z < 0.3 && a < 0.6 ? c1('#94a3b8') : c1('#f8fafc');
    }
    if (k === 2) { // peligro
      const d = Math.abs(a - 0.5);
      return d < (0.85 - z) * 0.5 && z > 0.18 ? (d < 0.07 && z > 0.28 && z < 0.62 ? c1('#1f2430') : c1('#f6c62c')) : c1('#fff7dd');
    }
    if (k === 4) return z > 0.38 && z < 0.62 && a > 0.14 && a < 0.86 ? c1('#f8fafc') : c1('#c62828'); // obra parada
    return Math.hypot((a - 0.5) * 1.5, z - 0.5) < 0.33 ? c1('#2563c9') : c1('#f8fafc'); // casco obligatorio
  };
  /** Puerta de malla de dos hojas. `g` son sus dos postes; abierta, las hojas quedan hacia dentro. */
  const gate = (p, q, open) => {
    if (!open) { mesh(p, q, idle ? 4 : 0); return; }
    const onU = p[1] === q[1];
    const d = 0.3;
    for (const e of [p, q]) mesh(onU ? [e[0], e[1] - d] : [e[0] - d, e[1]], [e[0], e[1]]);
  };

  // --- casetas ---
  const cabinBox = (u, v, ax, z, h, col, salt) => {
    const B = along(ax, u, v);
    const main = ax === 'u' ? 'left' : 'right';
    const side = ax === 'u' ? 'right' : 'left';
    const lv = ax === 'u' ? 0 : 0.25;
    B(-0.31, 0.31, -0.14, 0.14, z, z + h, col, {
      [main]: (uu, vv, zz) => {
        const a = (ax === 'u' ? uu - u : vv - v) + 0.31;
        const y = zz - z;
        if (y < 0.5 || y > h - 0.6) return -1;
        if (a > 0.07 && a < 0.17 && y < h - 1.2) return a < 0.085 || a > 0.155 ? hex('#5b6574') : hex(salt ? '#3f7fc4' : '#4b5b73');
        for (const w0 of [0.24, 0.43]) if (a > w0 && a < w0 + 0.13 && y > 2.2 && y < 4.7) {
          if (a < w0 + 0.015 || a > w0 + 0.115 || y < 2.45 || y > 4.45) return hex('#f4f7fa');
          return lit ? hex('#fde68a') : frac((a * 16 + y) / 3) < 0.25 ? hex('#cfe8f8') : hex('#5f9fd0');
        }
        return lv + (rich && frac(a * 16 / 1.1) < 0.22 ? -0.6 : 0);
      },
      [side]: (uu, vv, zz) => {
        const y = zz - z;
        return y < 0.5 || y > h - 0.6 ? -0.8 : rich && frac((ax === 'u' ? vv : uu) * 16 / 1.1) < 0.22 ? -0.5 : 0;
      },
      top: () => (rich ? 0.4 : 0),
    });
  };
  /** Oficina de obra; con `two`, dos módulos apilados y escalera exterior. */
  const hut = (u, v, ax, two) => {
    const [hu, hv] = ax === 'u' ? [0.31, 0.14] : [0.14, 0.31];
    shadow(u - hu, u + hu, v - hv, v + hv);
    cabinBox(u, v, ax, 0.4, 6, '#eceff3', 0);
    if (two) cabinBox(u, v, ax, 6.4, 6, HOARD === '#e9edf2' ? '#d9772e' : HOARD, 1);
    const at = spot(ax, u, v);
    const z = two ? 12.4 : 6.4;
    along(ax, u, v)(0.08, 0.22, -0.07, 0.05, z, z + 1.5, '#c3ccd8', { top: rich ? (uu, vv, zz, x, y) => ((x >> 1) % 2 ? -1 : 0) : null });
    if (two && rich) { // escalera de acceso
      for (let i = 0; i <= 8; i++) rod(at(-0.3 + i * 0.055, 0.16, 6.4 - i * 0.75), at(-0.3 + i * 0.055, 0.23, 6.4 - i * 0.75), GALV, 2);
      rod(at(-0.3, 0.23, 8.6), at(0.14, 0.23, 2.6), '#e8b21c', 1);
      rod(at(-0.3, 0.23, 6.2), at(0.14, 0.23, 0.2), '#7b8798', 1);
    }
  };
  const toilet = (u, v) => {
    shadow(u - 0.08, u + 0.08, v - 0.08, v + 0.08);
    box(u - 0.075, u + 0.075, v - 0.075, v + 0.075, 0, 6.4, '#2f7fd6', {
      left: (uu, vv, z) => { const a = (uu - u) / 0.075; return Math.abs(a) < 0.72 && z > 0.6 && z < 5.8 ? (Math.abs(a) > 0.58 ? 0.9 : z > 4.7 && Math.abs(a) < 0.35 ? hex('#1d3f73') : 0.4) : -0.3; },
    });
    box(u - 0.085, u + 0.085, v - 0.085, v + 0.085, 6.4, 7.2, '#eef2f7');
  };

  // --- acopios: cada uno ocupa ±0.16 × ±0.09 casillas (los montones, un círculo) ---
  const bricks = (u, v, ax) => {
    const B = along(ax, u, v);
    B(-0.13, 0.13, -0.08, 0.08, 0, 0.9, '#a9793f', { side: (uu, vv, z) => (frac((uu + vv) * 14) < 0.6 && z < 0.6 ? -1.6 : 0) });
    const laid = (uu, vv, z) => { const r = Math.floor(z / 0.75); return rich && (frac(z / 0.75) < 0.28 || frac((uu + vv) * 16 / 1.75 + (r % 2) * 0.5) < 0.13) ? -1.1 : (hash01(Math.floor((uu + vv) * 9 + (r % 2) * 0.5), r, seed + 3) - 0.5) * 0.7; };
    const top = (uu, vv) => (rich && (frac(uu * 9) < 0.12 || frac(vv * 18) < 0.16) ? -0.9 : 0);
    B(-0.12, 0.12, -0.07, 0.07, 0.9, 4.4, BRICK, { side: laid, top });
    B(-0.12, 0.01, -0.07, 0.07, 4.4, 5.9, BRICK, { side: laid, top });
  };
  const blocks = (u, v, ax) => {
    const B = along(ax, u, v);
    B(-0.14, 0.14, -0.08, 0.08, 0, 0.8, '#a9793f');
    const laid = (uu, vv, z) => { const r = Math.floor((z - 0.8) / 1.5); return rich && (frac((z - 0.8) / 1.5) < 0.16 || frac((uu + vv) * 16 / 2.4 + (r % 2) * 0.5) < 0.1) ? -1 : 0; };
    B(-0.13, 0.13, -0.07, 0.07, 0.8, 5.3, '#aeb4bc', { side: laid, top: (uu, vv) => (rich && Math.abs(frac(uu * 13) - 0.5) < 0.24 && Math.abs(frac(vv * 13) - 0.5) < 0.24 ? -1.5 : 0) });
  };
  const rebar = (u, v, ax) => {
    const at = spot(ax, u, v);
    for (const a of [-0.13, 0.13]) along(ax, u, v)(a - 0.02, a + 0.02, -0.08, 0.08, 0, 0.8, '#a9793f');
    for (let i = 0; i < 9; i++) {
      const [b, z] = [-0.07 + (i % 5) * 0.034, 1 + Math.floor(i / 5) * 0.8];
      const slide = (hash01(i, 5, seed) - 0.5) * 0.06;
      rod(at(-0.2 + slide, b, z), at(0.2 + slide, b, z), ['#8a4a2c', '#a9603c', '#6f3b25'][i % 3], 2);
    }
    for (const a of [-0.1, 0.1]) rod(at(a, -0.08, 2.2), at(a, 0.08, 2.2), '#3b4250', 1);
  };
  const pipes = (u, v, ax) => {
    const at = spot(ax, u, v);
    const col = ['#d9772e', '#8fa3b8', '#3f8f6a'][seed % 3];
    for (const [b, z] of [[-0.055, 1.4], [0.02, 1.4], [0.095, 1.4], [-0.018, 3.6], [0.058, 3.6]]) {
      const [p, q] = [at(-0.18, b, z), at(0.18, b, z)];
      atDepth(u + v + 0.1, () => {
        sk.pipe([p, q], 1.3, col);
        const [x, y] = P(...q);
        for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
          const d = Math.hypot(i, j) / S / 1.25;
          if (d < 1) body.setPhys(Math.round(x * S) + i, Math.round(y * S) + j, d < 0.62 ? hex('#262b38') : tone(col, 3.6, 0, 0));
        }
      });
    }
  };
  const lumber = (u, v, ax) => {
    const B = along(ax, u, v);
    for (const a of [-0.12, 0.12]) B(a - 0.02, a + 0.02, -0.08, 0.08, 0, 0.8, '#7a5230');
    const end = (uu, vv, z) => (rich ? (frac(z / 0.95) < 0.24 || frac((ax === 'u' ? vv : uu) * 16 / 0.9) < 0.22 ? -1.2 : (hash01(Math.floor(vv * 18 + uu * 18), Math.floor(z), seed) - 0.5) * 0.9) : 0);
    const edge = (uu, vv, z) => (rich && frac(z / 0.95) < 0.26 ? -1.1 : 0);
    B(-0.2, 0.2, -0.08, 0.08, 0.8, 3.7, TIMBER, { left: ax === 'u' ? edge : end, right: ax === 'u' ? end : edge, top: (uu, vv) => (rich && frac((ax === 'u' ? vv : uu) * 16 / 0.9) < 0.22 ? -1 : 0) });
    if (rich) for (const a of [-0.08, 0.08]) { const at = spot(ax, u, v); rod(at(a, 0.085, 0.8), at(a, 0.085, 3.7), '#2f6fd6', 1); rod(at(a, 0.085, 3.7), at(a, -0.08, 3.7), '#2f6fd6', 1); }
  };
  const boards = (u, v, ax) => { // tableros de encofrar
    const B = along(ax, u, v);
    B(-0.16, 0.16, -0.1, 0.1, 0, 0.7, '#7a5230');
    B(-0.15, 0.15, -0.09, 0.09, 0.7, 3.4, '#e0b04a', { side: (uu, vv, z) => (rich && frac(z / 0.55) < 0.4 ? -1.1 : 0), top: (uu, vv, z, x, y) => (rich ? (grain(x >> 2, y) - 0.5) * 0.8 : 0) });
  };
  const sacks = (u, v) => sk.sacks(u, v, 3, '#c9c3b4');
  const heap = (u, v, r, h, col) => {
    sk.contact(u, v, r, 0.3);
    atDepth(u + v, () => sk.revolve(u, v, 0, [[0, r], [h * 0.3, r * 0.82], [h * 0.65, r * 0.52], [h * 0.9, r * 0.22], [h, r * 0.05]], (q) => {
      const lump = rich ? (hash01(q.px >> 1, q.py >> 1, seed + 5) - 0.5) * 0.8 + (hash01(q.px >> 1, q.py, seed + 6) < 0.07 ? -0.9 : 0) : 0;
      return tone(col, q.v + lump, q.px, q.py);
    }, { cast: false }));
  };
  const reel = (u, v) => {
    sk.contact(u, v, 0.1, 0.3);
    atDepth(u + v, () => sk.revolve(u, v, 0, [[0, 0.1], [0.7, 0.1], [0.71, 0.055], [3, 0.055], [3.01, 0.1], [3.7, 0.1]], (q) => (q.cap ? (q.rad < 0.22 ? hex('#3a2a20') : tone('#b98a4f', 3 + (frac(q.rad * 4) < 0.2 ? -0.8 : 0), q.px, q.py)) : q.z > 0.7 && q.z < 3 ? tone('#2b2f3a', q.v + (frac(q.z * 1.6) < 0.4 ? 1 : 0), q.px, q.py) : tone('#b98a4f', q.v, q.px, q.py)), { cast: false }));
  };
  /** Hormigonera pequeña de tambor. */
  const churn = (u, v) => {
    sk.contact(u, v, 0.08, 0.3);
    rod([u - 0.08, v + 0.05, 0], [u, v, 3.4], '#3b4250', 2);
    rod([u + 0.08, v + 0.05, 0], [u, v, 3.4], '#3b4250', 2);
    atDepth(u + v + 0.05, () => sk.revolve(u, v, 2, [[0, 0.045], [1.4, 0.085], [2.8, 0.085], [4.4, 0.05]], (q) => (q.cap ? hex('#3b3f4a') : tone('#f07a1f', q.v + (Math.abs(q.z - 2.1) < 0.25 ? -1.2 : 0), q.px, q.py)), { cast: false }));
  };
  /** Contenedor de escombros. */
  const skip = (u, v, ax) => {
    const B = along(ax, u, v);
    shadow(u - (ax === 'u' ? 0.2 : 0.11), u + (ax === 'u' ? 0.2 : 0.11), v - (ax === 'u' ? 0.11 : 0.2), v + (ax === 'u' ? 0.11 : 0.2));
    B(-0.2, 0.2, -0.11, 0.11, 0, 4, YELLOW, {
      side: (uu, vv, z) => (z > 3.5 ? 1 : rich && frac((uu + vv) * 16 / 1.8) < 0.22 ? -0.8 : 0),
      top: (uu, vv, z, x, y) => {
        const d = Math.min(ax === 'u' ? 0.2 - Math.abs(uu - u) : 0.11 - Math.abs(uu - u), ax === 'u' ? 0.11 - Math.abs(vv - v) : 0.2 - Math.abs(vv - v));
        if (d < 0.02) return 0.6;
        const n = hash01(x >> 2, y >> 1, seed + 12);
        return hex(n < 0.25 ? '#9ca3af' : n < 0.45 ? '#a9603c' : n < 0.62 ? '#caa06a' : n < 0.8 ? '#6b7280' : '#d9d3c5');
      },
    });
    const at = spot(ax, u, v);
    rod(at(-0.1, 0, 4), at(0.02, 0.06, 7), '#b98a4f', 2);
    rod(at(0.08, -0.04, 4), at(0.14, 0.02, 6.2), '#94a3b8', 2);
  };
  /** Cristales y carpintería sobre un caballete. */
  const panes = (u, v, ax) => {
    const B = along(ax, u, v);
    B(-0.14, 0.14, -0.05, 0.05, 0, 0.8, '#7a5230');
    B(-0.12, 0.12, -0.02, 0.03, 0.8, 6, '#eef2f7', { [ax === 'u' ? 'left' : 'right']: (uu, vv, z) => { const a = (ax === 'u' ? uu - u : vv - v) + 0.12; return a % 0.12 < 0.015 || a % 0.12 > 0.105 || z < 1.2 || z > 5.6 ? 0.5 : hex(frac((a * 16 + z) / 4) < 0.25 ? '#d3ecfa' : '#7fb6dc'); } });
  };
  const paint = (u, v) => { for (const [a, b, col] of [[-0.07, -0.02, '#e5e9ef'], [0.02, -0.05, '#3b6ea8'], [0.06, 0.05, '#e5e9ef'], [-0.02, 0.06, '#d9542c']]) atDepth(u + v + a + b, () => sk.barrel(u + a, v + b, col, 2.6, 0.035)); };
  const barrow = (u, v) => {
    const g = '#2f8f6a';
    sk.contact(u, v, 0.08, 0.25);
    box(u - 0.07, u + 0.05, v - 0.05, v + 0.05, 1.4, 3.2, g, { top: () => hex('#8a6642') });
    rod([u + 0.05, v, 1.6], [u + 0.12, v, 0.6], '#262b38', 3);
    for (const s of [-0.045, 0.045]) rod([u - 0.05, v + s, 2], [u - 0.18, v + s, 3], '#caa06a', 1);
    rod([u - 0.06, v + 0.05, 0], [u - 0.06, v + 0.05, 1.6], '#3b4250', 1);
  };
  const tarped = (u, v, ax) => along(ax, u, v)(-0.17, 0.17, -0.1, 0.1, 0, 3.6, '#2f6fd6', { side: (uu, vv, z) => (rich && frac((uu + vv) * 5 + z * 0.12) < 0.3 ? -0.9 : 0), top: (uu, vv) => (rich && frac(uu * 5 - vv * 3) < 0.25 ? -0.7 : 0) });

  const PILES = { bricks, blocks, rebar, pipes, lumber, boards, sacks, reel, churn, panes, paint, barrow, tarped };

  // --- andamio ---
  /**
   * Andamio sobre una cara: 'left' (plano v = at) o 'right' (plano u = at), entre a0 y a1 y hasta `top`.
   * o: { net: 0–1 de los vanos con malla, from: primer vano, deck: gente en las plataformas }
   */
  const scaffold = (face, at, a0, a1, top, o = {}) => {
    const L = face === 'left';
    const pt = (a, off, z) => (L ? [a, at + off, z] : [at + off, a, z]);
    const n = Math.max(1, Math.round((a1 - a0) / 0.42));
    const st = (a1 - a0) / n;
    const lifts = Math.max(1, Math.ceil((top - 1) / LIFT));
    const [IN, OUT] = [0.02, 0.12];
    const pole = tone(GALV, L ? 3.2 : 2.4, 0, 0);
    const dim = tone(GALV, 1.2, 0, 0);
    const stair = Math.floor(hash01(n, L ? 1 : 2, seed + 21) * n);
    for (let i = o.from || 0; i < n; i++) {
      const [p, q] = [a0 + i * st, a0 + (i + 1) * st];
      rod(pt(p, IN, 0), pt(p, IN, top), dim, 1);
      if (i === n - 1) rod(pt(q, IN, 0), pt(q, IN, top), dim, 1);
      for (let k = 1; k <= lifts; k++) {
        const z = Math.min(top - 0.5, k * LIFT);
        const deck = (u, v, zz, x, y) => {
          if (kit.snowAt(x, y, 0.9)) return SNOW.light;
          const b = ((L ? v : u) - at - IN) / (OUT - IN);
          return tone(TIMBER, (frac(b * 3) < 0.2 ? 1.6 : 2.9) + (rich ? (grain(x >> 2, y) - 0.5) * 0.7 : 0), x, y);
        };
        if (L) body.floor(p, q, at + IN, at + OUT, z, deck); else body.floor(at + IN, at + OUT, p, q, z, deck);
        body.surface([pt(p, OUT, z - 0.6), pt(q, OUT, z - 0.6), pt(q, OUT, z + 0.5), pt(p, OUT, z + 0.5)], (u, v, zz, x, y) => tone(zz < z - 0.1 ? '#7b8798' : '#e8b21c', L ? 2.6 : 1.7, x, y));
        if (o.deck) o.deck(i, k, pt((p + q) / 2, 0.07, z), k === lifts);
      }
      rod(pt(p, OUT, 0), pt(p, OUT, top + 2), pole, 2);
      if (i === n - 1) rod(pt(q, OUT, 0), pt(q, OUT, top + 2), pole, 2);
      for (let k = 1; k <= lifts; k++) {
        const z = Math.min(top - 0.5, k * LIFT);
        rod(pt(p, OUT, z + 2.8), pt(q, OUT, z + 2.8), pole, 1);
        if (rich) rod(pt(p, OUT, z + 1.6), pt(q, OUT, z + 1.6), pole, 1);
      }
      if (rich) {
        for (let k = 0; k < lifts; k++) {
          const [z0, z1] = [k * LIFT, Math.min(top - 0.5, (k + 1) * LIFT)];
          if (i === stair) {
            const s = k % 2 ? [q - 0.06, p + 0.1] : [p + 0.06, q - 0.1];
            for (let t = 0; t <= 1; t += 0.14) rod(pt(s[0] + (s[1] - s[0]) * t, 0.05, z0 + (z1 - z0) * t), pt(s[0] + (s[1] - s[0]) * t, 0.1, z0 + (z1 - z0) * t), '#f4d35e', 1);
            for (const b of [0.05, 0.1]) rod(pt(s[0], b, z0), pt(s[1], b, z1), '#e8b21c', 1);
          } else if ((i + k) % 3 === 0) rod(pt(p, OUT, z0), pt(q, OUT, z1), mix(pole, INK, 0.25), 1);
        }
      }
      const base = 0.03;
      if (rich) { const [bu, bv] = pt(p, OUT, 0); box(bu - base, bu + base, bv - base, bv + base, 0, 0.5, '#7a5230'); }
      if (hash01(i, L ? 7 : 8, seed + 22) < (o.net || 0)) {
        // malla verde: se transparenta lo que hay detrás
        body.surface([pt(p, OUT + 0.01, 0.8), pt(q, OUT + 0.01, 0.8), pt(q, OUT + 0.01, top + 1.6), pt(p, OUT + 0.01, top + 1.6)], (u, v, z, x, y) => {
          const a = (L ? u : v) - p;
          const under = body.getPhys(x, y);
          const fold = Math.sin(a * 34 + Math.sin(z * 0.4) * 1.2) * 0.09;
          const hem = frac(z / LIFT) < 0.07 ? 0.25 : 0;
          const k = Math.min(0.85, 0.5 + fold + hem + (rich && (x + y) % 2 ? 0.1 : 0) - (L ? 0 : 0.02));
          const col = L ? NET : mix(NET, INK, 0.22);
          return under[3] ? mix(under, col, k) : [col[0], col[1], col[2], Math.round(k * 255)];
        });
      }
    }
  };

  // --- grúa torre ---
  /** Mástil y zapata (detrás del edificio). */
  const mast = (u, v, h) => {
    shadow(u - 0.17, u + 0.17, v - 0.17, v + 0.17);
    box(u - 0.17, u + 0.17, v - 0.17, v + 0.17, 0, 1.6, CONC, { rough: 0.6 });
    box(u - 0.12, u + 0.12, v - 0.12, v + 0.12, 1.6, 3.6, '#9aa1ab', { side: (uu, vv, z) => (Math.abs(z - 2.6) < 0.2 ? -1 : 0) });
    atDepth(u + v, () => (S >= 2 ? sk.lattice(u, v, 3.6, h - 3.6, 0.07, 0.07, YELLOW, 5, 2) : body.rect(...body.project(u, v, h).map((q, i) => q - (i ? 0 : 1)), 2, h - 3, hex(YELLOW))));
  };
  /** Pluma, contrapluma, cabina, gancho y su carga (delante de todo). */
  const jib = (u, v, h, L, hu, hz, load) => atDepth(u + v + 0.02, () => {
    const t = sk.rampOf(YELLOW);
    const back = 0.55;
    // contrapluma con sus lastres
    sk.truss([u - back, v, h], [u, v, h], 1.6, 0.04, YELLOW);
    box(u - back, u - back + 0.16, v - 0.06, v + 0.06, h - 3, h + 1.4, '#9aa1ab', { side: (uu, vv) => (rich && frac((uu + vv) * 16 / 1.3) < 0.2 ? -1 : 0) });
    // cabina giratoria
    box(u - 0.08, u + 0.08, v - 0.08, v + 0.08, h - 1.4, h + 0.4, '#d99a06');
    box(u + 0.02, u + 0.16, v + 0.03, v + 0.15, h - 4.6, h - 0.4, YELLOW, { side: (uu, vv, z) => (z > h - 3.4 && z < h - 1.2 ? hex(lit ? '#ffe08a' : frac((uu + vv) * 9) < 0.3 ? '#d3ecfa' : '#5f9fd0') : 0) });
    // torreta y tirantes
    const apex = P(u, v, h + 8);
    for (const [a, b, k] of [[-0.06, 0, 2], [0.06, 0, 3], [0, 0.06, 1]]) wire(P(u + a, v + b, h), apex, t[k], 2);
    // pluma triangular
    const n = Math.max(4, Math.round(L / 0.13));
    const pt = (i, s, z) => P(u + (L * i) / n, v + s * 0.05, h + z);
    for (let i = 0; i < n; i++) {
      if (S >= 2) for (const s of [-1, 1]) { wire(pt(i, s, 0), pt(i + 0.5, 0, 2.4), t[s > 0 ? 2 : 1], 1); wire(pt(i + 0.5, 0, 2.4), pt(i + 1, s, 0), t[s > 0 ? 2 : 1], 1); }
      if (rich) wire(pt(i, -1, 0), pt(i, 1, 0), t[1], 1);
    }
    wire(pt(0, -1, 0), pt(n, -1, 0), t[1], 2);
    wire(pt(0, 1, 0), pt(n, 1, 0), t[2], 2);
    wire(pt(0, 0, 2.4), pt(n - 0.5, 0, 2.4), t[3], 2);
    for (const f of [0.45, 0.9]) wire(apex, pt(n * f, 0, 2.4), hex('#8d98a8'), 1);
    wire(apex, P(u - back + 0.06, v, h + 1.6), hex('#8d98a8'), 1);
    if (lit) { const [x, y] = P(u + L, v, h + 2.4); body.rect(Math.round(x), Math.round(y) - 1, 1, 1, hex('#ff4d4d')); }
    // carro, cable, polipasto y carga
    box(u + hu - 0.05, u + hu + 0.05, v - 0.05, v + 0.05, h - 0.9, h, '#5b6574');
    const drop = P(u + hu, v, hz);
    for (const dx of rich ? [-0.4, 0.4] : [0]) wire([P(u + hu, v, h)[0] + dx, P(u + hu, v, h)[1]], [drop[0] + dx, drop[1]], hex('#3b4250'), 1);
    body.rect(Math.round(drop[0]) - 1, Math.round(drop[1]) - 1, 2, 2, hex('#e8742c'));
    const [cu, cv, z] = [u + hu, v, hz - 4.5];
    for (const [a, b] of [[-0.17, 0], [0.17, 0]]) wire(drop, P(cu + a, cv + b, z + 1.2), hex('#3b4250'), 1);
    if (load === 'bucket') box(cu - 0.08, cu + 0.08, cv - 0.08, cv + 0.08, z - 2.4, z + 1.4, '#7b8798', { side: (uu, vv, zz) => (zz < z - 1 ? -1 : 0), top: () => hex('#9aa1ab') });
    else if (load === 'beam') box(cu - 0.26, cu + 0.26, cv - 0.02, cv + 0.02, z, z + 1.3, PRIMER, { side: (uu, vv, zz) => (zz > z + 0.35 && zz < z + 0.95 ? -1.1 : 0) });
    else for (let i = 0; i < 4; i++) box(cu - 0.22, cu + 0.22, cv - 0.06 + i * 0.03, cv - 0.035 + i * 0.03, z, z + 1, TIMBER);
  });

  /** Foco de obra sobre trípode. */
  const floodlight = (u, v, r) => {
    for (const [a, b] of [[-0.07, 0.03], [0.07, -0.03], [0.04, 0.07]]) rod([u + a, v + b, 0], [u, v, 5], '#3b4250', 2);
    rod([u, v, 4], [u, v, 13], '#8d98a8', 2);
    atDepth(u + v, () => {
      const [x, y] = body.project(u, v, 13);
      body.rect(x - 2, y - 2, 4, 3, hex('#3b4250'));
      for (let j = 0; j < 2 * S; j++) for (let i = 0; i < 3 * S; i++) body.setPhys((x - 2) * S + (S >> 1) + i, (y - 2) * S + (S >> 1) + j, lit ? hex((i + j) % 4 ? '#fff6cf' : '#ffffff') : hex('#cfd8e3'));
    });
    if (lit) kit.lightPool(u, v, r, 0.5);
  };

  // --- estructura de hormigón ---
  const slabTop = (shaded, v1) => (u, v, z, x, y) => {
    if (!shaded && kit.snowAt(x, y, 0.95)) return SNOW.light;
    let l = 3 + (rich && !shaded ? (grain(x >> 1, y >> 1, 3) - 0.5) * 0.5 : 0);
    if (shaded) l -= v1 - v < 0.16 ? 0.6 : 1.9; // bajo techo solo entra el sol por el borde
    return tone(CONC, l, x, y);
  };
  /**
   * Pilares y forjados hasta la altura `top` sobre [u0, u1] × [v0, v1].
   * o: { walls: plantas con cerramiento de ladrillo, wip: la última planta está encofrada }
   */
  const concreteFrame = ([u0, u1, v0, v1], top, o) => {
    const [nu, nv] = [Math.max(1, Math.round((u1 - u0) / 0.5)), Math.max(1, Math.round((v1 - v0) / 0.5))];
    const cols = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) cols.push([u0 + 0.05 + ((u1 - u0 - 0.1) * i) / nu, v0 + 0.05 + ((v1 - v0 - 0.1) * j) / nv]);
    cols.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
    const floors = Math.max(1, Math.round(top / FLOOR_H));
    const big = Math.min(u1 - u0, v1 - v0) > 0.9;
    const [ku, kv] = [u0 + (u1 - u0) * 0.42, v0 + (v1 - v0) * 0.42];
    for (let k = 0; k < floors; k++) {
      const [z, zt] = [k * FLOOR_H, (k + 1) * FLOOR_H];
      const last = k === floors - 1;
      const fresh = last && o.wip; // planta en curso: puntales, encofrado y esperas
      body.floor(u0, u1, v0, v1, z, slabTop(!(last && !o.roof), v1));
      const core = () => { if (big) box(ku - 0.2, ku + 0.2, kv - 0.2, kv + 0.2, z, zt, '#a7adb6', { rough: 0.5, side: (uu, vv, zz) => (zz - z < 5 && Math.abs(uu + vv - ku - kv) < 0.28 && Math.abs(uu + vv - ku - kv) > 0.14 ? hex('#3a3f4d') : zz - z < 0.6 ? -0.8 : 0) }); };
      let cored = false;
      for (const [cu, cv] of cols) {
        if (!cored && cu + cv > ku + kv) { core(); cored = true; }
        if (big && Math.abs(cu - ku) < 0.24 && Math.abs(cv - kv) < 0.24) continue;
        box(cu - 0.045, cu + 0.045, cv - 0.045, cv + 0.045, z, zt - 1, fresh ? '#e0b04a' : CONC, { rough: 0.5, side: (uu, vv, zz) => (fresh && rich && frac((zz - z) / 2) < 0.2 ? hex('#7a5230') : zz > zt - 2 ? -0.8 : 0) });
      }
      if (fresh && S >= 2) { // puntales
        for (let u = u0 + 0.14; u < u1 - 0.05; u += 0.17) rod([u, v1 - 0.05, z], [u, v1 - 0.05, zt - 1], '#d9542c', 1);
        for (let v = v1 - 0.18; v > v0 + 0.05; v -= 0.17) rod([u1 - 0.05, v, z], [u1 - 0.05, v, zt - 1], '#b8431f', 1);
      }
      if (k < (o.walls || 0)) brickWalls([u0, u1, v0, v1], z, zt - 1, nu, nv, k);
      if (last && o.open) break; // aún sin el forjado de encima
      // forjado de encima
      const e = 0.05;
      const rim = (uu, vv, zz) => (fresh ? hex(frac((uu + vv) * 4) < 0.08 ? '#8a5a2b' : '#e0b04a') : zz < zt - 0.8 ? -0.7 : 0.3);
      body.box(u0 - e, u1 + e, v0 - e, v1 + e, zt - 1.2, zt, ramp(CONC), { left: faces(CONC, { side: rim }).left, right: faces(fresh ? CONC : CONC, { side: (a, b, q) => { const r = rim(a, b, q); return Array.isArray(r) ? mix(r, INK, 0.25) : r; } }).right, top: slabTop(!last, v1) });
      if (last && fresh) {
        // mallazo a la vista en la mitad por hormigonar
        const half = u0 + (u1 - u0) * 0.45;
        if (S >= 2) body.floor(half, u1, v0, v1, zt, (u, v, zz, x, y) => (kit.snowAt(x, y, 0.8) ? SNOW.light : frac(u * 9) < (rich ? 0.14 : 0.25) || frac(v * 9) < (rich ? 0.14 : 0.25) ? hex('#7a4128') : tone('#e0b04a', 3, x, y)));
        for (const [cu, cv] of cols) for (const [a, b] of rich ? [[-0.03, -0.03], [0.03, -0.03], [-0.03, 0.03], [0.03, 0.03]] : [[0, 0]]) rod([cu + a, cv + b, zt], [cu + a, cv + b, zt + 2.6], '#8a4a2c', 1);
      }
      if (S >= 2 && k >= (o.walls || 0) - 1) guard([u0 - e, u1 + e, v0 - e, v1 + e], zt);
    }
    return floors * FLOOR_H;
  };
  /** Barandilla de seguridad en los dos bordes que se ven. */
  const guard = ([u0, u1, v0, v1], z) => {
    const seg = (a, b) => {
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25));
      for (let i = 0; i <= n; i++) { const p = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]; rod([...p, z], [...p, z + 3], '#e8742c', 1); }
      rod([...a, z + 3], [...b, z + 3], '#f7d046', 1);
      if (rich) rod([...a, z + 1.7], [...b, z + 1.7], '#e8742c', 1);
    };
    seg([u0, v1], [u1, v1]);
    seg([u1, v0], [u1, v1]);
  };
  /** Cerramiento de ladrillo entre pilares, con sus huecos y alguna hilada a medias. */
  const brickWalls = ([u0, u1, v0, v1], z0, z1, nu, nv, k) => {
    const wall = (a0, len, n, lv, salt) => (a, z, x, y) => {
      const t = ((a - a0) / len) * n;
      const bay = Math.floor(t);
      const q = t - bay;
      if (q < 0.1 || q > 0.9) return undefined; // pilar
      const own = hash01(bay, k, seed + salt);
      const top = own < 0.25 ? z0 + (z1 - z0) * (0.35 + 0.25 * Math.floor(q * 3)) : z1;
      if (z > top) return null;
      if (q > 0.3 && q < 0.7 && z - z0 > 2 && z - z0 < 5) return Math.abs(q - 0.5) > 0.18 || z - z0 < 2.3 ? tone('#eceff3', lv + 0.6, x, y) : null;
      const row = Math.floor((z - z0) / 0.75);
      const joint = rich && (frac((z - z0) / 0.75) < 0.28 || frac((a * 16) / 1.75 + (row % 2) * 0.5) < 0.12);
      return tone(BRICK, lv + (joint ? -0.9 : (hash01(Math.floor((a * 16) / 1.75 + (row % 2) * 0.5), row, seed + 3) - 0.5) * 0.7), x, y);
    };
    const L = wall(u0, u1 - u0, nu, 2.5, 31);
    const R = wall(v0, v1 - v0, nv, 1.4, 32);
    body.surface([[u0, v1, z0], [u1, v1, z0], [u1, v1, z1], [u0, v1, z1]], (u, v, z, x, y) => L(u, z, x, y) || null);
    body.surface([[u1, v1, z0], [u1, v0, z0], [u1, v0, z1], [u1, v1, z1]], (u, v, z, x, y) => R(v, z, x, y) || null);
  };

  // --- pórticos de acero ---
  /** `part` 0–1: cuánta nave está montada. */
  const steelFrame = ([u0, u1, v0, v1], H, part, o = {}) => {
    const lu = u1 - u0;
    const lv = v1 - v0;
    const onU = lu >= lv; // los pórticos se suceden a lo largo del lado mayor
    const rise = Math.min(4, H * 0.3);
    const He = H - rise * 0.5;
    const n = Math.max(2, Math.round((onU ? lu : lv) / 0.5));
    const at = (t, s, z) => (onU ? [u0 + t * lu, v0 + s * lv, z] : [u0 + s * lu, v0 + t * lv, z]);
    body.floor(u0 - 0.04, u1 + 0.04, v0 - 0.04, v1 + 0.04, 0.01, sk.slabs(CONC, 2, 0.8));
    const upto = Math.max(1, Math.round(n * part));
    const col = (t, s) => {
      const [a, b] = at(t, s, 0);
      box(a - 0.05, a + 0.05, b - 0.05, b + 0.05, 0, 0.7, '#7b8798');
      box(a - 0.032, a + 0.032, b - 0.032, b + 0.032, 0.7, He, PRIMER, { side: (uu, vv) => (rich && Math.abs(onU ? vv - b + uu - a : uu - a + vv - b) < 0.012 ? -1.2 : 0) });
    };
    const roofZ = (s) => He + rise * (1 - Math.abs(s - 0.5) * 2);
    // del pórtico del fondo al más cercano
    for (let i = 0; i <= upto; i++) {
      const t = i / n;
      col(t, 0);
      if (S >= 2) for (let j = 0; j < 10; j++) { // cercha en celosía
        const [s0, s1] = [j / 10, (j + 1) / 10];
        rod(at(t, s0, roofZ(s0)), at(t, s1, roofZ(s1)), '#c4603f', 2);
        rod(at(t, s0, He - 1.2), at(t, s1, He - 1.2), '#7f3524', 2);
        rod(at(t, j % 2 ? s0 : s1, He - 1.2), at(t, j % 2 ? s1 : s0, roofZ(j % 2 ? s1 : s0)), '#96402b', 1);
      } else rod(at(t, 0, He), at(t, 0.5, He + rise), PRIMER), rod(at(t, 0.5, He + rise), at(t, 1, He), PRIMER);
      col(t, 1);
      if (!i) continue;
      const t0 = (i - 1) / n;
      for (const s of rich ? [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1] : [0, 0.5, 1]) rod(at(t0, s, roofZ(s) + 0.4), at(t, s, roofZ(s) + 0.4), s < 0.5 ? '#8f98a6' : '#aeb9c6', 1);
      rod(at(t0, 1, He * 0.5), at(t, 1, He * 0.5), '#8f98a6', 1);
      if (i === 1 || i === n) { rod(at(t0, 1, 0.7), at(t, 1, He), '#7b8798', 1); rod(at(t0, 1, He), at(t, 1, 0.7), '#7b8798', 1); }
      // chapas ya atornilladas en la cubierta y zócalo de bloque
      if (i <= (o.sheets || 0) * n) {
        const sheet = (s0, s1, lvl) => body.surface([at(t0, s0, roofZ(s0) + 0.7), at(t, s0, roofZ(s0) + 0.7), at(t, s1, roofZ(s1) + 0.7), at(t0, s1, roofZ(s1) + 0.7)], (u, v, z, x, y) => (kit.snowAt(x, y, 1) ? SNOW.light : tone('#c3ccd8', lvl + (frac((onU ? u : v) * 16 / 1.4) < 0.25 ? -0.8 : 0), x, y)));
        sheet(0, 0.5, 2.1);
        if (i <= (o.sheets || 0) * n - 1) sheet(0.5, 1, 3.1);
      }
      if (o.plinth) {
        const [a, b] = [at(t0, 1, 0), at(t, 1, 0)];
        body.surface([[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], 2.6], [a[0], a[1], 2.6]], (u, v, z, x, y) => tone('#aeb4bc', (onU ? 2.5 : 1.4) - (rich && (frac(z / 1.3) < 0.18 || frac((u + v) * 16 / 2.4 + (Math.floor(z / 1.3) % 2) * 0.5) < 0.1) ? 0.9 : 0), x, y));
      }
    }
  };

  // --- entramado de madera ---
  /** Casa de entramado: plataforma, montantes, tableros, cerchas y tejado según `part` (0–3). */
  const timberFrame = ([u0, u1, v0, v1], He, rise, part) => {
    const storey = He > 13 ? He / 2 : He;
    const levels = He > 13 ? 2 : 1;
    box(u0 - 0.02, u1 + 0.02, v0 - 0.02, v1 + 0.02, 0, 1, CONC);
    body.floor(u0, u1, v0, v1, 1, (u, v, z, x, y) => tone(PLY, 2.8 - (rich && (frac(u * 3) < 0.04 || frac(v * 5) < 0.06) ? 1 : 0), x, y));
    const wallsUp = Math.min(levels, Math.floor(part * levels + 0.01) || (part > 0 ? 1 : 0));
    const st = rich ? 0.085 : 0.16;
    for (let k = 0; k < wallsUp; k++) {
      const [z0, z1] = [1 + k * (storey - 0.5), 1 + (k + 1) * (storey - 0.5)];
      const stud = (a, b) => box(a - 0.014, a + 0.014, b - 0.014, b + 0.014, z0, z1, TIMBER);
      const run = (a, b, onU) => { const n = Math.round((onU ? u1 - u0 : v1 - v0) / st); for (let i = 0; i <= n; i++) onU ? stud(u0 + ((u1 - u0) * i) / n, b) : stud(a, v0 + ((v1 - v0) * i) / n); };
      run(0, v0, true);
      run(u0, 0, false);
      run(0, (v0 + v1) / 2, true);
      // paños ya entablados: por detrás de los montantes de las dos caras vistas
      const osb = (cover, lv, salt) => (a, t, z, x, y) => {
        if (t > cover) return null;
        const q = frac(t * 3);
        if (q > 0.32 && q < 0.68 && z - z0 > storey * 0.32 && z - z0 < storey * 0.8) return null; // ventana
        if (rich && (frac(t * 4) < 0.03 || Math.abs(z - z0 - storey * 0.5) < 0.12)) return tone('#a87d42', lv, x, y);
        return tone('#d9b06a', lv + (rich ? (hash01(x >> 1, y >> 1, seed + salt) - 0.5) * 1.3 : 0), x, y);
      };
      const cov = part >= 2 ? (k ? 0.7 : 1) : part >= 1 ? 0.45 : 0;
      run(0, v1, true);
      const A = osb(cov, 2.6, 41);
      body.surface([[u0, v1 + 0.016, z0], [u1, v1 + 0.016, z0], [u1, v1 + 0.016, z1], [u0, v1 + 0.016, z1]], (u, v, z, x, y) => A(u, (u - u0) / (u1 - u0), z, x, y));
      run(u1, 0, false);
      const D = osb(cov * 0.8, 1.5, 42);
      body.surface([[u1 + 0.016, v1, z0], [u1 + 0.016, v0, z0], [u1 + 0.016, v0, z1], [u1 + 0.016, v1, z1]], (u, v, z, x, y) => D(v, (v - v0) / (v1 - v0), z, x, y));
      const e = 0.02;
      const next = k < wallsUp - 1;
      body.box(u0 - e, u1 + e, v0 - e, v1 + e, z1 - 0.8, z1, ramp(TIMBER), { ...faces(TIMBER), top: (u, v, z, x, y) => (next || Math.min(u - u0, u1 - u, v - v0, v1 - v) < 0.03 ? tone(next ? PLY : TIMBER, 3, x, y) : frac(u * 16 / 1.6) < 0.25 ? tone(TIMBER, 2.4, x, y) : null) });
    }
    if (part < 2) return;
    // cerchas del tejado, con la cumbrera a lo largo de u
    const zt = 1 + wallsUp * (storey - 0.5);
    const mid = (v0 + v1) / 2;
    const o = 0.07;
    const n = Math.max(3, Math.round((u1 - u0) / 0.13));
    for (let i = 0; i <= n; i++) {
      const u = u0 + ((u1 - u0) * i) / n;
      rod([u, v0 - o, zt - 0.6], [u, mid, zt + rise], '#a97f49', 2);
      rod([u, mid, zt], [u, mid, zt + rise], '#a97f49', 1);
      rod([u, v0, zt], [u, v1, zt], '#8d6636', 1);
      rod([u, v1 + o, zt - 0.6], [u, mid, zt + rise], '#e3c08a', 2);
    }
    rod([u0 - 0.04, mid, zt + rise], [u1 + 0.04, mid, zt + rise], '#e9cb98', 2);
    const cover = part >= 3 ? 1 : 0.4; // tablero e impermeable, que avanzan de atrás adelante
    body.surface([[u0 - 0.05, v1 + o, zt - 0.6], [u1 + 0.05, v1 + o, zt - 0.6], [u1 + 0.05, mid, zt + rise], [u0 - 0.05, mid, zt + rise]], (u, v, z, x, y) => {
      const t = (u - u0 + 0.05) / (u1 - u0 + 0.1);
      if (kit.snowAt(x, y, 1) && t < cover) return SNOW.light;
      const s = (z - zt + 0.6) / (rise + 0.6);
      if (t < cover * (part >= 3 ? 0.75 : 0) && s < 0.72) return rich && frac(s * 5) < 0.12 ? tone(TIMBER, 2.6, x, y) : tone('#4f6f8f', 2.7, x, y);
      if (t < cover - Math.floor(s * 3) * 0.08) return tone('#d9b06a', 3 + (rich ? (hash01(x >> 1, y >> 1, seed + 43) - 0.5) * 1.2 - (frac(s * 3) < 0.05 ? 1 : 0) : 0), x, y);
      return null;
    });
  };

  return {
    rod, box, worker, spans, hoarding, mesh, gate, hut, toilet, heap, skip, scaffold, mast, jib, floodlight,
    concreteFrame, steelFrame, timberFrame, guard, PILES,
  };
}
