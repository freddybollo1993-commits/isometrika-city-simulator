/**
 * MOTOR DE RENDERIZADO POR GPU (PixiJS v8)
 *
 * Estrategia de "horneado": cada pieza se pinta una sola vez en una imagen (el terreno completo en
 * pixel art, cada edificio según su estado, los árboles del mapa) y la GPU se limita a
 * moverlas, escalarlas y componerlas en cada fotograma. Lo que cambia continuamente (agua, vehículos,
 * humo, fuego, inundaciones, fantasma de construcción, luz del día) se dibuja como sprites o gráficos
 * ligeros de PixiJS.
 *
 * Mantiene la misma interfaz que `Renderer` (render, resize) para que el resto del
 * juego no note el cambio. Si el navegador no tiene WebGL, main.js usa el Renderer Canvas 2D.
 */

import { Application, Container, Sprite, Texture, Graphics, Batcher, AlphaFilter, Rectangle } from '../vendor/pixi.min.mjs';
import { CONFIG, variantAt } from '../game/config.js';
import { nightGlow } from './pixel/night-glow.js';
import { polesOf, lightOf, footOf, glowAt, signalPost, signalLine, lineOf, covered, signalGlow } from './signals.js';
import { wildOffset, isNight, shutNow, PIXEL_ART_IDS, DETAIL_LEVELS, defaultDetail, seasonState, skyTint, pixelKey, pixelJob, renderPixelJob, detailFor, wildTree, wildTreeKey, wildTreeJob } from './pixel/pixel-buildings.js';
import { sways } from './pixel/landscape.js';
import { waterGlints, glintFrame } from './pixel/terrain-art.js';
import { TerrainBaker } from './terrain-baker.js';
import { TerrainHD } from './terrain-hd.js';
import { AmbientLife } from './ambient-life.js';
import { WeatherLayers } from './weather-pixi.js';
import { WreckLife } from './wreck-life.js';
import { CityLife } from './city-life.js';
import { StreetLight } from './street-light.js';
import { MIST_HEX, OUTER_TREES, outsideTile } from './pixel/outskirts.js';
import { agentKey, renderAgent, vehicleParams } from './pixel/vehicle-art.js';
import { renderFlame, renderPuff, renderFlood, puffFor, fireLift, FLAME, damageTier, renderWarning, renderBeacon } from './pixel/effects-art.js';
import { Preferences } from '../game/preferences.js';
import { recordError, markGpuFailed, setEngineResult, setCurrentEngine } from '../game/diagnostics.js';
import { IsoMath } from './iso.js';
import { landingZone } from './threat-markers.js';
import { CreatureActors, creatureJobs } from './creatures.js';
import { renderCreature } from './pixel/creature-model.js';
import { threatPieces, threatPiece } from './pixel/threat-art.js';
import { Squads } from './squads.js';
import { squadArt, squadKey } from './pixel/squad-art.js';
import { Renderer } from './renderer.js';
import { placementFades, showsGhost, FADE } from './occlusion.js';

const NO_OFFSET = [0, 0];
const LOCKED_TINT = 0x8f9cb4; // vegetación de los terrenos sin comprar
const BAKE_SCALE = 1.5; // Resolución de las imágenes horneadas (nitidez al hacer zoom)
// Modo seguro (motor «WebGL 2 seguro»): en algunas GPU Adreno el sombreador de lotes con 16 texturas y
// las subidas de texturas muy grandes provocan reinicios de la GPU («GL_GUILTY_CONTEXT_RESET»)
const SAFE_MAX_TEXTURES = 4; // texturas por lote (sombreador más simple)
const TERRAIN_STRIP_PX = 2048; // el terreno va en franjas de este ancho como mucho (en todos los modos)
const FULL_SYNC = 32; // Fotogramas entre repasos del mapa entero: lo que no se ve no corre prisa
const CULL_PAD = 40; // Margen (píxeles de mundo) con que se dejan de dibujar las piezas fuera de pantalla
const SYNC_EVERY = 4; // Fotogramas entre sincronizaciones con la cuadrícula (~15 por segundo)
const ANIM_FRAMES = 12; // Fotogramas pregenerados para edificios animados
const ANIM_STEP = 0.35; // Avance del reloj de animación entre fotogramas pregenerados
const MAX_TEXTURES = 360; // Tope de imágenes de edificios en memoria de vídeo
const MAX_PARTICLES = 160;
const BAKE_MS = 8; // Tiempo máximo de horneado en un fotograma de sincronización (siempre se permite uno)
const CACHE_MB = { 1: 48, 2: 128, 4: 192 }; // Memoria de vídeo para imágenes de edificios según el detalle gráfico
const CREATURE_MB = { 1: 12, 2: 24, 4: 64 }; // memoria de vídeo para los fotogramas de las criaturas
const LOAD_BAKE_MS = 60; // milisegundos de horneado por fotograma en la carga si no hay trabajadores
const LOAD_JOBS = 24; // …y durante la pantalla de carga, para no dejar parado a ningún trabajador
const MAX_JOBS = 8; // Horneados simultáneos en los trabajadores
const MAX_CREATURE_JOBS = 3; // de ellos, cuántos pueden ser fotogramas de criaturas
const BAKE_TIMEOUT = 15000; // Un trabajador que tarda más se da por colgado y se reinicia

// Edificios con arte en pixel art (dos capas: suelo y volumen); el resto sigue con el dibujo procedural
const PIXEL_HOUSES = PIXEL_ART_IDS;

// Rasgos de edificio que se animan con el reloj (radar, sirenas, paneles, turbinas...)
const ANIMATED_FLAGS = ['solarPanels', 'waterPlant', 'powerPlant', 'glow', 'siren', 'seismicRadar'];

export class PixiRenderer {
  /** @param {string} engine 'webgl2' | 'webgl2-safe' | 'webgl1' | 'webgpu' */
  constructor(canvas, engine = 'webgl2') {
    this.canvas = canvas;
    this.engine = engine;
    this.safe = engine === 'webgl2-safe';
    this.ready = false;
    this.animationTick = 0;
    this.frameScale = 1; // fotogramas de 60 Hz por fotograma dibujado
    this.frame = 0;

    // Pintor Canvas 2D reutilizado para hornear (no dibuja en pantalla)
    this.painter = new Renderer(document.createElement('canvas'), null);

    this.objects = new Map(); // clave de casilla → { sprite, sig, entry }
    this.textureCache = new Map(); // firma → { texture, offX, offY, emitters, lastUsed }
    this.cacheBytes = 0; // memoria de vídeo ocupada por las imágenes de edificios
    this.bakedThisFrame = 0;
    this.bakeDeadline = 0;
    this.detailMax = defaultDetail(); // detalle elegido por el jugador (tope)
    this.detailS = 1; // densidad en uso: sigue al zoom sin pasar del tope
    this.terrainHD = new TerrainHD((key, params) => this._askGrass(key, params));
    this.view = null; // zona del mapa a la vista (con margen): solo ella usa la densidad alta
    this.detailPending = 1;
    this.detailVotes = 0;
    this.lastRender = 0;
    this.slowFrames = 0;
    this.workers = null; // trabajadores de horneado (null: se hornea en el hilo principal)
    this.pending = new Map(); // firma → id del trabajo en curso
    this.jobs = new Map(); // id del trabajo → { sig, t, w }
    this.badSigs = new Set(); // firmas cuyo horneado se colgó: se dibujan con el estilo sencillo
    this.jobId = 0;
    this.workerTurn = 0;
    this.waterSprites = [];
    this.terrainTextures = [];
    this.terrainSmooth = false;
    this.emitters = []; // chimeneas activas en coordenadas de mundo
    this.fullSyncAt = 0; // último repaso del mapa entero
    this.loading = false; // menú o pantalla de carga a la vista (game/loading.js): se hornea todo lo deprisa que se pueda
    this.left = { total: 0, missing: 0, near: 0 }; // piezas del mapa, sin imagen todavía, y a la vista sin su detalle
    this.dynamicTiles = { flooded: [], fire: [] };
    this.particles = [];
    this.lastGrid = null;
  }

  async init(width, height, resolution) {
    Batcher.defaultOptions.maxTextures = this.safe ? SAFE_MAX_TEXTURES : null;
    this.app = new Application();
    await this.app.init({
      canvas: this.canvas,
      width,
      height,
      resolution,
      autoDensity: true,
      antialias: false,
      background: MIST_HEX,
      autoStart: false, // el bucle de main.js decide cuándo dibujar
      preference: this.engine === 'webgpu' ? 'webgpu' : 'webgl',
      webgl: { preferWebGLVersion: this.engine === 'webgl1' ? 1 : 2 },
    });
    if (this.engine === 'webgpu' && this.app.renderer.name !== 'webgpu') {
      // El navegador no ofrece WebGPU: se anota como «no disponible» y lo que pase cuenta para WebGL 2
      recordError('WebGPU no está disponible en este navegador: se usa WebGL');
      setEngineResult('webgpu', false, 'no disponible en este navegador', true);
      this.engine = 'webgl2';
      setCurrentEngine('webgl2');
    }

    this._initWorkers();
    // Si el móvil pierde el contexto WebGL el lienzo queda vacío: se anota y, si no vuelve, se pasa al motor de respaldo
    this.contextLostAt = 0;
    this.contextLostCount = 0;
    const cv = this.app.canvas || this.canvas;
    this.startedAt = performance.now();
    this.okMarked = false;
    cv.addEventListener('webglcontextlost', () => this._onContextLost('contexto WebGL perdido'));
    const gpu = this.app.renderer.gpu;
    if (gpu && gpu.device && gpu.device.lost) {
      gpu.device.lost.then((info) => this._onContextLost(`dispositivo WebGPU perdido (${(info && (info.message || info.reason)) || 'sin motivo'})`));
    }
    cv.addEventListener('webglcontextrestored', () => {
      this.contextLostAt = 0;
      recordError('WebGL: contexto recuperado');
    });
    this.world = new Container();
    this.terrainLayer = new Container();
    this.waterLayer = new Container();
    // Suelos (asfalto, lotes, sombras de los árboles): capa propia y estable bajo todos los volúmenes,
    // como en el motor compatible. Va en su propio grupo de render para que el tráfico, que se reordena
    // en cada fotograma junto a los edificios, no cambie cómo se agrupan sus texturas (en algunas GPU de
    // móvil eso hacía que el suelo de las carreteras saliera vacío a ratos).
    this.lotLayer = new Container({ isRenderGroup: true });
    this.lotLayer.sortableChildren = true;
    this.objectLayer = new Container();
    this.objectLayer.sortableChildren = true;
    this.effectLayer = new Graphics(); // inundaciones y fuego
    this.ghostLayer = new Container();
    this.ghostGraphics = new Graphics();
    this.ghostSprite = new Sprite(Texture.EMPTY);
    this.ghostSprite.alpha = 0.55;
    this.ghostLayer.addChild(this.ghostGraphics, this.ghostSprite);
    this.particleLayer = new Container();
    this.ambientLayer = new Container();
    // hierba sin construir, para las luciérnagas (punto del mundo)
    this._meadow = (x, y) => {
      const { gx, gy } = IsoMath.isoToGrid(x, y);
      const tile = this.qGrid && this.qGrid.tiles[Math.floor(gy)]?.[Math.floor(gx)];
      return !!tile && tile.terrain === 'grass' && !tile.building;
    };
    this.ambient = new AmbientLife(this.ambientLayer, { Sprite, Texture });
    this.wreckLife = new WreckLife({
      spawn: (...q) => this._spawnParticle(...q),
      ghost: (obj, entry) => this._sinkGhost(obj, entry),
      fell: () => this._onCollapse(),
    });
    this.cityLife = new CityLife(this.objectLayer, { Sprite, Texture }); // vecinos de cada edificio, ordenados con ellos
    this.floodLayer = new Container(); // agua turbia de las inundaciones
    this.fxLayer = new Container(); // llamas de los incendios
    this.hazardLayer = new Container(); // lodo de las zonas contaminadas, sobre el suelo y bajo los edificios
    this.zoneMark = new Graphics(); // tramo de costa amenazado, bajo los diques
    this.hazardLayer.addChild(this.zoneMark);
    this.oozeSprites = [];
    this.fenceSprites = []; // vallas y diques: en objectLayer, ordenados con los edificios
    this.pieceTex = new Map();
    this.creatures = new CreatureActors();
    this.creatureSprites = new Map();
    this.squads = new Squads(); // equipos que responden a las criaturas
    this.squadSprites = new Map();
    this.squadTex = new Map();
    this.squadFloor = new Graphics(); // mangueras tendidas
    this.squadDots = new Graphics(); // agua, humo y polvo de los equipos
    this.squadLines = new Graphics(); // trazadoras y fogonazos: brillan de noche
    this.creatureCache = new Map(); // de la más antigua a la más reciente
    this.creatureBytes = 0;
    this.floodSprites = [];
    this.fireSprites = [];
    this.agentSprites = []; // coches y peatones: van en objectLayer, ordenados con los edificios
    this.agentCache = new Map(); // clave de figura → { texture, ox, oy, S }
    this.world.addChild(this.terrainLayer, this.waterLayer, this.lotLayer, this.hazardLayer, this.squadFloor, this.objectLayer, this.floodLayer, this.fxLayer,
      this.effectLayer, this.ghostLayer, this.squadDots, this.particleLayer);
    this.screenFx = new Graphics();
    // Noche: el cielo multiplica la ciudad y encima se suman los halos de ventanas, farolas y faros
    this.nightSky = new Graphics();
    this.nightSky.blendMode = 'multiply';
    this.lightWorld = new Container({ isRenderGroup: true }); // sigue a la cámara igual que `world`
    this.glowLayer = new Container();
    this.glowLayer.sortableChildren = true;
    this.signalSprites = [];
    this.signalTex = new Map();
    // Los halos se juntan aparte, cada uno a su profundidad, y la silueta de cada edificio tapa los de detrás:
    // así la farola de la calle de atrás no ilumina un tejado. El resultado se SUMA a la ciudad.
    this.glowMix = new AlphaFilter({ blendMode: 'add', resolution: 'inherit' });
    this.glowLayer.filterArea = new Rectangle();
    this.agentGlows = [];
    const shade = new Container(); // sombras y claridad de quien pasa junto a una luz
    const lit = new Container();
    this.streetLight = new StreetLight({ shade, lit }, { Sprite, Texture });
    this.streetLayers = [shade, lit];
    this.lightWorld.addChild(shade, this.glowLayer, lit, this.squadLines, this.ambientLayer); // disparos, luciérnagas y copos, por encima de la oscuridad
    this.app.stage.addChild(this.world, this.nightSky, this.lightWorld, this.screenFx);
    this.weather = new WeatherLayers(this, this.app.stage);
    this.heads = []; // quien anda por la calle, para darle un paraguas

    this._bakeSharedTextures();
    this.terrain = new TerrainBaker((r) => this._showTerrain(r));
    this.ready = true;
  }

