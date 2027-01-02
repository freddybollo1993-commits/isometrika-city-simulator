/**
 * EDIFICIOS EN PIXEL ART: lo común a los dos motores (GPU y Canvas compatible)
 * Qué edificios tienen arte en pixel art, el aspecto de la estación cuantizado, el lote de cada
 * ejemplar, la densidad de detalle según el zoom y los parámetros de dibujo de cada edificio.
 */

import { variantAt, designOf } from '../../game/config.js';
import { hasPlan, openDrive, parkingPlan } from './parking-plan.js';
import { sun, isDark, darkness, isShut, closing } from '../../game/hours.js';
import { seasonLook, lookPhase } from '../../game/calendar.js';
import { hash01 } from './pixel-canvas.js';
import { stage, openStage, collectLife } from './life-kit.js';
import { renderHouse } from './house-mesh.js';
import { renderShop, renderStall } from './shop-mesh.js';
import { plot } from './ground-hd.js';
import { streetLife, closedSign, dimClosed } from './rich-kit.js';
import { relight, paneMask } from './light-kit.js';
import { renderMarket, renderSupermarket } from './market-mesh.js';
import { renderBoulevard } from './boulevard-mesh.js';
import { renderOffice } from './office-mesh.js';
import { renderFactory } from './factory-mesh.js';
import { renderTech } from './tech-mesh.js';
import { renderAgro } from './agro-mesh.js';
import { renderQuarry } from './quarry-mesh.js';
import { renderComponents } from './tech-mesh.js';
import { renderMaintenance, renderLogistics } from './depot-mesh.js';
import { renderFarm } from './farm-mesh.js';
import { renderPolice } from './safety-mesh.js';
import { renderFire } from './safety-mesh.js';
import { renderHospital } from './safety-mesh.js';
import { renderSchool } from './campus-mesh.js';
import { renderUniversity } from './campus-mesh.js';
import { renderResearch } from './campus-mesh.js';
import { renderPlaza, renderGrove, renderBotanical, renderLampTile, renderZone } from './park-mesh.js';
import { renderWildTree } from './nature-mesh.js';
import { renderCityHall } from './civic-mesh.js';
import { renderTerminal } from './transit-mesh.js';
import { renderRadar, renderDike } from './civic-mesh.js';
import { renderTower, renderSocial } from './flats-mesh.js';
import { renderRod, renderBattery, renderSolar, renderPowerPlant } from './energy-mesh.js';
import { renderWaterTower, renderWaterPlant } from './water-mesh.js';
import { renderRoad } from './road-art.js';
import { WILD_KINDS } from './landscape.js';
import { renderSite, siteStageOf, SITE_FAMILY } from './site-art.js';
import { applyDamage, damageTier } from './effects-art.js';
import { wreck, shrink } from './wreck-art.js';
import { close as hiBit } from './hi-bit.js';
import { dressHood, dressed } from './hood-art.js';
import { renderHoodLot } from './hood-lots.js';
import { HOOD } from '../hood-look.js';
import { refine, FINE } from './fine-kit.js';
import { nightGlow, sleepWindows } from './night-glow.js';

/** Edificios con arte en pixel art (dos capas: suelo y volumen); el resto sigue con el dibujo procedural. */
export const PIXEL_ART_IDS = new Set(['residential_tiny', 'residential_low', 'commercial_store', 'commercial_super', 'commercial_market', 'commercial_stall', 'commercial_gastronomy', 'commercial_tower', 'industrial_mass', 'industrial_tech', 'industrial_agro', 'commercial_distribution', 'supply_quarry', 'supply_components', 'commercial_maintenance', 'farm_organic', 'service_police', 'service_fire', 'service_hospital', 'service_school', 'service_university', 'service_research',
  'deco_plaza', 'deco_park', 'deco_botanical', 'deco_lamp', 'recreation_zone',
  'service_cityhall', 'transit_bus_terminal', 'service_seismic_radar', 'service_barrier',
  'residential_high', 'residential_social',
  'utility_power_solar', 'utility_power_plant', 'utility_water_tower', 'utility_water_plant',
  'utility_lightning_rod', 'utility_battery', 'road']);

