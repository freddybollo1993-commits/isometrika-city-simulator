/**
 * MARCAS PROVISIONALES DE LAS AMENAZAS (hasta tener su pixel art)
 * Formas simples en coordenadas del mundo, comunes a los dos motores de dibujo:
 *  - casillas contaminadas: rombo verde translúcido
 *  - cuarentena: contorno amarillo de la zona vallada
 *  - criatura: círculo rojo que late (más grande cuanto mayor es), gris si ya está neutralizada
 */

import { IsoMath } from './iso.js';

const diamond = (gx, gy, w = 1, h = 1) => {
  const a = IsoMath.gridToIso(gx, gy);
  const b = IsoMath.gridToIso(gx + w, gy);
  const c = IsoMath.gridToIso(gx + w, gy + h);
  const d = IsoMath.gridToIso(gx, gy + h);
  return [a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y];
};

/** @returns {{ tiles: number[][], fences: number[][], creatures: {x,y,r,alive}[] }} */
export function threatShapes(threats, tick) {
  const out = { tiles: [], fences: [], creatures: [] };
  if (!threats || !threats.active || !threats.active.length) return out;
  for (const t of threats.active) {
    for (const k of t.contaminated) {
      const [gx, gy] = k.split(',').map(Number);
      out.tiles.push(diamond(gx, gy));
    }
    if (t.quarantine) {
      const { gx, gy, radius } = t.quarantine;
      out.fences.push(diamond(gx - radius, gy - radius, radius * 2 + 1, radius * 2 + 1));
    }
    const p = IsoMath.gridToIso(t.x, t.y);
    const pulse = 1 + 0.18 * Math.sin(tick * 4 + t.id);
    out.creatures.push({ x: p.x, y: p.y - 6, r: (4 + t.size * 3) * pulse, alive: t.health > 0 });
  }
  return out;
}

/** Dibujo en un contexto Canvas 2D ya transformado a coordenadas del mundo. */
export function drawThreatsCanvas(ctx, threats, tick) {
  const s = threatShapes(threats, tick);
  const path = (pts) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
  };
  ctx.save();
  ctx.fillStyle = 'rgba(132, 204, 22, 0.38)';
  for (const pts of s.tiles) {
    path(pts);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.95)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  for (const pts of s.fences) {
    path(pts);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const c of s.creatures) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fillStyle = c.alive ? 'rgba(239, 68, 68, 0.85)' : 'rgba(148, 163, 184, 0.7)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  ctx.restore();
}

/** Dibujo en un Graphics de PixiJS (se vacía cada fotograma). */
export function drawThreatsPixi(g, threats, tick) {
  const s = threatShapes(threats, tick);
  for (const pts of s.tiles) g.poly(pts).fill({ color: 0x84cc16, alpha: 0.38 });
  for (const pts of s.fences) g.poly(pts).stroke({ width: 2, color: 0xfacc15, alpha: 0.95 });
  for (const c of s.creatures) {
    g.circle(c.x, c.y, c.r).fill({ color: c.alive ? 0xef4444 : 0x94a3b8, alpha: c.alive ? 0.85 : 0.7 });
    g.circle(c.x, c.y, c.r).stroke({ width: 2, color: 0xffffff });
  }
}
