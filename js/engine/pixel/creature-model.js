/**
 * CRIATURAS CON VOLUMEN MODELADO
 *
 * Igual que los coches (car-model.js), cada criatura es un volumen hecho de formas sencillas unidas; para
 * cada píxel se busca qué punto se ve desde la cámara y se pinta con pocos tonos según el sol. Así la
 * misma bestia sirve en cualquier rumbo, con sus patas articuladas, medio hundida en el agua o rugiendo.
 *
 * Medidas en píxeles de mundo: 1 casilla = 22,63 a lo largo del suelo.
 * A: hacia donde mira · C: a su costado · Z: altura sobre el suelo.
 */

import { PixelCanvas, hex, mix, hash01 } from './pixel-canvas.js';
import { toneRamp } from './hi-bit.js';
import { SUN } from './car-model.js';
import { smooth } from './ground-hd.js';
import { creatureForms } from './creature-forms.js';

export const K = 22.63;
const KZ = 1.1547;
const STEP = 0.43; // avance en altura de pantalla por unidad de distancia al volumen
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const HALF = norm(SUN.map((x, i) => x + [0.612, 0.612, 0.5][i]));
const SHINE = hex('#f2fbff');
const DEEP = hex('#12405c');
const SEA = hex('#2f8fb0');
const FOAM = hex('#f4fcff');

// ---- formas ----
// Cada una lleva su esfera envolvente (`ball`): de lejos basta con ella.
const within = (f, ball) => { f.ball = ball; return f; };
export const ell = (cx, cy, cz, rx, ry, rz) => within((a, c, z) => {
  const x = (a - cx) / rx; const y = (c - cy) / ry; const w = (z - cz) / rz;
  const k0 = Math.sqrt(x * x + y * y + w * w);
  const k1 = Math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (w / rz) ** 2);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}, [cx, cy, cz, Math.max(rx, ry, rz)]);
export const cap = (p, q, r0, r1 = r0) => {
  const [px, py, pz] = p;
  const dx = q[0] - px; const dy = q[1] - py; const dz = q[2] - pz;
  const l2 = dx * dx + dy * dy + dz * dz || 1;
  return within((a, c, z) => {
    const h = Math.max(0, Math.min(1, ((a - px) * dx + (c - py) * dy + (z - pz) * dz) / l2));
    return Math.sqrt((a - px - dx * h) ** 2 + (c - py - dy * h) ** 2 + (z - pz - dz * h) ** 2) - r0 - (r1 - r0) * h;
  }, [px + dx / 2, py + dy / 2, pz + dz / 2, Math.sqrt(l2) / 2 + Math.max(r0, r1)]);
};
export const box = (cx, cy, cz, hx, hy, hz, r = 0.6) => within((a, c, z) => {
  const x = Math.abs(a - cx) - hx + r; const y = Math.abs(c - cy) - hy + r; const w = Math.abs(z - cz) - hz + r;
  return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(w, 0)) + Math.min(0, Math.max(x, y, w)) - r;
}, [cx, cy, cz, Math.hypot(hx, hy, hz)]);
const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)); return Math.min(a, b) - (h * h) / (4 * k); };
/** Une formas con transición suave; `near` evita calcular lo que está lejos. */
export const blend = (k, list) => Object.assign((a, c, z) => {
  let d = Infinity;
  for (let i = 0; i < list.length; i++) {
    const b = list[i].ball;
    const x = a - b[0]; const y = c - b[1]; const w = z - b[2]; const lim = d + k + b[3];
    if (x * x + y * y + w * w > lim * lim) continue;
    const q = list[i](a, c, z);
    d = d === Infinity ? q : k ? smin(d, q, k) : Math.min(d, q);
  }
  return d;
}, { k, list });
export const union = (list) => blend(0, list);
/** Pieza con su esfera envolvente [a, c, z, radio]: de lejos basta la esfera. */
const part = (id, f, ball) => ({ id, f, ball });

/** Pata de tres tramos con garras. `foot` = [a, c, z] del apoyo. */
function leg(hip, foot, r, bend, claws, into, spikes) {
  const knee = [(hip[0] + foot[0]) / 2 + bend, (hip[1] + foot[1]) / 2 + Math.sign(hip[1]) * 3, (hip[2] + foot[2]) / 2 + 0.5];
  const ankle = [foot[0], foot[1], foot[2] + 2.4];
  into.push(cap(hip, knee, r * 1.15, r), cap(knee, ankle, r, r * 0.8), ell(foot[0] + r * 0.3, foot[1], foot[2] + 1.6, r * 1.15, r, 2.4));
  for (let i = -1; i <= 1; i++) {
    const a = foot[0] + r * 1.15; const c = foot[1] + i * r * 0.62;
    into.push(cap([foot[0] + r * 0.4, c * 0.8 + foot[1] * 0.2, foot[2] + 1.8], [a, c, foot[2] + 1.4], 1.7, 1.4));
    claws.push(cap([a + 1, c, foot[2] + 1.6], [a + 3.6, c + i * 0.5, foot[2] + 0.5], 1, 0.25));
  }
  if (spikes) claws.push(cap([knee[0] - r * 0.7, knee[1], knee[2] + 1], [knee[0] - r * 1.7, knee[1] + Math.sign(hip[1]), knee[2] + 2], 1, 0.2));
}

/**
 * Apoyo de una pata en el ciclo de paso (t 0…1): media vuelta en el suelo, yendo hacia atrás lo mismo que
 * avanza el cuerpo, y media en el aire. Un ciclo entero avanza 2 · stride.
 */
function step(t, stride, lift) {
  const p = ((t % 1) + 1) % 1;
  if (p < 0.5) return [stride / 2 - p * 2 * stride, 0];
  const q = (p - 0.5) * 2;
  return [-stride / 2 + (q * q * (3 - 2 * q)) * stride, Math.sin(q * Math.PI) * lift];
}

const wave = (t) => Math.sin(t * Math.PI * 2);

// ---------------------------------------------------------------------------
// LA SOMBRA DEL MAR: bestia anfibia con un arrecife y una boya en el caparazón
// ---------------------------------------------------------------------------