export const DETAIL_LEVELS = [1, 2, 4, 8]; // Estándar (1/32 de casilla), Alto (1/64), Ultra (1/128) y Máximo (1/256)
// Tope por defecto: Máximo. La densidad real sigue al zoom y solo se usa en lo que está a la vista;
// si el equipo no puede, el motor baja el tope y avisa.
export const defaultDetail = () => 8;

export const isPixelBuilding = (building, def) => !!def && PIXEL_ART_IDS.has(def.id); // también en obras (site-art.js)

/** Etapa de la obra (0–7) según su avance; −1 si no está en obras. */
export function siteStage(building) {
  if (!building.construction) return -1;
  if (building.siteStage !== undefined) return building.siteStage;
  const game = globalThis.gameInstance;
  return siteStageOf(game ? game.constructionProgress(building) : 0);
}

/**
 * Aspecto de la estación cuantizado: cada paso cambia muy poco, así que el cambio se ve gradual y
 * las imágenes horneadas se reutilizan entre fotogramas.
 */
export function seasonState(day, dayProgress) {
  const raw = seasonLook(day ? lookPhase(day, dayProgress) : 0.375);
  const lawn = seasonLook(Math.round(raw.phase * 40) / 40).lawn;
  return {
    look: {
      snow: Math.round(raw.snow * 12) / 12,
      cover: Math.round(raw.cover * 8) / 8,
      tint: Math.round(raw.tint * 6) / 6,
      lawn,
      phase: Math.round(raw.phase * 40) / 40, // momento del año para los cultivos (mismo paso que el césped)
    },
    key: `${Math.round(raw.snow * 12)}.${Math.round(raw.cover * 8)}.${Math.round(raw.tint * 6)}.${lawn.join(',')}.${Math.round(raw.phase * 40)}`,
  };
}

/** Plano de accesos y aparcamiento de un edificio (parking-plan.js), o null si no lleva. */
export function planOf(building, def) {
  if (!def || !hasPlan(def.id)) return null;
  const variant = building.variant !== undefined ? building.variant : variantAt(def, building.gx || 0, building.gy || 0);
  const design = designOf(def, variant);
  const level = building.level || 1;
  return parkingPlan({
    id: def.id, w: def.size || 1, variant, lot: lotOf(building), level, front: (building.rotation || 0) % 2 === 0 ? 'u' : 'v',
    garage: level >= 2 && !!design && design.annex === 'garage', parkingYard: def.id === 'residential_social' && variant % 3 === 1,
  });
}

export function lotOf(building) {
  if (building.lot !== undefined) return building.lot;
  return Math.floor(hash01(building.gx || 0, building.gy || 0, 9) * 4);
}

/** Sin nadie dentro: vecinos que se fueron por los daños, cuarentena, o cerrado hasta que lo arreglen. */
export const vacantNow = (building) => !!(building.evicted || building.lockdown) && !building.construction;

/** Parte de la firma que cambia el pixel art: lote, estación, desgaste y densidad. */
export function pixelKey(building, seasonKey, S) {
  const wear = building.wear || 0;
  const road = building.roadMask !== undefined ? `:r${building.roadMask}.${building.bridgeMask || 0}` : ''; // uniones y puente
  const way = building.access ? `:a${building.access}` : ''; // por dónde le llegan los coches
  const cuts = building.cuts ? `:c${building.cuts}` : ''; // bordillo rebajado ante las entradas
  const site = building.construction ? `:o${siteStage(building)}` : ''; // etapa de la obra
  const dmg = damageTier(building);
  const damage = dmg || building.burnt ? `:d${dmg}${building.burnt ? 'q' : ''}` : ''; // daños y hollín
  const alone = vacantNow(building) ? ':v' : '';
  const hood = building[HOOD] ? `:h${building[HOOD]}` : ''; // lo que se nota del barrio (hood-look.js)
  return `px${lotOf(building)}:${seasonKey}:${wear >= 75 ? 2 : wear >= 50 ? 1 : 0}:s${S}${road}${cuts}${way}${site}${damage}${alone}${hood}`;
}

