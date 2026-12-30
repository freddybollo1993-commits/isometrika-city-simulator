/**
 * RETRATOS DE LOS VECINOS (para la Colección)
 * En la calle miden 14 píxeles; aquí se dibujan con su propio pixel art de 48×64, con la misma ropa
 * y color de pelo que la figura pequeña. De frente o de espaldas, mirando a un lado u otro, y con
 * los seis pasos de la marcha.
 */

import { PixelCanvas, hex, shade, hash01 } from './pixel-canvas.js';

const W = 48;
const H = 64;
const SKIN = ['#f1c7a5', '#e0ac85', '#c68a62', '#8d5a3b', '#f5d6bd'];
const HAIR = ['#2b2118', '#5b3a24', '#a0703f', '#d8b36a', '#1f1f1f', '#8b8b8b'];
const JACKET = ['#2563eb', '#334155', '#16a34a', '#dc2626', '#7c3aed', '#0f766e', '#ea580c', '#64748b'];
const PANTS = ['#1e293b', '#334155', '#1e3a8a', '#44403c'];
const STRIDE = [3, 2, 0, -3, -2, 0];
const OUTLINE = hex('#141a26');

export function renderPortrait({ type = 'man', dir = 0, frame = 0, seed = 0 } = {}) {
  const pc = new PixelCanvas(W, H, 24, 60, 1);
  const front = dir === 0 || dir === 1;
  const mirror = dir === 1 || dir === 2;
  const child = type === 'child';
  const elder = type === 'elder';
  const woman = type === 'woman';
  const walker = type === 'dog';
  // cada tipo de vecino sale con sus propios colores
  const mix = seed + Math.max(0, ['man', 'woman', 'child', 'elder', 'dog'].indexOf(type));
  const pickOf = (list, k) => hex(list[(mix + k) % list.length]);
  const skin = pickOf(SKIN, 0);
  const hair = elder ? hex('#d7dbe0') : pickOf(HAIR, 1);
  const top = pickOf(JACKET, 0);
  const pants = pickOf(PANTS, 2);
  const shoe = hex(child ? '#b91c1c' : '#3f2a1d');

  const put = (x, y, c) => pc.setPhys(mirror ? W - 1 - x : x, y, c);
  const rect = (x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(x, y, c); };
  /** Bloque con luz arriba a la izquierda y sombra a la derecha. */
  const block = (x0, y0, w, h, c) => {
    rect(x0, y0, w, h, c);
    rect(x0, y0, w, 1, shade(c, 1.2));
    rect(x0, y0, 1, h, shade(c, 1.12));
    rect(x0 + w - Math.max(1, w >> 2), y0, Math.max(1, w >> 2), h, shade(c, 0.78));
  };
  const oval = (cx, cy, rx, ry, c, keep = null) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy > 1.05 || (keep && !keep(x, y))) continue;
        const t = -0.6 * dx - 0.8 * dy;
        put(x, y, t > 0.55 ? shade(c, 1.15) : t < -0.45 ? shade(c, 0.78) : c);
      }
    }
  };

  const ground = 59;
  const cx = walker ? 17 : 24;
  const stride = STRIDE[frame % 6];
  const bob = stride === 0 ? -1 : 0;
  const legH = child ? 11 : 16;
  const bodyH = child ? 13 : 17;
  const hip = ground - legH + bob;
  const chest = hip - bodyH;
  const headR = child ? 8 : 7;
  const headX = cx + (elder ? 2 : 0);
  const headY = chest - headR - 1 + (elder ? 2 : 0);

  // sombra
  for (let y = ground; y <= ground + 3; y++) for (let x = cx - 11; x <= cx + 11; x++) if (((x - cx) / 11) ** 2 + ((y - ground - 1.5) / 2.2) ** 2 <= 1) put(x, y, [10, 20, 40, 70]);

  // piernas y zapatos (la lejana primero)
  const leg = (x, off, lift, c) => {
    const foot = ground - lift;
    for (let y = hip; y < foot - 2; y++) {
      const t = (y - hip) / (foot - 2 - hip);
      const at = x + Math.round(off * t);
      rect(at, y, 5, 1, c);
      put(at, y, shade(c, 1.15));
      put(at + 4, y, shade(c, 0.75));
      if (y === hip + Math.floor(legH * 0.55)) rect(at + 1, y, 3, 1, shade(c, 0.82)); // pliegue de la rodilla
    }
    const fx = x + off;
    block(fx, foot - 2, front ? 7 : 6, 3, shoe);
    rect(fx, foot, front ? 7 : 6, 1, hex('#e5e7eb')); // suela
    if (front) put(fx + 4, foot - 2, hex('#d1d5db')); // cordón
  };
  leg(cx, -stride, frame === 2 ? 3 : 0, shade(pants, 0.72));
  leg(cx - 5, stride, frame === 5 ? 3 : 0, pants);

  // brazos (balancean al contrario que las piernas)
  const arm = (x, swing, c) => {
    const len = bodyH - 3;
    for (let k = 0; k < len; k++) {
      const at = x + Math.round((swing * k) / len);
      rect(at, chest + 2 + k, 4, 1, c);
      put(at, chest + 2 + k, shade(c, 1.15));
      put(at + 3, chest + 2 + k, shade(c, 0.75));
    }
    rect(x + swing, chest + 2 + len - 1, 4, 1, shade(c, 0.6)); // puño
    block(x + swing, chest + 2 + len, 4, 3, skin);
    put(x + swing + (front ? 3 : 0), chest + 2 + len + 1, shade(skin, 0.75)); // pulgar
  };
  const swing = Math.round(stride * 0.8);
  arm(cx + 6, swing, shade(top, 0.82));

  // tronco
  const half = woman ? 6 : child ? 6 : 7;
  for (let k = 0; k < bodyH; k++) {
    const t = k / bodyH;
    const w = Math.round(half - (woman ? Math.sin(t * Math.PI) * 1.5 : k === 0 ? 1 : 0));
    rect(cx - w, chest + k, w * 2 + 1, 1, top);
    put(cx - w, chest + k, shade(top, 1.18));
    rect(cx + w - 1, chest + k, 2, 1, shade(top, 0.75));
  }
  rect(cx - half, chest + bodyH - 3, half * 2 + 1, 1, shade(top, 0.7)); // dobladillo
  rect(cx - half, chest + bodyH - 2, half * 2 + 1, 2, hex('#1f2937')); // cinturón
  rect(cx - 1, chest + bodyH - 2, 3, 2, hex('#cbd5e1')); // hebilla
  if (front) {
    rect(cx - 3, chest, 7, 1, shade(top, 1.35)); // cuello
    rect(cx - 2, chest + 1, 2, 2, shade(top, 1.35));
    rect(cx + 1, chest + 1, 2, 2, shade(top, 1.2));
    for (let k = 3; k < bodyH - 3; k++) put(cx, chest + k, shade(top, 0.65)); // cremallera
    for (let k = 4; k < bodyH - 3; k += 3) put(cx + 1, chest + k, hex('#f8fafc'));
    for (const sx of [cx - 5, cx + 3]) { rect(sx, chest + bodyH - 7, 3, 1, shade(top, 0.62)); rect(sx, chest + bodyH - 6, 3, 1, shade(top, 1.2)); }
  } else {
    rect(cx, chest + 2, 1, bodyH - 6, shade(top, 0.75)); // costura de la espalda
    rect(cx - half + 1, chest + 3, half * 2 - 1, 1, shade(top, 0.82));
  }
  arm(cx - 9, -swing, top);

  // cuello y cabeza
  block(headX - 2, headY + headR - 1, 5, 3, shade(skin, 0.85));
  if (woman) oval(headX, headY + 3, headR + 1, headR + 3, hair, (x) => !front || Math.abs(x - headX) > 4); // melena por detrás
  oval(headX, headY, headR, headR, skin);
  if (front) {
    oval(headX, headY - 2, headR + 0.6, headR - 1.4, hair, (x, y) => y < headY - 2 || Math.abs(x - headX) > 5);
    for (let x = headX - 5; x <= headX + 5; x += 3) put(x, headY - 3, hair); // flequillo
    for (const e of [-3, 3]) {
      rect(headX + e - 1, headY - 2, 3, 1, shade(hair, 0.7)); // ceja
      rect(headX + e - 1, headY, 3, 2, hex('#f8fafc'));
      rect(headX + e, headY, 2, 2, hex('#1e293b'));
      put(headX + e, headY, hex('#93c5fd'));
    }
    rect(headX, headY + 2, 1, 2, shade(skin, 0.78)); // nariz
    rect(headX - 2, headY + 5, 5, 1, hex(woman ? '#be4b5a' : '#8a4b3c'));
    for (const e of [-5, 4]) rect(headX + e, headY + 3, 2, 1, hex('#e8958a')); // mejillas
    if (elder) {
      for (const e of [-3, 3]) { rect(headX + e - 2, headY - 1, 5, 1, hex('#475569')); rect(headX + e - 2, headY + 2, 5, 1, hex('#475569')); put(headX + e - 2, headY, hex('#475569')); put(headX + e - 2, headY + 1, hex('#475569')); put(headX + e + 2, headY, hex('#475569')); put(headX + e + 2, headY + 1, hex('#475569')); }
      rect(headX - 1, headY - 1, 3, 1, hex('#475569'));
      rect(headX - 3, headY + 4, 7, 1, hair); // bigote
    }
  } else {
    oval(headX, headY - 1, headR + 0.6, headR, hair);
    for (let k = 0; k < 14; k++) {
      const x = headX - 5 + Math.floor(hash01(seed, k, 3) * 11);
      const y = headY - 5 + Math.floor(hash01(seed, k, 4) * 9);
      rect(x, y, 1, 2, shade(hair, k % 2 ? 1.3 : 0.75)); // mechones
    }
    for (const e of [-headR, headR]) rect(headX + e, headY, 1, 3, shade(skin, 0.85)); // orejas
  }

  // complementos
  if (child) {
    const cap = hex('#f59e0b');
    oval(headX, headY - 4, headR + 0.5, 4.5, cap, (x, y) => y <= headY - 4);
    rect(headX - headR, headY - 4, headR * 2 + 1, 2, shade(cap, 0.75));
    if (front) rect(headX - 2, headY - 3, headR + 5, 2, shade(cap, 0.9)); // visera
    if (front) for (const e of [-4, 4]) rect(cx + e, chest, 1, bodyH - 5, hex('#166534')); // tirantes de la mochila
    else { block(cx - 5, chest + 2, 11, bodyH - 4, hex('#16a34a')); block(cx - 3, chest + 6, 7, 4, hex('#15803d')); rect(cx - 2, chest + 7, 5, 1, hex('#fde047')); }
  }
  if (woman) {
    for (let k = 0; k < bodyH - 4; k++) put(cx - half + 1 + Math.round(k * 0.7), chest + k, hex('#5b2c0e'));
    block(cx + 6, chest + bodyH - 6, 8, 7, hex('#b45309'));
    rect(cx + 6, chest + bodyH - 4, 8, 1, hex('#78350f'));
    put(cx + 10, chest + bodyH - 3, hex('#fde68a'));
    if (!front) { // de espaldas, la melena cae por encima de la nuca y la correa
      oval(headX, headY + 4, headR + 0.6, headR + 1.5, hair, (x, y) => y >= headY);
      for (const e of [-4, -1, 2, 5]) rect(headX + e, headY + 3, 1, 8, shade(hair, e % 2 ? 1.2 : 0.8));
    }
  }
  if (elder) {
    const x = cx + 13;
    const hand = chest + bodyH - 2;
    rect(x, hand, 2, ground - hand + 1, hex('#8a5a2b'));
    rect(x - 4, hand - 1, 6, 2, hex('#6b3f16'));
    rect(x, ground, 2, 1, hex('#1f2937'));
  }
  if (walker) {
    const fur = hex('#b97d45');
    const dx = 36;
    const step = frame % 2;
    for (const [x, lift, c] of [[dx - 6, step, shade(fur, 0.7)], [dx + 4, 1 - step, shade(fur, 0.7)], [dx - 4, 1 - step, fur], [dx + 6, step, fur]]) {
      rect(x, ground - 6, 2, 6 - lift, c);
      rect(x, ground - lift - 1, 3, 1, hex('#f3e3c8'));
    }
    oval(dx, ground - 8, 8, 4, fur);
    oval(dx - 1, ground - 7, 4, 2, hex('#f3e3c8'));
    oval(dx + 7, ground - 13, 4.5, 4, fur);
    rect(dx + 9, ground - 12, 4, 3, hex('#f3e3c8')); // hocico
    rect(dx + 12, ground - 12, 2, 2, OUTLINE);
    rect(dx + 8, ground - 14, 2, 2, OUTLINE);
    put(dx + 8, ground - 14, hex('#f8fafc'));
    rect(dx + 4, ground - 17, 3, 6, shade(fur, 0.65)); // oreja
    for (let k = 0; k < 6; k++) rect(dx - 8 - Math.round(k * 0.6), ground - 10 - k - (step && k > 3 ? 1 : 0), 2, 1, k > 3 ? hex('#f3e3c8') : fur); // cola
    rect(dx + 4, ground - 10, 5, 2, hex('#dc2626')); // collar
    put(dx + 6, ground - 8, hex('#fde047'));
    const hx = cx + 7 + swing;
    const hy = chest + bodyH + 1;
    for (let k = 0; k <= 14; k++) {
      const t = k / 14;
      put(Math.round(hx + (dx + 4 - hx) * t), Math.round(hy + (ground - 11 - hy) * t - Math.sin(t * Math.PI) * 4), hex('#ef4444'));
    }
  }

  // contorno oscuro alrededor de la figura (no de la sombra)
  const solid = (x, y) => pc.getPhys(x, y)[3] === 255;
  const edge = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) edge.push([x, y]);
    }
  }
  for (const [x, y] of edge) pc.setPhys(x, y, OUTLINE);
  return { canvas: pc };
}