const BEAST = {
  skin: toneRamp(hex('#33788c')), belly: toneRamp(hex('#b9c4a4')), rock: toneRamp(hex('#8a7458')), rim: toneRamp(hex('#a58d6b')),
  moss: toneRamp(hex('#6f8b4f')), claw: toneRamp(hex('#e3dcc4')), weed: toneRamp(hex('#5c8f3a')), red: toneRamp(hex('#c4443a')), white: toneRamp(hex('#e8e6df')),
  glow: hex('#3fe6f5'), glowHot: hex('#d6ffff'), lit: mix(hex('#3fe6f5'), hex('#d6ffff'), 0.35), dark: hex('#152a3c'), mouth: hex('#7d2b45'),
};
const CORAL = ['#ee6d57', '#f0a13c', '#d95a92', '#f4bf4a', '#e8785a'].map((c) => toneRamp(hex(c)));
const SHELL = { a: -4, z: 18, ra: 25, rc: 19, rz: 19 };
const shellTop = (a, c) => SHELL.z + SHELL.rz * Math.sqrt(Math.max(0, 1 - ((a - SHELL.a) / SHELL.ra) ** 2 - (c / SHELL.rc) ** 2));

/** Adornos del caparazón: no dependen de la pose, se construyen una vez. */
const REEF = (() => {
  const out = [];
  const branchy = (a, c, h, tone, seed) => {
    const z = shellTop(a, c) - 1;
    const list = [cap([a, c, z], [a, c, z + h * 0.45], 1.25, 1.05)];
    for (let i = 0; i < 5; i++) {
      const g = (i / 5) * Math.PI * 2 + hash01(i, seed, 3) * 1.2;
      const m = [a + Math.cos(g) * h * 0.3, c + Math.sin(g) * h * 0.3, z + h * (0.6 + hash01(i, seed, 4) * 0.15)];
      list.push(cap([a, c, z + h * (0.2 + 0.05 * i)], m, 0.95, 0.85), cap(m, [m[0] + Math.cos(g + 0.7) * 1.2, m[1] + Math.sin(g + 0.7) * 1.2, z + h], 0.85, 0.7));
    }
    out.push(part('coral' + tone, union(list), [a, c, z + h * 0.5, h * 0.75 + 1.5]));
  };
  const tuft = (a, c, r, tone) => {
    const z = shellTop(a, c);
    const list = [];
    for (let i = 0; i < 7; i++) {
      const g = i * 2.4; const q = i ? 0.72 : 0;
      list.push(cap([a, c, z - 1], [a + Math.cos(g) * r * q, c + Math.sin(g) * r * q, z + r * (i ? 0.75 : 1)], 0.7, 0.9));
    }
    out.push(part('coral' + tone, union(list), [a, c, z + r * 0.3, r + 2]));
  };
  branchy(7, 7, 10, 0, 1);
  branchy(8, -7, 8.5, 1, 2);
  branchy(-3, 1.5, 9, 3, 3);
  branchy(-13, 10, 8, 2, 4);
  tuft(12, 1, 3.4, 2);
  tuft(1, 14, 3.6, 2);
  tuft(-10, 15, 3, 4);
  tuft(-18, 4, 3.4, 1);
  tuft(-2, -13, 3.4, 4);
  tuft(-16, -9, 3.2, 2);
  // algas que cuelgan por encima del borde
  for (const [g, len] of [[0.42, 0.7], [0.55, 1.5], [0.66, 1], [1.42, 1.5], [1.54, 0.9], [1.64, 1.7], [2.5, 1.1], [2.62, 0.6], [-0.6, 1.3], [-0.72, 0.8], [-1.5, 1.4], [-1.62, 0.9], [-2.4, 1.2]]) {
    const at = (k, z) => [SHELL.a + Math.cos(g) * SHELL.ra * k, Math.sin(g) * SHELL.rc * k, z];
    const top = at(0.93 - len * 0.05, SHELL.z + 5 + len * 3); const mid = at(1.12, SHELL.z + 2.5); const low = at(1.13, SHELL.z - 4.5 * len);
    // cada alga por su cuenta: con una esfera envolvente pequeña se descarta antes
    out.push(part('weed', union([cap(top, mid, 0.7, 1.15), cap(mid, low, 1.15, 0.45)]), [...mid, Math.max(Math.hypot(...top.map((x, i) => x - mid[i])), Math.hypot(...low.map((x, i) => x - mid[i]))) + 1.2]));
  }
  // boya de navegación, clavada de lado
  const b0 = [-13, -3, 33.5]; const dir = norm([-0.26, -0.24, 1]);
  const along = (t, o = [0, 0]) => [b0[0] + dir[0] * t + o[0], b0[1] + dir[1] * t + o[1], b0[2] + dir[2] * t];
  const frame = [];
  for (let i = 0; i < 4; i++) {
    const g = (i / 4) * Math.PI * 2 + 0.4; const n = g + Math.PI / 2;
    const p = (t, r, w = g) => along(t, [Math.cos(w) * r, Math.sin(w) * r]);
    frame.push(cap(p(6, 4.6), p(21, 2), 0.42), cap(p(6, 4.6), p(6, 4.6, n), 0.42), cap(p(13.5, 3.3), p(13.5, 3.3, n), 0.4), cap(p(21, 2.6), p(21, 2.6, n), 0.55), cap(p(6, 4.6), p(13.5, 3.3, n), 0.28), cap(p(13.5, 3.3), p(21, 2, n), 0.26));
  }
  out.push(part('buoy', cap(along(0.5), along(4), 5.8, 5.4), [...along(2.2), 8.5]));
  out.push(part('frame', union(frame), [...along(13.5), 10.5]));
  out.push(part('lamp', cap(along(22), along(24.5), 1.3, 0.8), [...along(23), 3]));
  return out;
})();

