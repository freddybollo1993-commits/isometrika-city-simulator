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

/** @param {'ooze'|'barrierU'|'barrierV'|'corner'|'dike'} kind @param {number} v variante @param {number} frame */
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
  if (kind === 'corner') return corner(pc, v, frame);
  barrier(pc, kind === 'barrierU', v, frame);
  pc.outline(0.5);
  return pc;
}

/** Esquina del cerco: dos medios tramos que se encuentran. v: 0 norte, 1 este, 2 oeste, 3 sur. */
function corner(pc, v, frame) {
  const [u, w] = [v & 1, v >> 1]; // hacia dónde sale cada brazo
  // los dos brazos salen de un solo poste; en los lados el de atrás va en sombra, para no confundir los tablones
  const side = u !== w;
  const armU = () => barrier(pc, true, 1, frame, u ? [0.04, 0.5] : [0.5, 0.96], side && !!u);
  const armV = () => barrier(pc, false, 1, frame, w ? [0.04, 0.5] : [0.5, 0.96], side && !!w);
  const mast = () => { pc.box(0.36, 0.64, 0.36, 0.64, 0, 1.4, ramp('#6b7280')); pc.box(0.43, 0.57, 0.43, 0.57, 1.4, 9.6, ramp('#4b5563')); };
  const back = [u && armU, w && armV].filter(Boolean);
  for (const draw of back) draw();
  mast();
  if (!u) armU();
  if (!w) armV();
  pc.outline(0.5);
  return pc;
}

/** `arm`: media valla de una esquina, sin postes propios; true si va detrás (en sombra). */
function barrier(pc, alongU, v, frame, [from, to] = [0.04, 0.96], arm = null) {
  const at = (l0, l1, d0, d1, z0, z1, rp, fn) => (alongU ? pc.box(l0, l1, d0, d1, z0, z1, rp, fn) : pc.box(d0, d1, l0, l1, z0, z1, rp, fn));
  const white = ramp(arm ? '#bdbab4' : '#f4f1e6');
  const amber = ramp(arm ? '#b98718' : '#f0b323');
  const post = ramp('#6b7280');
  const stripe = (face) => (u, w, z) => ((((alongU ? u : w) * 22.63 + z) % 5) < 2.5 ? amber : white)[face];
  if (arm === null) for (const l of [from + 0.08, to - 0.16]) at(l, l + 0.08, 0.36, 0.64, 0, 1.4, post), at(l, l + 0.08, 0.46, 0.54, 1.4, 8.5, post);
  for (const z of [3.2, 6.4]) at(from, to, 0.44, 0.56, z, z + 2.2, white, { left: stripe('left'), right: stripe('right'), top: stripe('light') });
  if (v === 0) { // baliza
    at(0.42, 0.56, 0.44, 0.56, 8.6, 11, ramp(frame % 2 ? '#ff5a3c' : '#a32a1c'));
  }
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
  if (crisis && crisis.phase === 'active' && crisis.response && crisis.response.id === 'quarantine' && crisis.creature.arrived) {
    const { grid } = threats;
    fence(out, Math.floor(crisis.creature.x), Math.floor(crisis.creature.y), cordonRadius(crisis.size), (x, y) => {
      const t = grid.getTile(x, y);
      return !!t && t.terrain !== 'water' && !t.building; // ni en la calle ni sobre los edificios
    });
  }
  return out;
}

/** Radio del cerco de la gran criatura: su zona cerrada y sitio para que ella quepa dentro. */
export const cordonRadius = (size) => size + 4;

/** Cerco cuadrado de radio r. Con `free` solo se ponen las vallas en las casillas que cumple. */
function fence(out, cx, cy, r, free = null) {
  const corners = [[-r, -r], [r, -r], [-r, r], [r, r]].map(([dx, dy], v) => ({ kind: 'corner', v, x: cx + dx, y: cy + dy }));
  out.push(...(free ? corners.filter((p) => free(p.x, p.y)) : corners));
  for (let i = 1 - r; i < r; i++) {
    const v = (i + r) % 4;
    const ring = [{ kind: 'barrierU', v, x: cx + i, y: cy - r }, { kind: 'barrierU', v, x: cx + i, y: cy + r },
      { kind: 'barrierV', v, x: cx - r, y: cy + i }, { kind: 'barrierV', v, x: cx + r, y: cy + i }];
    out.push(...(free ? ring.filter((p) => free(p.x, p.y)) : ring));
  }
}