/**
 * Lo que se dibuja de un edificio o una calle mientras no está a la vista: lo mismo, con la parcela más sencilla y recién
 * pintado. Así una ciudad de cientos sale de unas decenas de dibujos y la partida carga antes; el suyo llega al acercarse.
 */
export function plainTwin(building, def, gx, gy) {
  if (!PIXEL_ART_IDS.has(building.id) || OWN_PLACE.has(building.id) || building.construction || building.damage || building.burnt || vacantNow(building) || damageTier(building)) return building;
  return { ...building, gx: 0, gy: 0, lot: 0, wear: 0, access: undefined, cuts: '', [HOOD]: '', variant: building.variant !== undefined ? building.variant : variantAt(def, gx, gy) };
}
const OWN_PLACE = new Set(['recreation_zone', 'service_barrier']); // su dibujo depende de dónde están

/**
 * Densidad de detalle que la pantalla puede mostrar con este zoom (un píxel de arte ≥ 1 píxel del
 * dispositivo), sin pasar del tope elegido.
 */
export function detailFor(zoom, dpr, max) {
  const px = zoom * dpr + 0.01;
  return Math.min(max, px >= 8 ? 8 : px >= 4 ? 4 : px >= 2 ? 2 : 1);
}

/**
 * Elemento suelto del mapa (landscape.js): especie y una de tres semillas según la casilla, para que se
 * repitan pocas imágenes y aun así el bosque no parezca clonado.
 */
export function wildTree(gx, gy, deco) {
  return { kind: Math.max(0, WILD_KINDS.indexOf(deco)), v: Math.floor(hash01(gx, gy, 22) * 3) };
}

/** Cuánto se aparta del centro de la casilla (píxeles de mundo): un bosque alineado parecería un huerto. */
export const wildOffset = (gx, gy) => [Math.round((hash01(gx, gy, 23) - 0.5) * 15), Math.round((hash01(gx, gy, 24) - 0.5) * 7)];

export function wildTreeKey(gx, gy, deco, seasonKey, S) {
  const t = wildTree(gx, gy, deco);
  return `wild${t.kind}.${t.v}|${seasonKey}|s${S}`;
}

export function wildTreeJob(gx, gy, deco, look, S) {
  const t = wildTree(gx, gy, deco);
  return { kind: 'wildtree', params: { S, kind: t.kind, season: look, seed: 101 + t.kind * 7 + t.v * 977 } };
}