function seaBeast(pose) {
  const { walk = 0, breath = 0, roar = 0, slam = 0, moving = false } = pose;
  const stride = 14;
  const bob = moving ? Math.abs(wave(walk)) * 1.1 : wave(breath) * 0.7;
  const sway = moving ? wave(walk) : wave(breath) * 0.3;
  const skin = [];
  const claws = [];
  const gait = [[17, 18, 0], [17, -18, 0.5], [-17, 17, 0.5], [-17, -17, 0]];
  gait.forEach(([a, c, off], i) => {
    const [da, dz] = moving ? step(walk + off, stride, 6) : [i < 2 ? 1.5 : -1, 0];
    const up = i === 0 ? slam : 0; // el golpe levanta la pata delantera visible
    leg([a * 0.86, c * 0.72, 15 + bob], [a + da + up * 5, c, dz + up * 13], i < 2 ? 5.4 : 5, i < 2 ? 1.5 : -2, claws, skin, i < 2);
  });
  const hz = bob * 1.3 + roar * 7 + slam * 3;
  const hc = sway * 1.6;
  skin.push(ell(0, 0, 14.5 + bob, 23, 14.5, 10));
  skin.push(cap([15, 0, 17 + bob], [28, hc * 0.6, 18 + hz * 0.7], 9, 7.4));
  skin.push(ell(33, hc, 19.5 + hz, 9.5, 8.8, 6.4), ell(41, hc, 17.2 + hz, 8, 7, 4.2));
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) skin.push(cap([17 + i * 4, hc * 0.3 + s * 3.2, 24.6 + bob - i * 0.2 + hz * 0.15 * i], [14.6 + i * 4, hc * 0.3 + s * 4, 28 + bob - i * 0.4 + hz * 0.15 * i], 1.7, 0.35));
  for (const s of [-1, 1]) {
    skin.push(cap([32, hc + s * 6.6, 25 + hz], [41.5, hc + s * 4.6, 21.4 + hz], 2, 1.7)); // cejas
    skin.push(cap([29, hc + s * 5.5, 24.5 + hz], [23, hc + s * 9, 28.5 + hz], 2, 0.4)); // cuernos
  }
  const tail = sway * 4;
  skin.push(cap([-20, 0, 13 + bob], [-34, tail * 0.5, 8.5], 7.6, 4.4), cap([-34, tail * 0.5, 8.5], [-47, tail * 1.5, 5], 4.4, 1.2));
  for (let i = 0; i < 4; i++) { const t = i / 4; skin.push(cap([-29 - i * 4.5, tail * (0.35 + t), 13 - i * 2.2], [-32 - i * 4.5, tail * (0.35 + t), 16.5 - i * 2.4], 1.5, 0.3)); }
  const open = roar * 5.5;
  const jaw = blend(2, [cap([30, hc, 14.3 + hz], [41, hc, 12.9 + hz - open], 5.2, 4.4), ell(42, hc, 12.7 + hz - open, 5.6, 6, 2.2)]);
  const skinF = blend(2.6, skin);
  const shellF = (a, c, z) => {
    const w = z - bob;
    const lump = (smooth(a * 0.2 + 40, c * 0.2 + 40, 5) - 0.5) * 2.4;
    const dome = Math.max(ell(SHELL.a, 0, SHELL.z, SHELL.ra, SHELL.rc, SHELL.rz)(a, c, w) * 0.85 - lump * 0.6, SHELL.z + 0.5 - w);
    const edge = Math.floor((Math.atan2(c, a - SHELL.a) + 3.2) * 3.4);
    const rim = ell(SHELL.a, 0, SHELL.z + 1, SHELL.ra + 2.4 + (edge % 2) * 0.9, SHELL.rc + 2.4 + (edge % 2) * 0.9, 3)(a, c, w) * 0.85;
    return Math.min(dome, rim);
  };
  const lift = (p) => part(p.id, (a, c, z) => p.f(a, c, z - bob), [p.ball[0], p.ball[1], p.ball[2] + bob, p.ball[3]]);
  const parts = [
    part('skin', skinF, [-3, 0, 14, 58]), part('jaw', jaw, [37, hc, 13 + hz - open / 2, 13]), part('shell', shellF, [SHELL.a, 0, 24, 31]),
    part('claw', union(claws), [0, 0, 6, 40]),
    ...REEF.map(lift),
  ];
  const eyes = [[38.6, hc - 7, 20.2 + hz], [38.6, hc + 7, 20.2 + hz]];
  const B = BEAST;
  const material = (t, id, a, c, z, n, px, py) => {
    const { tone, night } = t;
    const z0 = z - bob;
    if (id === 'claw') return tone(B.claw);
    if (id === 'weed') return tone(B.weed, 0, hash01(px >> 1, py, 4) < 0.2 ? 0.5 : 0);
    if (id === 'buoy') { const h = (z0 - 33) + (a + 12) * 0.22 + (c + 4) * 0.3; return h > 0.2 && h < 2.4 ? tone(B.white) : tone(B.red); }
    if (id === 'frame') return tone(B.red);
    if (id === 'lamp') return night ? hex('#fff0a8') : tone(B.white, 1);
    if (id.startsWith('coral')) return tone(CORAL[+id[5]], 0, hash01(px, py, 6) < 0.12 ? 0.6 : 0);
    if (id === 'shell') {
      if (z0 < SHELL.z + 3.6 && n[2] < 0.8) { // borde: placas
        const seam = ((Math.atan2(c, a - SHELL.a) + 3.2) * 3.4) % 1;
        return tone(B.rim, 0, seam < 0.1 ? -1.3 : z0 > SHELL.z + 2.4 ? 0.4 : 0);
      }
      const ca = Math.floor(a / 5.2); const cc = Math.floor(c / 5.2);
      if (hash01(ca, cc, 21) < 0.42) { // lapas
        const d = Math.hypot(a - (ca + 0.3 + hash01(ca, cc, 22) * 0.4) * 5.2, c - (cc + 0.3 + hash01(ca, cc, 23) * 0.4) * 5.2);
        const r = 1.1 + hash01(ca, cc, 24) * 0.7;
        if (d < r * 0.42) return tone(B.rock, 0, -1.8);
        if (d < r) return tone(B.claw, 0, -0.6);
        if (d < r + 0.45) return tone(B.rock, 0, -1);
      }
      const moss = smooth(a * 0.16 + 9, c * 0.16 + 9, 8);
      const grain = hash01(px >> 1, py >> 1, 9);
      if (moss > 0.63) return tone(B.moss, 0, grain < 0.18 ? -0.7 : 0);
      const crack = Math.abs(smooth(a * 0.3 + 20, c * 0.3 + 20, 12) - 0.5);
      return tone(B.rock, 0, crack < 0.035 ? -1.3 : grain < 0.12 ? -0.5 : grain > 0.9 ? 0.5 : 0);
    }
    if (id === 'jaw') return n[2] > 0.5 && open > 1 && z > 11 + hz - open ? B.mouth : tone(B.belly, 0.4);
    // piel
    for (const e of eyes) {
      const d = Math.hypot(a - e[0], c - e[1], z - e[2]);
      if (d < 3.4) { // ojo rasgado bajo la ceja
        const lid = z - e[2] + (a - e[0]) * 0.42;
        if (lid < 0.75 && lid > -1.35 && Math.abs(a - e[0]) < 2.5 - Math.abs(lid) * 0.7) return d < 1 ? B.glowHot : B.glow;
        if (lid < 1.5 && lid > -2) return B.dark;
      }
    }
    if (a > 31 && Math.abs(z - (15 + hz)) < 0.6) return B.dark; // boca
    if (Math.hypot(a - 47.4, Math.abs(c - hc) - 2.2, z - (19 + hz)) < 0.9) return B.dark; // orificios
    const flank = Math.abs(n[1]) > 0.35;
    if (flank) { // franjas luminosas
      const curve = a + Math.abs(z0 - 16) * 0.35;
      const g = (a > 15 && a < 27 && z0 > 11 && z0 < 23 && ((curve % 3.4) + 3.4) % 3.4 < 1)
        || (a > -11 && a < 6 && z0 > 9 && z0 < 16 && ((curve % 3.6) + 3.6) % 3.6 < 0.95)
        || (Math.abs(Math.hypot(a - 15.5, z0 - 13) - 2.7) < 0.48 && Math.abs(c) > 13 && z0 > 9.5)
        || Math.hypot(a + 16, z0 - 12) < 0.9;
      if (g) return n[2] > 0.45 || night ? B.lit : B.glow;
    }
    if (n[2] < 0.12 && a > 8 && Math.abs(c - hc * 0.5) < 9 && z < 17 + hz) return tone(B.belly, 0, Math.floor(a * 0.45) % 2 ? 0.5 : 0);
    if (n[2] < -0.35) return tone(B.belly, 0, -0.4);
    // escamas: celdas con filo oscuro
    const top = n[2] > 0.75;
    const q = top ? a / 2.6 : z / 2.2;
    const row = Math.floor(q);
    const across = (top ? c / 2.8 : (a * 0.8 + c * 0.6) / 2.8) + (row & 1) * 0.5;
    const fy = q - row; const fx = across - Math.floor(across) - 0.5;
    const cell = hash01(Math.floor(across), row, 31);
    const edge = fy < 0.2 + fx * fx * 1.6; // borde curvo de la escama
    return tone(B.skin, 0.9, (edge ? -0.7 : fy > 0.72 ? 0.35 : 0) + (cell < 0.16 ? 0.45 : cell > 0.86 ? -0.4 : 0) - (z0 < 7 ? 0.3 : 0));
  };
  return { parts, material, top: 58, reach: 52, hot: [B.glow, B.lit, B.glowHot], rig: { bob, hz, hc } };
}

