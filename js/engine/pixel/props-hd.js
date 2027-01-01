/**
 * OBJETOS PEQUEÑOS DE CERCA (S ≥ 8)
 * Versiones con volumen real de lo que de lejos se resuelve con cuatro píxeles: vallas de tablas, buzones,
 * macetas, bidones, tubos, antenas, hidrantes, banderas, patos, juncos… Ocupan el mismo sitio y tamaño que la pieza
 * sencilla, para que al acercarse nada cambie de lugar. Coordenadas de parcela (f, l) y altura z en píxeles.
 */

import { hex, mix, shade, ramp, hash01 } from './pixel-canvas.js';
import { toneRamp } from './hi-bit.js';
import { createSolidKit } from './solid-kit.js';

export const NEAR_S = 8;

const INK = hex('#2b2540');
const IRON = ramp('#4a5568');

/** Cuerpo redondeado (elipsoide) con luz arriba a la izquierda, en píxeles lógicos. */
export function blob(pc, cx, cy, rx, ry, color, { shine = 0.3, cut = null } = {}) {
  const S = pc.S;
  const t = toneRamp(typeof color === 'string' ? hex(color) : color);
  for (let py = Math.floor((cy - ry) * S); py <= (cy + ry) * S; py++) {
    for (let px = Math.floor((cx - rx) * S); px <= (cx + rx) * S; px++) {
      const x = ((px + 0.5) / S - cx) / rx;
      const y = ((py + 0.5) / S - cy) / ry;
      const d = x * x + y * y;
      if (d > 1 || (cut && cut(x, y))) continue;
      const nz = Math.sqrt(1 - d);
      const v = (-x * 0.5 - y * 0.62 + nz * 0.6) * 2.1 + 1.45;
      const q = Math.round(Math.max(0, Math.min(4, v)) * 3) / 3;
      const k = Math.min(3, Math.floor(q));
      let c = mix(t[k], t[k + 1], q - k);
      if (shine && Math.hypot(x + 0.38, y + 0.44) < 0.17) c = mix(c, [255, 255, 255, 255], shine);
      pc.setPhys(px, py, c);
    }
  }
}

/** Trazo de grosor `w` píxeles reales entre dos puntos lógicos, con canto claro arriba y oscuro abajo. */
export function stroke(pc, x0, y0, x1, y1, color, w = 2) {
  const S = pc.S;
  const rp = typeof color === 'string' ? ramp(color) : color;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * S));
  const flat = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
  for (let i = 0; i <= n; i++) {
    const x = Math.round((x0 + ((x1 - x0) * i) / n) * S);
    const y = Math.round((y0 + ((y1 - y0) * i) / n) * S);
    for (let q = 0; q < w; q++) pc.setPhys(flat ? x : x + q - (w >> 1), flat ? y + q - (w >> 1) : y, q === 0 ? rp.light : q === w - 1 && w > 1 ? rp.dark : rp.mid);
  }
}

/** Farola de brazo curvo: peana, fuste ahusado con collarines y luminaria. El foco queda donde el de la sencilla. */
export function streetLampHD(pc, x, y, h, on, dir = 1) {
  pc.finished(() => {
    const cx = x + 0.5;
    blob(pc, cx, y - 0.2, 1.5, 0.75, '#39465a', { shine: 0 });
    blob(pc, cx, y - 1, 0.95, 1.1, '#465469', { shine: 0 });
    stroke(pc, cx, y - 1, cx, y - h * 0.45, '#46556b', 5);
    stroke(pc, cx, y - h * 0.45, cx, y - h + 0.6, '#46556b', 4);
    for (const k of [0.2, 0.45]) stroke(pc, cx - 0.5, y - h * k, cx + 0.5, y - h * k, '#64748b', 3);
    let [px, py] = [cx, y - h + 0.6];
    for (let i = 1; i <= 8; i++) { // brazo en curva
      const a = (i / 8) * (Math.PI / 2);
      const nx = cx + dir * (1 - Math.cos(a)) * 2.4;
      const ny = y - h + 0.6 - Math.sin(a) * 1.5;
      stroke(pc, px, py, nx, ny, '#46556b', 3);
      [px, py] = [nx, ny];
    }
    const lx = cx + dir * 3.5;
    blob(pc, lx, y - h - 0.75, 1.75, 0.62, '#39465a', { shine: 0.2, cut: (a, b) => b > 0.35 });
    blob(pc, lx + dir * 0.1, y - h - 0.35, 1.35, 0.4, on ? '#ffe08a' : '#dfe8f2', { shine: on ? 0.9 : 0.3, cut: (a, b) => b < -0.35 });
  });
}