/** Parámetros de dibujo de una casa o tienda (aptos para enviar a un trabajador). */
export function pixelJob(building, def, dayProgress, look, S) {
  if (building.construction) {
    // obra: el edificio terminado, recortado por la etapa, con estructura, andamios y maquinaria
    const inner = pixelJob({ ...building, construction: null }, def, dayProgress, look, S);
    const size = building.size || def.size || 1;
    return {
      kind: 'site',
      params: {
        inner, id: def.id, w: building.w || size, h: building.h || size, stage: siteStage(building), family: SITE_FAMILY[def.id] || 'concrete',
        S: inner.params.S, season: look, night: isNight(dayProgress), suspended: !!(building.suspended || building.closed),
        seed: Math.floor(hash01(building.gx || 0, building.gy || 0, 5) * 1e6) % 97,
      },
    };
  }
  const level = building.level || 1;
  const variant = building.variant !== undefined ? building.variant : variantAt(def, building.gx || 0, building.gy || 0);
  const shut = shutNow(building, def, dayProgress);
  const design = designOf(def, variant);
  const common = {
    S,
    gx: building.gx || 0, // posición en el mapa: el césped de la parcela continúa el del terreno
    gy: building.gy || 0,
    lot: lotOf(building),
    level,
    rotation: building.rotation || 0,
    size: def.size || 1,
    night: isNight(dayProgress),
    wear: building.wear || 0,
    closed: !!building.closed || shut,
    closes: closing(def.id, variant), // hora a la que echa la persiana, si la tiene
    shut: shut && !building.closed && !building.suspended, // fuera de horario: persianas y luces apagadas, sin cinta
    suspended: !!building.suspended,
    vacant: vacantNow(building) || (building[HOOD] || '')[0] === 'a', // en un barrio abandonado no queda nadie
    season: look,
    seed: Math.floor(hash01(building.gx || 0, building.gy || 0, 5) * 1e6),
    damage: damageTier(building), // grietas, ventanas rotas y derrumbe (effects-art.js)
    burnt: !!building.burnt, // hollín tras un incendio
    hood: building[HOOD] || '', // lo que se nota del barrio (hood-look.js)
    plan: planOf(building, def),
    access: building.access, // 'f' de frente, 'a'/'b' por el costado, 'n' sin calle; sin él, con los coches dibujados
  };
  if (def.id === 'recreation_zone' && building.zone) {
    // las zonas grandes no pasan de Alto: una de 16×16 en Ultra pesaría decenas de megas
    const w = building.w || building.zone.w;
    const h = building.h || building.zone.h;
    const zS = w * h > 64 ? Math.min(S, 2) : S;
    return { kind: 'zone', params: { ...common, S: zS, w, h, elements: building.zone.elements, zseed: building.zone.seed } };
  }
  if (def.id === 'road') {
    // misma imagen para todos los tramos iguales: la semilla sale del lote, no de la casilla
    return { kind: 'road', params: { ...common, rotation: 0, mask: building.roadMask || 0, bridge: building.bridgeMask || 0, cuts: building.cuts || '', lit: !!building.lit, seed: 37 + common.lot * 131 } };
  }
  if (def.id === 'utility_power_solar') return { kind: 'solar', params: { ...common, kind: variant } };
  if (def.id === 'utility_lightning_rod') return { kind: 'rod', params: { ...common, kind: variant } };
  if (def.id === 'utility_battery') return { kind: 'battery', params: { ...common, kind: variant } };
  if (def.id === 'utility_power_plant') return { kind: 'powerplant', params: { ...common, kind: variant } };
  if (def.id === 'utility_water_tower') return { kind: 'watertower', params: { ...common, kind: variant } };
  if (def.id === 'utility_water_plant') return { kind: 'waterplant', params: { ...common, kind: variant } };
  if (def.id === 'residential_high') return { kind: 'tower', params: { ...common, kind: variant } };
  if (def.id === 'residential_social') return { kind: 'social', params: { ...common, kind: variant } };
  if (def.id === 'service_cityhall') return { kind: 'cityhall', params: { ...common, kind: variant } };
  if (def.id === 'transit_bus_terminal') return { kind: 'terminal', params: { ...common, kind: variant } };
  if (def.id === 'service_seismic_radar') return { kind: 'radar', params: { ...common, kind: variant } };
  if (def.id === 'service_barrier') return { kind: 'dike', params: { ...common, rotation: 1, kind: variant } }; // siempre de cara al mar
  if (def.id === 'deco_plaza') return { kind: 'plaza', params: { ...common, kind: variant } };
  if (def.id === 'deco_park') return { kind: 'grove', params: { ...common, kind: variant } };
  if (def.id === 'deco_botanical') return { kind: 'botanical', params: { ...common, kind: variant } };
  if (def.id === 'deco_lamp') return { kind: 'lamp', params: { ...common, kind: variant } };
  if (def.id === 'service_research') return { kind: 'research', params: { ...common, kind: variant } };
  if (def.id === 'service_school') return { kind: 'school', params: { ...common, kind: variant } };
  if (def.id === 'service_university') return { kind: 'university', params: { ...common, kind: variant } };
  if (def.id === 'service_police') return { kind: 'police', params: { ...common, kind: variant } };
  if (def.id === 'service_fire') return { kind: 'fire', params: { ...common, kind: variant } };
  if (def.id === 'service_hospital') return { kind: 'hospital', params: { ...common, kind: variant } };
  if (def.id === 'farm_organic') {
    return { kind: 'farm', params: { ...common, kind: variant } };
  }
  if (def.id === 'commercial_maintenance') {
    return { kind: 'maintenance', params: { ...common, kind: variant } };
  }
  if (def.id === 'supply_components') {
    return { kind: 'components', params: { ...common, kind: variant } };
  }
  if (def.id === 'supply_quarry') {
    return { kind: 'quarry', params: { ...common, kind: variant } };
  }
  if (def.id === 'commercial_distribution') {
    return { kind: 'logistics', params: { ...common, kind: variant, walls: design.walls, accent: design.accent } };
  }
  if (def.id === 'industrial_agro') {
    return { kind: 'agro', params: { ...common, kind: variant } };
  }
  if (def.id === 'industrial_tech') {
    return { kind: 'tech', params: { ...common, kind: variant } };
  }
  if (def.id === 'industrial_mass') {
    return { kind: 'factory', params: { ...common, kind: variant } };
  }
  if (def.id === 'commercial_tower') {
    return { kind: 'office', params: { ...common, kind: variant } };
  }
  if (def.id === 'commercial_gastronomy') {
    return { kind: 'boulevard', params: { ...common, kind: variant, accent: design.accent } };
  }
  if (def.id === 'commercial_stall') {
    return { kind: 'stall', params: { ...common, kind: variant } };
  }
  if (def.id === 'commercial_market') {
    return { kind: 'market', params: { ...common, kind: variant, accent: design.accent, accent2: design.accent2 } };
  }
  if (def.id === 'commercial_super') {
    return { kind: 'super', params: { ...common, kind: variant, walls: design.walls, accent: design.accent } };
  }
  if (def.id === 'commercial_store') {
    return {
      kind: 'shop',
      params: { ...common, kind: variant, walls: design.walls || [def.colorTop, def.colorLeft, def.colorRight], accent: design.accent },
    };
  }
  return {
    kind: 'house',
    params: { ...common, w: def.size, design, floors: def.floors[Math.min(level, def.floors.length) - 1], floorPx: def.floorPx },
  };
}