// ---------------------------------------------------------------------------
// FAUNA SALVAJE: oso
// ---------------------------------------------------------------------------

const BEAR = { fur: toneRamp(hex('#7a5233')), snout: toneRamp(hex('#c79a68')), dark: hex('#1d1512'), claw: toneRamp(hex('#e3dcc4')), eye: hex('#ffd76a'), day: hex('#fff3c9') };

function bear(pose) {
  const { walk = 0, breath = 0, roar = 0, slam = 0, moving = false } = pose;
  const bob = moving ? Math.abs(wave(walk)) * 0.9 : wave(breath) * 0.5;
  const sway = moving ? wave(walk) : 0;
  const fur = [];
  const claws = [];
  [[12, 8, 0], [12, -8, 0.5], [-13, 8.5, 0.5], [-13, -8.5, 0]].forEach(([a, c, off], i) => {
    const [da, dz] = moving ? step(walk + off, 12, 4.5) : [0, 0];
    const up = i === 0 ? slam : 0;
    leg([a * 0.9, c * 0.8, 14 + bob], [a + da + up * 5, c, dz + up * 12], 4.4, i < 2 ? 0.8 : -1.2, claws, fur, false);
  });
  const hz = bob + roar * 5 + slam * 2;
  const hc = sway * 1.2;
  fur.push(ell(-7, 0, 16 + bob, 13.5, 10.5, 10), ell(7, 0, 17.5 + bob, 12, 10, 10.5), ell(18, hc * 0.5, 19 + hz * 0.6, 7.5, 7, 7), ell(24, hc, 20.5 + hz, 7, 7, 6.4), ell(-20.5, 0, 16.5 + bob, 2.6, 2.6, 2.6));
  for (const s of [-1, 1]) fur.push(ell(21, hc + s * 5.6, 26 + hz, 1.8, 2.4, 2.6));
  const open = roar * 3.2;
  const muzzle = blend(1.2, [ell(30.5, hc, 19.2 + hz, 5, 3.6, 3), cap([26, hc, 16.8 + hz], [31.5, hc, 16 + hz - open], 2.8, 2.2)]);
  const B = BEAR;
  return {
    parts: [part('fur', blend(2.4, fur), [2, 0, 15, 36]), part('snout', muzzle, [29, hc, 17 + hz, 9]), part('claw', union(claws), [0, 0, 4, 30])],
    material: (t, id, a, c, z, n, px, py) => {
      if (id === 'claw') return t.tone(B.claw);
      if (id === 'snout') {
        if (a > 33.6 && z > 19 + hz) return B.dark;
        if (Math.abs(z - (17.3 + hz)) < 0.5 && a > 27) return B.dark;
        return open > 1 && z < 17.6 + hz && n[2] > 0.4 ? hex('#8d2f3f') : t.tone(B.snout);
      }
      for (const s of [-1, 1]) {
        const d = Math.hypot(a - 29.4, c - hc - s * 3.8, z - (22.4 + hz));
        if (d < 0.8) return t.night ? B.eye : B.day;
        if (d < 1.6) return B.dark;
        if (Math.hypot(a - 22.4, c - hc - s * 5.7, z - (26.2 + hz)) < 1.7 && n[0] > 0.3) return t.tone(B.snout, 0, -0.8);
      }
      // mechones: rayas cortas que caen por el costado
      const tuft = hash01(Math.floor(a * 0.9 + z * 0.25), Math.floor(z * 0.45 + c * 0.2), 17);
      return t.tone(B.fur, 0, (tuft < 0.22 ? -0.6 : tuft > 0.84 ? 0.55 : 0) - (z < 6 ? 0.5 : 0) + (hash01(px, py, 2) < 0.08 ? 0.4 : 0));
    },
    top: 40, hot: [B.eye], rig: { bob, hz, hc },
  };
}

