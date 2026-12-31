/**
 * FORMAS DE LAS CRIATURAS: alfas, infectadas, la quimera y los restos.
 *
 * Una alfa es la criatura de siempre con otra piel y volúmenes nuevos que cambian su silueta (cresta, joroba,
 * tentáculos, blindaje); a una infectada le revienta la plaga por un costado y le tiñe medio cuerpo. La quimera
 * y los restos son volúmenes propios.
 * Recibe de creature-model.js las formas y los modelos de partida, y devuelve los modelos nuevos.
 */

import { hex, hash01 } from './pixel-canvas.js';
import { toneRamp } from './hi-bit.js';
import { smooth } from './ground-hd.js';

const ramp5 = (c) => toneRamp(hex(c));

export function creatureForms({ ell, cap, box, blend, union, part, leg, step, wave, models, palettes, shellTop, SHELL }) {
  const { BEAST, BEAR, GOO, BOT, POD, CORAL } = palettes;
  const { seaBeast, bear, mutant, colossus, plague } = models;

  /**
   * Modelo con otra piel. `swap`: pares [color de antes, color nuevo], por identidad (rampas o colores sueltos).
   * `add(rig, pose)`: piezas nuevas · `drop`: piezas que se quitan ·
   * `paint`: { id: (t, a, c, z, n, px, py, base, rig) → color }; en las piezas de antes, `base()` da su color.
   */
  const reskin = (build, { swap = [], add = null, drop = [], paint = {}, top = 0, hot = [] }) => {
    const map = new Map(swap);
    return (pose) => {
      const g = build(pose);
      const t2 = { night: false, tone: null };
      const parts = drop.length ? g.parts.filter((p) => !drop.includes(p.id)) : g.parts;
      return {
        ...g,
        parts: add ? [...parts, ...add(g.rig, pose)] : parts,
        top: g.top + top,
        hot,
        material: (t, id, a, c, z, n, px, py) => {
          t2.night = t.night;
          t2.tone = (tones, gloss, extra) => t.tone(map.get(tones) || tones, gloss, extra);
          const base = () => {
            const col = g.material(t2, id, a, c, z, n, px, py);
            return map.get(col) || col;
          };
          return paint[id] ? paint[id](t2, a, c, z, n, px, py, base, g.rig) : base();
        },
      };
    };
  };
  /** Púa curva: dos tramos que se afinan. */
  const spike = (p, lean, h, r) => {
    const m = [p[0] + lean[0] * 0.4, p[1] + lean[1] * 0.4, p[2] + h * 0.55];
    return [cap(p, m, r, r * 0.62), cap(m, [p[0] + lean[0], p[1] + lean[1], p[2] + h], r * 0.62, 0.2)];
  };
  /** Tubo que pasa por varios puntos [a, c, z, radio]. */
  const tube = (...pts) => pts.slice(1).map((q, i) => cap(pts[i], q, pts[i][3], q[3]));
  const withBall = (f, ball) => { f.ball = ball; return f; };
  /** Placa triangular de canto (en el plano A–Z): `w` medio ancho de la base, `h` alto, `lean` lo que se echa atrás. */
  const blade = (a0, c0, z0, w, h, lean, th) => {
    const [f, b, t] = [[a0 + w, z0], [a0 - w, z0], [a0 - lean, z0 + h]];
    const side = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, p]; };
    const e = [side(b, f), side(f, t), side(t, b)];
    return withBall((a, c, z) => Math.max(Math.abs(c - c0) - th * (1 - Math.max(0, z - z0) / (h * 1.25)), ...e.map(([x, y, p]) => (a - p[0]) * x + (z - p[1]) * y)), [a0 - lean / 2, c0, z0 + h / 2, Math.hypot(w + lean, h / 2) + th]);
  };
  /** Gira una forma alrededor de un punto: `yaw` en planta, `roll` tumbándola hacia C. */
  const turn = (f, o, yaw, roll = 0) => {
    const [cy, sy, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(roll), Math.sin(roll)];
    const b = f.ball;
    return withBall((a, c, z) => {
      const x = a - o[0]; const y = c - o[1]; const w = z - o[2];
      const x1 = x * cy + y * sy; const y1 = -x * sy + y * cy;
      return f(o[0] + x1, o[1] + y1 * cr + w * sr, o[2] - y1 * sr + w * cr);
    }, [o[0], o[1], o[2], b[3] + Math.hypot(b[0] - o[0], b[1] - o[1], b[2] - o[2])]);
  };
  const bone = ramp5('#d9cdb0');
  const boneTone = (t, a, c, z, n, px, py) => t.tone(bone, 0.6, hash01(px >> 1, py >> 1, 7) < 0.1 ? -0.7 : 0);
  const speck = (px, py, k) => hash01(px >> 1, py >> 1, k);

  // --- Alfas ------------------------------------------------------------------
  const LAVA = hex('#ff8a2e');
  const LAVA_MID = hex('#ffb04e');
  const LAVA_HOT = hex('#fff0a6');
  const slate = ramp5('#39405c');
  const char = ramp5('#4a4450');
  // Marina: cresta de placas al rojo por el borde, coraza agrietada con lava y arrecife calcinado
  const seaA = reskin(seaBeast, {
    swap: [[BEAST.skin, ramp5('#4a5480')], [BEAST.belly, ramp5('#a08a92')], [BEAST.rock, ramp5('#4d4754')], [BEAST.rim, ramp5('#6d6470')], [BEAST.moss, ramp5('#5c4049')],
      [BEAST.weed, ramp5('#4f2c44')], [BEAST.red, ramp5('#5d3a3a')], [BEAST.white, ramp5('#6c6468')], ...CORAL.map((r) => [r, char]), [BEAST.glow, LAVA], [BEAST.lit, LAVA_MID], [BEAST.glowHot, LAVA_HOT]],
    hot: [LAVA, LAVA_MID, LAVA_HOT],
    drop: ['frame', 'lamp', 'buoy', 'weed', 'coral2', 'coral4'],
    top: 12,
    add: ({ bob, hz, hc }) => {
      const crest = [[20, 7, 10], [10, 10, 17], [-3, 12, 23], [-17, 10.5, 18], [-28, 7.5, 12]].map(([a, w, h], i) => { // alternas a un lado y a otro, para que también se vean de frente
        const c = (i % 2 ? -1 : 1) * 3.4; const z = (a > 18 || a < -26 ? 20 : shellTop(a, c) - 3) + bob;
        return turn(blade(a, c, z, w, h + 3, w * 0.75, 2.6), [a, c, z], (i % 2 ? 1 : -1) * 0.5, (i % 2 ? 1 : -1) * 0.12);
      });
      for (const s of [-1, 1]) crest.push(...[[3, 6, 11], [-13, 6.4, 12]].map(([a, w, h]) => { const z = shellTop(a, 10) - 3 + bob; return turn(blade(a, s * 10, z, w, h, 4.5, 1.8), [a, s * 10, z], -s * 0.35, -s * 0.35); }));
      const horns = [];
      for (const s of [-1, 1]) horns.push(...tube([27, hc + s * 7, 24 + hz, 3.4], [20, hc + s * 14, 28 + hz, 2.8], [23, hc + s * 19, 38 + hz, 1.5], [30, hc + s * 19, 44 + hz, 0.3]), ...tube([38, hc + s * 6.4, 13.5 + hz, 2.1], [45, hc + s * 8.6, 16 + hz, 1.5], [48, hc + s * 7.6, 22 + hz, 0.3]));
      return [...crest.map((f) => part('crest', f, f.ball)), part('bone', union(horns), [35, hc, 26 + hz, 27])];
    },
    paint: {
      bone: boneTone,
      crest: (t, a, c, z, n, px, py) => { // el filo arde: cuanto más arriba, más
        const v = Math.abs(smooth(a * 0.17 + 20, z * 0.15 + c * 0.1 + 9, 14) - 0.5);
        if (Math.abs(n[1]) < 0.55) return z > 52 ? LAVA_HOT : LAVA;
        return v < 0.03 ? LAVA_HOT : v < 0.06 ? LAVA : t.tone(slate, 0.6, v < 0.085 ? -1 : speck(px, py, 5) < 0.14 ? -0.6 : 0);
      },
      shell: (t, a, c, z, n, px, py, base, { bob }) => {
        if (z - bob < SHELL.z + 3.8) return base();
        const v = Math.abs(smooth(a * 0.12 + 33, c * 0.12 + z * 0.06 + 12, 27) - 0.5);
        if (v < 0.03) return v < 0.012 ? LAVA_HOT : LAVA;
        return t.tone(BEAST.rock, 0.2, v < 0.05 ? -1.2 : speck(px, py, 9) < 0.16 ? -0.6 : 0.2);
      },
      ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`coral${i}`, (t, a, c, z, n, px, py, base, { bob }) => (z - bob > shellTop(a, c) + 6.4 ? LAVA : base())])),
    },
  });

  // Fauna: joroba y melena que doblan el cuello, cuernos cortos echados atrás y zarpazos que brillan
  const RED = hex('#ff4a3a');
  const RED_HOT = hex('#ffd9a8');
  const EMBER_RED = hex('#ff7a3a');
  const mane = ramp5('#c3c6d2');
  const bearA = reskin(bear, {
    swap: [[BEAR.fur, ramp5('#4a5066')], [BEAR.snout, ramp5('#b9b0b4')], [BEAR.eye, RED], [BEAR.day, RED]],
    hot: [RED, EMBER_RED, RED_HOT],
    top: 20,
    add: ({ bob, hz, hc }, { breath = 0 }) => {
      const puff = wave(breath) * 0.4;
      const hump = [ell(4, 0, 26 + bob, 12, 11.8 + puff, 11.5), ell(14, hc * 0.5, 22 + hz * 0.6, 8.5, 10 + puff, 9.4)];
      for (const s of [-1, 1]) hump.push(ell(9, s * 10, 18 + bob, 7.4, 5.6, 8.6));
      const hair = [];
      for (let i = 0; i < 5; i++) for (const s of i === 1 || i === 2 ? [-1, 1] : [0]) { // púas altas sobre la joroba, abiertas en V
        const o = [14 - i * 7, s * 4, [30, 34, 33, 27, 22][i] + bob];
        hair.push(turn(blade(...o, 5.4 - i * 0.4, [9, 16, 15, 11, 8][i], 7, 2.4), o, -s * 0.3, -s * 0.3));
      }
      const horns = [];
      for (const s of [-1, 1]) {
        horns.push(...tube([22, hc + s * 5, 25 + hz, 2.7], [18, hc + s * 10, 28 + hz, 2.1], [12, hc + s * 13, 33 + hz, 0.4]));
        horns.push(cap([31, hc + s * 2.8, 18 + hz], [33.4, hc + s * 3.8, 12.6 + hz], 1.3, 0.3)); // colmillos de sable
      }
      return [part('hump', blend(2.6, hump), [9, 0, 22 + bob, 22]), part('mane', union(hair), [0, 0, 34 + bob, 28]), part('bone', union(horns), [22, hc, 23 + hz, 18])];
    },
    paint: {
      bone: boneTone,
      mane: (t, a, c, z, n, px, py, base, { bob }) => { // la raíz de cada púa está al rojo
        const root = z - bob - (a > 10 ? 31.6 : a > -4 ? 37 : a > -11 ? 28.6 : 23.6);
        return root < 0 ? RED : root < 1.6 ? EMBER_RED : t.tone(mane, 0.4, hash01(px, py >> 1, 5) < 0.25 ? -0.8 : 0);
      },
      hump: (t, a, c, z, n, px, py, base, { bob }) => {
        const y = z - bob; // zarpazos encendidos en el pecho y los hombros
        if (n[0] > -0.2 && Math.abs(c) > 3.5 && y > 11 && y < 27) {
          const k = (Math.abs(c) * 0.8 + y * 0.6 + 20) % 5.8;
          if (k < 1.5) return k > 0.4 && k < 1.1 ? RED_HOT : EMBER_RED;
        } // pelo largo: mechones que caen, más claros por arriba
        const lock = hash01(Math.floor(a * 0.8 + c * 0.5), Math.floor(z * 0.28), 17);
        return t.tone(ramp5Mane, 0, lock < 0.26 ? -0.8 : lock > 0.8 ? 0.7 : 0);
      },
      fur: (t, a, c, z, n, px, py, base, { bob }) => {
        const y = z - bob;
        if (Math.abs(n[1]) > 0.35 && a > -18 && a < -1 && y > 9 && y < 22) {
          const k = ((a + y * 0.55 + 40) % 5.6);
          if (k < 1.7) return k > 0.5 && k < 1.2 ? RED_HOT : EMBER_RED;
        }
        return base();
      },
    },
  });
  const ramp5Mane = ramp5('#6c7492');

  // Mutante: dos brazos enormes que se abren a los lados, grietas anchas y el bidón reventado
  const ACID = hex('#ffb13d');
  const ACID_HOT = hex('#fff2b0');
  const gooA = ramp5('#7b3f9c');
  const mutantA = reskin(mutant, {
    swap: [[GOO.skin, gooA], [GOO.vein, ramp5('#ff9a3d')], [GOO.iris, hex('#2fd0c0')], [GOO.glow, ACID], [GOO.dark, hex('#2a1036')]],
    hot: [ACID, ACID_HOT],
    top: 14,
    add: ({ p, h }) => {
      const arms = [];
      for (const s of [-1, 1]) {
        const w = Math.sin((s * 0.2 + p * 0.25) * Math.PI) * 2;
        arms.push(...tube([-3, s * 8, 14, 6], [-5, s * 19, 20 + h * 0.3, 5], [-3, s * 27, 32 + w + h * 0.6, 4], [4, s * 29, 43 + w + h, 3], [11, s * 25, 47 + w + h, 1.2]));
        arms.push(...tube([-8, s * 7, 10, 4], [-15, s * 15, 14 + w * 0.5, 3], [-17, s * 19, 23 + w * 0.5, 1]));
      }
      arms.push(ell(-3, 0, 14, 15, 13, 11));
      return [part('arm', blend(2.4, arms), [-3, 0, 25 + h * 0.4, 40]), part('core', ell(-10, -4, 23, 6, 6, 5), [-10, -4, 23, 7])];
    },
    paint: {
      core: (t, a, c, z, n) => (n[2] > 0.72 ? ACID_HOT : n[2] > 0.3 ? ACID : t.tone(GOO.drum, 0.8)),
      arm: (t, a, c, z, n, px, py) => {
        const v = Math.abs(smooth(a * 0.16 + 30, z * 0.16 + c * 0.16 + 30, 4) - 0.5);
        if (v < 0.045) return v < 0.02 ? ACID_HOT : ACID;
        if (n[0] > 0.35 && Math.abs(c) > 15 && ((z + Math.abs(c) * 0.4) % 5) < 2.2 && z > 20) return t.tone(ramp5Pad, 0.8); // ventosas
        return t.tone(gooA, 1, speck(px, py, 8) < 0.08 ? 0.4 : 0);
      },
      goo: (t, a, c, z, n, px, py, base) => {
        const v = Math.abs(smooth(a * 0.16 + 30, z * 0.16 + c * 0.16 + 30, 4) - 0.5);
        if (a > 8 && z > 15) return base();
        return v < 0.045 ? (v < 0.02 ? ACID_HOT : ACID) : t.tone(gooA, 1, z < 3 ? -0.5 : 0);
      },
    },
  });
  const ramp5Pad = ramp5('#d98bc4');

  // Coloso: hombreras en cuña, visera, cuchillas de acero y una sola luz (cian)
  const PLASMA = hex('#59e8ff');
  const PLASMA_HOT = hex('#efffff');
  const steel = ramp5('#4c515f');
  const crimson = ramp5('#9c3035');
  const colossusA = reskin(colossus, {
    swap: [[BOT.hull, crimson], [BOT.plate, steel], [BOT.warn, ramp5('#c9ccd4')], [BOT.glow, PLASMA], [BOT.hot, PLASMA_HOT]],
    hot: [PLASMA, PLASMA_HOT],
    top: 12,
    add: ({ bob, roar, slam }) => {
      const armor = [box(-1, 0, 43.5 + bob, 7, 9, 2.4, 1)];
      const dark = [];
      const edge = [blade(0, 0, 48.5 + bob + roar * 2, 6, 9, 7, 1.8)]; // cresta de la cabeza
      armor.push(box(6, 0, 49.6 + bob + roar * 2, 2.6, 5.8, 1.3, 0.5)); // visera
      for (const s of [-1, 1]) {
        armor.push(turn(box(-0.5, s * 18, 46 + bob, 8.4, 7.4, 2.6, 0.9), [-0.5, s * 18, 46 + bob], 0, -s * 0.42), turn(box(-0.5, s * 22, 40 + bob, 7, 2, 5.4, 0.8), [-0.5, s * 22, 40 + bob], 0, -s * 0.2)); // hombreras
        dark.push(cap([-6, s * 11, 47 + bob], [-9, s * 12, 58 + bob], 2.4, 2), box(-10, s * 6, 37 + bob, 3, 4, 8, 1)); // toberas y mochila
        const up = s === 1 ? slam * 22 : roar * 6;
        edge.push(turn(blade(8 + up * 0.2, s * 23.6, 14 + bob + up, 9, 17, 5, 1.3), [8 + up * 0.2, s * 23.6, 21 + bob + up], 0, 0)); // cuchilla del antebrazo
      }
      return [part('armor', union(armor), [0, 0, 45 + bob, 32]), part('dark', union(dark), [-9, 0, 45 + bob, 24]), part('edge', union(edge), [3, 0, 36 + bob, 40])];
    },
    paint: {
      armor: (t, a, c, z, n, px, py, base, { bob }) => {
        if (Math.abs(c) > 23 && z - bob < 37 && z - bob > 35.6) return PLASMA;
        return t.tone(crimson, 0.9, speck(px, py, 12) < 0.05 ? -0.7 : Math.abs(((a + 40) % 7) - 3.5) < 0.35 ? -1 : 0.2);
      },
      dark: (t, a, c, z, n, px, py, base, { bob }) => (z - bob > 57 && n[2] > 0.3 ? PLASMA : t.tone(BOT.joint, 0.9)),
      edge: (t, a, c, z, n) => (Math.abs(n[1]) < 0.6 ? (n[0] > 0.2 ? PLASMA : t.tone(steel, 1, 1)) : t.tone(steel, 1, 0.6)),
    },
  });

  // Plaga: flor carnívora abierta sobre el racimo, con zarcillos torcidos
  const SPORE = hex('#ffe14a');
  const tooth = ramp5('#f1e6c8');
  const throat = ramp5('#5b1230');
  const plagueA = reskin(plague, {
    swap: [[POD.skin, ramp5('#a32c4a')], [POD.spot, ramp5('#ffc53d')], [POD.root, ramp5('#4f3a5e')], [POD.glow, SPORE]],
    hot: [SPORE],
    top: 28,
    add: (_, pose) => {
      const beat = wave(pose.breath || 0);
      const maw = [cap([0, 0, 14], [0, 0, 23], 5.4, 4.4)];
      const fangs = [];
      const stalk = [];
      const bulbs = [];
      for (let i = 0; i < 6; i++) {
        const g = (i / 6) * Math.PI * 2;
        const [x, y] = [Math.cos(g), Math.sin(g)];
        const open = 10 + beat * 0.8;
        maw.push(...tube([x * 3, y * 3, 22, 4], [x * open, y * open, 28, 3], [x * (open + 7), y * (open + 7), 32 + beat, 1.6], [x * (open + 9), y * (open + 9), 29 + beat, 0.4]));
        fangs.push(cap([x * 8, y * 8, 28.5], [x * 5.4, y * 5.4, 35], 1.3, 0.25));
      }
      [[1, 0.6, 21, 3.4], [2.5, 0.8, 30, 2.6], [4.1, 0.9, 25, 3.8], [5.4, 0.6, 15, 2.4]].forEach(([g, k, h, r], i) => { // zarcillos
        const at = (d, turnBy) => [Math.cos(g + turnBy) * d, Math.sin(g + turnBy) * d];
        const [p0, p1, p2, p3] = [at(9, 0), at(18, 0.1 * k), at(20, 0.45 * k), at(15 + i, 0.8 * k)];
        const b = beat * (i % 2 ? 1 : -1);
        stalk.push(...tube([...p0, 4, 2.6], [...p1, h * 0.45, 2.1], [...p2, h * 0.85 + b, 1.5], [...p3, h + 2 + b, 1.1]));
        bulbs.push(ell(p3[0], p3[1], h + 1.4 + b, r, r * 0.8, r * 1.35), ell(p3[0] + 1.6, p3[1] - 1, h - 1.6 + b, r * 0.6, r * 0.6, r * 0.8));
      });
      return [part('petal', blend(1.2, maw), [0, 0, 26, 23]), part('tooth', union(fangs), [0, 0, 32, 11]), part('stalk', union(stalk), [0, 0, 16, 32]), part('bulb', union(bulbs), [0, 0, 20, 30])];
    },
    paint: {
      petal: (t, a, c, z, n) => {
        const d = Math.hypot(a, c);
        if (n[2] > 0.5 && d < 13) return d < 4 ? SPORE : t.tone(throat, 0.4, (Math.atan2(c, a) * 9 + 60) % 2 < 0.5 ? 1 : 0);
        return t.tone(ramp5Petal, 1, (Math.atan2(c, a) * 9 + 60) % 2 < 0.5 ? 0.6 : 0);
      },
      tooth: (t) => t.tone(tooth, 0.5),
      stalk: (t, a, c, z) => t.tone(ramp5Stalk, 0.6, (z * 0.6) % 2 < 0.6 ? -0.5 : 0),
      bulb: (t, a, c, z, n, px, py) => (n[2] > 0.45 || speck(px, py, 4) < 0.2 ? SPORE : t.tone(POD.spot, 1)),
    },
  });
  const ramp5Petal = ramp5('#b8304f');
  const ramp5Stalk = ramp5('#6d3357');

  // --- Infectadas ---------------------------------------------------------------
  // `core`: el gran brote [a, c, z, r] · `more`: vainas menores · `veins`: zarcillos · `reach`: cuánto se extiende la carne morada
  const flesh = ramp5('#7f3f9c');
  const TOXIC = hex('#dcff62');
  const TOXIC_HOT = hex('#f0ff9c');
  const infected = (build, { swap = [], core, more, veins, reach, skins, top = 8, petals = 5, drop = [], extra = null }) => {
    const spread = (t, a, c, z, n, px, py, base, { bob }) => {
      const y = z - bob;
      let d = Math.hypot(a - core[0], (c - core[1]) * 0.9, y - core[2]) - reach;
      for (const [x, w, v, r] of more) d = Math.min(d, Math.hypot(a - x, c - w, y - v) - r * 1.8);
      const lump = smooth(a * 0.22 + 50, (y + c * 0.6) * 0.22 + 50, 19);
      const k = d + (lump - 0.5) * 16;
      if (k > 0) return k < 1.4 ? t.tone(flesh, 0, -1.2) : base();
      if (Math.abs(lump - 0.5) < 0.028) return TOXIC;
      return t.tone(flesh, 0.8, speck(px, py, 8) < 0.12 ? -0.6 : 0);
    };
    return reskin(build, {
      swap, top, drop, hot: [TOXIC, TOXIC_HOT],
      add: ({ bob }, pose) => {
        const beat = 1 + wave(pose.breath || 0) * 0.05;
        const pods = [ell(core[0], core[1], core[2] + bob, core[3] * beat, core[3] * beat, core[3] * 1.1 * beat)];
        more.forEach(([a, c, z, r], i) => { const k = r * (i % 2 ? 2 - beat : beat); pods.push(ell(a, c, z + bob, k, k, k * 1.12)); });
        const arms = veins.flatMap((v) => tube(...v.map(([a, c, z, r]) => [a, c, z + bob, r])));
        // pétalos rotos alrededor de la boca del brote
        for (let i = 0; i < petals; i++) {
          const g = (i / petals) * Math.PI * 2 + 0.4; const [x, y] = [Math.cos(g), Math.sin(g)]; const r = core[3];
          arms.push(...tube([core[0] + x * r * 0.62, core[1] + y * r * 0.62, core[2] + r * 0.72 + bob, r * 0.24], [core[0] + x * r * 1.05, core[1] + y * r * 1.05, core[2] + r * 1.35 + bob, r * 0.07]));
        }
        return [part('xpod', blend(1.5, pods), [core[0], core[1], core[2] + bob, 44]), part('xvein', blend(1, arms), [0, 0, 24 + bob, 52]), ...(extra ? extra(bob) : [])];
      },
      paint: {
        ...Object.fromEntries(skins.map((id) => [id, spread])),
        xplate: (t, a, c, z, n, px, py) => t.tone(ramp5('#a2a794'), 0.8, speck(px, py, 12) < 0.1 ? -0.9 : 0),
        xdrum: (t, a, c, z) => (((z * 0.58 - c * 0.75 - a * 0.33 + 40) % 5) < 1.7 ? GOO.band : t.tone(GOO.drum, 1)),
        xvein: (t, a, c, z) => t.tone(ramp5Vein, 0.8, (z * 0.7 + 30) % 2 < 0.5 ? 0.6 : 0),
        xpod: (t, a, c, z, n, px, py, base, { bob }) => {
          const m = Math.hypot(a - core[0], c - core[1]);
          if (petals && z - bob > core[2] + core[3] * 0.62 && m < core[3] * 0.72) return m < core[3] * 0.3 ? TOXIC_HOT : m < core[3] * 0.58 ? TOXIC : t.tone(POD.spot, 0.4, -0.4);
          const g = Math.floor(a / 4); const h = Math.floor((z + c * 0.4) / 4);
          const d = Math.hypot(a - g * 4 - 2, z + c * 0.4 - h * 4 - 2);
          if (hash01(g, h, 6) < 0.4 && d < 1.6) return d < 1 ? TOXIC : t.tone(POD.spot, 0, -0.5);
          return t.tone(flesh, 1, 0.3);
        },
      },
    });
  };
  const ramp5Vein = ramp5('#5a2470');
  const seaX = infected(seaBeast, {
    swap: [[BEAST.skin, ramp5('#a79fb4')], [BEAST.belly, ramp5('#c9bccb')], [BEAST.moss, ramp5('#7d5a8c')], [BEAST.weed, ramp5('#8a4fa3')], [BEAST.red, ramp5('#7c4a86')], [BEAST.white, ramp5('#a98bb5')],
      ...CORAL.map((r, i) => [r, ramp5(i % 2 ? '#8a4fa3' : '#a765b8')]), [BEAST.glow, TOXIC], [BEAST.lit, hex('#ecff9e')], [BEAST.glowHot, TOXIC_HOT]],
    core: [-11, 2, 39, 12], reach: 22, skins: ['shell', 'skin'], top: 12,
    more: [[5, 12, 34, 7], [-25, 9, 30, 5.4], [3, -10, 35, 8], [28, 7, 27, 3.6], [31, -5, 27, 3], [-37, 2, 11, 4.4], [-22, -8, 33, 4]],
    veins: [[[-4, 9, 38, 3], [4, 15, 33, 2.8], [10, 20, 26, 2.4], [10, 22, 19, 1.9], [4, 19, 13, 1.5], [-4, 16, 11, 0.7]], [[-17, 9, 36, 3], [-24, 15, 29, 2.5], [-27, 18, 21, 2], [-22, 19, 14, 1.6], [-14, 17, 11, 0.7]], [[4, 0, 37, 2.8], [13, 5, 33, 2.4], [20, 8, 27, 2], [24, 9, 21, 1.6], [28, 8, 16, 0.7]], [[4, -9, 34, 2.8], [12, -17, 28, 2.4], [11, -21, 19, 1.8], [4, -18, 12, 0.7]]],
  });
  const bearX = infected(bear, {
    swap: [[BEAR.fur, ramp5('#8f8a7c')], [BEAR.snout, ramp5('#d2c6b4')], [BEAR.eye, TOXIC], [BEAR.day, TOXIC]],
    core: [6, 9, 27, 6.6], reach: 13, skins: ['fur'], top: 12, petals: 3,
    more: [[-2, 8, 24, 5.4], [-5, 3, 31, 4.4], [-13, 5, 24, 3.8], [14, 5, 27, 3], [0, 12, 17, 3]],
    veins: [[[0, 11, 24, 2.2], [6, 13, 14, 1.8], [12, 11, 6, 0.7]], [[-8, 11, 24, 2.2], [-14, 13, 13, 1.7], [-12, 11, 4, 0.7]], [[4, 3, 29, 2], [15, 1, 27, 1.6], [24, 3, 27, 0.6]], [[-6, 0, 28, 2], [-8, -9, 22, 1.6], [-4, -11, 12, 0.6]]],
  });
  const mutantX = infected(mutant, {
    swap: [[GOO.skin, ramp5('#b9c79a')], [GOO.vein, ramp5('#dfe8b8')], [GOO.eye, ramp5('#5b3a70')], [GOO.iris, TOXIC], [GOO.glow, hex('#cfdcae')]], // la baba no brilla: solo el brote y los ojos
    drop: ['drum'],
    extra: (bob) => [part('xdrum', cap([14, -5, 9 + bob * 0.5], [10, -14, 16 + bob * 0.5], 4.8), [12, -9.5, 12.5, 11])], // el bidón, clavado en el pecho
    core: [-4, 11, 21, 8], reach: 9, skins: ['goo'], top: 8, petals: 4,
    more: [[6, 16, 13, 5.4], [-13, 10, 10, 5.4], [4, 9, 27, 3.6], [15, 13, 6, 3.6], [-9, 4, 26, 3.6]],
    veins: [[[-2, 6, 24, 2.4], [6, 2, 21, 2], [11, -4, 17, 1.6], [12, -9, 11, 0.6]], [[-8, 4, 22, 2.4], [-10, -5, 21, 2], [-6, -11, 14, 1.6], [2, -13, 9, 0.6]], [[-2, 17, 22, 2.2], [4, 23, 27, 1.8], [10, 24, 33, 0.6]], [[-12, 14, 14, 2.2], [-19, 18, 19, 1.7], [-24, 18, 27, 0.6]]],
  });
  const colossusX = infected(colossus, {
    swap: [[BOT.hull, ramp5('#7d8478')], [BOT.plate, ramp5('#a2a794')], [BOT.glow, TOXIC], [BOT.hot, TOXIC_HOT], [BOT.warn, ramp5('#8a4fa3')]],
    core: [1, 15, 49, 7.6], reach: 15, skins: ['hull', 'plate', 'head'], top: 14, petals: 4,
    more: [[8, 20, 43, 5.4], [-7, 11, 50, 6], [7, 9, 46, 4.4], [-3, 21, 42, 5], [9, 5, 33, 5], [3, 21, 32, 4.4], [3, 8, 12, 3.6]],
    extra: (bob) => [part('xplate', union([turn(box(-2, 25, 52 + bob, 6, 1.4, 6, 0.6), [-2, 25, 52 + bob], 0.2, -0.5), turn(box(9.5, 13, 54 + bob, 1.2, 4, 4.4, 0.5), [9.5, 13, 54 + bob], 0.3, 0.2)]), [3, 20, 53 + bob, 17])],
    veins: [[[4, 9, 44, 2.8], [10.6, 2, 38, 2.4], [10.6, -8, 32, 2], [6, -13.5, 26, 0.8]], [[4, 18, 38, 2.6], [6, 21, 28, 2.2], [9, 21, 18, 0.8]], [[6, 8, 30, 2.6], [6, 10, 21, 2.2], [5, 10, 8, 0.9]], [[-6, 8, 48, 2.4], [-3, 0, 52, 2], [3, -4, 50, 0.7]]],
  });

  // --- Quimera: fiera por un costado y serpiente marina por el otro ---------------
  const Q = { hide: ramp5('#8d4a38'), scale: ramp5('#2f7a86'), belly: ramp5('#c8b48a'), claw: ramp5('#e9dfc4'), venom: ramp5('#3c8f7a'), dark: hex('#1a1420'), glow: hex('#ffc13d'), hot: hex('#fff3c0'), mouth: hex('#8d2f3f') };
  const chimera = (pose) => {
    const { walk = 0, breath = 0, roar = 0, slam = 0, moving = false } = pose;
    const bob = moving ? Math.abs(wave(walk)) * 1.1 : wave(breath) * 0.6;
    const sway = moving ? wave(walk) : wave(breath) * 0.5;
    const body = [];
    const claws = [];
    const bones = [];
    const fins = [];
    [[14, 12, 0], [14, -12, 0.5], [-15, 11, 0.5], [-15, -11, 0]].forEach(([a, c, off], i) => {
      const [da, dz] = moving ? step(walk + off, 13, 5) : [i < 2 ? 1 : -1, 0];
      const up = i === 0 ? slam : 0;
      leg([a * 0.85, c * 0.75, 17 + bob], [a + da + up * 5, c, dz + up * 13], i < 2 ? 5.8 : 5.2, i < 2 ? 1.4 : -1.6, claws, body, i < 2);
    });
    body.push(ell(-7, 0, 19 + bob, 17, 12.5, 11), ell(8, 0, 21.5 + bob, 13.5, 14, 12.5), ell(3, 0, 28 + bob, 10, 9, 8));
    // cabeza de fiera, baja y adelantada
    const hz = bob + roar * 4 + slam * 2;
    const h1 = [25, 7 + sway * 0.6, 21 + hz];
    body.push(cap([13, 5, 23 + bob], h1, 9, 7), ell(h1[0] + 3, h1[1], h1[2] + 1, 7.4, 7, 6.4));
    const open = 1.4 + roar * 3;
    const muzzle = blend(1.2, [ell(h1[0] + 9.8, h1[1], h1[2], 5.4, 4.2, 3), cap([h1[0] + 5, h1[1], h1[2] - 2.6], [h1[0] + 10.6, h1[1], h1[2] - 3.4 - open], 3, 2.2)]);
    for (const s of [-1, 1]) bones.push(...tube([h1[0] + 1, h1[1] + s * 5, h1[2] + 5, 2.4], [h1[0] - 3, h1[1] + s * 10, h1[2] + 8, 1.8], [h1[0] + 2, h1[1] + s * 12, h1[2] + 14, 0.3]), cap([h1[0] + 12, h1[1] + s * 2.4, h1[2] - 1.4], [h1[0] + 12.6, h1[1] + s * 2.6, h1[2] - 5.4], 0.9, 0.2));
    // cuello de serpiente que sube desde el lomo: su cabeza queda muy por encima
    const n1 = [-3, -8, 41 + bob]; const n2 = [3, -11 - sway, 52 + bob + roar * 2];
    const h2 = [12, -11 - sway * 1.6, 57 + bob + roar * 3];
    body.push(...tube([2, -4, 27 + bob, 9], [...n1, 6.4], [...n2, 5], [...h2, 4.6]), ell(h2[0] + 5, h2[1], h2[2], 8.4, 5.4, 4.2));
    const jaw = cap([h2[0] + 3, h2[1], h2[2] - 3], [h2[0] + 11.5, h2[1], h2[2] - 4 - open], 3, 1.8);
    for (const s of [-1, 1]) bones.push(cap([h2[0] + 10.6, h2[1] + s * 2.4, h2[2] - 2], [h2[0] + 11.2, h2[1] + s * 2.4, h2[2] - 6.6], 0.9, 0.2), ...tube([h2[0], h2[1] + s * 3.6, h2[2] + 3, 1.7], [h2[0] - 8, h2[1] + s * 6, h2[2] + 7, 0.3]));
    // aletas del cuello y del lomo
    fins.push(blade(-9, -8, 37 + bob, 5, 11, 6, 1.3), blade(-6, -10, 48 + bob, 4.6, 10, 6, 1.2), blade(-10, 0, 28 + bob, 7, 10, 7, 1.5), blade(-21, 0, 24 + bob, 5.4, 8, 6, 1.3));
    // cola con aguijón
    const t1 = [-27, 6 + sway * 2, 21 + bob]; const t2 = [-33, 17 + sway * 4, 30 + bob]; const t3 = [-28 + slam * 8, 22 + sway * 5, 43 + bob - slam * 4]; // en S hacia el costado
    body.push(...tube([-20, 0, 20 + bob, 6.6], [...t1, 4.8], [...t2, 3.6], [...t3, 3]));
    bones.push(...tube([t3[0], t3[1], t3[2] + 1, 3.2], [t3[0] + 6, t3[1], t3[2] + 6, 2.2], [t3[0] + 14, t3[1], t3[2] + 2, 0.3]));
    const eyes = [[h1[0] + 8, h1[1], h1[2] + 3.2, 4.4], [h2[0] + 9, h2[1], h2[2] + 1.6, 4.2]];
    return {
      rig: { bob },
      parts: [part('body', blend(2.4, body), [-2, 0, 30 + bob, 52]), part('muzzle', muzzle, [h1[0] + 8, h1[1], h1[2] - 2, 11]), part('jaw', jaw, [h2[0] + 7, h2[1], h2[2] - 4, 9]),
        part('fin', union(fins), [-12, -4, 40 + bob, 28]), part('claw', union(claws), [0, 0, 6, 36]), part('bone', union(bones), [0, 0, 36 + bob, 58])],
      material: (t, id, a, c, z, n, px, py) => {
        if (id === 'claw' || id === 'bone') return id === 'bone' && a < -20 && z > t3[2] + 3 ? (n[2] > 0 ? Q.glow : t.tone(Q.claw)) : t.tone(Q.claw, 0.5);
        if (id === 'fin') return Math.abs(n[1]) < 0.6 ? Q.glow : t.tone(Q.venom, 0.6, (a * 0.7 + z * 0.5 + 60) % 3 < 0.7 ? -0.9 : 0.4);
        if (id === 'muzzle') {
          if (a > h1[0] + 13 && z > h1[2]) return Q.dark;
          return z < h1[2] - 1.6 && n[2] > 0.3 ? Q.mouth : t.tone(Q.belly);
        }
        if (id === 'jaw') return n[2] > 0.4 ? Q.mouth : t.tone(Q.belly);
        for (const e of eyes) { // ojo rasgado bajo la ceja
          for (const s of [-1, 1]) {
            const [x, y, w] = [a - e[0], c - e[1] - s * e[3], z - e[2]];
            const d = Math.hypot(x, y, w);
            if (d > 2.8) continue;
            const lid = w + x * 0.4;
            if (lid < 0.8 && lid > -1.1) return d < 0.9 ? Q.hot : Q.glow;
            if (lid < 1.8 && d < 2.6) return Q.dark;
          }
        }
        // el pelo se deshace en escamas de un costado al otro
        const edge = c + (smooth(a * 0.16 + 70, z * 0.16 + 70, 23) - 0.5) * 24 + (smooth(a * 0.5 + 30, z * 0.5 + 10, 29) - 0.5) * 11 + (z > 36 + bob ? -16 : a < -23 ? -34 : a > 18 ? 9 : 0) - Math.max(0, z - 29 - bob) * 1.2;
        if (edge > 0) {
          const tuft = hash01(Math.floor(a * 0.9 + z * 0.25), Math.floor(z * 0.45 + c * 0.2), 17);
          return t.tone(Q.hide, 0, (tuft < 0.22 ? -0.6 : tuft > 0.84 ? 0.55 : 0) - (edge < 1.6 ? 0.9 : 0));
        }
        if (n[2] < -0.3 || (z > 36 + bob && n[0] > 0.55 && a < h2[0] + 2)) return t.tone(Q.belly, 0, Math.floor(z * 0.5) % 2 ? 0 : -0.5); // vientre a bandas
        if (Math.abs(n[1]) > 0.5 && ((z * 0.5 + 40) % 4.4) < 0.7) return Q.glow;
        const q = z / 2.3; const row = Math.floor(q);
        const across = (a * 0.8 + c * 0.6) / 2.8 + (row & 1) * 0.5;
        const fx = across - Math.floor(across) - 0.5;
        return t.tone(Q.scale, 0.9, q - row < 0.2 + fx * fx * 1.6 ? -0.7 : hash01(Math.floor(across), row, 31) < 0.16 ? 0.5 : 0);
      },
      top: 76, hot: [Q.glow, Q.hot],
    };
  };

  // --- Restos -------------------------------------------------------------------
  // Cada uno con su suelo: arena mojada, tierra arañada, charco, cráter de hollín, raíces o tierra agrietada
  const R = { sand: ramp5('#b89f6c'), wet: ramp5('#7f8f86'), earth: ramp5('#7a5f44'), soot: ramp5('#4a4644'), rust: ramp5('#8a5a3c'), ooze: ramp5('#86c02f'), husk: ramp5('#8a7393'), shell: ramp5('#7d6c58'), rim: ramp5('#a58d6b'), flesh: ramp5('#5d3a48'), purple: ramp5('#4f3a5e') };
  const CYAN = hex('#59e8ff');
  const CYAN_HOT = hex('#efffff');
  const still = (parts, paint, top, hot = []) => () => ({ rig: { bob: 0 }, parts, top, hot, material: (t, id, a, c, z, n, px, py) => paint[id](t, a, c, z, n, px, py) });
  /** Mancha de suelo de borde irregular; `k` cambia la forma. */
  const patch = (rx, ry, k, ragged = 0.3, hz = 1.3) => {
    const f = (a, c, z) => {
      const g = Math.atan2(c / ry, a / rx);
      const r = 1 - ragged * (0.4 + 0.45 * Math.sin(g * 2 + k) + 0.22 * Math.sin(g * 5 + k * 2) + 0.12 * Math.sin(g * 13 + k * 3));
      return Math.max((Math.hypot(a / rx, c / ry) - r) * Math.min(rx, ry) * 0.7, z - hz, -z - 2);
    };
    return part('floor', f, [0, 0, 0, Math.max(rx, ry) + 1]);
  };
  /** Costillar a lo largo de A. */
  const ribs = (a0, n, gap, w, h) => {
    const list = tube([a0 + 6, 0, h * 0.86, 1.9], [a0 - n * gap * 0.5, 0, h, 1.8], [a0 - n * gap - 4, 0, h * 0.6, 1.1]);
    for (let i = 0; i < n; i++) {
      const a = a0 - i * gap; const k = 1 - Math.abs(i - n * 0.35) * 0.1;
      for (const s of [-1, 1]) list.push(...tube([a, 0, h * 0.94 * k, 1.2], [a - 1, s * w * k, h * 0.66 * k, 1.1], [a + 1, s * w * 0.8 * k, 0.6, 0.5]));
    }
    return list;
  };
  /** Cráneo de fiera: alargado, con pómulos, boca entreabierta y colmillos. `yaw`: hacia dónde mira. */
  const skull = (a, c, z, k, yaw, jawOpen = 3) => {
    const o = [a, c, z];
    const L = (x, y, w) => [a + x * k, c + y * k, z + w * k];
    const E = (x, y, w, r1, r2, r3) => ell(...L(x, y, w), r1 * k, r2 * k, r3 * k);
    const list = [E(-2, 0, 1, 6, 5, 4.6), E(6, 0, -0.6, 7, 3.2, 2.8), E(0, 0, 4, 5, 1.2, 1.6)];
    for (const s of [-1, 1]) list.push(cap(L(-3, s * 4.6, -0.6), L(4, s * 4, -1), 1.3 * k, 1 * k), cap(L(10.6, s * 2, -2), L(11, s * 2.2, -7), 1.1 * k, 0.25), cap(L(7, s * 2.4, -2), L(7.2, s * 2.5, -4.6), 0.8 * k, 0.2), cap(L(-4, s * 3.6, -3), L(9, s * 2, -3.4 - jawOpen), 1.4 * k, 1 * k), cap(L(9, s * 2, -3.4 - jawOpen), L(9.6, s * 2.1, -0.6 - jawOpen), 0.8 * k, 0.2));
    list.push(cap(L(9, -2, -3.4 - jawOpen), L(9, 2, -3.4 - jawOpen), k));
    const ball = [a + 3 * k, c, z, 15 * k];
    const f = union(list);
    f.ball = ball;
    const turned = turn(f, o, yaw);
    const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
    /** ¿Es una cuenca o la nariz? */
    const hole = (x, y, w) => {
      const u = ((x - a) * cy + (y - c) * sy) / k; const v = (-(x - a) * sy + (y - c) * cy) / k; const q = (w - z) / k;
      return Math.hypot(u - 2.4, (Math.abs(v) - 3.4) * 1.1, q - 2) < 2 || Math.hypot(u - 12.4, v, q - 0.8) < 1.5;
    };
    return { f: turned, hole };
  };
  const boned = (skulls, dark = BEAR.dark) => (t, a, c, z, n, px, py) => (skulls.some((s) => s.hole(a, c, z)) ? dark : boneTone(t, a, c, z, n, px, py));

  // Marina: el caparazón volcado de lado, partido, con la boya rota y un resto de luz en la grieta
  const seaR = (() => {
    const wet = ramp5('#5f6f6c'); const damp = ramp5('#8f7a50'); const shellTone = ramp5('#665648');
    const o = [-4, 0, 6];
    const inner = ell(-4, 0, 6, 17, 13.6, 9.4);
    const outer = ell(-4, 0, 6, 21, 17, 12.5);
    const crack = (a, c) => Math.abs(a + 2 + Math.sin(c * 0.55) * 2.4 + c * 0.22) - 1.7;
    const bowl = withBall((a, c, z) => Math.max(outer(a, c, z) - (smooth(a * 0.3 + 9, c * 0.3 + 9, 3) - 0.5) * 1.6, -inner(a, c, z), 4 - z, z > 7 ? -crack(a, c) : -9), [-4, 0, 6, 23]);
    const shell = turn(bowl, o, 0.25, -0.82);
    const buoy = [...tube([15, 14, 3, 0.7], [25, 6, 4, 0.7]), ...tube([15, 9, 4, 0.7], [25, 3, 7, 0.7]), ...tube([15, 14, 3, 0.6], [20, 6, 5.6, 0.6], [25, 6, 4, 0.6]), cap([12, 13, 3.4], [15.4, 11.4, 3.6], 4.6, 4.2)];
    const reef = [];
    for (const [a, c, h, z] of [[-15, 9, 8, 6], [14, -12, 7, 0], [-20, -10, 6, 0]]) for (let i = 0; i < 4; i++) { const g = i * 1.6 + a; reef.push(...tube([a, c, z, 1.3], [a + Math.cos(g) * 2.4, c + Math.sin(g) * 2.4, z + h * 0.6, 1.1], [a + Math.cos(g) * 4, c + Math.sin(g) * 3, z + h, 0.8])); }
    return still([patch(29, 23, 1), part('shell', shell, [-4, 0, 6, 23]), part('ember', ell(-3, 2, 5, 14, 12, 7), [-3, 2, 5, 15]), part('buoy', union(buoy), [18, 9, 4, 13]), part('reef', union(reef), [-6, -2, 5, 30])], {
      floor: (t, a, c, z, n, px, py) => t.tone(Math.hypot(a / 27, c / 21) < 0.74 ? wet : damp, 0.2, speck(px, py, 2) < 0.16 ? -0.6 : 0),
      ember: (t, a, c, z, n, px, py) => (speck(px, py, 3) < 0.3 ? CYAN_HOT : CYAN),
      reef: (t, a, c, z, n, px, py) => t.tone(a < -17 ? CORAL[1] : a < 0 ? CORAL[2] : CORAL[0], 0, speck(px, py, 6) < 0.15 ? 0.6 : 0),
      buoy: (t, a) => (a < 16 && a > 13.4 ? t.tone(BEAST.white) : t.tone(BEAST.red)),
      shell: (t, a, c, z, n, px, py) => {
        if (inner(a, c, z) < 1.2) return t.tone(R.flesh, 0);
        const seam = Math.abs(((Math.atan2(c, a + 4) + 4) * 2.2) % 1 - 0.5) > 0.44 || Math.abs(((Math.hypot(a + 4, c) + 40) % 7) - 3.5) < 0.4;
        return t.tone(z < 5 ? R.shell : shellTone, 0.2, seam ? -1.2 : speck(px, py, 9) < 0.14 ? -0.6 : 0.3);
      },
    }, 26, [CYAN, CYAN_HOT]);
  })();
  const bearSkull = skull(17, 8, 9, 1.05, 0.35);
  const bearR = still([patch(27, 21, 2.4, 0.4), part('bone', union(ribs(3, 6, 4.6, 10, 16)), [-10, 0, 8, 27]), part('skull', bearSkull.f, [19, 9, 8, 17]),
    part('paw', union([-1, 0, 1].flatMap((i) => tube([-2 + i * 1.4, 15 + i, 1.4, 1.5], [4, 17 + i * 3, 3, 1.2], [9, 18 + i * 4, 0.8, 0.3]))), [3, 17, 2, 11]), part('pelt', blend(1.2, [ell(-16, -9, 1, 10, 7, 2.6), ell(-6, -13, 1, 8, 5, 2), ...tube([-18, -12, 1.4, 2.4], [-26, -15, 1, 1])]), [-13, -11, 1, 17])], {
    floor: (t, a, c, z, n, px, py) => t.tone(R.earth, 0, a > 2 && c < -4 && ((a * 0.5 + c + 60) % 4) < 1.2 ? -1.4 : speck(px, py, 2) < 0.2 ? -0.6 : 0.2), // zarpazos en la tierra
    bone: boneTone, skull: boned([bearSkull]), paw: (t) => t.tone(BEAR.claw, 0.6),
    pelt: (t, a, c, z, n, px, py) => t.tone(BEAR.fur, 0, hash01(px, py >> 1, 5) < 0.35 ? -1 : 0),
  }, 22);
  // Mutante: charco vivo con un bidón abollado que se hunde y los ojos a medio disolver
  const GREEN = hex('#e6ff6a');
  const scorch = ramp5('#3f4a24');
  const bubbles = [[14, 6, 3.4], [-12, 10, 2.8], [6, -12, 2.6], [-17, -4, 3], [18, -5, 2]];
  const mutantR = still([part('floor', patch(28, 22, 4, 0.42, 1.6).f, [0, 0, 0, 29]), part('goo', blend(2.4, [ell(-3, 0, 1, 15, 12, 3), ell(6, 5, 1, 10, 8, 2.4), ...tube([-12, -6, 1.5, 2.6], [-19, -9, 2, 1.8], [-24, -7, 1, 0.8])]), [-4, -1, 2, 23]),
    part('bubble', union(bubbles.map(([a, c, r]) => ell(a, c, 1.4, r, r, r))), [0, 0, 2, 22]), part('drum', turn(cap([-5, 3, 8], [6, 3, 8], 5.4), [0, 3, 8], 0.5, 0.35), [0, 3, 9, 14]), part('eye', union([ell(12, 9, 2.6, 2.8, 2.8, 2.6), ell(-5, 12, 2.6, 2.5, 2.5, 2.4), ell(3, 14, 1.8, 1.9, 1.9, 1.8)]), [3, 11, 2, 13])], {
    floor: (t, a, c, z, n, px, py) => { const v = smooth(a * 0.24 + 20, c * 0.24 + 20, 6); if (n[2] < 0.8 || Math.hypot(a / 28, c / 22) > 0.8) return t.tone(scorch, 0.2, speck(px, py, 2) < 0.2 ? -0.7 : 0); return v > 0.68 ? GREEN : t.tone(R.ooze, 1, v < 0.35 ? -0.8 : 0.2); },
    goo: (t, a, c, z, n, px, py) => t.tone(GOO.skin, 1, speck(px, py, 8) < 0.1 ? 0.6 : 0),
    bubble: (t, a, c, z, n) => (n[2] > 0.75 ? GREEN : t.tone(R.ooze, 1, 0.8)),
    drum: (t, a, c, z, n, px, py) => { const v = a * 0.88 + (c - 3) * 0.48; if (smooth(a * 0.4 + 5, z * 0.4 + c * 0.2, 8) > 0.6) return t.tone(R.rust); return Math.abs(((v + 41) % 5.4) - 2) < 0.8 ? GOO.band : t.tone(GOO.drum, 0.6, -0.4); },
    eye: (t, a, c, z) => ([[13.9, 10.6, 4.1, 1.7], [-3.2, 13.5, 4, 1.5], [4.3, 15.1, 2.8, 1.1]].some(([x, y, w, r]) => Math.hypot(a - x, c - y, z - w) < r) ? GOO.iris : t.tone(GOO.eye, 1, z < 3 ? -1 : 0)),
  }, 24, [GREEN]);
  // Coloso: el torso clavado de costado en su cráter, con un brazo al cielo y el reactor aún encendido
  const EMBER = hex('#ff9a3d');
  const EMBER_HOT = hex('#fff0c0');
  const colossusR = (() => {
    const o = [-4, 0, 8];
    const roll = 0.55; const yaw = 0.45;
    const T = (f) => turn(f, o, yaw, roll);
    const local = (a, c, z) => { // vuelve al sitio del torso sin tumbar
      const x = a - o[0]; const y = c - o[1]; const w = z - o[2];
      const y1 = -x * Math.sin(yaw) + y * Math.cos(yaw);
      return [x * Math.cos(yaw) + y * Math.sin(yaw), y1 * Math.cos(roll) + w * Math.sin(roll), -y1 * Math.sin(roll) + w * Math.cos(roll)];
    };
    const crater = part('floor', union([patch(28, 23, 5.2, 0.34).f, ...[0.3, 1.3, 2.6, 3.9, 5.2].map((g) => ell(Math.cos(g) * 22, Math.sin(g) * 17, 0.6, 5, 4, 2.6))].map((f) => { f.ball = f.ball || [0, 0, 0, 30]; return f; })), [0, 0, 0, 31]);
    return still([crater, part('hull', union([T(box(-4, 0, 10, 8, 12, 9, 2)), T(box(-13, 0, 11, 3, 7.4, 6, 1))]), [-6, 0, 10, 24]), part('plate', union([T(box(4.6, 0, 13, 2.6, 9, 5, 1)), turn(box(17, 13, 4, 5.4, 4.6, 4, 1.2), [17, 13, 4], 0.9, 0.3), box(-11, -17, 17, 4, 3.6, 7, 1.2), turn(box(14, -12, 3, 4.6, 4.6, 3.4, 1), [14, -12, 3], 0.4, 0.2)]), [0, 0, 10, 28]),
      part('joint', union([...tube([-8, -11, 12, 2.8], [-11, -17, 24, 2.6], [-8, -18, 31, 2.4]), ...tube([-8, -18, 31, 1.5], [-3, -17, 34, 1.2]), ...tube([-9, -20, 31, 1.5], [-6, -22, 35, 1.2]), ...tube([3, 10, 9, 0.7], [9, 14, 11, 0.6], [12, 15, 6, 0.5]), ...tube([2, -4, 19, 0.6], [7, -6, 23, 0.4])]), [-2, -4, 18, 27])], {
      floor: (t, a, c, z, n, px, py) => t.tone(Math.hypot(a / 27, c / 22) < 0.7 ? R.soot : R.earth, 0, speck(px, py, 2) < 0.2 ? -0.7 : 0.3),
      hull: (t, a, c, z, n, px, py) => {
        const [x, y, w] = local(a, c, z);
        const d = Math.hypot(y, w + 2);
        if (x > 2 && d < 4.2) return d < 2 ? EMBER_HOT : d < 3.2 ? EMBER : BOT.dark;
        return t.tone(d < 11 && smooth(y * 0.3 + 9, w * 0.3 + 9, 3) > 0.42 ? R.soot : BOT.hull, 0.6, speck(px, py, 12) < 0.08 ? -0.8 : 0);
      },
      plate: (t, a, c, z, n, px, py) => t.tone(smooth(a * 0.3 + 9, z * 0.3 + c * 0.2, 5) > 0.62 ? R.soot : BOT.plate, 0.8, speck(px, py, 12) < 0.08 ? -0.8 : 0),
      joint: (t, a, c, z) => (a > 5 && z > 21 ? EMBER : t.tone(BOT.joint, 0.8)),
    }, 38, [EMBER, EMBER_HOT]);
  })();
  // Plaga: una vaina alta, abierta y cristalizada, con las esporas brillando dentro
  const SPENT = ramp5('#a9b04a');
  const SPENT_HOT = hex('#e2f07a');
  const plagueR = (() => {
    const g0 = [0, 1, 2, 3, 4, 5].map((i) => (i / 6) * Math.PI * 2 + 0.25);
    const petals = g0.flatMap((g, i) => { const [x, y] = [Math.cos(g), Math.sin(g)]; return i === 4 ? tube([x * 5, y * 5, 1, 4.2], [x * 9, y * 9, 10, 3.2], [x * 9, y * 9, 17, 2], [x * 5, y * 5, 20, 0.4]) // solo uno sigue en pie; los demás se han vencido
        : tube([x * 5, y * 5, 2, 4.2], [x * 11, y * 11, [8, 6, 7, 6, 0, 8][i], 3.4], [x * 17, y * 17, [6, 3, 5, 3, 0, 5][i], 2.4], [x * 22, y * 22, 0.8, 0.5]); });
    const roots = [[24, 8], [-23, 12], [10, -20], [-20, -14], [2, 21], [23, -9]].flatMap(([a, c]) => tube([a * 0.3, c * 0.3, 2, 3], [a * 0.65 + 2, c * 0.65 - 2, 1.6, 2], [a, c, 0.6, 0.7]));
    return still([patch(25, 20, 3.3, 0.45), part('root', union(roots), [0, 0, 1, 28]), part('husk', blend(1.4, petals), [0, 0, 11, 19]), part('spore', union([ell(0, 0, 4, 7, 7, 6), ell(4, 4, 8, 2.4, 2.4, 2.2), ell(-3, 3, 9, 2, 2, 2)]), [0, 0, 5, 11]), part('pod', union([ell(15, 9, 2, 4.4, 4.4, 3.6), ell(-15, -3, 2, 5, 5, 4)]), [0, 3, 2, 21])], {
      floor: (t, a, c, z, n, px, py) => t.tone(R.purple, 0, speck(px, py, 2) < 0.24 ? -0.7 : 0.3),
      root: (t) => t.tone(POD.root, 0, -0.2),
      spore: (t, a, c, z, n, px, py) => (speck(px, py, 6) < 0.16 ? SPENT_HOT : t.tone(SPENT, 0.8)),
      husk: (t, a, c, z, n) => { const inside = n[0] * a + n[1] * c < 0; return inside ? t.tone(POD.spot, 0.6, -0.3) : t.tone(R.husk, 1, (Math.atan2(c, a) * 9 + 60) % 2 < 0.6 ? -0.8 : 0.2); },
      pod: (t, a, c, z, n) => (n[2] > 0.8 ? t.tone(SPENT) : t.tone(R.husk, 0.8, -0.4)),
    }, 24, [SPENT_HOT]);
  })();
  // Quimera: el cráneo de fiera, el de serpiente en lo alto del cuello y la cola en arco con el aguijón encendido
  const beastSkull = skull(17, 10, 8, 1, 0.5);
  const snake = skull(8, -13, 21, 0.95, -0.25, 2);
  const chimeraR = still([patch(29, 22, 6.1, 0.42), part('bone', union([...ribs(1, 5, 4.8, 10, 14), ...tube([-2, -5, 12, 2.2], [-6, -11, 17, 2], [-1, -13, 22, 1.8], [7, -13, 21, 1.6]), ...tube([-20, 2, 6, 2], [-22, 10, 14, 2], [-20, 14, 24, 1.8], [-16, 10, 32, 1.7]), ...[[-21, 6, 10], [-21.6, 11.4, 17], [-20.4, 13.6, 22], [-18, 12, 28.4]].map(([a, c, z]) => ell(a, c, z, 3, 3, 1.7))]), [-10, -2, 14, 36]),
    part('skull', beastSkull.f, [18, 11, 7, 17]), part('snake', snake.f, [12, -9, 26, 15]), part('sting', union(tube([-16, 10, 32, 3.6], [-12, 3, 34, 2.8], [-7, -3, 27, 0.3])), [-12, 3, 31, 12]), part('scale', union([[-15, -14, 5, 4], [-7, -18, 4, 3.4], [20, -3, 4, 3], [4, 18, 4.4, 3.6]].map(([a, c, r, q]) => ell(a, c, 0.6, r, q, 2.4))), [2, -1, 1, 26])], {
    floor: (t, a, c, z, n, px, py) => t.tone(R.earth, 0, Math.abs(smooth(a * 0.2 + 40, c * 0.2 + 40, 15) - 0.5) < 0.05 ? -1.8 : speck(px, py, 2) < 0.18 ? -0.5 : 0.1),
    bone: boneTone, skull: boned([beastSkull]), snake: boned([snake]),
    sting: (t, a, c, z, n) => (c > 6 ? t.tone(Q.claw) : n[2] > 0.55 ? Q.hot : Q.glow),
    scale: (t, a) => t.tone(Q.scale, 1, (a * 0.8 + 60) % 2 < 0.5 ? -0.9 : 0.4),
  }, 42, [Q.glow, Q.hot]);

  const rest = (build, H = 62, OY = 40, W = 96) => ({ build, stride: 20, W, H, OY, size: [0, 0.6, 0.8, 1.05], still: true });
  return {
    seaA: { build: seaA, stride: 28, W: 150, H: 130, OY: 80, size: [0, 0.95, 1.2, 1.55] },
    bearA: { build: bearA, stride: 24, W: 114, H: 92, OY: 65, size: [0, 0.85, 1.12, 1.45] },
    mutantA: { build: mutantA, stride: 20, W: 130, H: 92, OY: 62, size: [0, 0.7, 0.95, 1.25] },
    colossusA: { build: colossusA, stride: 26, W: 132, H: 110, OY: 74, size: [0, 0.75, 1, 1.3] },
    plagueA: { build: plagueA, stride: 20, W: 96, H: 80, OY: 50, size: [0, 0.75, 1.05, 1.35], still: true },
    seaX: { build: seaX, stride: 28, W: 142, H: 126, OY: 78, size: [0, 0.85, 1.1, 1.45] },
    bearX: { build: bearX, stride: 24, W: 112, H: 80, OY: 54, size: [0, 0.65, 0.95, 1.25] },
    mutantX: { build: mutantX, stride: 20, W: 110, H: 80, OY: 54, size: [0, 0.65, 0.95, 1.25] },
    colossusX: { build: colossusX, stride: 26, W: 152, H: 106, OY: 72, size: [0, 0.65, 0.95, 1.25] },
    chimera: { build: chimera, stride: 26, W: 154, H: 122, OY: 82, size: [0, 0.65, 0.95, 1.25] },
    seaR: rest(seaR), bearR: rest(bearR), mutantR: rest(mutantR), colossusR: rest(colossusR, 70, 48, 116), plagueR: rest(plagueR), chimeraR: rest(chimeraR, 74, 52, 106),
  };
}
