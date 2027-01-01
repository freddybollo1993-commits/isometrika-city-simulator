/**
 * REMATES DE AZOTEAS Y PATIOS
 * Piezas que llenan lo que quedaba liso en los edificios de cubierta plana: casetón de escalera, máquinas de
 * clima, conductos, claraboyas, depósitos, jardineras y antenas arriba; estanterías, bidones, carretilla,
 * contenedores y pérgolas abajo. Posiciones en casillas de la parcela (f hacia la calle, l a lo ancho) y
 * alturas en píxeles, como en lot-kit.js.
 */

import { hex, shade, ramp, hash01 } from './pixel-canvas.js';
import { SNOW, STEEL, WOOD } from './lot-kit.js';

/** @param {{kit:object, body:object, front:string, S:number, seed:number, look:object, night:boolean, lit:boolean}} c */
export function createDressing(c) {
  const { kit, body, front, S, seed, look, night, lit } = c;
  const { box, frontBox, at, snowAt, prop } = kit;
  const fine = S >= 4;
  const hd = kit.near;
  const fOf = (u, v) => (front === 'u' ? u : v);
  const lOf = (u, v) => (front === 'u' ? v : u);
  const frac = (x) => ((x % 1) + 1) % 1;
  const green = () => ramp(look.tint > 0.55 ? '#c08a2e' : '#3f8f4f');
  /** Tapa con canto claro; la nieve cuaja encima. */
  const lid = (f0, f1, l0, l1, rp, inner) => (u, v, z, x, y) => {
    if (snowAt(x, y, 1.1, 7)) return SNOW.light;
    const e = Math.min(fOf(u, v) - f0, f1 - fOf(u, v), lOf(u, v) - l0, l1 - lOf(u, v));
    if (e < 0.02) return shade(rp.light, 1.06);
    return (inner && inner(u, v, x, y)) || rp.light;
  };

  /** Sombra corta de una pieza sobre la azotea, hacia el lado contrario al sol. */
  const shade2 = (f0, f1, l0, l1, z) => {
    if (S !== 2) return; // en Ultra la proyecta el paso de luz (light-kit.js)
    const [u0, v0] = front === 'u' ? [f0, l0] : [l0, f0];
    const [u1, v1] = front === 'u' ? [f1, l1] : [l1, f1];
    body.floor(u0 + 0.02, u1 + 0.07, v0 - 0.07, v1 - 0.02, z, (u, v, zz, x, y) => { const p = body.getPhys(x, y); return p && p[3] ? shade(p, 0.8) : null; });
  };

  const roof = {
    /** Casetón de la escalera, con puerta y luz. */
    hut: (f, l, z, wall = '#d8dce3') => [f + l, () => {
      const w = ramp(wall);
      const [f0, f1, l0, l1] = [f - 0.2, f + 0.2, l - 0.17, l + 0.17];
      shade2(f0, f1, l0, l1, z);
      frontBox(f0, f1, l0, l1, z, z + 7, w, {
        front: (u, v, zz) => {
          const p = lOf(u, v) - l;
          if (Math.abs(p) < 0.085 && zz < z + 5) return Math.abs(p) > 0.065 || zz > z + 4.6 ? STEEL.dark : hex('#7a8698');
          if (Math.abs(p) < 0.03 && zz > z + 5.4 && zz < z + 6.2) return night && lit ? hex('#fde68a') : hex('#f8fafc');
          return front === 'u' ? w.dark : w.mid;
        },
        side: (u, v, zz) => (zz > z + 3.2 && zz < z + 5 && Math.abs(fOf(u, v) - f) < 0.1 ? (Math.floor(zz * 2) % 2 ? STEEL.dark : STEEL.mid) : front === 'u' ? w.mid : w.dark),
        top: null,
      });
      box(f0 - 0.03, f1 + 0.03, l0 - 0.03, l1 + 0.03, z + 7, z + 7.8, STEEL, { top: lid(f0 - 0.03, f1 + 0.03, l0 - 0.03, l1 + 0.03, STEEL) });
    }],
    /** Máquina de clima con uno o dos ventiladores. */
    chiller: (f, l, z, n = 2, alongL = true) => [f + l, () => {
      const g = ramp('#d5d9e0');
      const h = 0.13 * n;
      const [f0, f1, l0, l1] = alongL ? [f - 0.13, f + 0.13, l - h, l + h] : [f - h, f + h, l - 0.13, l + 0.13];
      shade2(f0, f1, l0, l1, z);
      const grille = (dk) => (u, v, zz) => (zz > z + 1.2 && zz < z + 4.2 && Math.floor(zz * 2) % 2 ? shade(dk ? g.dark : g.mid, 0.72) : dk ? g.dark : g.mid);
      box(f0, f1, l0, l1, z + 0.6, z + 4.8, g, {
        left: grille(false),
        right: grille(true),
        top: lid(f0, f1, l0, l1, g, (u, v) => {
          const p = alongL ? lOf(u, v) - l0 : fOf(u, v) - f0;
          const q = alongL ? fOf(u, v) - f : lOf(u, v) - l;
          const a = frac(p / 0.26) - 0.5;
          const b = q / 0.26;
          const d = Math.hypot(a, b) * 2;
          if (d > 0.82) return null;
          if (d > 0.68) return STEEL.dark;
          if (d < 0.18) return STEEL.mid;
          return frac((Math.atan2(b, a) / Math.PI) * 2.5 + d * 0.5 + 5) < 0.42 ? hex('#7c8797') : hex('#262c39');
        }),
      });
    }],
    /** Conducto entre dos puntos alineados con un eje. */
    duct: (fa, la, fb, lb, z, r = 0.06) => [(fa + fb + la + lb) / 2, () => {
      const g = ramp('#b8c0cb');
      const [f0, f1, l0, l1] = [Math.min(fa, fb) - r, Math.max(fa, fb) + r, Math.min(la, lb) - r, Math.max(la, lb) + r];
      shade2(f0, f1, l0, l1, z);
      const seam = (u, v) => frac((fOf(u, v) + lOf(u, v)) * 4) < 0.12;
      box(f0, f1, l0, l1, z + 0.8, z + 2.8, g, {
        left: (u, v) => (seam(u, v) ? g.dark : g.mid),
        right: (u, v) => (seam(u, v) ? shade(g.dark, 0.8) : g.dark),
        top: lid(f0, f1, l0, l1, g, (u, v) => (seam(u, v) ? g.mid : null)),
      });
    }],
    /** Claraboya de cristal a dos aguas; de noche deja salir la luz. */
    skylight: (f, l, z, hf = 0.16, hl = 0.3) => [f + l, () => {
      box(f - hf, f + hf, l - hl, l + hl, z, z + 1.2, STEEL);
      const glass = night ? (lit ? [hex('#fde68a'), hex('#f5b94a')] : [hex('#34456b'), hex('#2a3856')]) : [hex('#d3ecfb'), hex('#8fc1e6')];
      const pane = (k) => (u, v, zz, x, y) => {
        if (snowAt(x, y, 0.7, 7)) return SNOW.light;
        const e = Math.min(lOf(u, v) - l + hl, l + hl - lOf(u, v));
        if (frac((lOf(u, v) - l + hl) / 0.12) < (fine ? 0.14 : 0.24) || e < 0.012) return STEEL.light;
        return !night && fine && frac((lOf(u, v) + fOf(u, v)) * 3) < 0.12 ? hex('#ffffff') : glass[k];
      };
      const s = kit.sv;
      body.surface([s(f - hf, l - hl, z + 1.2), s(f - hf, l + hl, z + 1.2), s(f, l + hl, z + 4), s(f, l - hl, z + 4)], pane(0));
      body.surface([s(f + hf, l - hl, z + 1.2), s(f + hf, l + hl, z + 1.2), s(f, l + hl, z + 4), s(f, l - hl, z + 4)], pane(1));
      body.surface([s(f - hf, l + hl, z + 1.2), s(f + hf, l + hl, z + 1.2), s(f, l + hl, z + 4)], () => STEEL.mid);
    }],
    /** Trampilla de acceso con su asa. */
    hatch: (f, l, z, col = '#9aa5b4') => [f + l, () => {
      const g = ramp(col);
      box(f - 0.08, f + 0.08, l - 0.1, l + 0.1, z, z + 1.1, STEEL);
      box(f - 0.07, f + 0.07, l - 0.09, l + 0.09, z + 1.1, z + 1.5, g, { top: lid(f - 0.07, f + 0.07, l - 0.09, l + 0.09, g, (u, v) => (Math.abs(fOf(u, v) - f - 0.035) < 0.01 && Math.abs(lOf(u, v) - l) < 0.035 ? STEEL.dark : null)) });
    }],
    /** Baliza roja baja. */
    beacon: (f, l, z) => [f + l, () => {
      box(f - 0.02, f + 0.02, l - 0.02, l + 0.02, z, z + 0.7, STEEL);
      const [x, y] = at(f, l, z + 0.7);
      if (hd) hd.blob(body, x, y - 0.5, 0.55, 0.6, night && lit ? '#ff8a80' : '#e5403a', { shine: 0.3 });
    }],
    /** Tubo de ventilación con caperuza. */
    vent: (f, l, z, h = 4) => [f + l, () => {
      if (hd) { hd.vent(f, l, z, h); return; }
      const [x, y] = at(f, l, z);
      body.rect(x - 1, y - h, 2, h, STEEL.mid);
      body.rect(x, y - h, 1, h, STEEL.dark);
      body.rect(x - 2, y - h - 1, 4, 1, look.snow > 0.4 ? SNOW.light : STEEL.light);
    }],
    /** Antena parabólica. */
    dish: (f, l, z, r = 3) => [f + l, () => {
      if (hd) { hd.dish(f, l, z, r); return; }
      const [x, y] = at(f, l, z);
      body.rect(x, y - 4, 1, 4, STEEL.dark);
      body.disk(x, y - 4 - r, r, ramp('#eef2f7'));
      body.line(x, y - 4 - r, x + r, y - 6 - r, STEEL.dark);
      body.set(x + r, y - 6 - r, hex('#d9362c'));
    }],
    /** Jardinera larga con arbustos y flores. */
    planter: (f, l, z, hf, hl) => [f + l, () => {
      box(f - hf, f + hf, l - hl, l + hl, z, z + 2.4, WOOD, { top: () => hex('#5b4325') });
      const rp = green();
      const n = Math.max(2, Math.round((hf + hl) * 11));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const [x, y] = at(f - hf + 2 * hf * (hl > hf ? 0.5 : t), l - hl + 2 * hl * (hl > hf ? t : 0.5), z + 2.4);
        if (hash01(i, Math.round(l * 50), seed + 91) > look.cover + 0.35) continue;
        if (hd) { hd.bush(x, y - 0.6, i % 3 === 1 ? 2.1 : 1.6, rp.mid, i * 7 + Math.round(l * 50), look.cover > 0.5); continue; }
        body.disk(x, y - 1, i % 3 === 1 ? 2 : 1, rp);
        if (look.snow > 0.3) body.set(x, y - 3, SNOW.light);
        else if (look.cover > 0.5) body.set(x + (i % 2), y - 2, hex(['#f472b6', '#facc15', '#ffffff', '#ef4444'][Math.floor(hash01(i, 5, seed + 92) * 4)]));
      }
    }],
    /** Placas solares inclinadas, en filas. */
    panels: (f0, f1, l0, l1, z) => [(f0 + f1 + l0 + l1) / 2, () => {
      const rows = Math.max(1, Math.floor((f1 - f0) / 0.26));
      const s = kit.sv;
      for (let i = 0; i < rows; i++) {
        const f = f0 + (i * (f1 - f0)) / rows;
        const g = f + 0.2;
        body.surface([s(g, l0, z), s(g, l1, z), s(f, l1, z + 3), s(f, l0, z + 3)], (u, v, zz, x, y) => {
          if (snowAt(x, y, 1, 7)) return SNOW.light;
          const a = frac((lOf(u, v) - l0) / 0.14);
          const b = (fOf(u, v) - f) / 0.2;
          if (a < 0.1 || b < 0.09 || b > 0.93) return hex('#c3cddb');
          return fine && Math.abs(b - 0.5) < 0.05 ? hex('#4a6fd0') : a + b < 0.8 ? hex('#3557b8') : hex('#1e3a8a');
        });
        body.surface([s(f, l1, z), s(g, l1, z), s(f, l1, z + 3)], () => STEEL.dark);
      }
    }],
  };
  /** Dibuja piezas de azotea de atrás adelante. */
  const onRoof = (list) => list.filter(Boolean).sort((a, b) => a[0] - b[0]).forEach(([, draw]) => draw());

  const yard = {
    /** Estantería metálica con mercancía de colores. */
    rack: (f, l, hl = 0.42, colors = ['#c8a165', '#5b8fd6', '#ece7da', '#6fae72', '#d8574a']) => prop(f, l, () => {
      const [f0, f1, l0, l1] = [f - 0.11, f + 0.11, l - hl, l + hl];
      kit.fl(f0 - 0.02, f1 + 0.05, l0 - 0.02, l1 + 0.02, (u, v, z, x, y) => { const p = c.ground.getPhys(x, y); return p && p[3] ? shade(p, 0.72) : null; });
      for (const z of [0.8, 5, 9.2]) {
        const n = Math.round(hl * 9);
        for (let i = 0; i < n; i++) {
          if (hash01(i, z * 10, seed + 95) < 0.18) continue;
          const a = l0 + 0.02 + (i * (l1 - l0 - 0.04)) / n;
          const b = a + ((l1 - l0 - 0.04) / n) * 0.86;
          const rp = ramp(colors[Math.floor(hash01(i, z * 7, seed + 96) * colors.length)]);
          box(f0 + 0.02, f1 - 0.02, a, b, z, z + 2.2 + hash01(i, z, seed + 97) * 1.2, rp, z > 9 ? { top: (u, v, zz, x, y) => (snowAt(x, y, 1) ? SNOW.light : rp.light) } : undefined);
        }
        box(f0, f1, l0, l1, z - 0.8, z, ramp('#8b95a5'));
      }
      for (const a of [l0, l, l1]) box(f1 - 0.02, f1 + 0.01, a - 0.012, a + 0.012, 0, 12.4, ramp('#2f5fb0'));
    }),
    /** Grupo de bidones. */
    drums: (f, l, n = 4, color = '#2f6fd0') => prop(f, l, () => {
      for (let i = 0; i < n; i++) {
        const [x, y] = at(f + (Math.floor(i / 2) - 0.5) * 0.13, l + ((i % 2) - 0.5) * 0.13);
        if (hd) { hd.drum(f + (Math.floor(i / 2) - 0.5) * 0.14, l + ((i % 2) - 0.5) * 0.14, i % 3 === 2 ? '#d9762c' : color); continue; }
        const rp = ramp(i % 3 === 2 ? '#d9762c' : color);
        for (let k = 0; k < 5; k++) body.rect(x - 1.5, y - 1 - k, 3, 1, k === 2 ? rp.dark : rp.mid);
        for (let k = 0; k < 5; k++) { body.rect(x - 1.5, y - 1 - k, 0.75, 1, rp.light); body.rect(x + 0.75, y - 1 - k, 0.75, 1, rp.dark); }
        body.rect(x - 1.5, y - 6, 3, 1, look.snow > 0.4 ? SNOW.light : rp.light);
      }
    }),
    /** Carretilla elevadora. */
    forklift: (f, l) => prop(f, l, () => {
      const y = ramp('#f2b705');
      const k = ramp('#2b303c');
      box(f - 0.15, f + 0.13, l - 0.09, l + 0.09, 0, 1.4, k);
      box(f - 0.15, f + 0.1, l - 0.09, l + 0.09, 1.4, 4.2, y, { top: (u, v, z, x, yy) => (snowAt(x, yy, 1) ? SNOW.light : fOf(u, v) > f - 0.05 ? k.mid : y.light) });
      for (const a of [-0.08, 0.08]) { box(f - 0.05, f - 0.03, l + a - 0.01, l + a + 0.01, 4.2, 9, k); box(f + 0.08, f + 0.1, l + a - 0.01, l + a + 0.01, 4.2, 9, k); }
      box(f - 0.07, f + 0.12, l - 0.1, l + 0.1, 9, 9.7, y);
      for (const a of [-0.06, 0.05]) box(f + 0.14, f + 0.16, l + a, l + a + 0.015, 0, 10, k);
      box(f + 0.16, f + 0.32, l - 0.07, l + 0.07, 1.4, 2, WOOD);
      box(f + 0.17, f + 0.31, l - 0.06, l + 0.06, 2, 5, ramp('#c8a165'));
    }),
    /** Contenedor de escombros o de basura. */
    skip: (f, l, color = '#2f855a') => prop(f, l, () => {
      const rp = ramp(color);
      box(f - 0.1, f + 0.1, l - 0.2, l + 0.2, 0.6, 5, rp, {
        left: (u, v, z) => (z > 4.2 ? rp.light : rp.mid),
        right: (u, v, z) => (z > 4.2 ? rp.mid : frac(lOf(u, v) * 8) < 0.15 ? shade(rp.dark, 0.8) : rp.dark),
        top: (u, v, z, x, y) => (snowAt(x, y, 1) ? SNOW.light : Math.abs(lOf(u, v) - l) < 0.015 ? rp.dark : rp.light),
      });
    }),
    /** Carrito de helados o café con su sombrilla. */
    cart: (f, l, color = '#38bdf8') => prop(f, l, () => {
      const rp = ramp(color);
      box(f - 0.09, f + 0.09, l - 0.15, l + 0.15, 1.2, 5, rp, {
        left: (u, v, z) => (z > 4 ? hex('#ffffff') : rp.mid),
        right: (u, v, z) => (z > 4 ? hex('#e2e8f0') : frac(lOf(u, v) * 16) < 0.5 ? rp.dark : hex('#e2e8f0')),
        top: () => hex('#f8fafc'),
      });
      const [x, y] = at(f, l, 5);
      body.rect(x, y - 7, 1, 7, STEEL.dark);
      if (look.snow > 0.4) return;
      const s = kit.sv;
      const apex = s(f, l, 14);
      const h = 0.24;
      const cloth = (k) => (u, v, z, px, py) => (((px + py) >> (fine ? 3 : 1)) % 2 ? rp[k] : hex(k === 'dark' ? '#dfe5ee' : '#ffffff'));
      body.surface([s(f - h, l - h, 11), s(f + h, l - h, 11), apex], cloth('mid'));
      body.surface([s(f - h, l - h, 11), s(f - h, l + h, 11), apex], cloth('mid'));
      body.surface([s(f - h, l + h, 11), s(f + h, l + h, 11), apex], cloth(front === 'u' ? 'light' : 'dark'));
      body.surface([s(f + h, l - h, 11), s(f + h, l + h, 11), apex], cloth(front === 'u' ? 'dark' : 'light'));
    }),
  };
  return { roof, onRoof, yard };
}