// ---------------------------------------------------------------------------
// MUTANTE: masa química con ojos, brazos y bidones a medio digerir
// ---------------------------------------------------------------------------

const GOO = { skin: toneRamp(hex('#5fae3a')), vein: toneRamp(hex('#b7e34d')), eye: toneRamp(hex('#f7f3dc')), iris: hex('#d43a5e'), drum: toneRamp(hex('#d9a21e')), band: hex('#2a2f38'), dark: hex('#173313'), glow: hex('#d8ff5a') };

function mutant(pose) {
  const { walk = 0, breath = 0, roar = 0, slam = 0, moving = false } = pose;
  const p = moving ? wave(walk) : wave(breath) * 0.4;
  const q = moving ? wave(walk + 0.25) : wave(breath + 0.25) * 0.4;
  const h = roar * 6;
  const goo = [ell(0, 0, 7 - p * 0.6, 15 + p * 1.6, 13, 9 - p * 0.8), ell(-10 - p * 2, 3, 4, 9, 9, 5), ell(3 + p, 0, 16 + h * 0.4 + p, 10, 10, 9), ell(5 + p * 1.5, q, 24 + h, 7, 7.4, 6), ell(13 + p * 3, -7, 2.6, 6, 5, 3), ell(11 - p * 3, 8, 2.4, 6, 5, 3)];
  const reach = [[1, moving ? p * 5 : 0, slam * 12], [-1, moving ? -p * 5 : 0, 0]];
  for (const [s, da, up] of reach) goo.push(cap([4, s * 9, 18 + h * 0.3], [13 + da, s * 15, 12 + up], 4, 3), cap([13 + da, s * 15, 12 + up], [20 + da, s * 13, 4 + up * 1.2], 3, 4.2));
  const stalks = [[7, -4.5, 33], [8.5, 3.5, 35], [2, 1, 37]].map(([a, c, z], i) => [a + p * 1.5, c + q * (i - 1), z + h]);
  stalks.forEach((e) => goo.push(cap([5 + p, e[1] * 0.4, 26 + h], e, 1.8, 1.3)));
  const G = GOO;
  return {
    parts: [part('goo', blend(3.4, goo), [1, 0, 14, 36]), part('eye', union(stalks.map((e) => ell(e[0] + 0.6, e[1], e[2] + 1, 3, 3, 3))), [5, 0, 36 + h, 9]),
      part('drum', cap([-9, -4, 10], [-13, -9, 16], 4.2), [-11, -6.5, 13, 9])],
    material: (t, id, a, c, z, n, px, py) => {
      if (id === 'eye') {
        for (const e of stalks) if (Math.hypot(a - e[0] - 3.2, c - e[1] - 0.6, z - e[2] - 0.8) < 1.5) return G.iris;
        for (const e of stalks) if (Math.hypot(a - e[0] - 1, c - e[1] - 2.8, z - e[2] - 0.8) < 1.1) return G.iris;
        return t.tone(G.eye, 1);
      }
      if (id === 'drum') return Math.abs(((z + a * 0.5) % 4) - 1) < 0.5 ? G.band : t.tone(G.drum, 0.8);
      const m = Math.hypot((a - 11.5 - p * 1.5) * 0.7, c - q, (z - (21.5 + h)) * (1.6 - roar)); // boca
      if (a > 8 && m < 3.6) return m > 2.8 ? t.tone(G.vein) : G.dark;
      const v = smooth(a * 0.22 + 30, z * 0.22 + c * 0.2 + 30, 4);
      if (Math.abs(v - 0.5) < 0.03) return t.night ? G.glow : t.tone(G.vein, 0, 0.4);
      const ca = Math.floor(a / 4); const cz = Math.floor((z + c) / 4);
      if (hash01(ca, cz, 5) < 0.24 && Math.hypot(a - ca * 4 - 2, z + c - cz * 4 - 2) < 1.1) return t.tone(G.vein, 1, 0.4);
      return t.tone(G.skin, 1, z < 3 ? -0.5 : hash01(px >> 1, py >> 1, 8) < 0.08 ? 0.4 : 0);
    },
    top: 48, hot: [G.glow], rig: { bob: h * 0.3, p, q, h },
  };
}

// ---------------------------------------------------------------------------
// COLOSO: autómata blindado fuera de control
// ---------------------------------------------------------------------------

const BOT = { hull: toneRamp(hex('#62748c')), plate: toneRamp(hex('#93a3b6')), joint: toneRamp(hex('#363e4b')), warn: toneRamp(hex('#efb81f')), dark: hex('#171c26'), glow: hex('#ff8a3c'), hot: hex('#ffe3b0') };