/** Solar de barrio (hood-plan.js): firma y trabajo de la pieza `spot` = { piece, v }. */
export const hoodLotKey = (spot, seasonKey, S, night) => `lot${spot.piece}.${spot.v}|${seasonKey}|s${S}${night ? 'n' : ''}`;
export const hoodLotJob = (spot, look, S, night) => ({ kind: 'hoodlot', params: { S, piece: spot.piece, v: spot.v, season: look, night } });

/** Dibuja un trabajo y le aplica los daños del edificio (las carreteras y las obras no los llevan). */
export function renderPixelJob(job) {
  const p = job.params;
  if (job.kind === 'hoodlot') return renderHoodLot(p);
  // las familias con volumen de verdad se dibujan como poco a densidad 2 (dañadas, a 4) y de más lejos se reducen
  const least = p.damage ? 4 : 2;
  if (MESHED.has(job.kind) && job.kind !== 'road' && p.S < least) return shrink(renderPixelJob({ kind: job.kind, params: { ...p, S: least, live: null } }), p.S);
  // los daños necesitan algo de detalle: para verlos de muy lejos se dibujan a densidad 2 y se reducen
  if (p.damage && p.S === 1 && BREAKS(job.kind)) return shrink(renderPixelJob({ kind: job.kind, params: { ...p, S: 2, live: null } }), 1);
  plot.gx = p.gx || 0;
  plot.gy = p.gy || 0;
  // `live` (medidas en casillas): las personas se entregan aparte, en out.life, para que se muevan
  const wanted = p.live && !LIFELESS.has(job.kind);
  const live = wanted && (p.damage || 0) < 2 && !p.vacant ? p.live : null; // en ruinas o desalojado no queda nadie
  const shutDrive = openDrive(p.plan || null, p.access);
  const broken = (p.damage || 0) > 1 && BREAKS(job.kind); // sin gente dentro ni en la acera
  const smooth = hiBit.on;
  hiBit.on = p.S >= FINE;
  const close = wanted || stage.on || broken || p.vacant ? openStage(true, !live) : null; // el edificio de dentro de una obra, sin gente
  try {
    const out = withDamage(job);
    // los comercios y servicios tienen vecinos en la acera (tienda, casa y suelos ya traen lo suyo)
    if (!CALM.has(job.kind) && !broken && !p.vacant) streetLife(out, p, job.kind);
    if (live && (!p.closed || p.shut) && !p.suspended) {
      const base = p.inner ? p.inner.params : p;
      out.life = collectLife(out, job.kind, { ...live, front: (base.rotation || 0) % 2 === 0 ? 'u' : 'v' });
      if (out.crew) Object.assign(out.life, out.crew); // obras: la cuadrilla depende del tamaño y la etapa
      out.life.night = !!p.night;
      out.life.shut = !!p.shut;
      out.life.closes = p.closes;
      out.life.snow = p.season ? p.season.snow : 0;
      if (p.plan && p.access) out.life.bays = p.plan.bays.filter((b) => !b.sink).map((b) => (out.life.front === 'u' ? [b.f, b.l] : [b.l, b.f])); // donde aparcan los coches no se pasea
    }
    if (p.shut) {
      dimClosed(out, job.kind, !!p.night, p.size || 2, (p.rotation || 0) % 2 === 0 ? 'u' : 'v');
      if (out.life) closedSign(out);
    }
    if (p.night && p.shut && !(p.hood || '').includes('x')) out.glow = nightGlow([out.body, out.ground]); // el piloto rojo de los locales cerrados
    return out;
  } finally {
    hiBit.on = smooth;
    if (close) close();
    shutDrive();
  }
}