/** Farol clásico: basa torneada, fuste, cruceta y linterna de cuatro vidrios con remate. */
export function classicLampHD(pc, x, y, h, on) {
  pc.finished(() => {
    const cx = x + 0.5;
    blob(pc, cx, y - 0.2, 1.9, 0.85, '#2b3748', { shine: 0 });
    blob(pc, cx, y - 1.3, 1.1, 1.3, '#33415a', { shine: 0 });
    stroke(pc, cx, y - 2, cx, y - h, '#33415a', 4);
    for (const k of [0.3, 0.55, 0.85]) blob(pc, cx, y - h * k, 0.55, 0.3, '#4a5a74', { shine: 0 });
    stroke(pc, cx - 1.5, y - h * 0.9, cx + 1.5, y - h * 0.9, '#33415a', 2);
    const S = pc.S;
    const t = toneRamp(hex(on ? '#ffd978' : '#c6d6e6'));
    for (let j = 0; j < 3 * S; j++) {
      const w = 1.05 + 0.5 * (j / (3 * S)); // más ancha arriba
      for (let i = Math.round(-w * S); i <= w * S; i++) {
        const k = i / (w * S);
        const bar = Math.abs(k) > 0.86 || Math.abs(k - 0.12) < 0.07;
        pc.setPhys(Math.round(cx * S) + i, Math.round((y - h) * S) - j, bar ? hex('#26313f') : Math.abs(k + 0.45) < 0.12 ? t[4] : k < 0.12 ? t[3] : t[2]);
      }
    }
    blob(pc, cx, y - h - 3.1, 1.95, 0.45, '#2b3748', { shine: 0 });
    blob(pc, cx, y - h - 3.5, 1.3, 0.9, '#3a4a63', { cut: (a, b) => b > 0.4 });
    blob(pc, cx, y - h - 4.5, 0.32, 0.5, '#64748b');
  });
}

/**
 * @param {{box:Function, uv:Function, snowAt:Function, prop?:Function, fl?:Function}} kit
 * @param {{body:object, ground:object, front:string, S:number, seed:number, look:object}} c
 */