function colossus(pose) {
  const { walk = 0, breath = 0, roar = 0, slam = 0, moving = false } = pose;
  const bob = moving ? Math.abs(wave(walk)) * 1.3 : wave(breath) * 0.4;
  const plates = []; const joints = []; const hull = [];
  [[-7, 0], [7, 0.5]].forEach(([c, off]) => {
    const [da, dz] = moving ? step(walk + off, 13, 5) : [c > 0 ? 2 : -2, 0];
    plates.push(box(da + 1.5, c, dz + 2.4, 6.5, 4.6, 2.4, 0.8), box(da * 0.7 + 0.8, c, dz + 9, 4, 3.8, 4.4, 0.9));
    joints.push(cap([da * 0.7, c, dz + 12], [0, c * 0.85, 21 + bob], 2.6));
  });
  hull.push(box(0, 0, 20.5 + bob, 6, 8.5, 3, 1), box(0, 0, 33 + bob, 8.5, 12.5, 9.5, 2), box(-9, 0, 35 + bob, 3.5, 8, 6, 1));
  plates.push(box(6.5, 0, 36 + bob, 4.2, 9.5, 5, 1.2));
  const head = [box(2.5, 0, 46 + bob + roar * 2, 5, 5, 3.8, 1.2)];
  joints.push(cap([0, 0, 40 + bob], [1.5, 0, 45 + bob], 2.6), cap([-1, 4, 49 + bob], [-2, 5, 55 + bob + roar * 2], 0.5));
  for (const s of [-1, 1]) {
    const swing = moving ? s * wave(walk) * 6 : 0;
    const up = s === 1 ? slam * 22 : roar * 6;
    plates.push(box(0, s * 16.5, 39 + bob, 5.6, 4.6, 5, 1.6));
    joints.push(cap([0, s * 17, 36 + bob], [swing * 0.6 + 2, s * 18, 27 + bob + up * 0.5], 2.8));
    plates.push(box(swing + 5 + up * 0.2, s * 18, 21.5 + bob + up, 6, 4.4, 5, 1.2));
    joints.push(cap([swing + 9 + up * 0.2, s * 16, 17 + bob + up], [swing + 13 + up * 0.2, s * 15.6, 15 + bob + up], 1.4), cap([swing + 9 + up * 0.2, s * 20, 17 + bob + up], [swing + 13 + up * 0.2, s * 20.2, 15 + bob + up], 1.4));
  }
  const B = BOT;
  return {
    parts: [part('hull', union(hull), [-1, 0, 32 + bob, 24]), part('plate', union(plates), [2, 0, 26 + bob, 42]), part('joint', union(joints), [2, 0, 30 + bob, 40]), part('head', union(head), [2.5, 0, 46 + bob + roar * 2, 9])],
    material: (t, id, a, c, z, n, px, py) => {
      const y = z - bob;
      const rust = hash01(px >> 1, py >> 1, 12) < 0.05 ? -0.7 : 0;
      if (id === 'joint') return t.tone(B.joint, 0.8);
      if (id === 'head') {
        const e = y - roar * 2 - 46.6;
        if (a > 3 && Math.abs(e) < 1.3 && Math.abs(c) < 4.6) return Math.abs(e) < 0.6 ? B.hot : B.glow;
        if (a > 3 && Math.abs(e) < 2) return B.dark;
        return t.tone(B.plate, 0.9, rust);
      }
      if (id === 'hull') {
        const core = Math.hypot(c, y - 27.5);
        if (a > 7.5 && core < 2.6) return core < 1.4 ? B.hot : B.glow;
        if (a < -12 && Math.abs(c) < 6 && ((y * 0.7) % 1.6 + 1.6) % 1.6 < 0.7) return B.dark; // rejilla
        if (Math.abs(Math.abs(c) - 9.5) < 0.3 || Math.abs(y - 25.4) < 0.3) return t.tone(B.hull, 0, -1);
        return t.tone(B.hull, 0.9, rust);
      }
      // placas: franjas de peligro en hombros y tornillos
      if (Math.abs(c) > 12 && y > 40 && y < 43.4) return ((a + y + 40) % 3.4) < 1.7 ? t.tone(B.warn) : B.dark;
      if (Math.hypot(((a + 40) % 5) - 2.5, ((y + 40) % 6) - 3) < 0.55) return t.tone(B.joint, 0, 0.6);
      return t.tone(B.plate, 0.9, rust + (y < 5 ? -0.5 : 0));
    },
    top: 58, hot: [B.glow, B.hot], rig: { bob, roar, slam },
  };
}

// ---------------------------------------------------------------------------
// PLAGA: racimo de vainas que late en el centro de la zona contaminada
// ---------------------------------------------------------------------------

const POD = { skin: toneRamp(hex('#8a4fa3')), spot: toneRamp(hex('#c6f04a')), root: toneRamp(hex('#5d7a2c')), glow: hex('#dcff62') };

function plague(pose) {
  const beat = 1 + wave(pose.breath || 0) * 0.07;
  const list = [[0, 0, 11, 9], [9, 6, 6, 6], [-8, 7, 7, 6.4], [6, -9, 5.5, 5.5], [-9, -7, 5, 5.6], [15, -2, 3.4, 3.8], [-2, 14, 3.6, 4]];
  const pods = list.map(([a, c, z, r], i) => { const k = r * (i % 2 ? 2 - beat : beat); return ell(a, c, z, k, k, k * 1.12); });
  const roots = list.map(([a, c], i) => cap([a, c, 2], [a * 1.9 + (i % 3) * 3 - 3, c * 1.9 + 2, 0.6], 2.2, 0.7));
  const P = POD;
  return {
    parts: [part('pod', blend(1.4, pods), [0, 0, 9, 24]), part('root', union(roots), [0, 0, 2, 36])],
    material: (t, id, a, c, z, n) => {
      if (id === 'root') return t.tone(P.root);
      const g = Math.floor(a / 3.4); const h = Math.floor((z + c * 0.4) / 3.4);
      const d = Math.hypot(a - g * 3.4 - 1.7, z + c * 0.4 - h * 3.4 - 1.7);
      if (hash01(g, h, 6) < 0.4 && d < 1.25) return d < 0.7 ? (t.night ? P.glow : t.tone(P.spot, 0, 1)) : t.tone(P.spot, 0, -0.6);
      return t.tone(P.skin, 1, n[2] < 0 ? -0.4 : 0);
    },
    top: 26, hot: [P.glow], rig: { bob: 0 },
  };
}

/** `stride`: unidades que avanza un ciclo de paso · `size`: escala por tamaño (1…3). */
export const CREATURES = {
  sea: { build: seaBeast, stride: 28, W: 126, H: 112, OY: 66, size: [0, 0.8, 1.05, 1.4] },
  bear: { build: bear, stride: 24, W: 96, H: 66, OY: 42, size: [0, 0.6, 0.85, 1.1] },
  mutant: { build: mutant, stride: 20, W: 94, H: 72, OY: 48, size: [0, 0.6, 0.85, 1.15] },
  colossus: { build: colossus, stride: 26, W: 116, H: 92, OY: 60, size: [0, 0.6, 0.85, 1.15] },
  plague: { build: plague, stride: 20, W: 86, H: 58, OY: 32, size: [0, 0.6, 0.9, 1.2], still: true },
  // Alfas (A), infectadas (X), quimera y restos (R)
  ...creatureForms({ ell, cap, box, blend, union, part, leg, step, wave, shellTop, SHELL, models: { seaBeast, bear, mutant, colossus, plague }, palettes: { BEAST, BEAR, GOO, BOT, POD, CORAL } }),
};

/** Fotogramas de cada acción. */
export const ACTIONS = { walk: 12, idle: 6, roar: 8, slam: 8 };