/** Familias con volumen que romper (las zonas de recreo y las piezas pequeñas usan los daños pintados). */
const BREAKS = (kind) => !UNLIT.has(kind) && kind !== 'rod' && kind !== 'battery';

const LIFELESS = new Set(['road', 'wildtree', 'lamp', 'rod', 'battery']);

const CALM = new Set(['shop', 'house', 'road', 'wildtree', 'site', 'lamp', 'zone', 'dike', 'solar', 'quarry', 'rod', 'battery']);

/** Suelos y obras: sin el paso de luz de los edificios (la obra ya envuelve a uno iluminado). */
const UNLIT = new Set(['road', 'site', 'wildtree', 'lamp', 'zone']);

/** Familias rehechas con mesh-kit.js: traen ya su luz, sus cristales y sus sombras. */
export const MESHED = new Set(['house', 'shop', 'stall', 'boulevard', 'market', 'super', 'office', 'maintenance', 'logistics', 'tower', 'social', 'police', 'fire', 'hospital', 'school', 'university', 'research', 'cityhall', 'radar', 'dike', 'factory', 'tech', 'components', 'farm', 'agro', 'quarry', 'solar', 'powerplant', 'rod', 'battery', 'watertower', 'waterplant', 'terminal', 'plaza', 'grove', 'botanical', 'lamp', 'zone', 'wildtree', 'road']);

/** Parte de las ventanas que duerme de noche. */
const ASLEEP = { house: 0.3, tower: 0.42, social: 0.4, office: 0.45 };