export function createPropsHD(kit, c) {
  const { body, front, look, seed } = c;
  const { box, uv } = kit;
  const none = () => {};
  const sk = createSolidKit({ snowAt: kit.snowAt, prop: (f, l, draw) => draw(), box, fl: kit.fl || none, uv }, {}, c);
  const { tone } = sk;
  const revolve = (...a) => body.finished(() => sk.revolve(...a));
  const snowy = look.snow > 0.4;
  const P = (f, l, z = 0) => { const [u, v] = uv(f, l); return [body.ox + (u - v) * 16, body.oy + (u + v) * 8 - z]; };
  const R = (px) => px / 22.63; // radio en píxeles → casillas
  const solid = (col) => (q) => tone(col, q.v);

  /** Una valla de tablas en punta entre dos postes, con dos travesaños. */
  const fence = (f0, l0, f1, l1, col = '#f1f3f7') => {
    const rp = ramp(col);
    const lit = { left: () => rp.light, right: () => shade(rp.mid, 0.9), top: () => hex('#ffffff') };
    const n = Math.max(1, Math.round(Math.hypot(f1 - f0, l1 - l0) / 0.05));
    const along = Math.abs(f1 - f0) > Math.abs(l1 - l0);
    const rail = (z) => (along
      ? box(Math.min(f0, f1), Math.max(f0, f1), l0 - 0.014, l0 - 0.004, z, z + 0.6, rp, lit)
      : box(f0 - 0.014, f0 - 0.004, Math.min(l0, l1), Math.max(l0, l1), z, z + 0.6, rp, lit));
    rail(1.2);
    rail(3.4);
    const order = [];
    for (let i = 0; i < n; i++) order.push([f0 + ((f1 - f0) * (i + 0.5)) / n, l0 + ((l1 - l0) * (i + 0.5)) / n]);
    order.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
    for (const [f, l] of order) {
      const w = 0.014;
      const h = 4.4;
      const [df, dl] = along ? [w, 0.006] : [0.006, w];
      box(f - df, f + df, l - dl, l + dl, 0.3, h, rp, lit);
      // punta
      const face = along ? [[f - w, l + dl], [f + w, l + dl]] : [[f + df, l - w], [f + df, l + w]];
      const [a, b] = face.map(([p, q]) => uv(p, q));
      body.surface([[a[0], a[1], h], [b[0], b[1], h], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, h + 1]], () => (snowy ? hex('#ffffff') : along === (front === 'u') ? rp.light : shade(rp.mid, 0.92)));
    }
  };
  const post = (f, l, h = 5.4, col = '#f4f6fa') => {
    const rp = ramp(col);
    box(f - 0.022, f + 0.022, l - 0.022, l + 0.022, 0, h, rp);
    box(f - 0.032, f + 0.032, l - 0.032, l + 0.032, h, h + 0.5, rp, { top: () => hex('#ffffff') });
  };

  /** Buzón de tejadillo curvo sobre poste, con portezuela, tirador y banderita. */
  const mailbox = (f, l, col = '#c8324b') => {
    const wood = ramp('#8a5a33');
    box(f - 0.02, f + 0.02, l - 0.02, l + 0.02, 0, 4.6, wood);
    box(f - 0.045, f + 0.045, l - 0.03, l + 0.03, 4.2, 4.7, wood);
    const t = toneRamp(hex(col));
    const r = 0.045;
    const L = 0.1;
    const z = 4.7;
    const N = 10;
    const lc = l;
    // lomo en medio cañón, de atrás adelante
    for (let i = 0; i < N; i++) {
      const a = Math.PI - (i * Math.PI) / N;
      const b = Math.PI - ((i + 1) * Math.PI) / N;
      const at = (k, f2) => { const [u, v] = uv(f2, lc + Math.cos(k) * r); return [u, v, z + 1.3 + Math.sin(k) * 1.3]; };
      const light = Math.max(0, Math.min(4, Math.round(1.6 + Math.sin(a) * 2 + (front === 'u' ? 0.6 : -0.4) * Math.cos(a))));
      body.surface([at(a, f - L), at(a, f + L), at(b, f + L), at(b, f - L)], () => t[light]);
    }
    box(f - L, f + L, lc - r, lc + r, z, z + 1.3, ramp(col), { top: () => null });
    const [u0, v0] = uv(f + L, lc - r);
    const [u1, v1] = uv(f + L, lc + r);
    const arch = [[u0, v0, z], [u1, v1, z]];
    for (let i = 0; i <= 8; i++) { const a = (i * Math.PI) / 8; const [u, v] = uv(f + L, lc + Math.cos(a) * r); arch.push([u, v, z + 1.3 + Math.sin(a) * 1.3]); }
    const lat = (u, v) => (front === 'u' ? v : u) - lc;
    body.surface(arch, (u, v, zz) => {
      const d = Math.hypot(lat(u, v) / r, Math.max(0, (zz - z - 1.3) / 1.3));
      if (d > 0.84 || zz < z + 0.2) return t[1];
      if (Math.abs(lat(u, v)) < 0.008 && zz > z + 1.5 && zz < z + 1.9) return hex('#f5d27a');
      return zz > z + 1 && zz < z + 1.15 ? t[1] : t[2];
    });
    const [x, y] = P(f, lc + (front === 'u' ? r : -r), z + 1.4);
    stroke(body, x, y, x, y - 2.3, '#e5e7eb', 2);
    for (let j = 0; j < 7; j++) for (let i = 0; i < 9 - (j > 4 ? 2 : 0); i++) body.setPhys(Math.round(x * body.S) + i, Math.round((y - 2.3) * body.S) + j, j < 2 ? hex('#ffd76a') : hex('#f0a92a'));
  };

  /** Maceta torneada con su planta. */
  const pot = (f, l, col = '#b9562f', r = 1.5, flowers = true) => {
    sk.contact && c.ground && sk.contact(f, l, R(r), 0.3);
    revolve(f, l, 0, [[0, R(r * 0.72)], [1.6, R(r)], [1.61, R(r * 1.16)], [2.2, R(r * 1.16)]], (q) => (q.cap && q.rad < 0.8 ? hex('#4a3524') : tone(col, q.v)), { cast: false });
    const [x, y] = P(f, l, 2.1);
    bush(x, y - r * 0.9, r * 1.35, '#4ba35d', Math.round(f * 71 + l * 31), flowers && look.cover > 0.5);
  };

  /** Mata redonda e irregular hecha de racimos; el acabado fino le pone las hojas. */
  const bush = (cx, cy, r, color, salt = 0, flowers = false) => {
    const t = toneRamp(typeof color === 'string' ? hex(color) : color);
    const n = 5 + Math.round(r);
    const part = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + hash01(salt, i, 3);
      part.push([cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.42, r * (0.42 + hash01(salt, i, 4) * 0.16)]);
    }
    part.push([cx, cy, r * 0.66], [cx - r * 0.25, cy - r * 0.34, r * 0.5]);
    part.sort((p, q) => p[1] - q[1]);
    const S = body.S;
    for (const [x, y, k] of part) {
      for (let py = Math.floor((y - k) * S); py <= (y + k) * S; py++) for (let px = Math.floor((x - k) * S); px <= (x + k) * S; px++) {
        const dx = ((px + 0.5) / S - x) / k;
        const dy = ((py + 0.5) / S - y) / k;
        if (dx * dx + dy * dy > 1) continue;
        const v = 1.9 - dx * 0.8 - dy * 1.1 - ((py / S - cy) / r) * 0.7;
        body.setPhys(px, py, snowy && v > 2.4 ? hex('#eef4fb') : t[Math.max(0, Math.min(4, Math.round(v)))]);
      }
    }
    if (flowers) {
      const col = hex(['#f472b6', '#facc15', '#ffffff', '#ef6a5a', '#b58cf0'][salt % 5]);
      for (let i = 0; i < r * 3; i++) {
        const x = Math.round((cx + (hash01(salt, i, 5) - 0.5) * r * 1.5) * S);
        const y = Math.round((cy + (hash01(salt, i, 6) - 0.6) * r * 1.2) * S);
        for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1], [2, 0], [1, -1], [1, 1], [0, 0]]) if (body.isOpaquePhys(x + dx, y + dy)) body.setPhys(x + dx, y + dy, dx === 0 && dy === 0 ? hex('#f2b632') : col);
      }
    }
  };

  /** Bidón de chapa con aros, tapón y roce. */
  const drum = (f, l, col = '#2f6fd0', h = 5, r = 1.6) => revolve(f, l, 0, [[0, R(r)], [h, R(r)]], (q) => {
    if (q.cap) return q.rad > 0.84 ? tone(col, 3.4) : Math.hypot(Math.cos(q.ang) * q.rad - 0.4, Math.sin(q.ang) * q.rad) < 0.17 ? INK : tone(col, 2);
    const ring = Math.abs(q.z - h * 0.34) < 0.17 || Math.abs(q.z - h * 0.67) < 0.17 || q.z > h - 0.25 || q.z < 0.2;
    if (!ring && hash01(Math.floor(q.ang * 9), Math.floor(q.z * 3), seed + 7) < 0.05) return hex('#8a4a24');
    return tone(col, q.v + (ring ? 0.8 : 0) - (Math.abs(q.z - h * 0.34 + 0.3) < 0.13 || Math.abs(q.z - h * 0.67 + 0.3) < 0.13 ? 0.7 : 0));
  });

  /** Tubo de ventilación con caperuza cónica. */
  const vent = (f, l, z, h = 4) => {
    revolve(f, l, z, [[0, R(1.5)], [0.4, R(1.5)], [0.41, R(0.95)], [h - 0.6, R(0.95)]], solid('#aab4c2'));
    revolve(f, l, z + h - 0.4, [[0, R(1.9)], [0.3, R(1.9)], [1.3, R(0.2)]], solid('#c3ccd8'), { cast: false });
  };

  /** Antena parabólica: plato inclinado, nervios, brazo y receptor. */
  const dish = (f, l, z, r = 3) => {
    const S = body.S;
    const [x, y] = P(f, l, z);
    revolve(f, l, z, [[0, R(1.2)], [0.5, R(1.2)], [0.51, R(0.5)], [3.6, R(0.5)]], solid('#7f8a9a'));
    const cy = y - 4 - r;
    const t = toneRamp(hex('#dfe5ee'));
    for (let py = Math.floor((cy - r) * S); py <= (cy + r) * S; py++) for (let px = Math.floor((x - r) * S); px <= (x + r) * S; px++) {
      const a = ((px + 0.5) / S - x) / r;
      const b = ((py + 0.5) / S - cy) / r;
      // elipse girada 35°: el plato mira arriba a la derecha
      const p = a * 0.82 + b * -0.57;
      const q = a * 0.57 + b * 0.82;
      const d = Math.hypot(p / 0.72, q);
      if (d > 1) continue;
      const rib = d > 0.24 && Math.abs(((Math.atan2(q, p / 0.72) / Math.PI) * 6 + 12) % 1 - 0.5) > 0.465;
      body.setPhys(px, py, d > 0.93 ? t[4] : d > 0.87 ? t[1] : t[Math.max(0, Math.min(4, Math.round(2.4 + q * 1.1 + p * 0.5) - (rib ? 1 : 0)))]);
    }
    const [hx, hy] = [x + r * 0.95, cy - r * 0.72];
    stroke(body, x - r * 0.3, cy + r * 0.62, hx, hy, IRON, 2);
    stroke(body, x + r * 0.36, cy + r * 0.1, hx, hy, IRON, 2);
    blob(body, hx, hy, 0.55, 0.55, '#d9362c');
  };

  /** Hidrante con caperuza, bocas laterales y cadena. */
  const hydrant = (f, l, col = '#d8342c') => {
    revolve(f, l, 0, [[0, R(1.25)], [0.5, R(1.25)], [0.51, R(0.85)], [2.9, R(0.85)], [2.91, R(1.15)], [3.3, R(1.15)], [4.3, R(0.4)], [4.7, R(0.3)]], (q) => (q.z > 1.2 && q.z < 1.5 ? hex('#f2efe6') : tone(col, q.v)), { cast: false });
    const [x, y] = P(f, l, 2.3);
    for (const d of [-1, 1]) { blob(body, x + d * 1.05, y + 0.3, 0.5, 0.5, '#f0b429'); blob(body, x + d * 1.25, y + 0.3, 0.24, 0.28, '#b57a12'); }
  };

  /** Mástil con bandera que ondea. */
  const flag = (f, l, h, color) => {
    revolve(f, l, 0, [[0, R(1.3)], [0.6, R(1.1)], [0.61, R(0.34)], [h, R(0.24)]], solid('#dfe4ec'));
    const S = body.S;
    const [x, y] = P(f, l, h);
    blob(body, x, y - 0.3, 0.5, 0.5, '#f5c542');
    const t = toneRamp(hex(color));
    for (let i = 0; i < 5.6 * S; i++) {
      const wave = Math.sin(i / S * 1.5) * 0.45 * Math.min(1, i / S / 2);
      const fold = Math.cos(i / S * 1.5);
      for (let j = 0; j < 3.8 * S; j++) {
        const band = Math.floor((j / S / 3.8) * 3);
        const base = band === 1 ? hex('#f6f7fa') : t[fold > 0.35 ? 3 : fold < -0.4 ? 1 : 2];
        body.setPhys(Math.round((x + 0.3) * S) + i, Math.round((y + 0.2 + wave) * S) + j, band === 1 && fold < -0.4 ? hex('#cfd6e4') : base);
      }
    }
  };

  /** Pato nadando (x, y lógicos). */
  const duck = (x, y, left = false, white = true) => {
    const d = left ? -1 : 1;
    const col = white ? '#f3f0e6' : '#8a6a4a';
    blob(body, x, y, 1.7, 0.95, col, { shine: 0 });
    blob(body, x - d * 1.5, y - 0.5, 0.6, 0.42, col, { shine: 0 });
    blob(body, x + d * 1.2, y - 1.3, 0.72, 0.75, white ? col : '#2f7a4f', { shine: 0 });
    blob(body, x + d * 2.05, y - 1.15, 0.5, 0.24, '#ef8f2b', { shine: 0 });
    const S = body.S;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) body.setPhys(Math.round((x + d * 1.4) * S) + i, Math.round((y - 1.5) * S) + j, INK);
  };

  /** Mata de juncos con espigas. */
  const reeds = (x, y, h = 4, n = 7) => {
    for (let i = 0; i < n; i++) {
      const a = hash01(Math.round(x * 7), i, 11);
      const x0 = x + (i / n - 0.5) * 2.6;
      const top = h * (0.65 + a * 0.5);
      const lean = (a - 0.5) * 1.6;
      stroke(body, x0, y + (i % 3) * 0.2, x0 + lean, y - top, i % 2 ? '#4f8f45' : '#3b7a4a', 2);
      if (i % 2 === 0) blob(body, x0 + lean, y - top, 0.3, 0.85, '#7a4a26', { shine: 0 });
    }
  };

  /** Bolardo de hierro con aro claro. */
  const bollard = (f, l, h = 4, col = '#3d4658') => revolve(f, l, 0, [[0, R(1)], [0.4, R(1)], [0.41, R(0.7)], [h - 0.7, R(0.7)], [h - 0.69, R(0.9)], [h - 0.2, R(0.8)], [h, R(0.3)]], (q) => (q.z > h - 1.7 && q.z < h - 1.1 ? hex('#f2f4f8') : tone(col, q.v)), { cast: false });

  /** Banco de listones con patas y apoyabrazos de forja. `alongL`: asiento a lo ancho de la parcela. */
  const bench = (f, l, alongL = true, k = 1) => {
    const b = (f0, f1, l0, l1, z0, z1, rp, fns) => (alongL ? box(f + f0 * k, f + f1 * k, l + l0 * k, l + l1 * k, z0 * k, z1 * k, rp, fns) : box(f + l0 * k, f + l1 * k, l + f0 * k, l + f1 * k, z0 * k, z1 * k, rp, fns));
    const wood = ramp('#a8693a');
    const iron = ramp('#39424f');
    for (const a of [-0.16, 0.16]) { b(-0.07, -0.05, a - 0.008, a + 0.008, 0, 6.4, iron); b(0.05, 0.066, a - 0.008, a + 0.008, 0, 2.6, iron); b(-0.06, 0.06, a - 0.008, a + 0.008, 2, 2.5, iron); }
    for (let i = 0; i < 3; i++) b(-0.062, -0.05, -0.2, 0.2, 3.5 + i * 1.15, 4.35 + i * 1.15, wood);
    for (let i = 0; i < 4; i++) b(-0.045 + i * 0.029, -0.022 + i * 0.029, -0.2, 0.2, 2.5, 2.95, wood);
    for (const a of [-0.17, 0.17]) { b(0.045, 0.06, a - 0.007, a + 0.007, 2.9, 4.1, iron); b(-0.05, 0.065, a - 0.011, a + 0.011, 4.1, 4.5, wood); }
  };

  /** Papelera redonda de lamas con tapa de boca abierta. */
  const bin = (f, l, col = '#3f7a5c') => {
    revolve(f, l, 0, [[0, R(1.3)], [0.4, R(1.5)], [5.2, R(1.7)]], (q) => {
      const slat = (((q.ang / Math.PI) * 9) % 1 + 1) % 1;
      if (q.z > 4.9 || q.z < 0.5 || (q.z > 2.4 && q.z < 2.75)) return tone('#39424f', q.v + 0.3);
      return slat < 0.26 ? tone(col, q.v - 1.1) : tone(col, q.v + (slat < 0.42 ? 0.5 : 0));
    });
    revolve(f, l, 5.2, [[0, R(1.9)], [0.45, R(1.9)], [1.2, R(1.1)]], (q) => (q.cap && q.rad < 0.75 ? hex('#1b1f28') : tone('#4a5568', q.v)), { cast: false });
  };

  /** Pizarra de caballete con tiza. */
  const board = (f, l) => {
    const rp = ramp('#8a5a33');
    box(f - 0.07, f - 0.05, l - 0.1, l + 0.1, 0, 4.6, rp);
    const ink = (u, v, z) => {
      const a = ((front === 'u' ? l + 0.1 - v : u - l + 0.1) / 0.2);
      if (a < 0.1 || a > 0.9 || z < 0.9 || z > 5.1) return rp.light;
      if (z > 4.1 && z < 4.5 && a > 0.24 && a < 0.76) return hex('#ffd45c');
      const row = Math.floor((z - 1.2) / 0.75);
      if (row >= 0 && row < 3 && (z - 1.2) % 0.75 < 0.26 && a > 0.2 && a < 0.5 + hash01(row, 2, seed) * 0.32) return hex('#e8ecf1');
      return hex('#26313a');
    };
    const [a, b] = [uv(f + 0.05, l - 0.1), uv(f + 0.05, l + 0.1)];
    const [d, e] = [uv(f - 0.04, l + 0.1), uv(f - 0.04, l - 0.1)];
    body.surface([[...a, 0], [...b, 0], [...d, 5.4], [...e, 5.4]], ink);
  };

  /** Espantapájaros con sombrero de paja, camisa remendada y brazos en cruz. */
  const scarecrow = (x, y) => {
    stroke(body, x, y, x, y - 10, '#7a4f2c', 4);
    stroke(body, x - 4, y - 6.6, x + 4, y - 7.1, '#8a5a33', 4);
    blob(body, x, y - 5.6, 1.7, 2, '#3f74c9', { shine: 0 });
    for (const d of [-1, 1]) { stroke(body, x + d, y - 6.8, x + d * 3.5, y - 6.7, '#3f74c9', 9); for (let i = -1; i < 2; i++) stroke(body, x + d * 3.6, y - 6.8, x + d * 4.6, y - 6.8 + i * 0.5, '#e0b04a', 2); }
    stroke(body, x - 0.9, y - 5.4, x + 0.1, y - 5.4, '#d9653b', 6);
    for (let i = -2; i < 3; i++) stroke(body, x + i * 0.5, y - 3.9, x + i * 0.7, y - 2.9, '#e0b04a', 2);
    blob(body, x, y - 9, 1.35, 1.3, '#ecd3a4', { shine: 0 });
    for (const d of [-0.5, 0.5]) blob(body, x + d, y - 9.1, 0.18, 0.2, '#2b2540', { shine: 0 });
    stroke(body, x - 0.5, y - 8.4, x + 0.5, y - 8.4, '#8a4a2c', 1);
    blob(body, x, y - 10, 2.5, 0.65, '#d6a03c', { shine: 0 });
    blob(body, x, y - 10.9, 1.2, 1.1, '#e0b04a', { shine: 0, cut: (a, b) => b > 0.7 });
    stroke(body, x - 1.1, y - 10.3, x + 1.1, y - 10.3, '#b8402f', 3);
  };

  /** Antena de varillas con baliza. */
  const mast = (x, y, h, on) => {
    stroke(body, x, y, x, y - h, '#8f9bab', 3);
    for (const k of [0.45, 0.7, 0.88]) stroke(body, x - (1 - k) * 5 - 0.4, y - h * k, x + (1 - k) * 5 + 0.4, y - h * k, '#aab4c2', 2);
    blob(body, x, y - h - 0.3, 0.45, 0.5, on ? '#ff5a4d' : '#b3322b');
  };

  /** Sirena giratoria sobre peana. */
  const siren = (f, l, z, on) => {
    revolve(f, l, z, [[0, R(1.9)], [0.6, R(1.9)], [0.61, R(1.5)], [1.6, R(1.5)]], solid('#9aa5b4'));
    revolve(f, l, z + 1.6, [[0, R(1.5)], [1.8, R(1.45)], [2.7, R(1)], [3.1, R(0.35)]], (q) => (Math.abs(Math.sin(q.ang * 2)) < 0.16 ? tone('#7f1d1d', q.v) : tone(on ? '#ff6a5e' : '#dc3a30', q.v + (on ? 0.8 : 0))), { cast: false });
  };

  /** Rueda o bobina de pie, vista de lado, entre dos montantes. */
  const reel = (x, y, r, col = '#b9302a') => {
    for (const d of [-1, 1]) stroke(body, x + d * r * 0.95, y, x + d * r * 0.2, y - r * 2.1, '#5b6678', 3);
    blob(body, x, y - r * 1.5, r, r, '#3a4150', { shine: 0 });
    blob(body, x, y - r * 1.5, r * 0.86, r * 0.86, col, { shine: 0.2, cut: (a, b) => Math.hypot(a, b) < 0.3 || Math.abs((Math.hypot(a, b) * 6) % 1) < 0.16 });
    blob(body, x, y - r * 1.5, r * 0.22, r * 0.22, '#cbd5e1');
  };

  /** Campana de bronce colgada de un travesaño. */
  const bell = (x, y) => {
    for (const d of [-2, 2.3]) stroke(body, x + d, y, x + d, y - 6.6, '#7a4f2c', 4);
    stroke(body, x - 2.6, y - 6.6, x + 2.9, y - 6.6, '#8a5a33', 5);
    blob(body, x + 0.15, y - 3.9, 1.45, 2, '#d69a2c', { cut: (a, b) => b > 0.45 });
    stroke(body, x - 1.5, y - 3, x + 1.8, y - 3, '#f0bf5a', 3);
    blob(body, x + 0.15, y - 2.5, 0.35, 0.4, '#6b4416');
  };

  /** Neumático tumbado a la altura z. */
  const tyre = (f, l, z) => revolve(f, l, z, [[0, R(2)], [0.3, R(2.25)], [1, R(2.25)], [1.3, R(2)]], (q) => (q.cap ? (q.rad < 0.5 ? hex('#15161b') : tone('#3a3d46', 2.4 - (q.rad > 0.8 ? 0.8 : 0))) : tone('#34373f', q.v - (Math.floor(q.ang * 9) % 2 ? 0.5 : 0))), { cast: false });

  /** Taburete redondo; con `back` (−1 detrás, 1 delante) lleva respaldo de listones. */
  const stool = (f, l, z = 0, col = '#a9743f', back = 0) => {
    const rest = () => [-0.032, 0, 0.032].forEach((d) => box(f + back * 0.05 - 0.006, f + back * 0.05 + 0.006, l + d - 0.01, l + d + 0.01, z + 2.4, z + 4.9, ramp(col)));
    if (back < 0) rest();
    revolve(f, l, z, [[0, R(0.95)], [0.3, R(0.9)], [0.31, R(0.35)], [1.8, R(0.35)], [1.81, R(1.2)], [2.5, R(1.2)]], (q) => {
      if (!q.cap) return q.z < 1.8 ? tone('#4a4f5c', q.v) : tone(col, q.v - 0.5);
      if (q.z < 1.8) return tone('#4a4f5c', 2);
      return kit.snowAt(q.px, q.py, 0.9) ? hex('#ffffff') : tone(col, q.rad > 0.8 ? 3.4 : Math.floor(q.rad * 6) % 2 ? 2.5 : 2.9);
    }, { cast: false });
    if (back > 0) rest();
  };
  /** Mesa redonda de pie central con plato, taza y vaso. */
  const roundTable = (f, l, z = 0, col = '#f4efe4', set = true) => {
    revolve(f, l, z, [[0, R(1.5)], [0.3, R(1.4)], [0.31, R(0.4)], [3.2, R(0.4)], [3.21, R(2.2)], [3.9, R(2.2)]], (q) => {
      if (!q.cap) return q.z < 3.2 ? tone('#4a4f5c', q.v) : tone(col, q.v - 0.6);
      if (q.z < 3.2) return tone('#4a4f5c', 2.2);
      return kit.snowAt(q.px, q.py, 0.9) ? hex('#ffffff') : tone(col, q.rad > 0.86 ? 3.6 : q.ang < 0 ? 2.9 : 2.6);
    });
    if (!set || look.snow > 0.3) return;
    const [x, y] = P(f, l, z + 3.9);
    blob(body, x - 0.9, y + 0.05, 0.75, 0.38, '#ffffff', { shine: 0 });
    blob(body, x - 0.9, y - 0.25, 0.36, 0.4, '#b5553a', { shine: 0.2 });
    blob(body, x + 0.95, y - 0.35, 0.3, 0.6, '#9fd3ee', { shine: 0.5 });
  };

  const made = (draw) => (...a) => body.finished(() => draw(...a));
  return { stool, roundTable, fence, post, mailbox, pot, bush, drum, vent, hydrant, duck: made(duck), reeds: made(reeds), bench, bin, board, scarecrow: made(scarecrow), mast: made(mast), siren, reel: made(reel), bell: made(bell), tyre, dish: made(dish), flag: made(flag), bollard, made, blob: (...a) => blob(body, ...a), stroke: (...a) => stroke(body, ...a), sk };
}