function poseOf(action, frame) {
  const t = frame / ACTIONS[action];
  if (action === 'walk') return { walk: t, moving: true };
  if (action === 'roar') return { breath: 0.25, roar: Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.6 || 0 };
  if (action === 'slam') return { breath: 0, slam: t < 0.5 ? Math.sin(t * Math.PI) : Math.max(0, 1 - (t - 0.5) * 6), roar: t < 0.6 ? t * 0.5 : 0 };
  return { breath: t };
}

/**
 * Imagen de una criatura.
 * @param {{kind:string, heading:number, action:string, frame:number, scale:number, S:number, night?:boolean, sub?:number}} o
 *  heading: rumbo 0…7 (múltiplos de 45° en el suelo; 0 = +gx, 2 = +gy) · sub: 0 en tierra … 1 hundida
 */
export function renderCreature(o) {
  const def = CREATURES[o.kind];
  const { S, scale: sc = 1, sub = 0, night = false } = o;
  const W = Math.ceil((def.W * sc) / 2) * 2 + 4;
  const H = Math.ceil(def.H * sc) + 4;
  const OX = W / 2;
  const OY = Math.round(def.OY * sc) + 2;
  const pc = new PixelCanvas(W, H, OX, OY, S);
  const g = def.build(poseOf(o.action, o.frame));
  const ang = (o.heading * Math.PI) / 4;
  const [ca, sa] = [Math.cos(ang), Math.sin(ang)];
  const sink = sub * (g.sink || 34); // unidades del cuerpo bajo el agua
  const sun = [SUN[0] * ca + SUN[1] * sa, -SUN[0] * sa + SUN[1] * ca, SUN[2]];
  const half = [HALF[0] * ca + HALF[1] * sa, -HALF[0] * sa + HALF[1] * ca, HALF[2]];
  const { parts } = g;
  let hitId = null;
  const near = (set, a, c, z) => {
    let best = Infinity;
    for (let i = 0; i < set.length; i++) {
      const p = set[i];
      const b = p.ball;
      const x = a - b[0]; const y = c - b[1]; const w = z - b[2];
      const far = Math.sqrt(x * x + y * y + w * w) - b[3];
      if (far >= best) continue;
      const d = far > 4 ? far : p.f(a, c, z);
      if (d < best) { best = d; hitId = p; }
    }
    return best;
  };
  const field = (a, c, z) => near(parts, a, c, z);
  const at = (X, Y, z) => {
    const u = ((X / 16 + (Y + z) / 8) / 2) * (K / sc);
    const v = (((Y + z) / 8 - X / 16) / 2) * (K / sc);
    return [u * ca + v * sa, -u * sa + v * ca, (z * KZ) / sc + sink];
  };
  const topZ = ((g.top - sink) / KZ) * sc;
  const floor = -(sink / KZ) * sc; // bajo el agua se sigue viendo el cuerpo, teñido
  const shadowed = (a, c, z, from, far) => {
    let t = from;
    for (let i = 0; i < 14 && t < far; i++) {
      const d = field(a + sun[0] * t, c + sun[1] * t, z + sun[2] * t);
      if (d < 0.25) return true;
      t += Math.max(0.7, d);
    }
    return false;
  };
  // Las sombras se calculan por bloques de 2×2: a esta densidad no se nota y cuesta la cuarta parte
  const blocks = new Map();
  const shade2 = (px, py, layer, a, c, z, from, far) => {
    const key = ((py >> 1) * 4096 + (px >> 1)) * 2 + layer;
    let v = blocks.get(key);
    if (v === undefined) { v = shadowed(a, c, z, from, far); blocks.set(key, v); }
    return v;
  };
  const ctx = { night, tone: null };
  const glowing = [];
  const shades = []; // sombra en el suelo: se añade al final para que no lleve contorno
  // Primera pasada por bloques: desde dónde empieza a acercarse el rayo al volumen y qué piezas puede tocar
  const N = 4;
  const p0 = at(0, 0, 0);
  const ray = norm(at(0, 0, 1).map((x, i) => x - p0[i]));
  const wide = ((N * 1.45) / S / 1.41 / sc) * 1.45; // radio del haz de un bloque, en unidades del cuerpo
  for (let by = 0; by * N < pc.ph; by++) {
    for (let bx = 0; bx * N < pc.pw; bx++) {
      const X = (bx * N + N / 2) / S - OX;
      const Y = (by * N + N / 2) / S - OY;
      const from = at(X, Y, 0);
      const touches = (b, more) => {
        const x = b[0] - from[0]; const y = b[1] - from[1]; const w = b[2] - from[2];
        const t = x * ray[0] + y * ray[1] + w * ray[2];
        return x * x + y * y + w * w - t * t < (b[3] + wide + more) ** 2;
      };
      const set = [];
      for (const p of parts) {
        if (!touches(p.ball, 0.5)) continue;
        const some = p.f.list && p.f.list.filter((f) => touches(f.ball, p.f.k + 0.5));
        if (!some) set.push(p);
        else if (some.length) set.push({ ...p, f: blend(p.f.k, some) });
      }
      let first = set.length ? topZ : -1e3;
      while (first > floor) {
        const d = near(set, ...at(X, Y, first)) - wide;
        if (d < 0.3) break;
        first -= d * STEP * sc;
      }
      if (first <= floor) first = -1e3;
      for (let py = by * N; py < Math.min(pc.ph, by * N + N); py++) for (let px = bx * N; px < Math.min(pc.pw, bx * N + N); px++) paint(px, py, set, first);
    }
  }
  function paint(px, py, set, first) {
      const X = (px + 0.5) / S - OX;
      const Y = (py + 0.5) / S - OY;
      let z = first;
      let hit = null;
      for (let i = 0; i < 70 && z > floor; i++) {
        const p = at(X, Y, z);
        const d = near(set, ...p);
        if (d < 0.08) { hit = p; break; }
        z -= Math.max(0.06, d * STEP) * sc;
      }
      let water = 0;
      if (sink > 0 && (!hit || hit[2] < sink)) { // el rayo toca antes la superficie del mar
        const [wa, wc] = at(X, Y, 0);
        const d = field(wa, wc, sink);
        const j = hash01(px >> 1, py >> 1, o.frame + 3);
        if (d < 1.1 + j * 0.8) { pc.setPhys(px, py, FOAM); return; }
        const ring = Math.abs(d - 2.5 - (o.frame % 3) * 0.5); // más allá de 4 la distancia es solo aproximada
        if (ring < 0.35 && smooth(wa * 0.3 + 50, wc * 0.3 + 50, 3) > 0.45) { pc.setPhys(px, py, [230, 248, 255, 200]); return; }
        if (!hit) { if (d < 3.9) pc.setPhys(px, py, [18, 64, 92, Math.round(80 * (1 - d / 3.9))]); return; }
        water = Math.min(1, (sink - hit[2]) / 20);
      }
      if (!hit) {
        if (sink > 0) return;
        const [a, c] = at(X, Y, 0);
        const d = field(a, c, 0);
        if (d < 26 && shade2(px, py, 0, a, c, 0.2, 0.5, 70)) shades.push(px, py);
        return;
      }
      const [a, c, h] = hit;
      near(set, a, c, h);
      const { id, f } = hitId;
      const e = 0.18; // normal con cuatro muestras en tetraedro
      const q1 = f(a + e, c - e, h - e); const q2 = f(a - e, c - e, h + e); const q3 = f(a - e, c + e, h - e); const q4 = f(a + e, c + e, h + e);
      const n = norm([q1 - q2 - q3 + q4, q3 + q4 - q1 - q2, q2 + q4 - q1 - q3]);
      let lit = Math.max(0, n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]);
      if (lit > 0.1 && shade2(px, py, 1, a + n[0] * 0.5, c + n[1] * 0.5, h + n[2] * 0.5, 0.8, 30)) lit *= 0.25;
      if (night) lit *= 0.75;
      const spec = night ? 0 : Math.max(0, n[0] * half[0] + n[1] * half[1] + n[2] * half[2]) ** 6;
      const ambient = 0.62 + n[2] * 0.3;
      ctx.tone = (tones, gloss = 0, extra = 0) => {
        const v = Math.round((ambient + lit * 2.7 + extra) * 2) / 2;
        const i = Math.max(0, Math.min(4, Math.floor(v)));
        const col = v % 1 ? mix(tones[i], tones[Math.min(4, i + 1)], 0.5) : tones[i];
        return lit > 0.4 && spec * gloss > 0.86 ? mix(col, SHINE, 0.4) : col;
      };
      let col = g.material(ctx, id, a, c, h, n, px, py);
      if (water) {
        col = mix(mix(col, SEA, 0.5), DEEP, water * 0.75);
        pc.setPhys(px, py, [col[0], col[1], col[2], Math.round(235 - water * 175)]);
        return;
      }
      if (g.hot.includes(col)) glowing.push(px, py);
      pc.setPhys(px, py, col);
  }
  if (!sink) pc.outline(0.45);
  for (let i = 0; i < shades.length; i += 2) if (!pc.isOpaquePhys(shades[i], shades[i + 1])) pc.setPhys(shades[i], shades[i + 1], [14, 18, 40, night ? 70 : 104]);
  if (night) halo(pc, glowing, g.hot[0]);
  return { canvas: pc, ox: OX, oy: OY, W, H, S, glow: night ? lampOf(pc, glowing, OX, OY, sc) : null };
}