function withDamage(job) {
  const p = job.params || {};
  const fresh = !stage.survey; // al salir se deja como estaba
  const hood = p.hood && dressed(job.kind);
  if (fresh) stage.survey = (!!p.damage && BREAKS(job.kind)) || !!hood;
  let out;
  try { out = drawArt(job); } finally { if (fresh) stage.survey = false; }
  const hurt = job.kind !== 'road' && job.kind !== 'site' && (p.damage || p.burnt);
  const fine = out.S >= FINE;
  if (out.mesh) {
    if (hood) { // antes que las luces: una ventana tapiada no alumbra
      dressHood(out, p, job.kind);
      if (out.comp) {
        out.comp.data.fill(0);
        for (const layer of [out.ground, out.body]) out.comp.draw(layer);
      }
    }
    return finishMesh(out, hurt ? p : { ...p, damage: 0, burnt: 0 });
  }
  const panes = hurt || (fine && !UNLIT.has(job.kind)) ? paneMask(out.body, !!p.night) : null; // antes de la luz, que cambia los colores
  if (p.night && p.vacant) sleepWindows(out.body, 1, () => 0); // vacío: todo a oscuras
  else if (p.night && ASLEEP[job.kind] && !p.closed) sleepWindows(out.body, ASLEEP[job.kind], (n) => hash01(n, plot.gx * 7 + plot.gy * 13, 77));
  if (p.night && !p.shut && (p.damage || 0) < 2) out.glow = nightGlow([out.body, out.ground]);
  const { geo, casters, dep } = out.body; // relight los suelta
  if (out.S < 4) out.body.geo = out.ground.geo = null;
  if (out.S >= 4 && !UNLIT.has(job.kind)) relight(out, p);
  if (fine && job.kind !== 'site') refine(out, p, { geo, panes }); // materia de cerca
  if (hurt && geo && p.damage && BREAKS(job.kind)) {
    if (p.burnt) applyDamage(out, { ...p, damage: 0 }, panes);
    return wreck(out, p.damage, { geo, casters, dep, panes, size: p.size, seed: p.seed, night: p.night });
  }
  return hurt ? applyDamage(out, p, panes) : out;
}

/** Edificio con volumen de verdad: le faltan solo el halo de la noche, el acabado del suelo y los daños. */
function finishMesh(out, p) {
  if (out.S < 4) delete out.glints; // los destellos del sol son solo de Ultra
  if (p.night && !p.shut && (p.damage || 0) < 2) out.glow = nightGlow([out.body, out.ground]);
  if (out.S >= FINE) refine(out, p, { geo: null });
  const { geo, casters, dep, paneMap } = out.body;
  out.body.cover = out.body.zbuf; // qué tapa a cada vecino (life-kit.js)
  out.body.zbuf = null;
  if (p.damage && !geo) return applyDamage(out, p, paneMap || paneMask(out.body, !!p.night)); // pararrayos y baterías: se queman, no se derrumban
  if (p.burnt) applyDamage(out, { ...p, damage: 0 }, paneMap);
  if (!p.damage) { out.body.geo = out.ground.geo = null; return out; }
  for (let i = 0; i < geo.length; i += 4) { // aleros, vigas y balcones caen con el cuerpo del que salen
    const [u, v, z] = [geo[i], geo[i + 1], geo[i + 2]];
    if (!geo[i + 3] || z < 8) continue;
    let best = null;
    let near = 0.19;
    for (const c of casters) {
      if (z < c[5] * 0.45) continue;
      const d = Math.max(c[0] - u, u - c[1], c[2] - v, v - c[3]);
      if (d < near) { near = d; best = c; }
    }
    if (!best || near <= 0) continue;
    geo[i] = Math.min(best[1] - 0.02, Math.max(best[0] + 0.02, u));
    geo[i + 1] = Math.min(best[3] - 0.02, Math.max(best[2] + 0.02, v));
    geo[i + 3] %= 10;
  }
  return wreck(out, p.damage, { geo, casters, dep, panes: paneMap, size: p.size, seed: p.seed, night: p.night });
}

