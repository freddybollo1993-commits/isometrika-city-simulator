/**
 * ARTE DE LAS ZONAS DE CRISIS: suelo contaminado, vallas de la cuarentena y diques de la costa.
 * Piezas pequeñas de una casilla, con el origen en la esquina norte de su casilla.
 */

import { PixelCanvas, hex, ramp, hash01 } from './pixel-canvas.js';
import { toneRamp } from './hi-bit.js';
import { smooth } from './ground-hd.js';

const OX = 24;
const OY = 14;
const W = 48;
const H = 36;
const OOZE = toneRamp(hex('#7fae2e'));
const BUBBLE = hex('#eaff9a');

const cache = new Map();

/** @param {'ooze'|'barrierU'|'barrierV'|'dike'} kind @param {number} v variante @param {number} frame */
export function threatPiece(kind, v, frame, S) {
  const key = `${kind}|${v}|${frame}|${S}`;
  if (!cache.has(key)) cache.set(key, { canvas: paint(kind, v, frame, S), ox: OX, oy: OY, W, H, S });
  return cache.get(key);
}

function paint(kind, v, frame, S) {
  const pc = new PixelCanvas(W, H, OX, OY, S);
  if (kind === 'ooze') return ooze(pc, v, frame);
  if (kind === 'dike') {
    const block = ramp('#a8adb5');
    for (let i = 0; i < 2; i++) pc.box(i * 0.5 + 0.02, i * 0.5 + 0.48, 0.3, 0.66, 0, 9 - ((v + i) % 2), block, { left: (u, w, z) => (z > 6.6 ? block.light : z < 1.4 ? block.dark : hash01(Math.floor(u * 40), Math.floor(z), v) < 0.1 ? block.dark : block.mid) });
    // sacos de arena por delante
    const sack = ramp('#c6a877');
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 3 - row; i++) pc.box(0.04 + row * 0.16 + i * 0.32, 0.32 + row * 0.16 + i * 0.32, 0.68, 0.88, row * 2.6, row * 2.6 + 2.6, sack);
    }
    pc.outline(0.5);
    return pc;
  }
  const alongU = kind === 'barrierU';
  const at = (l0, l1, d0, d1, z0, z1, rp, fn) => (alongU ? pc.box(l0, l1, d0, d1, z0, z1, rp, fn) : pc.box(d0, d1, l0, l1, z0, z1, rp, fn));
  const white = ramp('#f4f1e6');
  const amber = ramp('#f0b323');
  const post = ramp('#6b7280');
  const stripe = (face) => (u, w, z) => ((((alongU ? u : w) * 22.63 + z) % 5) < 2.5 ? amber : white)[face];
  for (const l of [0.12, 0.8]) at(l, l + 0.08, 0.36, 0.64, 0, 1.4, post), at(l, l + 0.08, 0.46, 0.54, 1.4, 8.5, post);
  for (const z of [3.2, 6.4]) at(0.04, 0.96, 0.44, 0.56, z, z + 2.2, white, { left: stripe('left'), right: stripe('right'), top: stripe('light') });
  if (v === 0) { // baliza
    at(0.42, 0.56, 0.44, 0.56, 8.6, 11, ramp(frame % 2 ? '#ff5a3c' : '#a32a1c'));
  }
  pc.outline(0.5);
  return pc;
}

/** Charco de lodo contaminado: bordes irregulares que se funden con la casilla vecina y burbujas. */
function ooze(pc, v, frame) {
  const { S } = pc;
  for (let py = 0; py < pc.ph; py++) {
    for (let px = 0; px < pc.pw; px++) {
      const X = (px + 0.5) / S - OX;
      const Y = (py + 0.5) / S - OY;
      const a = (X / 16 + Y / 8) / 2;
      const b = (Y / 8 - X / 16) / 2;
      const edge = Math.max(Math.abs(a - 0.5), Math.abs(b - 0.5));
      const n = smooth(a * 4 + v * 9 + 20, b * 4 + 20, v + 3);
      if (edge > 0.42 + n * 0.24) continue;
      const rim = edge > 0.36 + n * 0.24;
      const k = smooth(a * 7 + v * 5 + 40, b * 7 + frame * 0.25 + 40, 9);
      const col = OOZE[rim ? 1 : k < 0.34 ? 1 : k < 0.62 ? 2 : k < 0.74 ? 3 : 4];
      pc.setPhys(px, py, [col[0], col[1], col[2], rim ? 170 : 214]);
    }
  }
  for (let i = 0; i < 4; i++) {
    const t = (hash01(i, v, 5) + frame / 4) % 1; // crece y revienta
    const [x, y] = pc.project(0.2 + hash01(i, v, 6) * 0.6, 0.2 + hash01(i, v, 7) * 0.6, 0);
    const r = 0.5 + t * 1.3;
    for (let py = Math.floor((y - r) * S); py <= (y + r) * S; py++) {
      for (let px = Math.floor((x - r) * S); px <= (x + r) * S; px++) {
        const d = Math.hypot((px + 0.5) / S - x, (py + 0.5) / S - y);
        if (d <= r && d > r - 0.55) pc.setPhys(px, py, BUBBLE);
      }
    }
  }
  return pc;
}

/**
 * Piezas que hay que dibujar: { kind, v, x, y, ground }, con (x, y) la casilla.
 * @param {object} threats sistema de amenazas (su `sim.crisis` aporta los diques)
 */
export function threatPieces(threats) {
  const out = [];
  if (!threats) return out;
  for (const t of threats.active || []) {
    for (const k of t.contaminated) {
      const [x, y] = k.split(',').map(Number);
      out.push({ kind: 'ooze', v: (x * 7 + y * 13) % 5, x, y, ground: true });
    }
    if (t.quarantine) fence(out, t.quarantine.gx, t.quarantine.gy, t.quarantine.radius);
  }
  const crisis = threats.sim && threats.sim.crisis;
  if (crisis && crisis.point && (crisis.phase === 'signs' || crisis.phase === 'active')) {
    const { gx, gy } = crisis.point;
    // Cada tramo comprado añade una fila de tres bloques a lo largo de la playa
    for (let i = 0; i < crisis.prep.wall * 3; i++) out.push({ kind: 'dike', v: i % 3, x: gx - 4 + i, y: gy - 1 });
  }
  return out;
}

function fence(out, cx, cy, r) {
  for (let i = -r; i <= r; i++) {
    const v = (i + r) % 4;
    out.push({ kind: 'barrierU', v, x: cx + i, y: cy - r }, { kind: 'barrierU', v, x: cx + i, y: cy + r },
      { kind: 'barrierV', v, x: cx - r, y: cy + i }, { kind: 'barrierV', v, x: cx + r, y: cy + i });
  }
}