/** Luz propia de la criatura: se suma por encima de la oscuridad, como las farolas. Un píxel por píxel lógico. */
function lampOf(pc, spots, ox, oy, sc) {
  if (!spots.length) return null;
  const { S } = pc;
  const M = 8;
  const w = Math.ceil(pc.pw / S) + M * 2;
  const h = Math.ceil(pc.ph / S) + M * 2;
  const core = new Float32Array(w * h * 3);
  const sum = [0, 0, 0];
  for (let i = 0; i < spots.length; i += 2) {
    const c = pc.getPhys(spots[i], spots[i + 1]);
    const o = ((Math.floor(spots[i + 1] / S) + M) * w + Math.floor(spots[i] / S) + M) * 3;
    for (let k = 0; k < 3; k++) { core[o + k] += c[k] / (S * S); sum[k] += c[k]; }
  }
  // resplandor: dos pasadas de desenfoque, a lo ancho y a lo alto
  const blur = (from, step) => {
    const out = new Float32Array(from.length);
    const line = step === 1 ? w : h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const at = step === 1 ? x : y;
      const o = (y * w + x) * 3;
      for (let d = -5; d <= 5; d++) {
        if (at + d < 0 || at + d >= line) continue;
        const q = o + d * step * 3; const g = (6 - Math.abs(d)) / 36;
        for (let k = 0; k < 3; k++) out[o + k] += from[q + k] * g;
      }
    }
    return out;
  };
  const soft = blur(blur(core, 1), w);
  const data = new Uint8ClampedArray(w * h * 4);
  // baño de luz en el suelo, a los pies: más cuanto más brilla
  const tint = sum.map((v) => v / (spots.length / 2));
  const power = Math.min(0.3, 0.08 + spots.length / 2 / (S * S) / (900 * sc));
  const [rx, ry] = [30 * sc, 15 * sc];
  for (let i = 0; i < w * h; i++) {
    const [x, y] = [(i % w) - M, Math.floor(i / w) - M];
    const bare = x < 0 || y < 0 || x >= pc.pw / S || y >= pc.ph / S || pc.getPhys(x * S, y * S)[3] < 200;
    const d = bare ? Math.hypot((x - ox) / rx, (y - oy) / ry) : 1;
    const floor = d < 1 ? (1 - d) ** 1.4 * power : 0;
    for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.min(150, core[i * 3 + k] * 0.42 + soft[i * 3 + k] * 0.55) + tint[k] * floor; // con tope: que no se queme a blanco
    data[i * 4 + 3] = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2] > 6 ? 255 : 0;
  }
  return { data, w, h, margin: M };
}

/** Resplandor suave alrededor de lo que brilla de noche. */
function halo(pc, spots, glow) {
  const r = Math.max(1, Math.round(pc.S * 1.5));
  const seen = new Set();
  for (let i = 0; i < spots.length; i += 2) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = spots[i] + dx; const y = spots[i + 1] + dy;
        const key = y * pc.pw + x;
        if (x < 0 || y < 0 || x >= pc.pw || y >= pc.ph || seen.has(key) || dx * dx + dy * dy > r * r) continue;
        seen.add(key);
        const c = pc.getPhys(x, y);
        if (c[3] > 200 && !(c[0] < 215 && c[1] > 225)) pc.setPhys(x, y, mix(c, glow, 0.28));
      }
    }
  }
}