function drawArt(job) {
  if (job.kind === 'super') return renderSupermarket(job.params);
  if (job.kind === 'market') return renderMarket(job.params);
  if (job.kind === 'stall') return renderStall(job.params);
  if (job.kind === 'boulevard') return renderBoulevard(job.params);
  if (job.kind === 'office') return renderOffice(job.params);
  if (job.kind === 'factory') return renderFactory(job.params);
  if (job.kind === 'tech') return renderTech(job.params);
  if (job.kind === 'agro') return renderAgro(job.params);
  if (job.kind === 'logistics') return renderLogistics(job.params);
  if (job.kind === 'quarry') return renderQuarry(job.params);
  if (job.kind === 'components') return renderComponents(job.params);
  if (job.kind === 'maintenance') return renderMaintenance(job.params);
  if (job.kind === 'farm') return renderFarm(job.params);
  if (job.kind === 'police') return renderPolice(job.params);
  if (job.kind === 'fire') return renderFire(job.params);
  if (job.kind === 'hospital') return renderHospital(job.params);
  if (job.kind === 'school') return renderSchool(job.params);
  if (job.kind === 'university') return renderUniversity(job.params);
  if (job.kind === 'research') return renderResearch(job.params);
  if (job.kind === 'plaza') return renderPlaza(job.params);
  if (job.kind === 'grove') return renderGrove(job.params);
  if (job.kind === 'botanical') return renderBotanical(job.params);
  if (job.kind === 'lamp') return renderLampTile(job.params);
  if (job.kind === 'zone') return renderZone(job.params);
  if (job.kind === 'wildtree') return renderWildTree(job.params);
  if (job.kind === 'road') return renderRoad(job.params);
  if (job.kind === 'site') return renderSite(job.params, renderPixelJob);
  if (job.kind === 'cityhall') return renderCityHall(job.params);
  if (job.kind === 'terminal') return renderTerminal(job.params);
  if (job.kind === 'radar') return renderRadar(job.params);
  if (job.kind === 'dike') return renderDike(job.params);
  if (job.kind === 'tower') return renderTower(job.params);
  if (job.kind === 'social') return renderSocial(job.params);
  if (job.kind === 'rod') return renderRod(job.params);
  if (job.kind === 'battery') return renderBattery(job.params);
  if (job.kind === 'solar') return renderSolar(job.params);
  if (job.kind === 'powerplant') return renderPowerPlant(job.params);
  if (job.kind === 'watertower') return renderWaterTower(job.params);
  if (job.kind === 'waterplant') return renderWaterPlant(job.params);
  return job.kind === 'shop' ? renderShop(job.params) : renderHouse(job.params);
}

/** Con luces encendidas: del anochecer hasta que clarea el día siguiente. */
export const isNight = isDark;

/** ¿Toca dibujarlo con la persiana echada? `building.shut` lo fuerza (portada y galería). */
export function shutNow(building, def, dayProgress) {
  if (building.shut !== undefined) return building.shut;
  const gx = building.gx || 0;
  const gy = building.gy || 0;
  return isShut(def.id, dayProgress, { gx, gy, variant: building.variant !== undefined ? building.variant : variantAt(def, gx, gy) });
}

/**
 * Color del cielo sobre la ciudad según la hora: atardecer dorado, noche azul y un amanecer corto. El de la
 * noche se MULTIPLICA (oscurece sin velar los colores) y encima se suman los halos de las luces (night-glow.js).
 */
const NIGHT = 0x2c4a98; // sin pasarse de azul: el mar y los paneles solares no deben brillar
const DARK = 0.72;
export function skyTint(dayProgress) {
  if (!(dayProgress > 0)) return null;
  const night = Math.max(0, darkness(dayProgress));
  if (night > 0) return { color: NIGHT, alpha: DARK * night, night };
  const gold = (dayProgress - sun.dusk + 0.09) / 0.09; // el rato dorado antes de ponerse el sol
  return gold > 0 && gold < 1 ? { color: 0xf97316, alpha: Math.sin(gold * Math.PI) * 0.14 } : null;
}
