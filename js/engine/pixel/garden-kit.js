/**
 * KIT DE JARDINERÍA: plantas y piezas de jardín con acabado de cerca.
 *
 * - Invernadero victoriano de hierro y cristal: rotonda con cúpula y alas de cañón con plantas dentro.
 * - Parterres de forma libre con seto bajo y flores en franjas, bordados de jardín francés.
 * - Estanque redondo con nenúfares, arco de rosas, pérgolas, tejado de pabellón oriental.
 * - Plantas: palmera, helecho, cactus (columnar y de bola), agave, sauce, topiarios y rocas.
 *
 * Coordenadas de parcela (f hacia la calle, l a lo largo) y altura z en píxeles, como los demás kits.
 */

import { hex, mix, hash01 } from './pixel-canvas.js';
import { smooth } from './ground-hd.js';
import { SNOW, LEAF_STOPS, lerpStops } from './lot-kit.js';

const TILE = 22.63;
const IRON = '#3d4d55';

export function createGardenKit(kit, o, c, sk) {
  const { body, front, S, seed, look } = c;
  const { prop, fl, sv, uv, snowAt } = kit;
  const { P, tone, rich } = sk;
  const fOf = (u, v) => (front === 'u' ? u : v);
  const lOf = (u, v) => (front === 'u' ? v : u);
  const on = !!o.night && !o.suspended && !o.closed;
  const frozen = look.snow > 0.55;
  const bloomOn = look.cover > 0.35 && look.snow < 0.3;
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  /** Verde de una planta de hoja caduca según la estación. */
  const leafCol = (base = '#4f9a45', k = 0.7) => lerpStops([hex(base), ...LEAF_STOPS.slice(1)], clamp01(look.tint * 1.2) * k);
  const cast = (f0, f1, l0, l1, z0, z1, round) => {
    if (!body.casters) return;
    const [ua, va] = uv(f0, l0);
    const [ub, vb] = uv(f1, l1);
    body.casters.push([Math.min(ua, ub), Math.max(ua, ub), Math.min(va, vb), Math.max(va, vb), z0, z1, ...(round ? [1] : [])]);
  };

  // -------------------------------------------------------------------------
  // Flores y parterres
  // -------------------------------------------------------------------------

  /** Mata de flores: cada celda es una flor con su luz, separada de las vecinas por hoja y sombra. */
  const bloom = (color, x, y) => {
    const leaf = bloomOn ? '#3f8a3a' : look.cover > 0.1 ? '#6f7a42' : '#6b4f33';
    if (!rich) {
      const n = hash01(x, y, seed + 39);
      return bloomOn && n < 0.62 ? tone(color, n < 0.16 ? 3.4 : 2.3, x, y) : tone(leaf, n < 0.8 ? 2 : 1, x, y);
    }
    if (S >= 8) { x = (x + 0.5) / 2; y = (y + 0.5) / 2; } // la misma mata, con el doble de definición
    const [cw, ch] = [6, 5];
    const row = Math.floor(y / ch);
    const xx = x + (row % 2) * 3;
    const col = Math.floor(xx / cw);
    const n = hash01(col, row, seed + 39);
    const dx = xx - col * cw - (S >= 8 ? 3 : 2.5) - (n - 0.5) * 1.6;
    const dy = y - row * ch - 2 - (hash01(col, row, seed + 40) - 0.5) * 1.4;
    const d = dx * dx + dy * dy * 1.3;
    if (bloomOn && n < 0.9 && d < 5.2) return tone(color, d < 0.7 && n > 0.45 ? 4 : 2.2 - (dx + dy) * 0.42 + (n - 0.5) * 0.7, x, y);
    return tone(leaf, 1.5 + (hash01(x >> 1, y >> 1, seed + 41) - 0.5) * 2 - (dy > 1.5 ? 0.8 : 0), x, y);
  };
  /** Cuerpo bajo de planta libre: `mask(f, l)` decide la forma; `side` y `top` colorean cantos y tapa. */
  const extrude = (f0, f1, l0, l1, z0, h, mask, side, top) => {
    const e = 0.03;
    const n = Math.max(1, Math.round(h * S));
    for (let i = 0; i <= n; i++) {
      const z = z0 + (h * i) / n;
      body.surface([sv(f0, l0, z), sv(f1, l0, z), sv(f1, l1, z), sv(f0, l1, z)], (u, v, zz, x, y) => {
        const f = fOf(u, v);
        const l = lOf(u, v);
        if (!mask(f, l)) return null;
        if (i === n) return top(f, l, x, y);
        const up = (z0 + h - z) / 16; // la tapa pasa por delante de este punto
        if (mask(f + up, l + up)) return null;
        const right = front === 'u' ? !mask(f + e, l) : !mask(f, l + e);
        return side(right ? 1.1 : 2.1, z - z0, x, y, f, l);
      });
    }
  };
  /** Hoja de seto recortado con luz v. */
  const boxwood = (v, x, y) => {
    const n = hash01(x >> 2, (y + ((x >> 2) % 2) * 2) >> 2, seed + 34);
    return tone(leafCol('#3f7f3f', 0.25), v + (n - 0.5) * 1.5 + (rich ? hash01(x >> 1, y >> 1, seed + 35) - 0.5 : 0), x, y);
  };
  /**
   * Parterre de curva libre: sigue `pts` con semiancho `w`, seto bajo alrededor y flores en franjas
   * de los colores dados a lo largo de la curva.
   */
  const curvedBed = (pts, w, colors) => {
    const line = sk.curve(pts, 6);
    const fs = pts.map((p) => p[0]);
    const ls = pts.map((p) => p[1]);
    const [f0, f1, l0, l1] = [Math.min(...fs) - w - 0.05, Math.max(...fs) + w + 0.05, Math.min(...ls) - w - 0.05, Math.max(...ls) + w + 0.05];
    for (let i = 0; i < line.length; i += 2) kit.blocked.push([line[i][0], line[i][1], w]);
    // distancia a la curva y avance a lo largo, precalculados en una rejilla fina
    const G = rich ? 48 : 16;
    const nf = Math.ceil((f1 - f0) * G) + 1;
    const nl = Math.ceil((l1 - l0) * G) + 1;
    const dist = new Float32Array(nf * nl);
    const along = new Float32Array(nf * nl);
    for (let i = 0; i < nf; i++) for (let j = 0; j < nl; j++) {
      const f = f0 + i / G;
      const l = l0 + j / G;
      let best = 9;
      let where = 0;
      if (sk.near(line, f, l) > w + 0.1) { dist[i * nl + j] = 9; continue; }
      for (let k = 0; k < line.length - 1; k++) {
        const [af, al] = line[k];
        const df = line[k + 1][0] - af;
        const dl = line[k + 1][1] - al;
        const q = clamp01(((f - af) * df + (l - al) * dl) / (df * df + dl * dl || 1));
        const d = Math.hypot(f - af - df * q, l - al - dl * q);
        if (d < best) { best = d; where = (k + q) / (line.length - 1); }
      }
      dist[i * nl + j] = best;
      along[i * nl + j] = where;
    }
    const at = (arr, f, l) => arr[Math.max(0, Math.min(nf - 1, Math.round((f - f0) * G))) * nl + Math.max(0, Math.min(nl - 1, Math.round((l - l0) * G)))];
    fl(f0 - 0.04, f1 + 0.04, l0 - 0.04, l1 + 0.04, (u, v, z, x, y) => {
      const d = at(dist, fOf(u, v), lOf(u, v));
      return d < w + 0.045 ? (snowAt(x, y, 0.9) ? SNOW.light : tone('#8f8778', 1.2, x, y)) : null;
    });
    const mid = line[Math.floor(line.length / 2)];
    prop(mid[0], mid[1], () => {
      extrude(f0, f1, l0, l1, 0, 1.8, (f, l) => at(dist, f, l) < w, (v, z, x, y) => boxwood(v - (z < 0.5 ? 0.7 : 0), x, y), (f, l, x, y) => {
        if (snowAt(x, y, 1)) return SNOW.light;
        const d = at(dist, f, l);
        if (d > w - 0.055) return boxwood(2.9, x, y);
        if (d > w - 0.085) return boxwood(0.3, x, y);
        const k = at(along, f, l) + (hash01(x >> 2, y >> 2, seed + 45) - 0.5) * 0.06;
        return bloom(colors[Math.max(0, Math.min(colors.length - 1, Math.floor(k * colors.length)))], x, y);
      });
    });
  };
  /** Bordado de jardín francés: cuadro de césped con volutas de boj, flores dentro y marco de seto. */
  const parterre = (f0, l0, size, color, centre) => {
    const m = size / 2;
    kit.blocked.push([f0 + m, l0 + m, m]);
    fl(f0, f0 + size, l0, l0 + size, kit.lawnShade);
    const shape = (f, l) => {
      const a = Math.abs(f - f0 - m) / m;
      const b = Math.abs(l - l0 - m) / m;
      if (Math.max(a, b) > 0.9) return 1; // marco
      if (Math.min(a, b) < 0.1) return 0; // pasillo en cruz
      const lobe = Math.hypot(a - 0.5, b - 0.5);
      if (Math.abs(lobe - 0.3) < 0.055) return 1;
      if (lobe < 0.24) return lobe < 0.1 ? 1 : 2;
      return 0;
    };
    fl(f0, f0 + size, l0, l0 + size, (u, v, z, x, y) => {
      const a = Math.abs(fOf(u, v) - f0 - m) / m;
      const b = Math.abs(lOf(u, v) - l0 - m) / m;
      return Math.min(a, b) < 0.1 || Math.hypot(a, b) < 0.24 ? sk.gravel('#d9c6a0', 1)(u, v, z, x, y) : null;
    });
    prop(f0 + m - 0.05, l0 + m - 0.05, () => {
      extrude(f0, f0 + size, l0, l0 + size, 0, 1.6, (f, l) => shape(f, l) > 0, (v, z, x, y) => boxwood(v - (z < 0.5 ? 0.6 : 0), x, y), (f, l, x, y) => {
        if (snowAt(x, y, 1)) return SNOW.light;
        return shape(f, l) === 2 ? bloom(color, x, y) : boxwood(2.8, x, y);
      });
    });
    if (centre) centre(f0 + m, l0 + m);
  };

  // -------------------------------------------------------------------------
  // Agua y piedra
  // -------------------------------------------------------------------------

  /** Brocal de piedra y agua con nenúfares; `r` radio. */
  const lilyPond = (f, l, r, koi = 0) => {
    kit.blocked.push([f, l, r + 0.05]);
    const pads = [];
    for (let i = 0; i < 9; i++) {
      const a = hash01(i, 1, seed + 57) * 6.28;
      const d = r * (0.35 + hash01(i, 2, seed + 57) * 0.45);
      pads.push([f + Math.cos(a) * d, l + Math.sin(a) * d, 0.045 + hash01(i, 3, seed + 57) * 0.035, i % 3 === 0]);
    }
    fl(f - r - 0.14, f + r + 0.14, l - r - 0.14, l + r + 0.14, (u, v, z, x, y) => {
      const df = fOf(u, v) - f;
      const dl = lOf(u, v) - l;
      const d = Math.hypot(df, dl);
      if (d > r + 0.13) return null;
      const ang = Math.atan2(df, dl);
      if (d > r) {
        const block = ((ang * 11) / Math.PI + 22) % 1;
        return snowAt(x, y, 0.9) ? SNOW.light : tone('#cfc8b8', (block < 0.07 ? 1 : 2.7) + (d > r + 0.1 ? -0.8 : d < r + 0.02 ? -1.1 : 0), x, y);
      }
      if (frozen) return hash01(x >> 2, y, seed + 52) < 0.06 ? hex('#bfd7ea') : hex('#dbeafe');
      for (const [pf, pl, pr, flower] of pads) {
        const pd = Math.hypot(df + f - pf, dl + l - pl);
        if (pd > pr) continue;
        if (flower && bloomOn && pd < pr * 0.45) return tone(pd < pr * 0.18 ? '#f7d354' : '#f39ac0', 3, x, y);
        const cut = Math.abs(Math.atan2(df + f - pf, dl + l - pl) - 0.7) < 0.28;
        if (!cut) return tone(leafCol('#5da24a', 0.5), pd > pr * 0.75 ? 1.7 : 2.7, x, y);
      }
      // orilla del fondo en sombra, brillos del cielo hacia el centro
      const shadeK = clamp01((d - r + 0.1) * 8) * (df + dl < 0 ? 0.55 : 0.12);
      const wave = smooth(df * 9 + 4, dl * 9 + 4, seed + 58);
      let col = mix(hex('#2f8f92'), hex('#1f6a78'), smooth(df * 3 + 9, dl * 3 + 9, seed + 59));
      if (wave > 0.72) col = mix(col, hex('#a5e4e0'), 0.45);
      return mix(col, hex('#123a48'), shadeK);
    });
    for (let i = 0; i < koi && !frozen; i++) {
      const a = hash01(i, 5, seed + 54) * 6.28;
      const d = r * (0.2 + hash01(i, 6, seed + 54) * 0.6);
      const [kf, kl] = [f + Math.cos(a) * d, l + Math.sin(a) * d];
      const dir = hash01(i, 7, seed + 54) * 3.14;
      fl(kf - 0.09, kf + 0.09, kl - 0.09, kl + 0.09, (u, v, z, x, y) => {
        const p = (fOf(u, v) - kf) * Math.cos(dir) + (lOf(u, v) - kl) * Math.sin(dir);
        const q = -(fOf(u, v) - kf) * Math.sin(dir) + (lOf(u, v) - kl) * Math.cos(dir);
        if (Math.abs(p) > 0.08 || Math.abs(q) > (p < -0.04 ? 0.03 : 0.028 * (1 - Math.abs(p) * 8))) return null;
        return Math.floor(p * 40) % 2 ? hex('#f97316') : hex('#fbf3e6');
      });
    }
  };
  /** Rocas agrupadas con facetas. */
  const boulder = (f, l, r = 0.14, h = 4, col = '#b99a76') => {
    kit.blocked.push([f, l, r]);
    sk.contact(f, l, r, 0.32);
    prop(f, l, () => {
      const one = (ff, ll, rr, hh, k) => sk.revolve(ff, ll, 0, [[0, rr], [hh * 0.45, rr * 0.96], [hh * 0.8, rr * 0.68], [hh, rr * 0.3]], (q) => {
        const facet = hash01(Math.floor(q.ang * 2.3 + q.z * 0.25), Math.floor((q.z / hh) * 2.4 + q.ang * 0.4), seed + 61 + k);
        const crack = rich && hash01(Math.floor(q.ang * 9 + q.z), Math.floor(q.z * 0.9), seed + 62 + k) < 0.07;
        return tone(col, q.v + (facet - 0.5) * 1.7 - (crack ? 1 : 0), q.px, q.py);
      }, { cast: k === 0 });
      one(f - r * 0.5, l + r * 0.35, r * 0.8, h * 0.75, 1);
      one(f, l, r, h, 0);
      one(f + r * 0.75, l - r * 0.45, r * 0.5, h * 0.42, 2);
    });
  };

  // -------------------------------------------------------------------------
  // Plantas
  // -------------------------------------------------------------------------

  /** Hoja arqueada con sus foliolos, desde (x, y) hacia (dx, dy) con caída. */
  const frond = (x, y, dx, dy, drop, col, thick = 2) => {
    const n = 9;
    let [ax, ay] = [x, y];
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      const bx = x + dx * k;
      const by = y + dy * k + drop * k * k;
      const v = (dx > 0 ? 1.6 : 2.6) + (dy < 0 ? 0.5 : 0) - k * 0.4;
      sk.wire([ax, ay], [bx, by], tone(col, v, 0, 0), thick);
      if (rich) {
        const len = (1 - Math.abs(k - 0.4)) * 1.7;
        sk.wire([bx, by], [bx + Math.sign(dx || 1) * len * 0.5, by + len], tone(col, v - 0.8, 0, 0), 1);
        sk.wire([bx, by], [bx + Math.sign(dx || 1) * len * 0.7, by - len * 0.45], tone(col, v + 0.5, 0, 0), 1);
      }
      [ax, ay] = [bx, by];
    }
  };
  const palm = (f, l, h = 12) => {
    sk.contact(f, l, 0.08, 0.3);
    prop(f, l, () => {
      const [x, y] = P(f, l);
      const bend = (hash01(Math.round(f * 20), Math.round(l * 20), seed + 63) - 0.5) * 4;
      let prev = [x, y];
      for (let i = 1; i <= 10; i++) {
        const k = i / 10;
        const p = [x + bend * k * k, y - h * k];
        sk.wire(prev, p, tone('#9a7a55', i % 2 ? 2.4 : 1.4, 0, 0), 5);
        sk.wire([prev[0] + 0.7, prev[1]], [p[0] + 0.7, p[1]], tone('#9a7a55', 0.8, 0, 0), 2);
        prev = p;
      }
      const [tx, ty] = prev;
      const col = look.snow > 0.3 ? '#5d8a5a' : '#3f8f45';
      for (const [dx, dy, d] of [[-3, -4, 2], [3, -4, 2], [-6.5, -3, 3.5], [6.5, -3, 3.5], [-7, 0, 4.5], [7, 0, 4.5], [-4, 2, 4], [4, 2, 4], [0, 1.5, 4]]) frond(tx, ty, dx, dy, d, col, 3);
      cast(f - 0.22, f + 0.22, l - 0.22, l + 0.22, h - 1, h + 1, true);
    });
  };
  const fern = (f, l, k = 1, col = '#4a9a4a') => prop(f, l, () => {
    const [x, y] = P(f, l);
    const c1 = look.snow > 0.3 ? '#7f9a78' : col;
    for (const [dx, dy, d] of [[-1.2, -4, 0.5], [1.2, -4, 0.5], [-3.2, -3, 2], [3.2, -3, 2], [-3.6, -1, 1.6], [3.6, -1, 1.6]]) frond(x, y, dx * k, dy * k, d * k, c1, 2);
  });
  const agave = (f, l, k = 1, col = '#5f9a94') => prop(f, l, () => {
    const [x, y] = P(f, l);
    for (const [dx, dy, v] of [[-2, -3.6, 1.3], [2, -3.6, 1], [0, -4.6, 1.7], [-3.8, -2.2, 2.6], [3.8, -2.2, 1.5], [-4, -0.4, 3], [4, -0.4, 1.8], [-1.6, 0.4, 3.2], [1.6, 0.4, 2.2]]) {
      sk.wire([x, y - 0.6], [x + dx * k * 0.6, y - 0.6 + dy * k * 0.6], tone(col, v, 0, 0), 4);
      sk.wire([x + dx * k * 0.6, y - 0.6 + dy * k * 0.6], [x + dx * k, y - 0.6 + dy * k], tone(col, v + 0.6, 0, 0), 2);
    }
  });
  /** Cactus columnar con brazos, o de bola si h es pequeña. */
  const cactus = (f, l, h = 10, col = '#4f9a55') => {
    sk.contact(f, l, 0.07, 0.3);
    prop(f, l, () => {
      const rib = (n) => (q) => tone(col, q.v + ((((q.ang * n) / Math.PI) % 1 + 1) % 1 < 0.35 ? -0.9 : 0.3) + (rich && hash01(q.px >> 1, q.py >> 1, seed + 64) < 0.05 ? 1.6 : 0), q.px, q.py);
      if (h < 5) {
        sk.revolve(f, l, 0, [[0, 0.05], [h * 0.3, 0.095], [h * 0.7, 0.09], [h, 0.03]], rib(7));
        const [x, y] = P(f, l, h);
        if (bloomOn) sk.wire([x - 0.5, y], [x + 0.5, y], hex('#f2c94c'), 3);
        return;
      }
      sk.revolve(f, l, 0, [[0, 0.055], [h - 1.2, 0.06], [h - 0.4, 0.04], [h, 0.015]], rib(5));
      const [x, y] = P(f, l);
      const arm = (s, z, len) => {
        const t = (v) => tone(col, v, 0, 0);
        sk.wire([x, y - z], [x + s * 2.6, y - z], t(1.6), 6);
        sk.wire([x + s * 2.8, y - z], [x + s * 2.8, y - z - len], t(s < 0 ? 2.7 : 1.7), 6);
        sk.wire([x + s * 2.8 + 0.4, y - z], [x + s * 2.8 + 0.4, y - z - len + 0.5], t(0.9), 2);
      };
      arm(-1, h * 0.42, h * 0.32);
      arm(1, h * 0.55, h * 0.26);
    });
  };
  /** Mata recortada: bola, óvalo o cono según el perfil. */
  const clipped = (f, l, z0, profile, col = '#3f7f3f', castIt = true) => sk.revolve(f, l, z0, profile, (q) => {
    const n = hash01(q.px >> 2, (q.py + ((q.px >> 2) % 2) * 2) >> 2, seed + 34);
    return tone(leafCol(col, 0.25), q.v + (n - 0.5) * 1.4 + (rich ? hash01(q.px >> 1, q.py >> 1, seed + 35) - 0.5 : 0), q.px, q.py);
  }, { cast: castIt });
  const topiary = (f, l, h = 8, form = 0) => {
    kit.blocked.push([f, l, 0.12]);
    sk.contact(f, l, 0.12, 0.35);
    prop(f, l, () => {
      const r = Math.min(0.17, 0.06 + h * 0.012);
      if (form === 1) {
        // tres bolas sobre un tallo
        sk.revolve(f, l, 0, [[0, 0.02], [h, 0.02]], (q) => tone('#7a5638', q.v, q.px, q.py), { cast: false });
        [[0.4, 1], [0.4 + h * 0.42, 0.76], [0.4 + h * 0.74, 0.54]].forEach(([z, k]) => clipped(f, l, z, [[0, r * k * 0.5], [h * 0.09 * k, r * k * 0.9], [h * 0.2 * k, r * k], [h * 0.31 * k, r * k * 0.85], [h * 0.4 * k, r * k * 0.3]]));
      } else clipped(f, l, 0, [[0, r * 0.9], [h * 0.12, r], [h * 0.6, r * 0.52], [h, r * 0.06]]);
    });
  };
  const shrub = (f, l, r = 0.12, h = 4, col = '#4f9a45') => prop(f, l, () => {
    clipped(f, l, 0, [[0, r * 0.75], [h * 0.3, r], [h * 0.65, r * 0.85], [h, r * 0.3]], col);
    if (bloomOn && hash01(Math.round(f * 50), Math.round(l * 50), seed + 65) < 0.4) {
      const [x, y] = P(f, l);
      for (let i = 0; i < 7; i++) sk.wire([x + (hash01(i, 1, seed + 66) - 0.5) * r * 34, y - 1 - hash01(i, 2, seed + 66) * h], [x + (hash01(i, 1, seed + 66) - 0.5) * r * 34, y - 1 - hash01(i, 2, seed + 66) * h], hex(i % 2 ? '#f9a8d4' : '#fbcfe8'), 3);
    }
  });
  /** Sauce llorón: copa en varias bóvedas con cortinas de ramas. */
  const willow = (f, l, r = 5) => {
    sk.contact(f, l, 0.32, 0.22);
    prop(f, l, () => {
      const [x, y] = P(f, l);
      const col = lerpStops([hex('#7fb84a'), hex('#d9c04a'), hex('#c99a3a'), hex('#a8782a')], clamp01(look.tint * 1.2));
      for (const [dx, w] of [[-0.7, 5], [0.2, 6], [0.9, 3]]) sk.wire([x + dx, y], [x + dx * 0.4, y - 9], tone('#6f5138', dx < 0 ? 2.2 : 1, 0, 0), w);
      sk.wire([x, y - 7], [x - r * 0.7, y - 10], tone('#6f5138', 1.6, 0, 0), 3);
      sk.wire([x, y - 7], [x + r * 0.7, y - 10.5], tone('#6f5138', 1, 0, 0), 3);
      const strands = Math.round(r * (rich ? 13 : 5));
      const keep = Math.min(1, look.cover * 1.2);
      for (let layer = 0; layer < 3; layer++) {
        for (let i = 0; i < strands; i++) {
          const a = (i + hash01(i, layer, seed + 67)) / strands * 2 - 1; // −1…1 a lo ancho
          if (hash01(i, 5 + layer, seed + 67) > keep) continue;
          const topY = y - 9.5 - Math.sqrt(1 - a * a) * r * (0.95 - layer * 0.28);
          const sx = x + a * r * (1.15 - layer * 0.12);
          const len = 4.5 + hash01(i, 8 + layer, seed + 67) * 5 + Math.abs(a) * 1.5;
          const v = 2.9 - layer * -0.1 - (a > 0.25 ? 1.2 : 0) - (i % 3 === 0 ? 0.8 : 0);
          for (let k = 0; k < 4; k++) sk.wire([sx + a * k * 0.25, topY + (len * k) / 4], [sx + a * (k + 1) * 0.25, topY + (len * (k + 1)) / 4], tone(col, v - k * 0.35, 0, 0), k < 3 ? 2 : 1);
        }
      }
      cast(f - 0.24, f + 0.24, l - 0.24, l + 0.24, 6, 14, true);
    });
  };

  // -------------------------------------------------------------------------
  // Construcciones
  // -------------------------------------------------------------------------

  /** Cristal de invernadero: hierro, reflejo del cielo y la vegetación que se ve dentro. */
  const pane = (mull, z, hTot, v, x, y, along) => {
    if (z < 1.3) return tone('#b9b3a4', v - (z > 1 ? -0.5 : 0) - (((along * 6) % 1 + 1) % 1 < 0.08 ? 0.8 : 0), x, y);
    if (mull) return tone(IRON, v - 0.4, x, y);
    const k = z / hTot;
    const g = smooth(x / (S * 1.6) + 7, y / (S * 1.3) + 7, seed + 71);
    const fine = hash01(x >> 1, y >> 1, seed + 72);
    let col = tone('#a9cfd0', v + 0.5, x, y);
    if (g > 0.2 + k * 0.45) col = mix(tone(fine < 0.08 && k < 0.45 ? '#e58aa8' : '#3f8a4a', v - 0.5 + (g - 0.6) * 3.4 + (fine - 0.5) * 1.8, x, y), col, 0.12 + k * 0.24);
    if (on) return mix(col, hex('#ffe9a3'), 0.62 - k * 0.2);
    // destello inclinado en los paños al sol
    const d = (x + y * 2) / S;
    if (v > 1.6 && ((d % 23) + 23) % 23 < 2.6) col = mix(col, hex('#f4fcff'), 0.55);
    return col;
  };
  /** Nave de cañón a lo largo de l o de f, con hastial acristalado en el extremo visible. */
  const vault = (F0, F1, L0, L1, wallH, archH, alongL, door = false) => {
    const [a0, a1] = alongL ? [F0, F1] : [L0, L1]; // ancho
    const [b0, b1] = alongL ? [L0, L1] : [F0, F1]; // largo
    const at3 = (a, b, z) => (alongL ? sv(a, b, z) : sv(b, a, z));
    const aOf = (u, v) => (alongL ? fOf(u, v) : lOf(u, v));
    const bOf = (u, v) => (alongL ? lOf(u, v) : fOf(u, v));
    const mid = (a0 + a1) / 2;
    const R = (a1 - a0) / 2;
    const pitch = rich ? 7 : 4;
    const tot = wallH + archH;
    // la cara «derecha» de pantalla (en sombra) es la que mira a +u
    const vSide = (alongL ? front === 'u' : front !== 'u') ? 1.3 : 2.4;
    const vEnd = vSide === 1.3 ? 2.4 : 1.3;
    const bar = (s) => ((s * pitch) % 1 + 1) % 1 < (rich ? 0.13 : 0.3);
    body.surface([at3(a1, b0, 0), at3(a1, b1, 0), at3(a1, b1, wallH), at3(a1, b0, wallH)], (u, v, z, x, y) => pane(bar(bOf(u, v)) || z > wallH - 0.5 || Math.abs(z - wallH * 0.62) < 0.18, z, tot, vSide, x, y, bOf(u, v)));
    const n = 10;
    const pt = (i) => { const t = Math.PI - (i * Math.PI) / n; return [mid + R * Math.cos(t), wallH + archH * Math.sin(t)]; };
    for (let i = 0; i < n; i++) {
      const [p, q] = [pt(i), pt(i + 1)];
      const k = (i + 0.5) / n; // 0 ladera del fondo, 1 ladera de delante
      const v = vSide > 2 ? 2.9 + k * 0.3 : 3.3 - k * 1.7;
      body.surface([at3(p[0], b0, p[1]), at3(p[0], b1, p[1]), at3(q[0], b1, q[1]), at3(q[0], b0, q[1])], (u, vv, z, x, y) => {
        if (k > 0.25 && k < 0.75 && snowAt(x, y, 1, 7)) return SNOW.light;
        return pane(bar(bOf(u, vv)) || (rich && i % 3 === 0 && Math.abs(aOf(u, vv) - p[0]) < 0.012), z, tot, v, x, y, bOf(u, vv));
      });
    }
    // cumbrera de hierro
    const ridge = (b) => { const [f, l] = alongL ? [mid, b] : [b, mid]; return P(f, l, tot); };
    sk.wire(ridge(b0), ridge(b1), tone(IRON, 2.5, 0, 0), 2);
    if (rich) for (let b = b0; b <= b1; b += 0.09) { const [x, y] = ridge(b); sk.wire([x, y], [x, y - 1], tone(IRON, 1.4, 0, 0), 1); }
    const poly = [at3(a0, b1, 0), at3(a1, b1, 0)];
    for (let i = n; i >= 0; i--) { const [a, z] = pt(i); poly.push(at3(a, b1, z)); }
    body.surface(poly, (u, v, z, x, y) => {
      const a = aOf(u, v) - mid;
      const arch = z > wallH ? Math.hypot(a / R, (z - wallH) / archH) : 0;
      if (door && Math.abs(a) < 0.085 && z < 5.4) return Math.abs(a) < 0.012 || z > 4.9 || Math.abs(a) > 0.07 ? tone(IRON, vEnd, x, y) : mix(tone('#2f5a56', vEnd, x, y), hex(on ? '#ffe9a3' : '#9fc4c6'), on ? 0.7 : 0.25);
      const fan = z > wallH && Math.abs((Math.atan2(z - wallH, a * 16) * 6 / Math.PI) % 1 - 0.5) > 0.42;
      return pane(arch > 0.9 || Math.abs(z - wallH) < 0.3 || (z < wallH && bar(a + 0.5 / pitch * 0.13)) || (fan && arch > 0.35) || Math.abs(arch - 0.35) < 0.05, z, tot, vEnd, x, y, a);
    });
    cast(F0, F1, L0, L1, 0, wallH + archH * 0.55);
  };
  /** Palmeral victoriano: rotonda con cúpula y linterna, y alas de cañón de longitud `arm`. */
  const conservatory = (f, l, r, arm, opts = {}) => {
    const { back = true, k = 1 } = opts;
    const [wallH, archH, w] = [7 * k, 5.2 * k, r * 0.62];
    const reach = r * 0.7 + arm;
    kit.blocked.push([f, l, r + 0.1], [f + reach * 0.7, l, w + 0.1], [f, l + reach * 0.7, w + 0.1]);
    sk.contactBox(f - (back ? reach : 0), f + reach, l - w, l + w);
    sk.contactBox(f - w, f + w, l - (back ? reach : 0), l + reach);
    sk.contact(f, l, r);
    prop(f, l, () => {
      if (back) { vault(f - reach, f, l - w, l + w, wallH, archH, false); vault(f - w, f + w, l - reach, l, wallH, archH, true); }
      const drum = 10.5 * k;
      const dome = r * TILE * 0.92;
      const prof = [[0, r], [drum - 0.9, r], [drum - 0.89, r * 1.05], [drum, r * 1.05], [drum + 0.01, r * 0.99]];
      for (let i = 1; i <= 7; i++) { const a = (i / 8) * (Math.PI / 2); prof.push([drum + Math.sin(a) * dome, r * 0.99 * Math.cos(a)]); }
      const zl = prof[prof.length - 1][0];
      prof.push([zl + 0.01, r * 0.24], [zl + 2.6, r * 0.24], [zl + 2.61, r * 0.3], [zl + 3.2, r * 0.28], [zl + 5, r * 0.1], [zl + 5.8, r * 0.03]);
      const N = rich ? 10 : 6;
      sk.revolve(f, l, 0, prof, (q) => {
        const bay = (((q.ang * N) / Math.PI) % 1 + 1) % 1;
        const w1 = rich ? 0.09 : 0.2;
        if (q.z > zl + 2.6) return tone(IRON, q.v + 0.6, q.px, q.py);
        if (q.z > drum - 0.9 && q.z < drum) return tone(IRON, q.v + 0.4, q.px, q.py);
        const h = q.z - drum;
        const hoop = h > 0 ? rich && (Math.abs(h - dome * 0.42) < 0.2 || Math.abs(h - dome * 0.76) < 0.2) : Math.abs(q.z - drum * 0.62) < 0.2;
        const arch = h < 0 && q.z > drum * 0.62 && Math.hypot((bay - 0.5) * 2, (q.z - drum * 0.62) / (drum * 0.28)) > 1;
        return pane(bay < w1 || bay > 1 - w1 || hoop || (rich && arch), q.z, drum + dome, q.v + 0.2, q.px, q.py, q.ang);
      });
      const [x, y] = P(f, l, zl + 5.8);
      sk.wire([x, y], [x, y - 2.4], tone(IRON, 2, 0, 0), 2);
      vault(f, f + reach, l - w, l + w, wallH, archH, false, true);
      vault(f - w, f + w, l, l + reach, wallH, archH, true);
    });
    if (on) kit.lightPool(f + reach + 0.2, l, 16, 0.4);
  };
  /** Naranjería: una sola nave larga pegada al borde. */
  const orangery = (F0, F1, L0, L1, wallH = 6, archH = 4) => {
    sk.contactBox(F0, F1, L0, L1);
    kit.blocked.push([(F0 + F1) / 2, (L0 + L1) / 2, 0.3]);
    // se ancla en su esquina de delante: detrás solo tiene el seto del borde
    prop(F1, L1, () => vault(F0, F1, L0, L1, wallH, archH, true, true));
  };
  /** Arco de hierro con rosal trepador; el paso queda en dirección f. */
  const roseArch = (f, l, w = 0.24, h = 11) => {
    const one = (df) => {
      const pts = [];
      for (let i = 0; i <= 14; i++) { const a = Math.PI - (i / 14) * Math.PI; pts.push(P(f + df, l + Math.cos(a) * w, h - w * TILE * 0.6 + Math.sin(a) * w * TILE * 0.6)); }
      const legs = [[P(f + df, l - w), pts[0]], [P(f + df, l + w), pts[14]]];
      for (const [a, b] of legs) sk.wire(a, b, tone(IRON, 1.4, 0, 0), 2);
      for (let i = 0; i < 14; i++) sk.wire(pts[i], pts[i + 1], tone(IRON, 1.8, 0, 0), 2);
      const spots = [...pts, ...legs.flatMap(([a, b]) => [0.2, 0.45, 0.7, 0.9].map((k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]))];
      spots.forEach(([x, y], i) => {
        for (let k = 0; k < 5; k++) {
          const [a, b] = [hash01(i, k, seed + 73), hash01(k, i, seed + 74)];
          if (a > look.cover + 0.1) continue;
          const p = [x + (a - 0.5) * 2.6, y + (b - 0.5) * 2.4];
          sk.wire(p, p, bloomOn && k === 4 && i % 2 ? tone('#e8578a', 2.6, 0, 0) : tone(leafCol('#4b8f3f'), 1 + b * 2, 0, 0), k === 4 ? 4 : 3);
        }
      });
    };
    prop(f - 0.06, l - w, () => one(-0.06));
    prop(f + 0.06, l + w, () => one(0.06));
  };
  /** Tejado de pabellón oriental: aleros curvados, tejas en hiladas y cumbrera. */
  const pagodaRoof = (F0, F1, L0, L1, z, h, col = '#4a5560') => {
    const [cf, cl] = [(F0 + F1) / 2, (L0 + L1) / 2];
    const longL = L1 - L0 >= F1 - F0;
    const k = 0.42; // proporción de la cumbrera
    const rr = longL ? [cf, cf, cl - (L1 - L0) * k / 2, cl + (L1 - L0) * k / 2] : [cf - (F1 - F0) * k / 2, cf + (F1 - F0) * k / 2, cl, cl];
    const n = 6;
    const lerp = (a, b, t) => a + (b - a) * t;
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [i / n, (i + 1) / n];
      const z0 = z + h * t0 ** 1.5;
      const z1 = z + h * t1 ** 1.5;
      const ring = (t) => [lerp(F0, rr[0], t), lerp(F1, rr[1], t), lerp(L0, rr[2], t), lerp(L1, rr[3], t)];
      const [a, b] = [ring(t0), ring(t1)];
      const tile = (v, along) => (u, vv, zz, x, y) => {
        if (snowAt(x, y, 1.1, 7)) return SNOW.light;
        const s = along ? lOf(u, vv) : fOf(u, vv);
        return tone(col, v + (((s * 14) % 1 + 1) % 1 < 0.3 ? -0.8 : 0.2) + (i === 0 ? 0.6 : 0), x, y);
      };
      body.surface([sv(a[0], a[2], z0), sv(a[0], a[3], z0), sv(b[0], b[3], z1), sv(b[0], b[2], z1)], tile(3.2, true));
      body.surface([sv(a[0], a[2], z0), sv(a[1], a[2], z0), sv(b[1], b[2], z1), sv(b[0], b[2], z1)], tile(3, false));
      body.surface([sv(a[1], a[2], z0), sv(a[1], a[3], z0), sv(b[1], b[3], z1), sv(b[1], b[2], z1)], tile(front === 'u' ? 1.5 : 2.5, true));
      body.surface([sv(a[0], a[3], z0), sv(a[1], a[3], z0), sv(b[1], b[3], z1), sv(b[0], b[3], z1)], tile(front === 'u' ? 2.5 : 1.5, false));
    }
    sk.wire(P(rr[0], rr[2], z + h), P(rr[1], rr[3], z + h), tone(col, 3.6, 0, 0), 5);
    cast(F0, F1, L0, L1, z, z + h * 0.4);
  };
  return { bloom, extrude, boxwood, curvedBed, parterre, lilyPond, boulder, palm, fern, agave, cactus, clipped, topiary, shrub, willow, conservatory, orangery, roseArch, pagodaRoof };
}