  /** Se perdió la GPU: foto del estado en ese momento (para saber qué lo provocó) y paso al motor compatible. */
  _onContextLost(kind) {
    if (this.contextLostAt) return;
    this.contextLostAt = performance.now();
    this.contextLostCount++;
    const r = this.app.renderer;
    const cv = this.app.canvas || this.canvas;
    const snap = `${kind} a los ${((this.contextLostAt - this.startedAt) / 1000).toFixed(1)} s · fotograma ${this.frame} · caché ${this.textureCache.size} (${(this.cacheBytes / 1048576).toFixed(1)} MB) · objetos ${this.objects.size} · S${this.detailS} · resolución ${r.resolution} · lienzo ${cv.width}×${cv.height}`;
    markGpuFailed(snap);
    recordError(`${this.engineLabel()}: ${snap}`);
  }

  /** Nombre del motor en uso, p. ej. «WebGL 2 seguro» o «WebGPU». */
  engineLabel() {
    const r = this.app && this.app.renderer;
    if (!r) return 'GPU';
    if (r.name === 'webgpu') return 'WebGPU';
    const v = r.context && r.context.webGLVersion;
    return `WebGL ${v || ''}${this.safe ? ' seguro' : ''}`.trim();
  }

  /** Estado del motor para la pantalla de diagnóstico de Ajustes. */
  diagnostics(camera) {
    const r = this.app && this.app.renderer;
    const gl = r && r.gl;
    const c = this.app && this.app.canvas;
    let gpu = '?';
    let maxTex = '?';
    let version = '?';
    let lost = '?';
    try {
      if (!gl && r && r.gpu && r.gpu.adapter) {
        const info = r.gpu.adapter.info || {};
        gpu = [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(' ') || 'WebGPU';
        version = 'WebGPU';
        maxTex = r.gpu.device.limits.maxTextureDimension2D;
        lost = this.contextLostAt ? 'sí' : 'no';
      }
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      version = gl.getParameter(gl.VERSION);
      lost = gl.isContextLost() ? 'sí' : 'no';
    } catch (e) {
      // sin contexto WebGL accesible
    }
    return [
      `GPU: ${gpu}`,
      `${version}`,
      `textura máx. ${maxTex}`,
      `contexto perdido: ${lost} (${this.contextLostCount || 0} veces)`,
      c ? `lienzo ${c.clientWidth}×${c.clientHeight} css · ${c.width}×${c.height} px · resolución ${r.resolution}` : 'sin lienzo',
      `fotogramas ${this.frame}`,
      `cámara ${Math.round(camera.x)},${Math.round(camera.y)} ×${camera.zoom}`,
      `terreno ${this.terrainLayer ? this.terrainLayer.children.length : 0} · objetos ${this.objects.size}`,
      `caché ${this.textureCache.size} (${(this.cacheBytes / 1048576).toFixed(1)} MB)`,
      `detalle S${this.detailS} (tope ${this.detailMax})`,
      `motor ${this.engineLabel()}${this.safe ? ` (lotes de ${SAFE_MAX_TEXTURES} texturas)` : ''}`,
      `trabajadores ${this.workers ? this.workers.length : 0} · pendientes ${this.pending.size}`,
    ].join(' · ');
  }

  resize(width, height, resolution) {
    if (this.app) this.app.renderer.resize(width, height, resolution);
  }

  // ---------------------------------------------------------------------------
  // Texturas compartidas
  // ---------------------------------------------------------------------------

  _bakeSharedTextures() {
    // Efectos en pixel art (a densidad Alta): bocanadas blancas que se tiñen, llamas y agua turbia
    const pixTex = (pc) => {
      const t = Texture.from(pc.toCanvas());
      t.source.scaleMode = 'nearest';
      return t;
    };
    this.puffTex = [0, 1, 2].map((k) => pixTex(renderPuff(k, '#f8fafc', 2).canvas));
    this.puffFine = [0, 1, 2].map((k) => pixTex(renderPuff(k, '#f8fafc', 4).canvas)); // de cerca, con el píxel de los edificios
    this.dangerTex = pixTex(renderWarning(2));
    this.beaconTex = [false, true].map((on) => pixTex(renderBeacon(on, 2)));
    this.dangerSprites = [];
    this.beaconSprites = [];
    this.dangerLayer = new Container(); // por encima de la noche: la señal no se apaga
    this.lightWorld.addChild(this.dangerLayer);
    this.fireTex = [0, 1, 2, 3].map((f) => pixTex(renderFlame(f, 2).canvas));
    this.floodTex = [0, 1, 2].map((v) => [0, 1].map((f) => pixTex(renderFlood(v, f, 2).canvas)));
    // Destellos del agua (dos fotogramas que se alternan casilla a casilla)
    const g = waterGlints();
    this.glints = g.frames.map((data) => {
      const c = document.createElement('canvas');
      c.width = g.w;
      c.height = g.h;
      c.getContext('2d').putImageData(new ImageData(data, g.w, g.h), 0, 0);
      const t = Texture.from(c);
      t.source.scaleMode = 'nearest';
      return t;
    });
  }

  // ---------------------------------------------------------------------------
  // Terreno en pixel art (terrain-baker.js): franjas de textura y destellos sobre el agua
  // ---------------------------------------------------------------------------

  /** Coloca una imagen del terreno en franjas de ≤ 2048 px: algunas GPU de móvil no toleran subir una textura mayor. */
  _terrainStrips(img) {
    const full = new ImageData(img.data, img.w, img.h);
    const strips = Math.ceil(img.w / TERRAIN_STRIP_PX);
    const sw = Math.ceil(img.w / strips);
    for (let i = 0; i < strips; i++) {
      const x0 = i * sw;
      const c = document.createElement('canvas');
      c.width = Math.min(sw, img.w - x0);
      c.height = img.h;
      c.getContext('2d').putImageData(full, -x0, 0, x0, 0, c.width, img.h);
      const t = Texture.from(c);
      t.source.scaleMode = this.terrainSmooth ? 'linear' : 'nearest';
      const s = new Sprite(t);
      s.scale.set(img.scale);
      s.position.set(img.x + x0 * img.scale, img.y);
      this.terrainLayer.addChild(s);
      this.terrainTextures.push(t);
    }
  }

  _showTerrain({ img, d }) {
    this.terrainHD.reset(this.terrainLayer, d, this.qLook); // antes de vaciar la capa
    this.terrainLayer.removeChildren().forEach((c) => c.destroy({ texture: true, textureSource: true }));
    this.terrainTextures = [];
    for (const part of [...img.around, img]) this._terrainStrips(part); // debajo, los alrededores

    // Destellos sobre el agua (también en invierno)
    this.waterLayer.removeChildren().forEach((c) => c.destroy());
    this.waterSprites = [];
    this.waterLayer.visible = true;
    const n = d.size;
    for (let i = 0; i < n * n; i++) {
      if (d.types[i] !== 2) continue;
      const gx = i % n;
      const gy = (i - gx) / n;
      const iso = IsoMath.gridToIso(gx, gy);
      const s = new Sprite(this.glints[0]);
      s.position.set(iso.x - 16, iso.y - 1);
      s.gx = gx;
      s.gy = gy;
      this.waterLayer.addChild(s);
      this.waterSprites.push(s);
    }
  }

  // ---------------------------------------------------------------------------
  // Edificios horneados según su estado visual
  // ---------------------------------------------------------------------------

  _signature(building, def, dayProgress, sim) {
    const level = building.level || 1;
    let arrow = building.upgradeArrow || '';
    if (!arrow && def.category !== 'residential' && def.levels && level < 3 && sim) {
      const next = def.levels[level + 1];
      if (next) {
        const funds = sim.getFundingType(def) === 'public' ? sim.economy.stateFunds : sim.economy.corporateFunds;
        if (funds >= next.cost) arrow = 'up';
      }
    }
    const outage = def.category !== 'utility' && def.id !== 'road' && sim && (sim.hasPowerOutage || sim.hasWaterShortage)
      ? `${sim.hasPowerOutage ? 'p' : ''}${sim.hasWaterShortage ? 'w' : ''}`
      : '';
    const animated = !PIXEL_HOUSES.has(def.id) && ANIMATED_FLAGS.some((f) => def[f]);
    const frame = animated ? Math.floor(this.animationTick / ANIM_STEP) % ANIM_FRAMES : 0;
    return [
      building.id, level, (building.rotation || 0) % 4, building.size || def.size || 1,
      Math.round((building.damage || 0) / 5), (building.suspended || building.closed) ? 1 : building.construction ? 'obra' : shutNow(building, def, dayProgress) ? 'x' : 0,
      building.zone ? `z${building.zone.seed}:${building.w}x${building.h}:${this.painter.zoneStage(building)}` : '',
      PIXEL_HOUSES.has(def.id) ? this._pixelKey(building) : '',
      building.statusState || 'stable', arrow, isNight(dayProgress) ? 1 : 0, outage, building.roadMask || 0, building.variant || 0, frame,
    ].join('|');
  }

  // ---------------------------------------------------------------------------
  // Pixel art de las casas: estación continua (cuantizada) y lote de cada ejemplar
  // ---------------------------------------------------------------------------

  /** Aspecto de la estación cuantizado: cada paso cambia muy poco, así que el cambio se ve gradual. */
  _updateSeason(dayProgress) {
    const sim = window.gameInstance ? window.gameInstance.simulation : null;
    const st = seasonState(sim ? sim.day : 0, dayProgress);
    this.qLook = st.look;
    this.seasonKey = st.key;
  }

  _pixelKey(building) {
    return pixelKey(building, this.seasonKey, this.detailS);
  }

  _pixelJob(building, def, dayProgress) {
    const job = pixelJob(building, def, dayProgress, this.qLook, this.detailS);
    // de cerca, las personas llegan aparte de la imagen y las mueve city-life.js
    if (this.detailS >= 4) job.params.live = { w: building.w || building.size || def.size || 1, h: building.h || building.size || def.size || 1 };
    return job;
  }

  /** Entrada de caché a partir de las tres capas ya dibujadas (lienzos). */
  _makePixelEntry(layers, ox, oy, S, emitters, glints = [], life = null, glow = null) {
    const tex = (src) => {
      const t = Texture.from(src);
      t.source.scaleMode = 'nearest'; // píxeles nítidos
      return t;
    };
    return {
      texture: tex(layers.body),
      lotTexture: tex(layers.ground),
      combinedTexture: tex(layers.comp),
      offX: -ox,
      offY: -oy,
      scale: 1 / S, // la textura tiene S×S píxeles reales por píxel lógico
      S,
      pixel: true,
      emitters: emitters.map((e) => (e.dust ? { x: e.x, y: e.y, color: '185, 171, 151', size: 3, rate: e.dust === 3 ? 0.035 : 0.02 } : { x: e.x, y: e.y, color: '120, 113, 108', size: 1.6 })),
      danger: emitters.find((e) => e.sign) || null, // señal y balizas del que está a punto de caer
      glints: glints || [],
      life: life || null,
      glow: this._glowTexture(glow),
      glowMargin: glow ? glow.margin : 0,
      lights: glow ? glow.lights : null, // qué suelo alumbra (street-light.js)
      lastUsed: this.frame,
    };
  }

  /** De cerca un píxel lógico ocupa varios de pantalla: la luz se difumina para no verse a cuadros sobre el dibujo fino. */
  _softenGlow(texture) {
    const mode = this.world.scale.x >= 2.2 ? 'linear' : 'nearest';
    if (texture.source.scaleMode !== mode) texture.source.scaleMode = mode;
  }

  /** Halo de las luces de un dibujo (night-glow.js), a un píxel por píxel lógico. */
  _glowTexture(glow) {
    if (!glow) return null;
    const c = document.createElement('canvas');
    c.width = glow.w;
    c.height = glow.h;
    c.getContext('2d').putImageData(new ImageData(glow.data, glow.w, glow.h), 0, 0);
    const t = Texture.from(c);
    t.source.scaleMode = 'nearest';
    return t;
  }

  /** Horneado en el hilo principal (vista previa, respaldo si no hay trabajadores). */
  _bakePixelHouse(building, def, dayProgress) {
    const out = renderPixelJob(this._pixelJob(building, def, dayProgress));
    return this._makePixelEntry(
      { body: out.body.toCanvas(), ground: out.ground.toCanvas(), comp: out.comp.toCanvas() },
      out.ox, out.oy, out.S, out.emitters, out.glints, out.life, out.glow,
    );
  }

  // ---------------------------------------------------------------------------
  // Trabajadores de horneado: dibujan el pixel art en segundo plano
  // ---------------------------------------------------------------------------

  _initWorkers() {
    if (typeof Worker === 'undefined' || Preferences.get('workers') === false) return;
    try {
      const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
      const list = [];
      for (let i = 0; i < n; i++) list.push(this._spawnWorker());
      this.workers = list;
    } catch (err) {
      this.workers = null;
    }
  }

  _spawnWorker() {
    const w = new Worker(new URL('./pixel/bake-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => this._onBaked(e.data);
    w.onerror = () => this._disableWorkers();
    return w;
  }

  /**
   * Un horneado que no vuelve bloquearía la cola para siempre (y con ella todos los edificios nuevos):
   * se reinicia ese trabajador y su edificio pasa al dibujo sencillo.
   */
  _reapStuckJobs() {
    const now = performance.now();
    for (const [, job] of this.jobs) {
      if (now - job.t < BAKE_TIMEOUT || !this.workers) continue;
      const slot = job.w;
      this.workers[slot].terminate();
      this.workers[slot] = this._spawnWorker();
      for (const [jid, j] of this.jobs) {
        if (j.w !== slot) continue;
        this.jobs.delete(jid);
        this.pending.delete(j.sig);
      }
      this.badSigs.add(job.sig);
      recordError('Horneado colgado: ' + job.sig.split('|')[0] + ' (se dibuja con el estilo sencillo)');
    }
  }

  _disableWorkers() {
    if (this.workers) this.workers.forEach((w) => w.terminate());
    this.workers = null;
    this.pending.clear();
    this.jobs.clear();
  }

  _requestBake(sig, job) {
    this._reapStuckJobs();
    if (!this.workers || this.pending.has(sig) || this.pending.size >= (this.loading ? LOAD_JOBS : MAX_JOBS)) return;
    const id = ++this.jobId;
    const w = this.workerTurn++ % this.workers.length;
    this.pending.set(sig, id);
    this.jobs.set(id, { sig, t: performance.now(), w });
    this.workers[w].postMessage({ id, kind: job.kind, params: job.params });
  }

  /** Césped de cerca (terrain-hd.js): lo pinta un trabajador. false: sin trabajadores, que lo pinte quien pregunta. */
  _askGrass(key, params) {
    const sig = `g|${key}`;
    if (!this.workers || this.badSigs.has(sig)) return false;
    this._requestBake(sig, { kind: 'grass', params });
    return true;
  }

  _onBaked(msg) {
    const job = this.jobs.get(msg.id);
    if (job === undefined) return;
    const sig = job.sig;
    this.jobs.delete(msg.id);
    this.pending.delete(sig);
    if (sig.startsWith('g|') && !msg.error) {
      this.terrainHD.take(sig.slice(2), msg.grass);
      return;
    }
    if (msg.error) {
      console.warn('Horneado en segundo plano desactivado:', msg.error);
      this._disableWorkers();
      return;
    }
    if (this.textureCache.has(sig)) return;
    const toCanvas = (l) => {
      const c = document.createElement('canvas');
      c.width = l.w;
      c.height = l.h;
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(l.buf), l.w, l.h), 0, 0);
      return c;
    };
    if (msg.agent) {
      const texture = Texture.from(toCanvas(msg.agent));
      texture.source.scaleMode = 'nearest';
      const px = { data: new Uint8ClampedArray(msg.agent.buf), w: msg.agent.w, h: msg.agent.h };
      const e = { texture, px, ox: msg.ox, oy: msg.oy, S: msg.S, glow: this._glowTexture(msg.glow), glowMargin: msg.glow ? msg.glow.margin : 0 };
      if (sig.startsWith('k|')) this._keepCreature(sig, e);
      else this.agentCache.set(sig, e);
      return;
    }
    const entry = this._makePixelEntry({ body: toCanvas(msg.body), ground: toCanvas(msg.ground), comp: toCanvas(msg.comp) }, msg.ox, msg.oy, msg.S, msg.emitters, msg.glints, msg.life, msg.glow);
    entry.bytes = this._entryBytes(entry);
    this.cacheBytes += entry.bytes;
    this.textureCache.set(sig, entry);
  }

  _bakeBuilding(building, def, dayProgress, frame, pixel = true) {
    if (pixel && PIXEL_HOUSES.has(def.id)) return this._bakePixelHouse(building, def, dayProgress);
    const p = this.painter;
    const b = building.size || def.size || 1;
    const W = CONFIG.CANVAS.TILE_WIDTH * b + 96;
    const H = CONFIG.CANVAS.TILE_WIDTH * b + 260;
    const ox = W / 2;
    const oy = H - CONFIG.CANVAS.TILE_HEIGHT * b - 48;

    const c = document.createElement('canvas');
    c.width = Math.ceil(W * BAKE_SCALE);
    c.height = Math.ceil(H * BAKE_SCALE);
    // Lienzo en CPU: leer sus píxeles para recortarlo no obliga a sincronizar con la GPU
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.scale(BAKE_SCALE, BAKE_SCALE);
    ctx.translate(ox, oy);

    // Estado del pintor para este horneado; las chimeneas se registran como emisores de humo
    const emitters = [];
    const savedRandom = Math.random;
    p.animationTick = frame * ANIM_STEP;
    p.currentDayProgress = isNight(dayProgress) ? 0.9 : 0.4;
    p.particles = { push: (q) => emitters.push({ x: q.x, y: q.y, color: q.color, size: q.small ? q.size : 0 }) };
    Math.random = () => 0;
    try {
      if (building.suspended || building.closed) {
        ctx.save();
        ctx.globalAlpha = 0.65;
        p.renderBuildingInstance(ctx, building, 0, 0);
        ctx.restore();
        const bH = def.height || 24;
        const iso = IsoMath.gridToIso((b - 1) / 2, (b - 1) / 2);
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.beginPath();
        ctx.arc(iso.x, iso.y - bH - 10, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText('⏸️', iso.x, iso.y - bH - 10);
      } else {
        p.renderBuildingInstance(ctx, building, 0, 0);
      }
    } finally {
      Math.random = savedRandom;
      p.particles = [];
    }

    // Recorte al contenido real para ahorrar memoria de vídeo
    const { width: cw, height: ch } = c;
    const data = ctx.getImageData(0, 0, cw, ch).data;
    let minX = cw, minY = ch, maxX = -1, maxY = -1;
    for (let y = 0; y < ch; y++) {
      const row = y * cw * 4;
      for (let x = 0; x < cw; x++) {
        if (data[row + x * 4 + 3] > 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return { texture: Texture.EMPTY, offX: 0, offY: 0, emitters, lastUsed: this.frame };

    const crop = document.createElement('canvas');
    crop.width = maxX - minX + 1;
    crop.height = maxY - minY + 1;
    crop.getContext('2d').drawImage(c, minX, minY, crop.width, crop.height, 0, 0, crop.width, crop.height);
    return {
      texture: Texture.from(crop),
      offX: minX / BAKE_SCALE - ox,
      offY: minY / BAKE_SCALE - oy,
      emitters,
      lastUsed: this.frame,
    };
  }

  /**
   * Imagen horneada para un estado de edificio. Con `allowDefer`, si se agotó el presupuesto de
   * horneado del fotograma devuelve null y el edificio conserva su imagen anterior un instante.
   */
  _entryFor(building, def, dayProgress, sim, allowDefer = false) {
    const sig = this._signature(building, def, dayProgress, sim);
    let entry = this.textureCache.get(sig);
    if (!entry) {
      const bad = this.badSigs.has(sig);
      if (allowDefer && this.workers && PIXEL_HOUSES.has(def.id) && !bad) {
        this._requestBake(sig, this._pixelJob(building, def, dayProgress));
        return { sig, entry: null };
      }
      // Sin tiempo de horneado este fotograma (pasa siempre al menos uno): se conserva la imagen anterior
      if (allowDefer && this.bakedThisFrame > 0 && performance.now() > this.bakeDeadline) return { sig, entry: null };
      this.bakedThisFrame++;
      const frame = Number(sig.slice(sig.lastIndexOf('|') + 1));
      entry = this._bakeBuilding(building, def, dayProgress, frame, !bad);
      entry.bytes = this._entryBytes(entry);
      this.cacheBytes += entry.bytes;
      this.textureCache.set(sig, entry);
    }
    entry.lastUsed = this.frame;
    return { sig, entry };
  }

  /** Árbol suelto del mapa en pixel art (comparte caché y trabajadores con los edificios). */
  _treeEntry(gx, gy, deco) {
    const sig = wildTreeKey(gx, gy, deco, this.seasonKey, this.detailS);
    let entry = this.textureCache.get(sig);
    if (!entry) {
      const job = wildTreeJob(gx, gy, deco, this.qLook, this.detailS);
      if (this.workers && !this.badSigs.has(sig)) {
        this._requestBake(sig, job);
        return { sig, entry: null };
      }
      if (this.bakedThisFrame > 0 && performance.now() > this.bakeDeadline) return { sig, entry: null };
      this.bakedThisFrame++;
      const out = renderPixelJob(job);
      entry = this._makePixelEntry({ body: out.body.toCanvas(), ground: out.ground.toCanvas(), comp: out.comp.toCanvas() }, out.ox, out.oy, out.S, []);
      entry.bytes = this._entryBytes(entry);
      this.cacheBytes += entry.bytes;
      this.textureCache.set(sig, entry);
    }
    entry.lastUsed = this.frame;
    return { sig, entry };
  }

  /**
   * Dos copias de un árbol con la copa inclinada a cada lado. Cada fila se desplaza según su altura,
   * así el pie no se mueve y los píxeles siguen nítidos.
   */
  _swayFrames(entry) {
    const src = entry.texture.source.resource;
    const base = Math.min(src.height, Math.round((8 - entry.offY) * entry.S));
    const amp = Math.max(1, Math.round(entry.S * 0.75));
    return [1, -1].map((side) => {
      const c = document.createElement('canvas');
      c.width = src.width;
      c.height = src.height;
      const ctx = c.getContext('2d');
      for (let y = 0; y < src.height; y++) {
        const dx = side * Math.round(amp * Math.max(0, (base - y) / base) ** 1.3);
        ctx.drawImage(src, 0, y, src.width, 1, dx, y, src.width, 1);
      }
      const t = Texture.from(c);
      t.source.scaleMode = 'nearest';
      return t;
    });
  }

  /** Brisa: los árboles a la vista se mecen, cada uno a su ritmo. */
  _swayTrees(camera) {
    if (camera.zoom < 1) return; // de lejos no se aprecia
    const step = Math.floor(performance.now() / (this.gust > 0.3 ? 210 : 420)); // con viento fuerte, el doble de deprisa
    for (const [key, obj] of this.objects) {
      if (key[0] !== 't' || obj.still || !obj.sprite.renderable || !obj.entry || !obj.entry.pixel) continue;
      const { gx, gy } = obj;
      const entry = obj.entry;
      if (!entry.sway) entry.sway = this._swayFrames(entry);
      const phase = (step + gx * 3 + gy * 5) % 6;
      const texture = phase === 1 ? entry.sway[0] : phase === 4 ? entry.sway[1] : entry.texture;
      if (obj.sprite.texture !== texture) obj.sprite.texture = texture;
    }
  }

  /** Bytes de vídeo de las texturas de una entrada. */
  _entryBytes(entry) {
    let n = 0;
    for (const t of [entry.texture, entry.lotTexture, entry.combinedTexture, entry.glow]) {
      if (!t || t === Texture.EMPTY) continue;
      n += ((t.source && t.source.pixelWidth) || t.width || 0) * ((t.source && t.source.pixelHeight) || t.height || 0) * 4;
    }
    return n;
  }

  _evictTextures() {
    const budget = (CACHE_MB[this.detailMax] || CACHE_MB[1]) * 1048576;
    if (this.textureCache.size <= MAX_TEXTURES && this.cacheBytes <= budget) return;
    const inUse = new Set([...this.objects.values()].map((o) => o.sig));
    const old = [...this.textureCache.entries()]
      .filter(([sig]) => !inUse.has(sig))
      .sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    let n = this.textureCache.size;
    for (const [sig, entry] of old) {
      if (n <= MAX_TEXTURES - 40 && this.cacheBytes <= budget * 0.85) break;
      if (entry.texture !== Texture.EMPTY) entry.texture.destroy(true);
      if (entry.lotTexture) entry.lotTexture.destroy(true);
      if (entry.combinedTexture) entry.combinedTexture.destroy(true);
      if (entry.glow) entry.glow.destroy(true);
      if (entry.sway) entry.sway.forEach((t) => t.destroy(true));
      this.cacheBytes -= entry.bytes || 0;
      this.textureCache.delete(sig);
      n--;
    }
  }

  /**
   * Densidad de detalle de los edificios en pixel art: la que la pantalla puede mostrar con el zoom
   * actual (un píxel de arte ≥ 1,5 píxeles del dispositivo), sin pasar del tope que eligió el jugador.
   * Cambia solo tras unos fotogramas estables, para no hornear durante un gesto de zoom.
   */
  _updateDetail(camera) {
    if (this.frame % 20 === 1) {
      const p = Preferences.get('detail');
      this.detailMax = DETAIL_LEVELS.includes(p) ? p : defaultDetail();
    }
    if (this.detailS > this.detailMax) this.detailS = this.detailMax;
    const dpr = (this.app && this.app.renderer && this.app.renderer.resolution) || 1;
    const want = detailFor(camera.zoom, dpr, this.detailMax);
    if (want === this.detailS) { this.detailPending = want; this.detailVotes = 0; return; }
    if (want !== this.detailPending) { this.detailPending = want; this.detailVotes = 0; }
    if (++this.detailVotes >= 12) this.detailS = want;
  }

  /** Si el juego va a menos de ~22 fps de forma sostenida, baja un nivel el detalle y avisa. */
  _watchPerformance(now) {
    const dt = now - this.lastRender;
    this.lastRender = now;
    if (dt <= 0 || dt > 1000 || document.visibilityState !== 'visible') return;
    this.slowFrames = dt > 45 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
    if (this.slowFrames > 120 && this.detailMax > 1) {
      const lower = this.detailMax === 4 ? 2 : 1;
      Preferences.set('detail', lower);
      this.detailMax = lower;
      this.slowFrames = 0;
      const ui = window.gameInstance && window.gameInstance.ui;
      if (ui && ui.showToast) ui.showToast(`⚠️ El juego iba lento: detalle gráfico bajado a ${lower === 2 ? 'Alto' : 'Estándar'}`);
    }
  }

  // ---------------------------------------------------------------------------
  // Sincronización con la cuadrícula
  // ---------------------------------------------------------------------------

  /** ¿La casilla cae en pantalla o cerca? El margen cubre edificios altos y el arrastre. */
  _inView(gx, gy) {
    const v = this.view;
    if (!v) return true;
    const { x, y } = IsoMath.gridToIso(gx, gy);
    return x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1;
  }

  _updateView(camera) {
    const { width, height } = this.app.screen;
    const z = camera.zoom;
    const x0 = -camera.x / z;
    const y0 = -camera.y / z;
    this.view = { x0: x0 - 128, x1: x0 + width / z + 128, y0: y0 - 64, y1: y0 + height / z + 192 };
  }

  /**
   * @param {boolean} full repasa todo el mapa; si no, solo las casillas a la vista (con una ciudad llena, recorrer
   *   los 88×88 cada pocos fotogramas daba tirones)
   */
  _syncObjects(grid, dayProgress, full = true) {
    const sim = window.gameInstance ? window.gameInstance.simulation : null;
    const seen = new Set();
    const emitters = [];
    const flooded = [];
    const fire = [];
    const sites = []; // obras en curso (barra de avance por fotograma)
    let total = 0;
    let missing = 0;
    let waiting = 0;

    const zoomS = this.detailS;
    const nightNow = isNight(dayProgress) && this.detailMax > 1; // en calidad Normal, sin este repaso
    this.glowLayer.filters = nightNow ? [this.glowMix] : null;
    const n = grid.size;
    for (let gy = -OUTER_TREES; gy < n + OUTER_TREES; gy++) {
      for (let gx = -OUTER_TREES; gx < n + OUTER_TREES; gx++) {
        const inside = gx >= 0 && gy >= 0 && gx < n && gy < n;
        const near = this._inView(gx, gy);
        if (!near && !(full && inside)) continue;
        const tile = inside ? grid.tiles[gy][gx] : this._outside(grid, gx, gy);
        if (!tile) continue;
        // Fuera de la vista se hornea en densidad 1: así Ultra no llena la memoria de vídeo
        this.detailS = near ? zoomS : 1;
        if (tile.flooded) flooded.push(tile);
        if (tile.onFire) fire.push(tile);

        let key = null;
        let sig = null;
        let entry = null;
        let texture = null;
        if (tile.building && tile.building.isRoot) {
          const def = CONFIG.BUILDINGS[tile.building.id];
          if (!def) continue;
          key = `b${gx},${gy}`;
          if (tile.building.construction) sites.push({ b: tile.building, gx, gy });
          const existing = this.objects.get(key);
          ({ sig, entry } = this._entryFor(tile.building, def, dayProgress, sim, true));
          total++;
          if (!entry) {
            if (near) waiting++;
            if (!existing) missing++;
            // Sin presupuesto este fotograma: se mantiene la imagen actual y se reintenta luego
            if (!existing) continue; // aún sin imagen: aparece en cuanto haya tiempo de horneado
            seen.add(key);
            existing.entry.emitters.forEach((e) => emitters.push({ x: existing.sprite.x - existing.entry.offX + e.x, y: existing.sprite.y - existing.entry.offY + e.y, color: e.color, size: e.size, rate: e.rate }));
            continue;
          }
          texture = entry.texture;
        } else if (!tile.building && tile.deco) {
          key = `t${gx},${gy}`;
          ({ sig, entry } = this._treeEntry(gx, gy, tile.deco));
          total++;
          if (!entry) {
            if (near) waiting++;
            if (!this.objects.has(key)) missing++;
            if (this.objects.has(key)) seen.add(key); // conserva la imagen de la estación anterior
            continue;
          }
          texture = entry.texture;
        } else {
          continue;
        }

        seen.add(key);
        const iso = IsoMath.gridToIso(gx, gy);
        let obj = this.objects.get(key);
        if (!obj) {
          const sprite = new Sprite(texture);
          sprite.scale.set(1 / BAKE_SCALE);
          // Orden de dibujo por el centro del edificio (los grandes no tapan a los de delante)
          const b = tile.building;
          sprite.zIndex = (gx + gy + (b ? (b.w && b.h ? (b.w + b.h) / 2 : (b.size || 1)) - 1 : 0)) * 4;
          this.objectLayer.addChild(sprite);
          obj = { sprite, sig: null, gx, gy };
          this.objects.set(key, obj);
        }
        if (key[0] === 't') {
          obj.still = !sways(wildTree(gx, gy, tile.deco).kind); // rocas, barcas y troncos no se mecen
          obj.sprite.tint = tile.locked ? LOCKED_TINT : 0xffffff; // sin comprar: a la sombra, como su suelo
        }
        if (obj.sig !== sig) {
          obj.sprite.texture = texture;
          obj.sprite.scale.set(entry && entry.scale ? entry.scale : 1 / BAKE_SCALE);
          obj.sig = sig;
        }
        const was = obj.entry;
        obj.entry = entry;
        // Capa de suelo de las casas en pixel art (nunca se vuelve translúcida)
        if (entry && entry.lotTexture) {
          if (!obj.lot) {
            obj.lot = new Sprite(entry.lotTexture);
            this.lotLayer.addChild(obj.lot);
          }
          if (obj.lot.texture !== entry.lotTexture) obj.lot.texture = entry.lotTexture;
          obj.lot.scale.set(entry.scale || 1);
          obj.lot.zIndex = (gx + gy) * 4 - 1;
          obj.lot.visible = true;
          obj.lot.position.set(Math.round((iso.x + entry.offX) * entry.S) / entry.S, Math.round((iso.y + entry.offY) * entry.S) / entry.S);
        } else if (obj.lot) {
          obj.lot.visible = false;
        }
        if (entry && entry.glow) {
          if (!obj.glow) {
            obj.glow = new Sprite(entry.glow);
            obj.glow.blendMode = 'add';
            this.glowLayer.addChild(obj.glow);
          }
          if (obj.glow.texture !== entry.glow) obj.glow.texture = entry.glow;
          this._softenGlow(entry.glow);
          obj.glow.visible = true;
          obj.glow.zIndex = obj.sprite.zIndex + 0.1;
          obj.glow.position.set(Math.round(iso.x + entry.offX) - entry.glowMargin, Math.round(iso.y + entry.offY) - entry.glowMargin);
        } else if (obj.glow) {
          obj.glow.visible = false;
        }
        const hides = nightNow && entry && entry.pixel && key[0] === 'b' && tile.building.id !== 'road' && near;
        if (hides && !obj.dark) {
          obj.dark = new Sprite(entry.texture);
          obj.dark.tint = 0;
          obj.dark.zIndex = obj.sprite.zIndex;
          this.glowLayer.addChild(obj.dark);
        }
        if (obj.dark) {
          obj.dark.visible = hides;
          if (hides) {
            if (obj.dark.texture !== entry.texture) obj.dark.texture = entry.texture;
            obj.dark.scale.set(entry.scale || 1);
            obj.dark.position.set(Math.round((iso.x + entry.offX) * entry.S) / entry.S, Math.round((iso.y + entry.offY) * entry.S) / entry.S);
          }
        }
        if (entry && entry.pixel) {
          const [jx, jy] = key[0] === 't' ? wildOffset(gx, gy) : NO_OFFSET;
          obj.sprite.position.set(Math.round((iso.x + jx + entry.offX) * entry.S) / entry.S, Math.round((iso.y + jy + entry.offY) * entry.S) / entry.S);
          if (obj.lot && key[0] === 't') obj.lot.position.copyFrom(obj.sprite.position);
          entry.emitters.forEach((e) => emitters.push({ x: iso.x + e.x, y: iso.y + e.y, color: e.color, size: e.size, rate: e.rate }));
          if (key[0] === 'b' && tile.building.id !== 'road' && !tile.building.construction) {
            const [w, h] = [tile.building.w || tile.building.size || 1, tile.building.h || tile.building.size || 1];
            obj.footX = iso.x + (w - h) * 8;
            obj.footY = iso.y + (w + h) * 4;
            this.wreckLife.see(key, obj, damageTier(tile.building), was, Math.max(w, h), near);
          } else if (key[0] === 'b') obj.tier = undefined;
        } else {
          obj.sprite.position.set(iso.x + entry.offX, iso.y + entry.offY);
          entry.emitters.forEach((e) => emitters.push({ x: iso.x + e.x, y: iso.y + e.y, color: e.color, size: e.size }));
        }
      }
    }

    this.detailS = zoomS;

    for (const [key, obj] of this.objects) {
      if (!seen.has(key) && (full || this._inView(obj.gx, obj.gy))) {
        obj.sprite.destroy();
        if (obj.lot) obj.lot.destroy();
        if (obj.glow) obj.glow.destroy();
        if (obj.dark) obj.dark.destroy();
        this.objects.delete(key);
      }
    }
    this.emitters = emitters;
    this.dynamicTiles = { flooded, fire };
    this.sites = sites;
    this.left = { total: full ? total : this.left.total, missing: full ? missing : this.left.missing, near: waiting };
    if (full) this._evictTextures();
  }

  /** Árbol o roca de los alrededores del mapa (outskirts.js); se calcula una vez por partida. */
  _outside(grid, gx, gy) {
    if (!this.outside || this.outside.grid !== grid || this.outside.seed !== grid.worldSeed) this.outside = { grid, seed: grid.worldSeed, tiles: new Map() };
    const { tiles } = this.outside;
    const k = (gy + 64) * 1024 + gx + 64;
    let t = tiles.get(k);
    if (t === undefined) tiles.set(k, t = outsideTile(grid, gx, gy));
    return t;
  }

  /** Cuánto queda por dibujar del mapa: `done` de 0 a 1 y `ready` cuando ya se puede entrar. */
  loadProgress() {
    const { total, missing, near } = this.left;
    if (!this.ready) return { done: 0, ready: false };
    const ground = this.terrain.has(this.lastGrid);
    const grass = this.terrainHD.missing;
    const work = total + near + grass || 1;
    return { done: (1 - (missing + near + grass) / work) * (ground ? 1 : 0.9), ready: ground && !missing && !near && !grass && !this.pending.size };
  }

  /**
   * Deja de dibujar lo que no cae en pantalla: la GPU recibe solo las piezas a la vista y, al moverse
   * coches y personas, Pixi reordena unos cientos de piezas en vez de varios miles.
   */
  _cull() {
    const v = this.view;
    const x0 = v.x0 + 128 - CULL_PAD; // la vista exacta, sin el margen con que se hornea
    const x1 = v.x1 - 128 + CULL_PAD;
    const y0 = v.y0 + 64 - CULL_PAD;
    const y1 = v.y1 - 192 + CULL_PAD;
    for (const obj of this.objects.values()) {
      const s = obj.sprite;
      const t = s.texture;
      const on = s.x < x1 && s.y < y1 && s.x + t.width * s.scale.x > x0 && s.y + t.height * s.scale.y > y0;
      if (s.renderable !== on) s.renderable = on;
      const { lot, glow, dark } = obj;
      if (lot && lot.renderable !== on) lot.renderable = on;
      if (glow && glow.renderable !== on) glow.renderable = on;
      if (dark && dark.renderable !== on) dark.renderable = on;
    }
  }

  // ---------------------------------------------------------------------------
  // Transparencia de los edificios que tapan la obra que se coloca (ver occlusion.js)
  // ---------------------------------------------------------------------------

  _updateFadeTargets(grid, ghostState) {
    const fades = placementFades(grid, ghostState);
    if (!fades.size && !this.fading) return; // lo normal: nada translúcido ni volviendo a su sitio
    this.fading = true;
    for (const [key, obj] of this.objects) obj.fadeTarget = fades.has(key) ? FADE.ALPHA : 1;
  }

  /** Acerca el alfa de cada edificio a su objetivo, un poco por fotograma. */
  _applyFades() {
    if (!this.fading) return;
    let left = false;
    for (const obj of this.objects.values()) {
      const target = obj.fadeTarget === undefined ? 1 : obj.fadeTarget;
      const a = obj.sprite.alpha;
      if (target < 1 || a !== target) left = true;
      if (a === target) continue;
      obj.sprite.alpha = Math.abs(a - target) < 0.01 ? target : a + (target - a) * FADE.SPEED;
    }
    this.fading = left;
  }

  // ---------------------------------------------------------------------------
  // Capas dinámicas
  // ---------------------------------------------------------------------------

  _drawEffects() {
    const g = this.effectLayer;
    g.clear();
    // Barras de avance de las obras
    const game = window.gameInstance;
    for (const s of this.sites || []) {
      if (!game) break;
      const r = this.painter.constructionBarRect(s.b, s.gx, s.gy);
      const p = game.constructionProgress(s.b);
      g.rect(r.x - 2, r.y - 2, r.w + 4, r.h + 4).fill({ color: 0x0f172a, alpha: 0.85 });
      g.rect(r.x, r.y, r.w, r.h).fill({ color: 0x334155 });
      if (p > 0) g.rect(r.x, r.y, r.w * p, r.h).fill({ color: 0xf59e0b });
    }
    const zone = landingZone(game && game.simulation && game.simulation.crisis, this.animationTick);
    this.zoneMark.clear();
    if (zone) this.zoneMark.poly(zone.pts).fill({ color: 0xef4444, alpha: zone.alpha });

    // Inundación: agua turbia con ondas y restos flotando
    const flooded = this.dynamicTiles.flooded;
    this._fxPool(this.floodSprites, this.floodLayer, flooded.length);
    const wave = Math.floor(this.animationTick * 2);
    flooded.forEach((t, i) => {
      const s = this.floodSprites[i];
      const { x, y } = IsoMath.gridToIso(t.gx, t.gy);
      s.texture = this.floodTex[(t.gx * 7 + t.gy * 13) % 3][(wave + t.gx + t.gy) % 2];
      s.position.set(x - 16, y + 1);
    });

    // Incendios: llamas animadas sobre el edificio, humo negro y chispas
    const fire = this.dynamicTiles.fire;
    this._fxPool(this.fireSprites, this.fxLayer, fire.length);
    const f = Math.floor(this.animationTick * 7);
    fire.forEach((t, i) => {
      const s = this.fireSprites[i];
      const lift = fireLift(t.building && (CONFIG.BUILDINGS[t.building.id] || {}).height);
      const { x, y } = IsoMath.gridToIso(t.gx + 0.5, t.gy + 0.5);
      s.texture = this.fireTex[(f + i) % 4];
      s.position.set(x - FLAME.OX, y - lift - FLAME.OY);
      if (Math.random() < 0.35 * this.frameScale) this._spawnParticle(x + (Math.random() - 0.5) * 10, y - lift - 26, (Math.random() - 0.5) * 0.4, -0.7 - Math.random() * 0.4, 4 + Math.random() * 2, 0.75, 0x2b2b30);
      if (Math.random() < 0.2 * this.frameScale) this._spawnParticle(x + (Math.random() - 0.5) * 8, y - lift - 20, (Math.random() - 0.5) * 0.6, -1 - Math.random() * 0.6, 1.2, 0.9, 0xfb923c);
    });
  }

  /** Señal que late y balizas que parpadean en los edificios a punto de caer: se ven de lejos y de noche. */
  _drawDanger() {
    const list = [];
    const lamps = [];
    for (const obj of this.wreckLife.unstable.values()) {
      const d = obj.entry && obj.entry.danger;
      if (!d || !obj.sprite.visible) continue;
      const [x, y] = [obj.homeX - obj.entry.offX, obj.sprite.y - obj.entry.offY];
      const t = this.animationTick * 2 + (obj.seed || 0);
      d.lamps.forEach(([a, b], i) => lamps.push({ tex: this.beaconTex[Math.floor(t + i) % 2], x: x + a, y: y + b, k: 1, alpha: 1, z: obj.sprite.zIndex + 0.01 })); // con su edificio: lo de delante las tapa
      const beat = Math.floor(t * 2) % 4;
      list.push({ tex: this.dangerTex, x: x + d.sign[0], y: y + d.sign[1] - (beat === 1 ? 1 : beat === 2 ? 2 : beat === 3 ? 1 : 0), k: this.world.scale.x < 1.1 ? 1.5 : 1, alpha: beat === 0 ? 0.85 : 1 });
    }
    this._fxPool(this.dangerSprites, this.dangerLayer, list.length);
    this._fxPool(this.beaconSprites, this.objectLayer, lamps.length);
    [...list, ...lamps].forEach((q, i) => {
      const s = i < list.length ? this.dangerSprites[i] : this.beaconSprites[i - list.length];
      if (q.z !== undefined && s.zIndex !== q.z) s.zIndex = q.z;
      s.texture = q.tex;
      s.anchor.set(0.5);
      s.scale.set(q.k / 2);
      s.position.set(q.x, q.y);
      s.alpha = q.alpha;
    });
  }

  /** Reserva `n` sprites de efecto en la capa (los sobrantes se ocultan). */
  _fxPool(list, layer, n) {
    while (list.length < n) {
      const s = new Sprite(Texture.EMPTY);
      s.scale.set(0.5); // texturas a densidad 2
      layer.addChild(s);
      list.push(s);
    }
    list.forEach((s, i) => { s.visible = i < n; });
  }

  /** Bocanada del tamaño que toca a una partícula de humo (crece al subir). */
  _puffLook(s) {
    const { size, scale } = puffFor(s.size * 2);
    const fine = this.detailS >= 4;
    const tex = (fine ? this.puffFine : this.puffTex)[size];
    if (s.texture !== tex) s.texture = tex;
    s.scale.set(scale / (fine ? 4 : 2));
  }

  /** Imagen del edificio que se derrumba: baja recortada por el suelo sobre los escombros ya puestos. */
  _sinkGhost(obj, entry) {
    const none = { move() {}, end() {} };
    if (!entry || !entry.texture || !entry.texture.source || entry.texture === obj.sprite.texture) return none;
    const { width: w, height: h } = entry.texture;
    const cut = new Texture({ source: entry.texture.source, frame: new Rectangle(0, 0, w, h) });
    const s = new Sprite(cut);
    s.scale.set(entry.scale || 1);
    s.zIndex = obj.sprite.zIndex + 0.05;
    this.objectLayer.addChild(s);
    const [x, y] = [obj.homeX - obj.entry.offX + entry.offX, obj.sprite.y - obj.entry.offY + entry.offY];
    return {
      move: (down, dx, alpha) => {
        entry.lastUsed = this.frame; // que no se libere mientras cae
        const gone = Math.min(h - 2, Math.round(down * h * 0.62));
        cut.frame.height = h - gone;
        cut.updateUvs();
        cut.orig.height = h - gone;
        s.onViewUpdate && s.onViewUpdate();
        s.position.set(x + dx, y + gone * (entry.scale || 1));
        s.alpha = alpha;
      },
      end: () => { s.destroy(); cut.destroy(false); },
    };
  }

  /** Un edificio a la vista se viene abajo: retumba y tiembla la cámara (una vez, aunque caigan varios). */
  _onCollapse() {
    const game = window.gameInstance;
    if (!game || this.frame - (this.lastFall || -99) < 30) return;
    this.lastFall = this.frame;
    if (game.camera && game.camera.triggerShake) game.camera.triggerShake(7);
    if (game.audio && game.audio.play) game.audio.play('collapse');
  }

  _spawnParticle(x, y, vx, vy, size, alpha, tint) {
    if (this.particles.length >= MAX_PARTICLES) return;
    const s = this._particlePool && this._particlePool.length ? this._particlePool.pop() : new Sprite(this.puffTex[0]);
    s.anchor.set(0.5);
    s.position.set(x, y);
    s.tint = tint;
    s.alpha = alpha;
    s.vx = vx;
    s.vy = vy;
    s.size = size;
    this._puffLook(s);
    s.visible = true;
    this.particleLayer.addChild(s);
    this.particles.push(s);
  }

  _updateParticles() {
    // Humo de chimeneas (misma probabilidad que el dibujo original)
    for (const e of this.emitters) {
      if (Math.random() < (e.rate || 0.28) * this.frameScale) {
        const [r, gr, b] = String(e.color || '120, 113, 108').split(',').map((n) => parseInt(n, 10));
        this._spawnParticle(e.x, e.y, (Math.random() - 0.5) * 0.3 + 0.5, -0.7 - Math.random() * 0.5,
          e.size ? e.size * (1 + Math.random() * 0.6) : 4 + Math.random() * 4, e.size ? 0.45 : 0.65, (r << 16) | (gr << 8) | b);
      }
    }
    this._particlePool = this._particlePool || [];
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const s = this.particles[i];
      const k = this.frameScale;
      s.x += s.vx * k;
      s.y += s.vy * k;
      s.alpha -= 0.015 * k;
      s.size += 0.08 * k;
      this._puffLook(s);
      if (s.alpha <= 0) {
        this.particleLayer.removeChild(s);
        this.particles.splice(i, 1);
        this._particlePool.push(s);
      }
    }
  }

  /** Guarda la imagen de una criatura; las que llevan más tiempo sin usarse dejan sitio. */
  _keepCreature(key, e) {
    e.bytes = e.texture.width * e.texture.height * 4;
    this.creatureCache.set(key, e);
    this.creatureBytes += e.bytes;
    const budget = CREATURE_MB[this.detailMax] * 1048576;
    const inUse = new Set([...this.creatureSprites.values()].map((s) => s.texture));
    for (const [k, old] of this.creatureCache) {
      if (this.creatureBytes <= budget) break;
      if (old === e || inUse.has(old.texture)) continue;
      this.creatureCache.delete(k);
      this.creatureBytes -= old.bytes;
      old.texture.destroy(true);
      if (old.glow) old.glow.destroy(true);
    }
  }

  /** Criaturas en movimiento y las piezas de sus zonas: lodo, vallas y diques. */
  _drawCreatures(grid, dayProgress) {
    const game = window.gameInstance;
    const sim = game && game.simulation;
    if (!sim) return;
    const night = isNight(dayProgress);
    const S = this.detailS;
    const stopped = sim.isPaused || sim.speed === 0;
    const actors = this.creatures.update(stopped ? 0 : this.frameScale / 60, {
      grid, threats: sim.threats, crisis: sim.crisis, remains: sim.remains, daySeconds: (game.currentTickInterval || CONFIG.SIMULATION.TICK_INTERVAL_MS) / 1000,
    });
    const alive = new Set();
    let waiting = [...this.pending.keys()].filter((k) => k.startsWith('k|')).length;
    for (const a of actors) {
      alive.add(a.id);
      let s = this.creatureSprites.get(a.id);
      if (!s) {
        s = new Sprite(Texture.EMPTY);
        this.objectLayer.addChild(s);
        this.creatureSprites.set(a.id, s);
      }
      const jobs = creatureJobs(a, night, this.workers ? S : 1);
      const e = this.creatureCache.get(jobs[0].key);
      if (e) {
        this.creatureCache.delete(jobs[0].key); // pasa a ser la más reciente
        this.creatureCache.set(jobs[0].key, e);
        s.texture = e.texture;
        s.art = e;
      }
      // Mientras llega una imagen sigue la anterior; las próximas se piden ya
      // (pocas a la vez, para no dejar a los edificios sin sitio en la cola)
      if (this.workers) {
        for (const j of jobs) {
          if (waiting >= MAX_CREATURE_JOBS) break;
          if (this.creatureCache.has(j.key) || this.badSigs.has(j.key) || this.pending.has(j.key)) continue;
          this._requestBake(j.key, { kind: 'creature', params: j.params });
          if (this.pending.has(j.key)) waiting++;
        }
      }
      if (!this.workers && !e && this.frame % 4 === 0) {
        const out = renderCreature(jobs[0].params);
        const texture = Texture.from(out.canvas.toCanvas());
        texture.source.scaleMode = 'nearest';
        this._keepCreature(jobs[0].key, { texture, ox: out.ox, oy: out.oy, S: out.S, glow: this._glowTexture(out.glow), glowMargin: out.glow ? out.glow.margin : 0 });
      }
      if (!s.art) continue;
      const p = IsoMath.gridToIso(a.x, a.y);
      s.alpha = Math.max(0, a.alpha);
      s.scale.set(1 / s.art.S);
      s.position.set(Math.round((p.x - s.art.ox) * s.art.S) / s.art.S, Math.round((p.y - s.art.oy) * s.art.S) / s.art.S);
      s.zIndex = (a.x + a.y - 1) * 4 + 0.5;
      // Ojos, lava y esporas lucen de noche por encima de la oscuridad
      const lit = s.art.glow && this.glowLayer.visible;
      if (lit && !s.lamp) {
        s.lamp = new Sprite(s.art.glow);
        s.lamp.blendMode = 'add';
        this.glowLayer.addChild(s.lamp);
      }
      if (s.lamp) {
        s.lamp.visible = !!lit;
        if (lit) {
          if (s.lamp.texture !== s.art.glow) s.lamp.texture = s.art.glow;
          this._softenGlow(s.art.glow);
          s.lamp.alpha = s.alpha;
          s.lamp.position.set(s.position.x - s.art.glowMargin, s.position.y - s.art.glowMargin);
          s.lamp.zIndex = s.zIndex + 0.05;
        }
      }
      // el golpe levanta polvo
      if (a.action === 'slam' && a.frame === 5 && s.lastFrame !== 5) {
        for (let i = 0; i < 7; i++) this._spawnParticle(p.x + (Math.random() - 0.5) * 30 * a.scale, p.y + 6 * a.scale + (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 0.9, -0.25 - Math.random() * 0.3, 3 + Math.random() * 3, 0.55, 0xb8a98c);
      }
      s.tint = a.hurt > 0 ? 0xffd2c4 : 0xffffff;
      s.lastFrame = a.frame;
    }
    this._drawSquads(grid, sim, stopped, night, S);
    for (const [id, s] of this.creatureSprites) {
      if (alive.has(id)) continue;
      if (s.lamp) s.lamp.destroy();
      s.destroy();
      this.creatureSprites.delete(id);
    }

    const q = Math.max(2, S);
    const beat = Math.floor(this.animationTick * 0.9);
    let ooze = 0;
    let fence = 0;
    for (const piece of threatPieces(sim.threats)) {
      const list = piece.ground ? this.oozeSprites : this.fenceSprites;
      const i = piece.ground ? ooze++ : fence++;
      if (!list[i]) {
        list[i] = new Sprite(Texture.EMPTY);
        (piece.ground ? this.hazardLayer : this.objectLayer).addChild(list[i]);
      }
      const frame = piece.ground ? (beat + piece.v) % 4 : piece.v === 0 ? beat % 2 : 0;
      const key = `${piece.kind}|${piece.v}|${frame}|${q}`;
      let t = this.pieceTex.get(key);
      if (!t) {
        const art = threatPiece(piece.kind, piece.v, frame, q);
        t = { texture: Texture.from(art.canvas.toCanvas()), ox: art.ox, oy: art.oy };
        t.texture.source.scaleMode = 'nearest';
        this.pieceTex.set(key, t);
      }
      const p = IsoMath.gridToIso(piece.x, piece.y);
      list[i].texture = t.texture;
      list[i].visible = true;
      list[i].scale.set(1 / q);
      list[i].position.set(p.x - t.ox, p.y - t.oy);
      list[i].zIndex = (piece.x + piece.y) * 4 + 0.25;
    }
    for (let i = ooze; i < this.oozeSprites.length; i++) this.oozeSprites[i].visible = false;
    for (let i = fence; i < this.fenceSprites.length; i++) this.fenceSprites[i].visible = false;
  }

  /** Equipos de asalto, limpieza y cuarentena: figuras, vehículos, trazadoras y humo (squads.js). */
  _drawSquads(grid, sim, stopped, night, S) {
    const { units, dots, floor, bang } = this.squads.update(stopped ? 0 : Math.min(0.1, this.frameScale / 60), {
      grid, crisis: sim.crisis, threats: sim.threats, actors: this.creatures.actors, now: sim.now, daySeconds: (window.gameInstance.currentTickInterval || CONFIG.SIMULATION.TICK_INTERVAL_MS) / 1000,
      dangers: window.gameInstance.dangers, bad: sim.weather.effects().street < 0.5,
    });
    const alive = new Set();
    let made = 0;
    for (const u of units) {
      alive.add(u.id);
      let s = this.squadSprites.get(u.id);
      if (!s) {
        s = new Sprite(Texture.EMPTY);
        (u.ground ? this.hazardLayer : this.objectLayer).addChild(s);
        this.squadSprites.set(u.id, s);
      }
      const key = squadKey(u.art, night, S);
      let e = this.squadTex.get(key);
      if (!e && made < 2) { // pocas imágenes nuevas por fotograma; mientras, sigue la anterior
        made++;
        const art = squadArt(u.art, night, S);
        const c = document.createElement('canvas');
        c.width = art.w;
        c.height = art.h;
        c.getContext('2d').putImageData(new ImageData(art.data, art.w, art.h), 0, 0);
        e = { texture: Texture.from(c), ox: art.ox, oy: art.oy, w: art.w / art.S, S: art.S };
        e.texture.source.scaleMode = 'nearest';
        this.squadTex.set(key, e);
      }
      if (e) { s.texture = e.texture; s.art = e; }
      if (!s.art) continue;
      const { ox, oy, S: d } = s.art;
      const p = IsoMath.gridToIso(u.x, u.y);
      const flip = u.flip ? -1 : 1;
      s.alpha = u.alpha;
      s.scale.set(flip / d, 1 / d);
      s.position.set(Math.round((p.x - ox * flip) * d) / d, Math.round((p.y - (u.lift || 0) - oy) * d) / d);
      s.zIndex = u.sky ? 9000 + u.sky : (u.x + u.y - 0.125) * 4;
    }
    for (const [id, s] of this.squadSprites) {
      if (alive.has(id)) continue;
      s.destroy();
      this.squadSprites.delete(id);
    }
    if (floor.length !== this.floorCount) { // solo cambia cuando se tiende o se recoge una manguera
      this.floorCount = floor.length;
      this.squadFloor.clear();
      for (const color of new Set(floor.map((q) => q.color))) {
        for (const q of floor) if (q.color === color) this.squadFloor.rect(q.x, q.y, q.w, q.h);
        this.squadFloor.fill({ color });
      }
    }
    for (const [g, glow] of [[this.squadDots, false], [this.squadLines, true]]) {
      g.clear();
      const byColor = new Map(); // un solo relleno por color
      for (const q of dots) {
        if (!!q.glow !== glow) continue;
        if (!byColor.has(q.color)) byColor.set(q.color, []);
        byColor.get(q.color).push(q);
      }
      for (const [color, list] of byColor) {
        for (const q of list) g.rect(q.x, q.y, q.w, q.h);
        g.fill({ color });
      }
    }
    const v = this.view;
    const audio = window.gameInstance && window.gameInstance.audio;
    if (bang && audio && audio.playSalvo && v && bang.x > v.x0 && bang.x < v.x1 && bang.y > v.y0 && bang.y < v.y1) audio.playSalvo();
  }

  /** Hojas, copos, mariposas, luciérnagas, pájaros y destellos de ventana, solo de cerca. */
  _updateAmbient(camera, dayProgress) {
    if (camera.zoom >= 1.2 && (this.frame % 60 === 0 || !this.glintSpots)) {
      this.glintSpots = [];
      for (const obj of this.objects.values()) {
        const { entry, sprite } = obj;
        if (!entry || !entry.glints || !entry.glints.length || !sprite) continue;
        for (const g of entry.glints) this.glintSpots.push({ x: sprite.x - entry.offX + g.x, y: sprite.y - entry.offY + g.y });
      }
    }
    // la vista exacta, sin el margen con que se hornean los edificios
    const { width, height } = this.app.screen;
    const x0 = -camera.x / camera.zoom;
    const y0 = -camera.y / camera.zoom;
    const view = { x0, y0, x1: x0 + width / camera.zoom, y1: y0 + height / camera.zoom };
    this.ambient.update(this.frameScale, view, { look: this.qLook, night: isNight(dayProgress), zoom: camera.zoom, glints: this.glintSpots, meadow: this._meadow });
  }

  /**
   * Coches y peatones del tráfico en pixel art. Van en la misma capa que los edificios, ordenados por
   * profundidad: un edificio tapa al coche que pasa por detrás. Las figuras se dibujan al vuelo y se
   * guardan (las iguales comparten imagen).
   */
  _drawVehicles(grid, dayProgress) {
    const agents = grid.vehicles || [];
    const night = isNight(dayProgress);
    const S = this.detailS;
    if (this.agentCache.size > 900) {
      for (const s of this.agentGlows) s.texture = Texture.EMPTY;
      for (const e of this.agentCache.values()) {
        e.texture.destroy(true);
        if (e.glow) e.glow.destroy(true);
        StreetLight.free(e);
      }
      this.agentCache.clear();
    }
    while (this.agentSprites.length < agents.length) {
      const s = new Sprite(Texture.EMPTY);
      s.light = {}; // su luz de noche (street-light.js)
      this.objectLayer.addChild(s);
      this.agentSprites.push(s);
    }
    let lit = 0; // halos de los faros
    const v = this.view;
    let drawn = false; // sin trabajadores, un coche nuevo por fotograma como mucho
    this.agentSprites.forEach((s, i) => {
      const a = agents[i];
      const far = a && v && (a.x < v.x0 - 24 || a.x > v.x1 + 24 || a.y < v.y0 - 24 || a.y > v.y1 + 24);
      const show = !!a && !a.inside && !far; // dentro de un edificio lo dibuja city-life.js
      if (s.visible !== show) s.visible = show;
      if (!show) { StreetLight.off(s.light); return; }
      let key = agentKey(a, night, this.qLook, S);
      let e = this.agentCache.get(key);
      let q = S;
      if (!e && a.kind === 'car' && S > 1) {
        // los coches con carrocería modelada se hornean aparte; hasta que llegan, la figura sencilla
        const waiting = this.workers && !this.badSigs.has(key);
        if (waiting) this._requestBake(key, { kind: 'vehicle', params: vehicleParams(a, night, this.qLook, S) });
        if (waiting || drawn) {
          q = 1;
          key = agentKey(a, night, this.qLook, q);
          e = this.agentCache.get(key);
        } else drawn = true;
      }
      if (!e) {
        const out = renderAgent(a, night, this.qLook, q);
        const texture = Texture.from(out.canvas.toCanvas());
        texture.source.scaleMode = 'nearest';
        const glow = night && a.kind === 'car' && a.state !== 'parked' ? nightGlow([out.canvas]) : null;
        e = { texture, ox: out.ox, oy: out.oy, S: out.S, glow: this._glowTexture(glow), glowMargin: glow ? glow.margin : 0, px: { data: out.canvas.data, w: out.canvas.pw, h: out.canvas.ph } };
        this.agentCache.set(key, e);
      }
      if (e.glow && this.glowLayer.visible) {
        let h = this.agentGlows[lit];
        if (!h) {
          h = new Sprite(e.glow);
          h.blendMode = 'add';
          this.glowLayer.addChild(h);
          this.agentGlows.push(h);
        }
        if (h.texture !== e.glow) h.texture = e.glow;
        this._softenGlow(e.glow);
        h.visible = true;
        h.position.set(a.x - e.ox - e.glowMargin, a.y - e.oy - e.glowMargin);
        h.zIndex = a.z === undefined ? (a.px + a.py) * 4 - 0.4 : a.z + 0.02;
        lit++;
      }
      if (s.texture !== e.texture) s.texture = e.texture;
      s.scale.set(1 / e.S);
      s.position.set(Math.round((a.x - e.ox) * e.S) / e.S, Math.round((a.y - e.oy) * e.S) / e.S);
      s.zIndex = a.z === undefined ? (a.px + a.py) * 4 - 0.5 : a.z; // justo antes de un edificio de la misma profundidad; en su parcela, delante
      s.alpha = a.alpha === undefined ? 1 : a.alpha;
      if (a.kind === 'walker') this.heads.push({ x: a.x, y: a.y, z: s.zIndex / 4, seed: a.seed, alpha: s.alpha, flip: a.seed % 2 === 0 });
      if (!this.streetLight.on || !e.px) StreetLight.off(s.light);
      else if (s.lightOf === a && s.lightArt === e && (this.frame + i) % 3) StreetLight.follow(s.light, s, a.x, a.y);
      else {
        s.lightOf = a;
        s.lightArt = e;
        this.streetLight.cast(s, e, () => e.px, { x: a.x, y: a.y, z: s.zIndex, size: a.kind === 'car' ? 1.7 : 1, self: a }, s.light);
      }
    });
    for (let i = lit; i < this.agentGlows.length; i++) this.agentGlows[i].visible = false;
  }

  /** Semáforos a la vista con la luz que toca (signals.js), ordenados por profundidad con coches y peatones. */
  _drawSignals(grid, dayProgress) {
    const night = isNight(dayProgress);
    const v = this.view;
    const S = this.detailS >= 4 ? 4 : 1;
    let n = 0;
    const texture = (key, canvas, mode) => {
      let t = this.signalTex.get(key);
      if (!t) {
        t = Texture.from(canvas);
        t.source.scaleMode = mode;
        this.signalTex.set(key, t);
      }
      return t;
    };
    for (const { gx, gy, mask } of (v && grid.junctions) || []) {
      const iso = IsoMath.gridToIso(gx, gy);
      if (iso.x < v.x0 - 40 || iso.x > v.x1 + 40 || iso.y < v.y0 - 40 || iso.y > v.y1 + 24) continue;
      for (const pole of polesOf(mask)) {
        const light = lightOf(gx, gy, pole.axis);
        const foot = footOf(pole);
        const p = signalPost(light, S, pole.arm);
        let s = this.signalSprites[n];
        if (!s) {
          s = { post: new Sprite(Texture.EMPTY), halo: new Sprite(Texture.EMPTY), line: new Sprite(Texture.EMPTY), shine: new Sprite(Texture.EMPTY) };
          s.halo.blendMode = s.shine.blendMode = 'add';
          this.objectLayer.addChild(s.post, s.line);
          this.glowLayer.addChild(s.shine, s.halo);
          this.signalSprites.push(s);
        }
        n++;
        const [x, y] = [iso.x + foot.x, iso.y + foot.y];
        s.post.texture = texture(p.key, p.canvas, 'nearest');
        s.post.scale.set(1 / S);
        s.post.position.set(x - p.ox, y - p.oy);
        s.post.zIndex = (gx + gy + foot.depth) * 4 - 0.5;
        s.post.visible = true;
        const strip = signalLine(light, S, pole.arm);
        const at = lineOf(pole);
        s.line.texture = texture(strip.key, strip.canvas, 'nearest');
        s.line.scale.set(1 / S);
        s.line.position.set(iso.x + at.x - strip.ox, iso.y + at.y - strip.oy);
        s.line.zIndex = (gx + gy + at.depth - 1) * 4; // en el suelo: por debajo de los coches que esperan
        s.line.visible = true;
        s.halo.visible = night;
        s.shine.visible = night && !covered(grid.vehicles, gx, gy, at);
        if (night) { // la línea también brilla
          s.shine.texture = s.line.texture;
          s.shine.alpha = light === 'red' ? 1 : 0.7; // el rojo alumbra menos: se iguala
          s.shine.scale.copyFrom(s.line.scale);
          s.shine.position.copyFrom(s.line.position);
          s.shine.zIndex = s.line.zIndex;
          s.halo.texture = texture(light, signalGlow(light), 'linear');
          const glow = glowAt(light, pole.arm);
          s.halo.position.set(x + glow.x - 7, y + glow.y - 7);
          s.halo.zIndex = s.post.zIndex + 0.1;
        }
      }
    }
    for (let i = n; i < this.signalSprites.length; i++) for (const part of Object.values(this.signalSprites[i])) part.visible = false;
  }

  /** Plan de una zona recreativa: huella roja o verde y el diseño ya terminado en translúcido. */
  _drawZonePlan(g, plan) {
    const z = plan.zone;
    const tw = CONFIG.CANVAS.TILE_WIDTH;
    const th = CONFIG.CANVAS.TILE_HEIGHT;
    const o = IsoMath.gridToIso(z.gx, z.gy);
    const P = (u, v) => [o.x + (u - v) * (tw / 2), o.y + (u + v) * (th / 2)];
    g.poly([...P(0, 0), ...P(z.w, 0), ...P(z.w, z.h), ...P(0, z.h)])
      .fill({ color: plan.valid ? 0x4ade80 : 0xef4444, alpha: plan.valid ? 0.35 : 0.45 })
      .stroke({ color: plan.valid ? 0x22c55e : 0xef4444, width: 2 });

    this.planSprites = this.planSprites || [];
    while (this.planSprites.length < 1) {
      const s = new Sprite(Texture.EMPTY);
      s.alpha = 0.72;
      s.scale.set(1 / BAKE_SCALE);
      this.ghostLayer.addChild(s);
      this.planSprites.push(s);
    }
    this.planSprites.forEach((s, i) => { s.visible = i === 0 && plan.valid; });
    if (!plan.valid) return;
    const def = CONFIG.BUILDINGS.recreation_zone;
    const mock = { id: def.id, level: 1, size: Math.max(z.w, z.h), w: z.w, h: z.h, zone: z, isRoot: true, damage: 0 };
    const { entry } = this._entryFor(mock, def, 0.4, null);
    const s = this.planSprites[0];
    s.texture = entry.texture;
    s.position.set(o.x + entry.offX, o.y + entry.offY);
  }

  _drawGhost(grid, ghost) {
    const g = this.ghostGraphics;
    g.clear();
    const active = showsGhost(ghost);
    this.ghostLayer.visible = active;
    if (!active) return;

    const def = CONFIG.BUILDINGS[ghost.buildingId];
    if (!def) return;
    const tw = CONFIG.CANVAS.TILE_WIDTH;
    const th = CONFIG.CANVAS.TILE_HEIGHT;
    const bSize = def.size || 1;
    this.planSprites = this.planSprites || [];

    // Construcción por área: casillas marcadas y los edificios planificados
    if (ghost.area) {
      this.ghostSprite.visible = false;
      const plan = ghost.plan || { items: [] };
      if (plan.zone) {
        this._drawZonePlan(g, plan);
        return;
      }
      const covered = new Set();
      for (const it of plan.items) {
        for (let dy = 0; dy < it.size; dy++) for (let dx = 0; dx < it.size; dx++) covered.add(`${it.gx + dx},${it.gy + dy}`);
      }
      const { gx0, gy0, gx1, gy1 } = plan.line || ghost.area; // la carretera solo marca su tramo recto
      for (let y = Math.min(gy0, gy1); y <= Math.max(gy0, gy1); y++) {
        for (let x = Math.min(gx0, gx1); x <= Math.max(gx0, gx1); x++) {
          const t = grid.getTile(x, y);
          if (t && t.building) continue; // carreteras y edificios existentes se quedan tal cual
          const { x: px, y: py } = IsoMath.gridToIso(x, y);
          const ok = covered.has(`${x},${y}`);
          g.poly([px, py, px + tw / 2, py + th / 2, px, py + th, px - tw / 2, py + th / 2])
            .fill({ color: ok ? 0x4ade80 : 0xfacc15, alpha: ok ? 0.4 : 0.18 })
            .stroke({ color: ok ? 0x22c55e : 0xfacc15, alpha: 0.7, width: 1.5 });
        }
      }
      const items = [...plan.items].sort((a, b) => (a.gx + a.gy) - (b.gx + b.gy));
      const planned = new Set(items.filter((it) => it.id === 'road').map((it) => `${it.gx},${it.gy}`));
      while (this.planSprites.length < items.length) {
        const s = new Sprite(Texture.EMPTY);
        s.alpha = 0.6;
        s.scale.set(1 / BAKE_SCALE);
        this.ghostLayer.addChild(s);
        this.planSprites.push(s);
      }
      this.planSprites.forEach((s, i) => {
        const it = items[i];
        s.visible = !!it;
        if (!it) return;
        // Reordena según profundidad para que los de delante tapen a los de atrás
        this.ghostLayer.setChildIndex(s, Math.min(this.ghostLayer.children.length - 1, i + 2));
        const d = CONFIG.BUILDINGS[it.id];
        const mock = { id: it.id, level: 1, rotation: ghost.rotation || 0, size: it.size, isRoot: true, damage: 0, gx: it.gx, gy: it.gy, variant: it.variant !== undefined ? it.variant : variantAt(d, it.gx, it.gy) };
        if (it.id === 'road') Object.assign(mock, grid.roadShapeAt(it.gx, it.gy, planned)); // ya con sus cruces y puentes
        const { entry } = this._entryFor(mock, d, 0.4, null);
        const iso = IsoMath.gridToIso(it.gx, it.gy);
        s.texture = entry.combinedTexture || entry.texture;
        s.scale.set(entry.scale || 1 / BAKE_SCALE);
        s.position.set(iso.x + entry.offX, iso.y + entry.offY);
      });
      return;
    }
    this.ghostSprite.visible = true;
    for (const s of this.planSprites) s.visible = false;
    const valid = grid.canBuild(ghost.gx, ghost.gy, ghost.buildingId).allowed;
    const fill = valid ? 0x4ade80 : 0xef4444;

    for (let dy = 0; dy < bSize; dy++) {
      for (let dx = 0; dx < bSize; dx++) {
        const { x, y } = IsoMath.gridToIso(ghost.gx + dx, ghost.gy + dy);
        g.poly([x, y, x + tw / 2, y + th / 2, x, y + th, x - tw / 2, y + th / 2])
          .fill({ color: fill, alpha: 0.45 })
          .stroke({ color: valid ? 0x22c55e : 0xef4444, width: 2 });
      }
    }

    const edge = this.painter.getFrontEdgeCoords(ghost.gx, ghost.gy, bSize, ghost.rotation);
    g.moveTo(edge.x1, edge.y1).lineTo(edge.x2, edge.y2).stroke({ color: 0xfacc15, width: 4 });
    g.circle(edge.midX, edge.midY, 5).fill({ color: 0xfacc15 });

    if (def.levels && def.levels[1] && def.levels[1].radius) {
      const radius = def.levels[1].radius;
      const c = IsoMath.gridToIso(ghost.gx + bSize / 2, ghost.gy + bSize / 2);
      g.ellipse(c.x, c.y + th / 2, radius * (tw / 2), radius * (th / 2))
        .fill({ color: 0x38bdf8, alpha: 0.12 })
        .stroke({ color: 0x38bdf8, alpha: 0.5, width: 1.5 });
    }

    const mock = { id: ghost.buildingId, level: 1, rotation: ghost.rotation || 0, size: bSize, isRoot: true, damage: 0, gx: ghost.gx, gy: ghost.gy, variant: variantAt(def, ghost.gx, ghost.gy) };
    if (def.id === 'road') Object.assign(mock, grid.roadShapeAt(ghost.gx, ghost.gy));
    const { entry } = this._entryFor(mock, def, 0.4, null);
    const iso = IsoMath.gridToIso(ghost.gx, ghost.gy);
    this.ghostSprite.texture = entry.combinedTexture || entry.texture;
    this.ghostSprite.scale.set(entry.scale || 1 / BAKE_SCALE);
    this.ghostSprite.position.set(iso.x + entry.offX, iso.y + entry.offY);
  }

  _drawScreenFx(dayProgress) {
    const g = this.screenFx;
    g.clear();
    const w = this.app.screen.width;
    const h = this.app.screen.height;

    const sky = skyTint(dayProgress);
    const night = (sky && sky.night) || 0;
    if (sky && !night) g.rect(0, 0, w, h).fill({ color: sky.color, alpha: sky.alpha });
    this.nightSky.clear();
    if (night) this.nightSky.rect(0, 0, w, h).fill({ color: sky.color, alpha: sky.alpha });
    this.nightSky.visible = this.glowLayer.visible = night > 0;
    this.glowLayer.alpha = night;
    const { x, y } = this.lightWorld.position;
    const z = this.lightWorld.scale.x;
    Object.assign(this.glowLayer.filterArea, { x: -x / z, y: -y / z, width: w / z, height: h / z });
    for (const layer of this.streetLayers) layer.alpha = night;
  }

  // ---------------------------------------------------------------------------
  // Fotograma
  // ---------------------------------------------------------------------------

  render(grid, camera, hoverTile, ghostState, disasters, dayProgress = 0) {
    if (!this.ready) return;
    if (!this.okMarked && !this.contextLostAt && performance.now() - this.startedAt > 60000) {
      this.okMarked = true;
      setEngineResult(this.engine, true, `${this.engineLabel()}: 1 min sin fallos`);
    }
    if (this.contextLostAt && performance.now() - this.contextLostAt > 3000) {
      // El contexto no se recuperó: el bucle principal lo anota y cambia al motor de respaldo
      throw new Error(`${this.engineLabel()}: la GPU se perdió y no se recuperó`);
    }
    this.frame++;
    const tickNow = performance.now(); // la animación va por tiempo real, no por fotogramas
    this.animationTick += Math.min(0.1, (tickNow - (this._tickAt || tickNow)) / 1000) * 3;
    this._tickAt = tickNow;
    this.bakedThisFrame = 0;
    this.bakeDeadline = performance.now() + (this.loading ? LOAD_BAKE_MS : BAKE_MS);
    this._watchPerformance(performance.now());
    this._updateDetail(camera);
    this._updateView(camera);

    // Cámara: un solo cambio de transformación en la GPU
    this._updateSeason(dayProgress);
    this.world.position.set(Math.round(camera.x + (camera.shakeOffsetX || 0)), Math.round(camera.y + (camera.shakeOffsetY || 0)));
    this.world.scale.set(camera.zoom);
    this.lightWorld.position.copyFrom(this.world.position);
    this.lightWorld.scale.copyFrom(this.world.scale);

    const gridChanged = grid !== this.lastGrid;
    this.terrain.update(grid, this.qLook);
    // De lejos el terreno se suaviza (con píxeles exactos el césped parpadearía al mover la cámara)
    const smooth = camera.zoom < 1;
    if (smooth !== this.terrainSmooth) {
      this.terrainSmooth = smooth;
      for (const t of this.terrainTextures) t.source.scaleMode = smooth ? 'linear' : 'nearest';
    }
    if (gridChanged) {
      for (const obj of this.objects.values()) {
        obj.sprite.destroy();
        if (obj.lot) obj.lot.destroy();
        if (obj.glow) obj.glow.destroy();
        if (obj.dark) obj.dark.destroy();
      }
      this.objects.clear();
      this.lastGrid = grid;
    }

    if (this.waterLayer.visible) {
      const v = this.view;
      for (const s of this.waterSprites) {
        if (s.x < v.x0 + 96 || s.x > v.x1 - 128 || s.y < v.y0 + 48 || s.y > v.y1 - 192) { if (s.visible) s.visible = false; continue; }
        const f = glintFrame(this.animationTick, s.gx, s.gy);
        s.visible = f >= 0;
        if (s.visible) s.texture = this.glints[f];
      }
    }

    if (gridChanged || this.loading || this.frame % SYNC_EVERY === 0) {
      const full = gridChanged || this.loading || this.left.missing > 0 || this.frame - this.fullSyncAt >= FULL_SYNC;
      if (full) this.fullSyncAt = this.frame;
      this._syncObjects(grid, dayProgress, full);
      this.terrainHD.update(this.view, this.detailS);
    }
    if (this.loading) {
      // nadie ve el mapa: solo se preparan dibujos; de vez en cuando se pinta para que la GPU reciba lo que ya está
      this._drawVehicles(grid, dayProgress);
      if (this.frame % 10 === 0) {
        this._cull();
        this.app.render();
      }
      return;
    }
    this._swayTrees(camera);
    if (gridChanged || this.frame % (SYNC_EVERY * 2) === 0) this._updateFadeTargets(grid, ghostState);
    this._applyFades();
    this.wreckLife.jolt(this.objects.values(), this.frameScale);
    this.wreckLife.update(this.frameScale);
    this._drawDanger();
    this._drawEffects();
    this._drawGhost(grid, ghostState);
    this.streetLight.begin(this.detailS >= 4 && isNight(dayProgress) && !!this.view, this.objects, grid.vehicles || [], this.view);
    this.heads.length = 0;
    this._drawVehicles(grid, dayProgress);
    if (gridChanged || this.frame % SYNC_EVERY === 0) this._drawSignals(grid, dayProgress);
    this.cityLife.update(this.frameScale / 60, this.objects, this.view, this.detailS >= 4, (window.gameInstance && window.gameInstance.dangers.list) || [], this.streetLight, {
      traffic: window.gameInstance && window.gameInstance.traffic, grid, hour: dayProgress, style: this.qLook.snow > 0.3 ? 1 : 0, heads: this.heads,
    });
    this._drawCreatures(grid, dayProgress);
    this._updateParticles();
    this.qGrid = grid;
    this._updateAmbient(camera, dayProgress);
    this._drawScreenFx(dayProgress);
    const sim = window.gameInstance && window.gameInstance.simulation;
    const still = !sim || sim.isPaused || sim.speed === 0;
    this.gust = this.weather.update(still ? 0 : Math.min(0.1, this.frameScale / 60), {
      sim, grid, camera, width: this.app.screen.width, height: this.app.screen.height, hour: dayProgress, night: isNight(dayProgress), heads: this.heads,
    }, this.screenFx).gust;

    this._cull();
    this.app.render();
  }
}
