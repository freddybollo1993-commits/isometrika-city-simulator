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

import { Application, Container, Sprite, Texture, Graphics, Batcher, AlphaFilter, Rectangle, TextureSource, BufferImageSource, GlProgram, TilingSprite, RenderTexture } from '../vendor/pixi.min.mjs';
import { ArtStore, asLight, filterMode } from './atlas.js';
import { FigureDesk } from './figure-desk.js';
import { BakeQueue, RANK } from './bake-queue.js';
import { rank, settleRanks, hide, show, enter, takeSpare } from './depth.js';
import { CONFIG, variantAt } from '../game/config.js';
import { nightGlow } from './pixel/night-glow.js';
import { LIGHTS, polesOf, lightOf, footOf, glowAt, signalPost, signalLine, lineOf, covered, signalGlow } from './signals.js';
import { wildOffset, isNight, shutNow, PIXEL_ART_IDS, DETAIL_LEVELS, defaultDetail, seasonState, skyTint, pixelKey, plainTwin, pixelJob, renderPixelJob, detailFor, wildTree, wildTreeKey, hoodLotKey, hoodLotJob, wildTreeJob } from './pixel/pixel-buildings.js';
import { sways } from './pixel/landscape.js';
import { waterGlints, glintFrame } from './pixel/terrain-art.js';
import { TerrainBaker } from './terrain-baker.js';
import { TerrainHD } from './terrain-hd.js';
import { AmbientLife } from './ambient-life.js';
import { WeatherLayers } from './weather-pixi.js';
import { WreckLife } from './wreck-life.js';
import { CityLife } from './city-life.js';
import { cutByLot } from './lot-cut.js';
import { StreetLight } from './street-light.js';
import { MIST_HEX, OUTER_TREES, outsideTile } from './pixel/outskirts.js';
import { agentKey, renderAgent, vehicleParams, walkerParams } from './pixel/vehicle-art.js';
import { renderFlame, renderPuff, renderFlood, puffFor, fireLift, FLAME, damageTier, renderWarning, renderBeacon } from './pixel/effects-art.js';
import { Preferences } from '../game/preferences.js';
import { recordError, noteGpuLoss, setEngineResult, setCurrentEngine } from '../game/diagnostics.js';
import { IsoMath } from './iso.js';
import { landingZone } from './threat-markers.js';
import { districtMarks } from './district-marks.js';
import { markHood } from './hood-look.js';
import { HoodPlan } from './hood-plan.js';
import { CreatureActors, creatureJobs } from './creatures.js';
import { renderActor } from './pixel/ship-art.js';
import { threatPieces, threatPiece } from './pixel/threat-art.js';
import { Squads } from './squads.js';
import { squadArt, squadKey } from './pixel/squad-art.js';
import { Renderer } from './renderer.js';
import { placementTarget, occlusionEnabled, zonePoints, inFrontOf, showsGhost, FADE, HIDDEN_SHARE } from './occlusion.js';

const NO_OFFSET = [0, 0];
const HULL = 0.3; // luz propia que recoge el casco de una nave de noche
const LOCKED_TINT = 0x8f9cb4; // vegetación de los terrenos sin comprar
const BAKE_SCALE = 1.5; // Resolución de las imágenes horneadas (nitidez al hacer zoom)
// Modo seguro (motor «WebGL 2 seguro»): en algunas GPU Adreno el sombreador de lotes con 16 texturas y
// las subidas de texturas muy grandes provocan reinicios de la GPU («GL_GUILTY_CONTEXT_RESET»)
const SAFE_MAX_TEXTURES = 4; // texturas por lote (sombreador más simple)
const TERRAIN_PIECE = 1024; // el terreno va en piezas de este lado como mucho (en todos los modos)
const FULL_SYNC = 32; // Fotogramas entre repasos del mapa entero: lo que no se ve no corre prisa
const CULL_PAD = 8; // Margen (píxeles de mundo) con que se dejan de dibujar las piezas fuera de pantalla
const SYNC_EVERY = 4; // Fotogramas entre sincronizaciones con la cuadrícula (~15 por segundo)
const ANIM_FRAMES = 12; // Fotogramas pregenerados para edificios animados
const ANIM_STEP = 0.35; // Avance del reloj de animación entre fotogramas pregenerados
const MAX_TEXTURES = 360; // Tope de imágenes de edificios en memoria de vídeo
const MAX_PARTICLES = 160;
const SYNC_REST = 8; // …y entre repasos de las casillas con la vista quieta y nada pendiente
const SYNC_BUSY = 6; // …o mientras se mueve o faltan dibujos por llegar
const SYNC_MS = 4; // ms por fotograma para repasar las casillas a la vista: con la ciudad entera, el repaso de golpe era un tirón
const RANK_EVERY = 4; // fotogramas entre reordenaciones de lo que se mueve (depth.js)
const RANK_LATE = 7; // …si ninguno de los siguientes viene ligero, se hace en este
const LIFE_TURNS = 24; // vecinos a la vista a partir de los cuales se alternan con el tráfico
const EASY_MS = 8; // fotograma ligero: lo gastado antes de dibujar
const BAKED_BYTES = 2.5 * 1048576; // de imágenes nuevas que se suben a la GPU en un fotograma
const NEAR_SMOKE = 80; // de cerca, con tantas bocanadas a la vista las chimeneas esperan
const BAKE_MS = 8; // Tiempo máximo de horneado en un fotograma de sincronización (siempre se permite uno)
const CACHE_MB = { 1: 48, 2: 128, 4: 192, 8: 256 }; // Memoria de vídeo para imágenes de edificios según el detalle gráfico
const CREATURE_MB = { 1: 12, 2: 24, 4: 64, 8: 64 }; // memoria de vídeo para los fotogramas de las criaturas
const CREATURE_S = 4; // y su densidad máxima: cada una ocupa muchos fotogramas
const AGENT_MB = 96; // memoria de vídeo para coches y peatones
const TIGHT_PAD = 20; // de muy cerca (S = 8), píxeles de mundo alrededor de la pantalla con el dibujo más fino
const DETAIL_NAMES = { 1: 'Estándar', 2: 'Alto', 4: 'Ultra', 8: 'Máximo' };
const LOAD_BAKE_MS = 60; // milisegundos de horneado por fotograma en la carga si no hay trabajadores
const GHOST_REST = 120; // ms en la misma casilla para dibujar ya el diseño definitivo de la obra
const STILL = 300; // ms sin moverse para dar la cámara por quieta
const LOAD_JOBS = 24; // …y durante la pantalla de carga, para no dejar parado a ningún trabajador
const LIGHT_JOBS = new Set(['vehicle', 'wildtree', 'lamp', 'road', 'grass']); // a S = 8 siguen siendo rápidos
const MAX_CREATURE_JOBS = 3; // de ellos, cuántos pueden ser fotogramas de criaturas
const BAKE_TIMEOUT = 15000; // Un trabajador que tarda más se da por colgado y se reinicia
const HEAVY_TIMEOUT = 90000; // …los dibujos a S = 8, que un móvil modesto hace despacio, tienen más margen

// Edificios con arte en pixel art (dos capas: suelo y volumen); el resto sigue con el dibujo procedural
const PIXEL_HOUSES = PIXEL_ART_IDS;

// Rasgos de edificio que se animan con el reloj (radar, sirenas, paneles, turbinas...)
const ANIMATED_FLAGS = ['solarPanels', 'waterPlant', 'powerPlant', 'glow', 'siren', 'seismicRadar'];

/** Muestra u oculta una pieza fija, dentro o fuera de su capa. */
/** Borra un dibujo solo si tiene algo (borrar lo vacío también rehace la lista de dibujo). */
function wipe(g) {
  if (g.context.instructions.length) g.clear();
}

function put(s, on, layer) {
  if (s.renderable !== on) s.renderable = on;
  if (on ? !s.parent : s.parent) { if (on) layer.addChild(s); else layer.removeChild(s); }
}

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
    this.shown = []; // [clave, objeto] de los que asoman a la pantalla
    this.buried = []; // sprites de lo que ya no está, hasta el próximo recorte
    this.cullAt = null;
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
    this.queue = new BakeQueue(1); // lo que falta por dibujar durante la partida
    this.pending = new Map(); // firma → id del trabajo en curso
    this.jobs = new Map(); // id del trabajo → { sig, t, w }
    this.badSigs = new Set(); // firmas cuyo horneado se colgó: se dibujan con el estilo sencillo
    this.jobId = 0;
    this.workerTurn = 0;
    this.waterSprites = [];
    this.waterNear = []; // los que asoman a la pantalla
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
    GlProgram.defaultOptions.preferredFragmentPrecision = 'highp'; // en láminas de 2048 px, con precisión media se cuela el píxel de al lado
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

    this.store = new ArtStore(this.app.renderer, { Texture, TextureSource, BufferImageSource, Rectangle });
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
    this.objectLayer = new Container({ isRenderGroup: true }); // aparte: el humo y el agua, que cambian a cada rato, no obligan a repasar los edificios
    this.objectLayer.sortableChildren = true;
    this.effectLayer = new Graphics(); // inundaciones y fuego
    this.ghostLayer = new Container();
    this.ghostGraphics = new Graphics();
    this.ghostSprite = new Sprite(Texture.EMPTY);
    this.ghostSprite.alpha = 0.55;
    this.ghostLayer.addChild(this.ghostGraphics, this.ghostSprite);
    this.ghostShape = ''; // lo que hay pintado en ghostGraphics
    this.ghostLast = new Map(); // edificio → firma de su última vista previa, que sigue mientras llega otra
    this.ghostFor = new Map(); // firma pedida → su edificio, hasta que llega
    this.ghostSlide = { x: 0, y: 0, at: null }; // de casilla en casilla sin saltos
    this.particleLayer = new Container();
    this.ambientLayer = new Container({ isRenderGroup: true });
    // hierba sin construir, para las luciérnagas (punto del mundo)
    this._meadow = (x, y) => {
      const { gx, gy } = IsoMath.isoToGrid(x, y);
      const tile = this.qGrid && this.qGrid.tiles[Math.floor(gy)]?.[Math.floor(gx)];
      return !!tile && tile.terrain === 'grass' && !tile.building;
    };
    this.ambient = new AmbientLife(this.ambientLayer, { Sprite, Texture, store: this.store });
    this.wreckLife = new WreckLife({
      spawn: (...q) => this._spawnParticle(...q),
      ghost: (obj, entry) => this._sinkGhost(obj, entry),
      fell: () => this._onCollapse(),
    });
    this.cityLife = new CityLife(this.objectLayer, { Sprite, Texture, store: this.store }); // vecinos de cada edificio, ordenados con ellos
    this.floodLayer = new Container(); // agua turbia de las inundaciones
    this.fxLayer = new Container(); // llamas de los incendios
    this.hazardLayer = new Container(); // lodo de las zonas contaminadas, sobre el suelo y bajo los edificios
    this.zoneMark = new Graphics(); // tramo de costa amenazado, bajo los diques
    this.districtMark = new Graphics(); // mapa de barrios: el suelo con el color de su estado
    this.districtLines = new Graphics(); // y por encima: un velo del mismo color y su borde, que se ven aunque haya muchos edificios
    this.hazardLayer.addChild(this.districtMark, this.zoneMark);
    this.oozeSprites = [];
    this.fenceSprites = []; // vallas y diques: en objectLayer, ordenados con los edificios
    this.pieceTex = new Map();
    this.creatures = new CreatureActors();
    this.creatureSprites = new Map();
    this.squads = new Squads(); // equipos que responden a las criaturas
    this.hoodPlan = new HoodPlan(); // qué se ve en los solares de cada barrio
    this.inView = (x, y) => { const v = this.view; const p = IsoMath.gridToIso(x, y); return !!v && p.x > v.x0 && p.x < v.x1 && p.y > v.y0 && p.y < v.y1; };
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
    this.agentBytes = 0;
    this.askRank = RANK.NOW; // prisa de lo que se está repasando (bake-queue.js)
    this.restUntil = 0;
    this.slotFreed = []; // cuándo entregó cada trabajador su último dibujo
    this.world.addChild(this.terrainLayer, this.waterLayer, this.lotLayer, this.hazardLayer, this.squadFloor, this.objectLayer, this.floodLayer, this.fxLayer,
      this.effectLayer, this.ghostLayer, this.squadDots, this.particleLayer);
    this.screenFx = new Graphics();
    // Noche: el cielo multiplica la ciudad y encima se suman los halos de ventanas, farolas y faros
    this.nightSky = new Graphics();
    this.nightSky.blendMode = 'multiply';
    this.lightWorld = new Container({ isRenderGroup: true }); // sigue a la cámara igual que `world`
    this.glowLayer = new Container();
    this.glowLayer.sortableChildren = true;
    this.signalSprites = new Map(); // poste → sus piezas
    this.signalTex = new Map();
    this.baked = []; // [clave, mensaje] de los trabajadores, por colocar
    this.signalMade = new Set(); // piezas de semáforo ya dibujadas
    this.signalsLeft = false; // quedan por dibujar
    // Los halos se juntan aparte, cada uno a su profundidad, y la silueta de cada edificio tapa los de detrás:
    // así la farola de la calle de atrás no ilumina un tejado. El resultado se SUMA a la ciudad.
    this.glowMix = new AlphaFilter({ blendMode: 'add', resolution: 'inherit' });
    this.glowLayer.filterArea = new Rectangle();
    this.agentGlows = [];
    const shade = new Container(); // sombras y claridad de quien pasa junto a una luz
    const lit = new Container();
    this.streetLight = new StreetLight({ shade, lit }, { Sprite, Texture, store: this.store });
    this.cityLife.desk = this.streetLight.desk = this.desk || null;
    this.streetLayers = [shade, lit];
    for (const layer of [shade, lit, this.glowLayer]) layer.lane = 1; // su orden se repasa aparte (depth.js)
    this.lightWorld.addChild(shade, this.glowLayer, lit, this.squadLines, this.districtLines, this.ambientLayer); // disparos, luciérnagas y copos, por encima de la oscuridad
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
    this.lostFor = 0;
    this.lostTick = this.contextLostAt;
    noteGpuLoss(snap);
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
    const pixTex = (pc) => this.store.add(pc.data, pc.pw, pc.ph);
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
    this.glints = g.frames.map((data) => this.store.add(data, g.w, g.h));
  }

  // ---------------------------------------------------------------------------
  // Terreno en pixel art (terrain-baker.js): franjas de textura y destellos sobre el agua
  // ---------------------------------------------------------------------------

  /** Un trozo del terreno, ya en la GPU: piezas de ≤ 1024 px de lado (subir una mayor para el juego, y algunos móviles no la toleran). */
  _terrainPiece({ img, x, y, w, h }) {
    const src = new Uint32Array(img.data.buffer, img.data.byteOffset, img.w * img.h);
    const out = new Uint32Array(w * h);
    for (let j = 0; j < h; j++) out.set(src.subarray((y + j) * img.w + x, (y + j) * img.w + x + w), j * w);
    const t = this.store.tile(new Uint8ClampedArray(out.buffer), w, h, { smooth: this.terrainSmooth });
    const s = new Sprite(t);
    s.scale.set(img.scale);
    s.position.set(img.x + x * img.scale, img.y + y * img.scale);
    this.app.renderer.texture.initSource(t.source);
    return s;
  }

  /** Llega un suelo nuevo (otra estación, terreno comprado): se prepara a trozos, uno por fotograma, y se cambia cuando está entero. */
  _showTerrain({ img, d }) {
    for (const s of (this.laying && this.laying.sprites) || []) s.destroy({ texture: true, textureSource: true });
    const todo = [];
    for (const part of [...img.around, img]) { // debajo, los alrededores
      for (let y = 0; y < part.h; y += TERRAIN_PIECE) for (let x = 0; x < part.w; x += TERRAIN_PIECE) {
        todo.push({ img: part, x, y, w: Math.min(TERRAIN_PIECE, part.w - x), h: Math.min(TERRAIN_PIECE, part.h - y) });
      }
    }
    this.laying = { d, todo, sprites: [], smooth: this.terrainSmooth };
    const other = this.terrainOf !== this.terrain.grid; // otra ciudad: el suelo de la anterior no vale ni un instante
    this.terrainOf = this.terrain.grid;
    if (other || this.loading) this._layTerrain(true);
  }

  _layTerrain(whole = false) {
    const { d, todo, sprites, smooth } = this.laying;
    do sprites.push(this._terrainPiece(todo.shift())); while (whole && todo.length);
    if (todo.length) return;
    this.laying = null;
    this.terrainHD.reset(this.terrainLayer, d, this.qLook); // antes de vaciar la capa
    this.terrainLayer.removeChildren().forEach((c) => c.destroy({ texture: true, textureSource: true }));
    this.terrainTextures = sprites.map((s) => s.texture);
    this.terrainLayer.addChild(...sprites);
    if (smooth !== this.terrainSmooth) for (const t of this.terrainTextures) filterMode(t.source, this.terrainSmooth ? 'linear' : 'nearest');

    // los destellos, solo si el agua es otra
    if (this.waterOf && this.waterOf.length === d.types.length && this.waterOf.every((v, i) => v === d.types[i])) return;
    this.waterOf = d.types.slice();
    // Destellos sobre el agua (también en invierno)
    this.waterLayer.removeChildren().forEach((c) => c.destroy());
    this.waterSprites = [];
    this.waterNear = []; // los que asoman a la pantalla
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
    // capas: { w, h, buf, trim } de un trabajador o un PixelCanvas
    const tex = (src, group) => {
      if (!src.buf) return this.store.add(src.data, src.pw, src.ph, group);
      return this.store.add(new Uint8Array(src.buf), src.w, src.h, S < 8 ? group : group + 'HD', { ready: !!src.trim, trim: src.trim }); // de un trabajador: sin los bordes vacíos (bake-worker.js)
    };
    return {
      texture: tex(layers.body, 'house'),
      lotTexture: tex(layers.ground, 'lot'),
      combinedTexture: null, // suelo y volumen juntos: se compone si hace falta (_combined)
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
    filterMode(texture.source, this.world.scale.x >= 2.2 ? 'linear' : 'nearest');
  }

  /** Halo de las luces de un dibujo (night-glow.js), a un píxel por píxel lógico. */
  _glowTexture(glow) {
    if (!glow) return null;
    return this.store.add(glow.ready ? glow.data : asLight(glow.data), glow.w, glow.h, 'soft', { ready: true });
  }

  /** Suelo y volumen en una sola imagen, para el plano translúcido de lo que se va a construir. */
  _combined(entry) {
    if (!entry.lotTexture) return entry.texture;
    if (!entry.combinedTexture) {
      const { width: w, height: h } = entry.texture;
      const out = new Uint8Array(w * h * 4);
      for (const { art, trim } of [entry.lotTexture, entry.texture]) {
        if (!art) return entry.texture;
        const [x0, y0] = trim ? [trim.x, trim.y] : [0, 0];
        for (let y = 0; y < art.h; y++) for (let x = 0; x < art.w; x++) {
          const i = (y * art.w + x) * 4;
          const a = art.data[i + 3];
          if (!a) continue;
          const o = ((y + y0) * w + x + x0) * 4;
          for (let c = 0; c < 4; c++) out[o + c] = (art.ready || c === 3 ? art.data[i + c] : (art.data[i + c] * a) / 255) + (out[o + c] * (255 - a)) / 255;
        }
      }
      entry.combinedTexture = this.store.add(out, w, h, 'house', { ready: true });
    }
    return entry.combinedTexture;
  }

  /** Horneado en el hilo principal (vista previa, respaldo si no hay trabajadores). */
  _bakePixelHouse(building, def, dayProgress) {
    const out = renderPixelJob(this._pixelJob(building, def, dayProgress));
    return this._makePixelEntry(
      { body: out.body, ground: out.ground },
      out.ox, out.oy, out.S, out.emitters, out.glints, out.life, out.glow,
    );
  }

  // ---------------------------------------------------------------------------
  // Trabajadores de horneado: dibujan el pixel art en segundo plano
  // ---------------------------------------------------------------------------

  _initWorkers() {
    if (typeof Worker === 'undefined' || Preferences.get('workers') === false) return;
    try {
      const cores = navigator.hardwareConcurrency || 4;
      const n = Math.max(1, Math.min(cores >= 8 ? 4 : 3, cores - 2));
      const list = [];
      for (let i = 0; i < n; i++) list.push(this._spawnWorker());
      this.workers = list;
      this.queue.most = n;
      // las figuras de la calle, en otro aparte: los edificios a máximo detalle tienen a los demás ocupados segundos enteros
      if (cores >= 6) this.desk = new FigureDesk(() => new Worker(new URL('./pixel/bake-worker.js', import.meta.url), { type: 'module' }));
    } catch (err) {
      console.warn('Sin horneado en segundo plano:', err);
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
      // el turno empieza a contar cuando ese trabajador termina lo anterior
      if (now - Math.max(job.t, this.slotFreed[job.w] || 0) < (job.heavy || this._slotHeavy(job.w) ? HEAVY_TIMEOUT : BAKE_TIMEOUT) || !this.workers) continue;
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
    if (this.desk) this.desk.close();
    this.workers = null;
    this.pending.clear();
    this.jobs.clear();
    this.queue.clear();
  }

  _slotHeavy(w) {
    for (const j of this.jobs.values()) if (j.w === w && j.heavy) return true;
    return false;
  }

  /**
   * Pide un dibujo a los trabajadores. Durante la carga sale enseguida; en la partida espera su turno en la cola.
   * @param {() => object|null} make prepara el encargo cuando le toca (hacerlo antes de tiempo cuesta bastante)
   */
  _ask(sig, make, rank = this.askRank) {
    if (!this.workers || this.pending.has(sig)) return;
    if (!this.loading) { this.queue.want(sig, rank, make, performance.now()); return; }
    if (this.pending.size >= LOAD_JOBS) return;
    const job = make();
    if (job) this._requestBake(sig, job);
  }

  /** Da trabajo a los que les toca: uno o dos mientras se juega, y otro más si falta algo que no tiene ninguna imagen. */
  _pump() {
    if (!this.workers || this.loading || !this.queue.size) return;
    const now = performance.now();
    const busy = new Set();
    for (const j of this.jobs.values()) busy.add(j.w);
    while (busy.size < this.workers.length) {
      const room = busy.size < this.queue.lanes && now >= this.restUntil;
      const over = !room && busy.size > this.queue.lanes;
      // la vista previa de la obra no espera a que terminen los demás, pero de una en una
      if (over && (!this.queue.list.has(this.ghostWant) || [...this.jobs.values()].some((j) => j.sig.startsWith('plan|')))) return;
      const item = this.queue.next(now, room ? Infinity : over ? RANK.NOW : RANK.SEEN);
      if (!item) return;
      let w = 0;
      while (busy.has(w)) w++;
      busy.add(w);
      this._post(item[0], item[1], w);
    }
  }

  /** Encargo directo, de la pantalla de carga: se reparte entre todos. */
  _requestBake(sig, job) {
    // los dibujos a S = 8 tardan: uno por trabajador, y el primero queda libre para lo ligero
    const heavy = job.params.S >= 8 && !LIGHT_JOBS.has(job.kind);
    let w = -1;
    if (heavy) {
      for (let i = this.workers.length > 1 ? 1 : 0; i < this.workers.length && w < 0; i++) if (!this._slotHeavy(i)) w = i;
      if (w < 0) return; // en el próximo repaso
    } else {
      w = this.workerTurn++ % this.workers.length;
      if (this.workers.length > 1 && this._slotHeavy(w)) w = 0;
    }
    this._post(sig, job, w, heavy);
  }

  _post(sig, job, w, heavy = job.params.S >= 8 && !LIGHT_JOBS.has(job.kind)) {
    const id = ++this.jobId;
    this.pending.set(sig, id);
    this.jobs.set(id, { sig, t: performance.now(), w, heavy });
    this.workers[w].postMessage({ id, kind: job.kind, params: job.params, trim: true });
  }

  /** Césped de cerca (terrain-hd.js): lo pinta un trabajador. false: sin trabajadores, que lo pinte quien pregunta. */
  _askGrass(key, params) {
    const sig = `g|${key}`;
    if (!this.workers || this.badSigs.has(sig)) return false;
    this._ask(sig, () => ({ kind: 'grass', params }), RANK.SEEN + 600);
    return true;
  }

  _onBaked(msg) {
    const job = this.jobs.get(msg.id);
    if (job === undefined) return;
    const sig = job.sig;
    this.slotFreed[job.w] = performance.now();
    this.jobs.delete(msg.id);
    if (!msg.error) { // se coloca al dibujar, por turnos (_takeBaked)
      this.baked.push([sig, msg]);
      this.restUntil = performance.now() + this.queue.rest;
      this._pump(); // que no se quede parado hasta el siguiente fotograma
      return;
    }
    console.warn('Horneado en segundo plano desactivado:', msg.error);
    this._disableWorkers();
  }

  /** Coloca lo que han traído los trabajadores, sin pasar de unos megas por fotograma: al cambiar el día llega todo junto y se notaba. */
  _takeBaked() {
    let room = this.loading ? Infinity : BAKED_BYTES;
    const size = (o) => { const d = o && (o.buf || o.data || o); return (d && d.byteLength) || 0; };
    while (this.baked.length && room > 0) {
      const [sig, msg] = this.baked.shift();
      room -= Math.max(1, size(msg.body) + size(msg.ground) + size(msg.glow) + size(msg.agent) + size(msg.grass));
      this.pending.delete(sig);
      this._keepBaked(sig, msg);
    }
  }

  _keepBaked(sig, msg) {
    if (sig.startsWith('g|')) {
      this.terrainHD.take(sig.slice(2), msg.grass);
      return;
    }
    if (this.textureCache.has(sig)) return;
    if (msg.ghost) {
      const entry = { texture: this.store.fitted(msg.ghost, 'house'), lotTexture: null, combinedTexture: null, offX: -msg.ox, offY: -msg.oy, scale: 1 / msg.S, S: msg.S, pixel: true, emitters: [], glints: [], lastUsed: this.frame };
      entry.bytes = this._entryBytes(entry);
      this.cacheBytes += entry.bytes;
      this.textureCache.set(sig, entry);
      if (this.ghostFor.has(sig)) this.ghostLast.set(this.ghostFor.get(sig), sig); // aunque ya se haya pasado a otra casilla
      this.ghostFor.delete(sig);
      return;
    }
    if (msg.agent) {
      const texture = this.store.add(new Uint8Array(msg.agent.buf), msg.agent.w, msg.agent.h);
      const px = { data: new Uint8ClampedArray(msg.agent.buf), w: msg.agent.w, h: msg.agent.h };
      const e = { texture, px, ox: msg.ox, oy: msg.oy, S: msg.S, glow: this._glowTexture(msg.glow), glowMargin: msg.glow ? msg.glow.margin : 0 };
      if (sig.startsWith('k|')) this._keepCreature(sig, e);
      else this._keepAgent(sig, e);
      return;
    }
    const entry = this._makePixelEntry({ body: msg.body, ground: msg.ground }, msg.ox, msg.oy, msg.S, msg.emitters, msg.glints, msg.life, msg.glow);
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
        const [S, look] = [this.detailS, this.qLook];
        this._ask(sig, () => {
          const was = [this.detailS, this.qLook];
          [this.detailS, this.qLook] = [S, look];
          // si mientras esperaba ha cambiado (obra, daños, estación), ya se pedirá con su aspecto nuevo
          const job = this.textureCache.has(sig) || this._signature(building, def, dayProgress, sim) !== sig ? null : this._pixelJob(building, def, dayProgress);
          [this.detailS, this.qLook] = was;
          return job;
        });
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
    const [S, look] = [this.detailS, this.qLook];
    return this._pieceEntry(wildTreeKey(gx, gy, deco, this.seasonKey, S), () => wildTreeJob(gx, gy, deco, look, S));
  }

  /** Lo que se ve en un solar de un barrio (hood-plan.js). */
  _lotEntry(spot, night) {
    const [S, look] = [this.detailS, this.qLook];
    return this._pieceEntry(hoodLotKey(spot, this.seasonKey, S, night), () => hoodLotJob(spot, look, S, night));
  }

  /** Pieza suelta de una casilla sin edificio. */
  _pieceEntry(sig, make) {
    let entry = this.textureCache.get(sig);
    if (!entry) {
      if (this.workers && !this.badSigs.has(sig)) {
        this._ask(sig, () => (this.textureCache.has(sig) ? null : make()));
        return { sig, entry: null };
      }
      if (this.bakedThisFrame > 0 && performance.now() > this.bakeDeadline) return { sig, entry: null };
      this.bakedThisFrame++;
      const out = renderPixelJob(make());
      entry = this._makePixelEntry({ body: out.body, ground: out.ground }, out.ox, out.oy, out.S, out.emitters || [], [], null, out.glow);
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
    const { data, w, h, ready } = entry.texture.art;
    const src = new Uint32Array(data.buffer, data.byteOffset, w * h);
    const base = Math.min(h, Math.round((8 - entry.offY) * entry.S));
    const amp = Math.max(1, Math.round(entry.S * 0.75));
    return [1, -1].map((side) => {
      const out = new Uint32Array(w * h);
      for (let y = 0; y < h; y++) {
        const dx = side * Math.round(amp * Math.max(0, (base - y) / base) ** 1.3);
        const from = Math.max(0, -dx);
        out.set(src.subarray(y * w + from, (y + 1) * w - Math.max(0, dx)), y * w + Math.max(0, dx));
      }
      return this.store.add(new Uint8Array(out.buffer), w, h, 'house', { ready });
    });
  }

  /** Brisa: los árboles a la vista se mecen, cada uno a su ritmo. */
  _swayTrees(camera) {
    if (camera.zoom < 1) return; // de lejos no se aprecia
    const step = Math.floor(performance.now() / (this.gust > 0.3 ? 210 : 420)); // con viento fuerte, el doble de deprisa
    for (const [key, obj] of this.shown) {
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
      n += ArtStore.bytes(t);
    }
    return n;
  }

  _evictTextures() {
    // sin láminas libres se suelta antes lo que ya no se ve
    const budget = (CACHE_MB[this.detailMax] || CACHE_MB[1]) * 1048576 * (this.store.tight ? 0.5 : 1);
    this.store.tight = false;
    if (this.textureCache.size <= MAX_TEXTURES && this.cacheBytes <= budget) return;
    const inUse = new Set([...this.objects.values()].map((o) => o.sig));
    if (this.ghostLayer.visible) for (const sig of this.ghostLast.values()) inUse.add(sig);
    const old = [...this.textureCache.entries()]
      .filter(([sig]) => !inUse.has(sig))
      .sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    let n = this.textureCache.size;
    for (const [sig, entry] of old) {
      if (n <= MAX_TEXTURES - 40 && this.cacheBytes <= budget * 0.85) break;
      for (const t of [entry.texture, entry.lotTexture, entry.combinedTexture, entry.glow, ...(entry.sway || [])]) this.store.drop(t);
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
      const lower = this.detailMax >> 1;
      Preferences.set('detail', lower);
      this.detailMax = lower;
      this.slowFrames = 0;
      const ui = window.gameInstance && window.gameInstance.ui;
      if (ui && ui.showToast) ui.showToast(`⚠️ El juego iba lento: detalle gráfico bajado a ${DETAIL_NAMES[lower]}`);
    }
  }

  // ---------------------------------------------------------------------------
  // Sincronización con la cuadrícula
  // ---------------------------------------------------------------------------

  /** ¿La casilla cae en pantalla o cerca? El margen cubre edificios altos y el arrastre. */
  _inView(gx, gy, v = this.view) {
    if (!v) return true;
    const { x, y } = IsoMath.gridToIso(gx, gy);
    return x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1;
  }

  /** ¿El dibujo de lado `b` que empieza en esta casilla asoma a la pantalla? (los altos, hasta 110 px por encima) */
  _onScreen(gx, gy, b) {
    const v = this.tight;
    if (!v) return true;
    const { x, y } = IsoMath.gridToIso(gx, gy);
    return x + b * 16 > v.x0 && x - b * 16 < v.x1 && y + b * 16 > v.y0 && y - 110 < v.y1;
  }

  _updateView(camera) {
    const { width, height } = this.app.screen;
    const z = camera.zoom;
    const x0 = -camera.x / z;
    const y0 = -camera.y / z;
    this.tight = { x0: x0 - TIGHT_PAD, x1: x0 + width / z + TIGHT_PAD, y0: y0 - TIGHT_PAD, y1: y0 + height / z + TIGHT_PAD };
    this.view = { x0: x0 - 128, x1: x0 + width / z + 128, y0: y0 - 64, y1: y0 + height / z + 192 };
  }

  /** Tiempo para una tarea que puede seguir luego: el que falte para `until` ms de este fotograma, entre `min` y `max`. */
  _spare(min, max, until) { return Math.max(min, Math.min(max, until - (performance.now() - (this.frameFrom || performance.now())))); }

  /** Un repaso seguido, o el tramo de este fotograma del que está a medias. Devuelve si ha terminado. */
  _syncTurn(grid, dayProgress, full, whole) {
    const zoomS = this.detailS;
    // si cambian el detalle o el mapa, el repaso a medias ya no vale
    if (!this.sync || whole || this.sync.zoomS !== zoomS || this.sync.grid !== grid) this.sync = { zoomS, grid, run: this._syncObjects(grid, dayProgress, full) };
    const until = whole ? Infinity : performance.now() + this._spare(1, SYNC_MS, 7);
    let step;
    do step = this.sync.run.next(); while (!step.done && performance.now() < until);
    if (step.done) this.sync = null;
    this.detailS = zoomS;
    this.askRank = RANK.NOW;
    return !!step.done;
  }

  /**
   * Por tramos: cede el turno al acabar cada fila.
   * @param {boolean} full repasa todo el mapa; si no, solo las casillas a la vista (con una ciudad llena, recorrer
   *   los 88×88 cada pocos fotogramas daba tirones)
   */
  * _syncObjects(grid, dayProgress, full = true) {
    const sim = window.gameInstance ? window.gameInstance.simulation : null;
    const seen = new Set();
    const emitters = [];
    const flooded = [];
    const fire = [];
    const sites = []; // obras en curso (barra de avance por fotograma)
    let total = 0;
    let missing = 0;
    let waiting = 0;
    let fresh = false;

    const zoomS = this.detailS;
    this.hoodPlan.update(sim, grid);
    const nightNow = isNight(dayProgress) && this.detailMax > 1; // en calidad Normal, sin este repaso
    const { resolution } = this.app.renderer;
    this.glowMix.resolution = resolution >= 2 ? resolution / 2 : resolution; // la luz es blanda: a media resolución no se nota y cuesta la cuarta parte
    this.glowLayer.filters = nightNow ? [this.glowMix] : null;
    const n = grid.size;
    const v = this.view || { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
    for (let gy = -OUTER_TREES; gy < n + OUTER_TREES; gy++) {
      // casillas de esta fila a la vista: x = (gx − gy)·16 e y = (gx + gy)·8, dentro de ella
      const from = Math.max(-OUTER_TREES, Math.floor(Math.max(v.x0 / 16 + gy, v.y0 / 8 - gy)) + 1);
      const to = Math.min(n + OUTER_TREES, Math.ceil(Math.min(v.x1 / 16 + gy, v.y1 / 8 - gy)));
      for (let gx = full ? Math.min(from, 0) : from; gx < (full ? Math.max(to, n) : to); gx++) {
        const inside = gx >= 0 && gy >= 0 && gx < n && gy < n;
        const near = gx >= from && gx < to;
        if (!near && !(full && inside)) continue;
        const tile = inside ? grid.tiles[gy][gx] : this._outside(grid, gx, gy);
        if (!tile) continue;
        // Fuera de la vista se hornea en densidad 1: así Ultra no llena la memoria de vídeo
        // A S = 8, solo lo que asoma a la pantalla; el resto espera a S = 4
        this.detailS = !near ? 1 : zoomS < 8 || this._onScreen(gx, gy, (tile.building && (tile.building.w || tile.building.size)) || 1) ? zoomS : 4;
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
          if (near) markHood(sim, tile.building, def, gx, gy);
          if (tile.building.construction) sites.push({ b: tile.building, gx, gy });
          const existing = this.objects.get(key);
          this._hurry(near, existing, gx, gy, tile.building.w || tile.building.size || 1);
          if (this.detailS === 8 && this.workers) {
            // recién acercado: primero la versión a S = 4, que llega enseguida
            const now = existing && existing.entry;
            if ((!now || (now.S || 1) < 4) && !this.textureCache.has(this._signature(tile.building, def, dayProgress, sim))) this.detailS = 4;
            else this.askRank = RANK.FINE + (this.askRank % 1000);
          }
          ({ sig, entry } = this._entryFor(near ? tile.building : plainTwin(tile.building, def, gx, gy), def, dayProgress, sim, true));
          total++;
          if (!entry) {
            if (near) waiting++;
            if (!existing) missing++;
            // Sin presupuesto este fotograma: se mantiene la imagen actual y se reintenta luego
            if (!existing) continue; // aún sin imagen: aparece en cuanto haya tiempo de horneado
            seen.add(key);
            this._shadeGlow(existing, nightNow && tile.building.id !== 'road' && near, IsoMath.gridToIso(gx, gy)); // también tapa las luces mientras espera su imagen de noche
            existing.entry.emitters.forEach((e) => emitters.push({ x: existing.sprite.x - existing.entry.offX + e.x, y: existing.sprite.y - existing.entry.offY + e.y, color: e.color, size: e.size, rate: e.rate }));
            continue;
          }
          texture = entry.texture;
        } else if (!tile.building && tile.deco) {
          key = `t${gx},${gy}`;
          this._hurry(near, this.objects.get(key), gx, gy);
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
          const spot = this.hoodPlan.at(gx, gy, tile);
          if (!spot) continue;
          key = `h${gx},${gy}`;
          const now = this.objects.get(key);
          if (!near) { if (now) seen.add(key); continue; } // fuera de la vista no hace falta
          this._hurry(near, now, gx, gy);
          ({ sig, entry } = this._lotEntry(spot, isNight(dayProgress)));
          if (!entry) { if (now) seen.add(key); continue; } // es adorno: la carga no lo espera
          texture = entry.texture;
        }

        seen.add(key);
        const iso = IsoMath.gridToIso(gx, gy);
        let obj = this.objects.get(key);
        if (!obj) {
          const sprite = new Sprite(texture);
          sprite.scale.set(1 / BAKE_SCALE);
          // Orden de dibujo por el centro del edificio (los grandes no tapan a los de delante)
          const b = tile.building;
          sprite.zIndex = (gx + gy + (b ? (b.w && b.h ? (b.w + b.h) / 2 : (b.size || 1)) - 1 : 0)) * 4 + (gy + OUTER_TREES) * 1e-5; // a igual profundidad, siempre en el mismo orden
          fresh = true; // a su capa lo lleva el recorte (_cull), con los demás
          obj = { sprite, sig: null, gx, gy, box: { x: 0, y: 0, w: 0, h: 0 } };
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
            fresh = true;
          }
          if (obj.lot.texture !== entry.lotTexture) obj.lot.texture = entry.lotTexture;
          obj.lot.scale.set(entry.scale || 1);
          obj.lot.zIndex = (gx + gy) * 4 - 1 + (gy + OUTER_TREES) * 1e-5;
          obj.lot.visible = true;
          obj.lot.position.set(Math.round((iso.x + entry.offX) * entry.S) / entry.S, Math.round((iso.y + entry.offY) * entry.S) / entry.S);
        } else if (obj.lot) {
          obj.lot.visible = false;
        }
        if (entry && entry.glow) {
          if (!obj.glow) {
            obj.glow = new Sprite(entry.glow);
            fresh = true;
          }
          if (obj.glow.texture !== entry.glow) obj.glow.texture = entry.glow;
          this._softenGlow(entry.glow);
          obj.glow.visible = true;
          obj.glow.zIndex = obj.sprite.zIndex + 0.1;
          obj.glow.position.set(Math.round(iso.x + entry.offX) - entry.glowMargin, Math.round(iso.y + entry.offY) - entry.glowMargin);
        } else if (obj.glow) {
          obj.glow.visible = false;
        }
        this._shadeGlow(obj, nightNow && key[0] === 'b' && tile.building.id !== 'road' && near, iso);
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
        const { scale } = obj.sprite; // lo que ocupa, para saber si asoma a la pantalla (_cull)
        Object.assign(obj.box, { x: obj.sprite.x, y: obj.sprite.y, w: entry.texture.width * scale.x, h: entry.texture.height * scale.y });
      }
      yield;
    }

    this.detailS = zoomS;
    this.askRank = RANK.NOW;
    if (zoomS === 8 && !this.loading && this.queue.size < 20) this._wishOtherPhase(grid, dayProgress, sim);

    for (const [key, obj] of this.objects) {
      if (!seen.has(key) && (full || this._inView(obj.gx, obj.gy, v))) {
        this.buried.push(obj.sprite, obj.lot, obj.glow, obj.dark);
        this.objects.delete(key);
        fresh = true;
      }
    }
    if (fresh) this.cullDue = true;
    this.emitters = emitters;
    this.dynamicTiles = { flooded, fire };
    this.sites = sites;
    this.left = { total: full ? total : this.left.total, missing: full ? missing : this.left.missing, near: waiting };
    if (full) this._evictTextures();
  }

  /** Silueta negra del edificio en la capa de luces: tapa las que quedan detrás (semáforos, farolas, faros). */
  _shadeGlow(obj, on, iso) {
    const { entry } = obj;
    const hides = !!(on && entry && entry.pixel);
    if (hides && !obj.dark) {
      obj.dark = new Sprite(entry.texture);
      obj.dark.tint = 0;
      obj.dark.zIndex = obj.sprite.zIndex;
      this.cullDue = true;
    }
    if (!obj.dark) return;
    obj.dark.visible = hides;
    if (!hides) return;
    if (obj.dark.texture !== entry.texture) obj.dark.texture = entry.texture;
    obj.dark.scale.set(entry.scale || 1);
    obj.dark.position.set(Math.round((iso.x + entry.offX) * entry.S) / entry.S, Math.round((iso.y + entry.offY) * entry.S) / entry.S);
  }

  /** Pixi vuelve a agrupar los dibujos de todas las capas. */
  _regroup() {
    for (const c of [this.app.stage, this.lotLayer, this.objectLayer, this.lightWorld, this.ambientLayer]) if (c.renderGroup) c.renderGroup.structureDidChange = true;
  }

  /** Distancia, en píxeles lógicos, del pie de una casilla al centro de la pantalla. */
  _fromCentre(gx, gy) {
    const v = this.tight;
    if (!v) return 0;
    const { x, y } = IsoMath.gridToIso(gx, gy);
    return Math.hypot(x - (v.x0 + v.x1) / 2, y - (v.y0 + v.y1) / 2);
  }

  /** Con todo lo visible ya dibujado, se adelanta su versión de noche (o de día) para que las luces se enciendan a tiempo. */
  _wishOtherPhase(grid, dayProgress, sim) {
    if (this.cacheBytes > CACHE_MB[8] * 1048576 * 0.75) return;
    const other = isNight(dayProgress) ? 0.35 : 0.8;
    for (const [key, obj] of this.objects) {
      if (key[0] !== 'b' || !obj.entry || obj.entry.S !== 8 || !this._onScreen(obj.gx, obj.gy, 1)) continue;
      const { building } = grid.tiles[obj.gy][obj.gx];
      const def = building && CONFIG.BUILDINGS[building.id];
      if (!def || building.construction) continue;
      this.askRank = RANK.SOON + Math.min(999, this._fromCentre(obj.gx, obj.gy));
      this._entryFor(building, def, other, sim, true);
    }
    this.askRank = RANK.NOW;
  }

  /**
   * Prisa de la casilla que se repasa: lo que no tiene imagen, lo que se ve y, al final, lo de fuera de la pantalla.
   * Lo que está justo al lado espera su turno con el detalle fino: ya enseña algo y por distancia va detrás.
   */
  _hurry(near, existing, gx, gy, size = 1) {
    const rank = !near ? RANK.AWAY + (existing ? 1000 : 0) : !existing ? RANK.NOW : this._onScreen(gx, gy, size) ? RANK.SEEN : RANK.FINE;
    this.askRank = rank + Math.min(999, this._fromCentre(gx, gy));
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
  _cull(tidy = false) {
    const v = this.view;
    let x0 = v.x0 + 128 - CULL_PAD; // la vista exacta, sin el margen con que se hornea
    let x1 = v.x1 - 128 + CULL_PAD;
    let y0 = v.y0 + 64 - CULL_PAD;
    let y1 = v.y1 - 192 + CULL_PAD;
    // se recorta con margen de sobra y no se repite hasta que la cámara lo gasta (o los edificios cambian)
    const c = this.cullAt;
    const wide = x1 - x0;
    const spare = wide * 0.1;
    if (c && c.x1 - c.x0 < wide * 1.5) {
      const left = Math.min(x0 - c.x0, c.x1 - x1, y0 - c.y0, c.y1 - y1); // el margen que queda
      if (left >= 0 && !(tidy && (this.cullDue || left < spare * 0.4))) return;
    }
    this.cullDue = false;
    const { buried } = this;
    x0 -= spare;
    x1 += spare;
    y0 -= spare;
    y1 += spare;
    this.cullAt = { x0, x1, y0, y1 };
    this.shown.length = 0;
    for (const pair of this.objects) {
      const obj = pair[1];
      const s = obj.sprite;
      const { box } = obj;
      const on = box.x < x1 && box.y < y1 && box.x + box.w > x0 && box.y + box.h > y0;
      if (on) this.shown.push(pair);
      const { lot, glow, dark } = obj;
      put(s, on, this.objectLayer);
      if (lot) put(lot, on, this.lotLayer);
      if (glow) put(glow, on, this.glowLayer);
      if (dark) put(dark, on, this.glowLayer);
    }
    for (const s of buried) if (s) s.destroy(); // los edificios y árboles quitados, ya fuera de la lista
    buried.length = 0;
  }

  // ---------------------------------------------------------------------------
  // Transparencia de los edificios que tapan la obra que se coloca (ver occlusion.js)
  // ---------------------------------------------------------------------------

  _updateFadeTargets(grid, ghostState) {
    const zone = occlusionEnabled() ? placementTarget(ghostState) : null;
    if (!zone && !this.fading) return; // lo normal: nada translúcido ni volviendo a su sitio
    this.fading = true;
    const points = zone ? zonePoints(zone) : [];
    const [x0, x1] = [Math.min(...points.map((q) => q[0])), Math.max(...points.map((q) => q[0]))];
    const [y0, y1] = [Math.min(...points.map((q) => q[1])), Math.max(...points.map((q) => q[1]))];
    this.faders = new Set(); // los translúcidos y los que aún vuelven a su sitio
    for (const [key, obj] of this.objects) {
      obj.fadeTarget = 1;
      if (obj.sprite.alpha !== 1) this.faders.add(obj);
      const b = obj.box;
      if (!zone || !b || b.x > x1 || b.x + b.w < x0 || b.y > y1 || b.y + b.h < y0) continue;
      const tile = key[0] === 'b' && grid.tiles[obj.gy] && grid.tiles[obj.gy][obj.gx];
      const building = tile && tile.building;
      if (building && building.id === 'road') continue;
      const size = (building && building.size) || 1;
      if (!inFrontOf(zone, obj.gx, obj.gy, (building && building.w) || size, (building && building.h) || size)) continue;
      if (this._covers(obj, points)) { obj.fadeTarget = FADE.ALPHA; this.faders.add(obj); }
    }
  }

  /** ¿El dibujo de este edificio o árbol tapa los puntos (en píxeles lógicos)? Mira su imagen, píxel a píxel. */
  _covers(obj, points) {
    const { texture, position, scale } = obj.sprite;
    const { art, trim } = texture;
    if (!art) return true; // sin imagen que mirar: por si acaso
    const [tx, ty] = trim ? [trim.x, trim.y] : [0, 0];
    let hidden = 0;
    for (const [x, y] of points) {
      const px = Math.floor((x - position.x) / scale.x - tx);
      const py = Math.floor((y - position.y) / scale.y - ty);
      if (px >= 0 && py >= 0 && px < art.w && py < art.h && art.data[(py * art.w + px) * 4 + 3] > 128) hidden++;
    }
    return hidden > points.length * HIDDEN_SHARE;
  }

  /** Acerca el alfa de cada edificio a su objetivo, un poco por fotograma. */
  _applyFades() {
    if (!this.fading) return;
    const speed = 1 - (1 - FADE.SPEED) ** this.frameScale; // igual de rápido a cualquier velocidad del juego
    for (const obj of this.faders) {
      const target = obj.fadeTarget;
      const a = obj.sprite.destroyed ? 1 : obj.sprite.alpha;
      if (a === target || obj.sprite.destroyed) {
        if (target === 1 || obj.sprite.destroyed) this.faders.delete(obj);
        continue;
      }
      obj.sprite.alpha = Math.abs(a - target) < 0.01 ? target : a + (target - a) * speed;
    }
    this.fading = this.faders.size > 0;
  }

  // ---------------------------------------------------------------------------
  // Capas dinámicas
  // ---------------------------------------------------------------------------

  _drawEffects() {
    const g = this.effectLayer;
    wipe(g);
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
    this._drawDistricts(game);
    wipe(this.zoneMark);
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

  /** Color de cada barrio con su mapa abierto: solo se repinta si cambia. */
  _drawDistricts(game) {
    const marks = districtMarks(game);
    const key = marks.map((m) => `${m.id}${m.color}${m.selected ? '*' : ''}${m.pts[0]},${m.pts[5]}`).join('|');
    if (key === (this.districtKey || '')) return;
    this.districtKey = key;
    wipe(this.districtMark);
    for (const m of marks) this.districtMark.poly(m.pts).fill({ color: m.color, alpha: m.selected ? 0.62 : 0.42 });
    wipe(this.districtLines);
    for (const m of marks) this.districtLines.poly(m.pts).fill({ color: m.color, alpha: 0.2 });
    for (const m of marks) this.districtLines.poly(m.pts).stroke({ color: m.selected ? 0xffffff : m.color, width: m.selected ? 4 : 2, alpha: 0.95, alignment: 1 });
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
      if (q.z !== undefined) rank(s, q.z);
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
    const fine = this.detailS >= 4; // el humo es blando: con la densidad 4 basta
    const tex = (fine ? this.puffFine : this.puffTex)[size];
    if (s.texture !== tex) s.texture = tex;
    s.scale.set(scale / (fine ? 4 : 2));
  }

  /** Imagen del edificio que se derrumba: baja recortada por el suelo sobre los escombros ya puestos. */
  _sinkGhost(obj, entry) {
    const none = { move() {}, end() {} };
    if (!entry || !entry.texture || !entry.texture.source || entry.texture === obj.sprite.texture) return none;
    const { width: w, height: full, trim } = entry.texture;
    const [tx, ty, tw, h] = trim ? [trim.x, trim.y, trim.width, trim.height] : [0, 0, w, full]; // lo pintado
    const { x: fx, y: fy } = entry.texture.frame;
    const cut = new Texture({ source: entry.texture.source, frame: new Rectangle(fx, fy, tw, h), ...(trim ? { orig: new Rectangle(0, 0, w, full), trim: new Rectangle(tx, ty, tw, h) } : {}) });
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
        if (trim) cut.trim.height = h - gone;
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
    let s = this._particlePool && this._particlePool.pop();
    if (!s) this.particleLayer.addChild(s = new Sprite(this.puffTex[0]));
    s.anchor.set(0.5);
    s.position.set(x, y);
    s.tint = tint;
    s.alpha = alpha;
    s.vx = vx;
    s.vy = vy;
    s.size = size;
    this._puffLook(s);
    this.particles.push(s);
  }

  _updateParticles() {
    // Humo de chimeneas (misma probabilidad que el dibujo original)
    // de cerca solo echan humo las chimeneas a la vista, y no más de las que se distinguen
    const v = this.view;
    const close = this.detailS >= 4 && v;
    for (const e of this.emitters) {
      if (close && (this.particles.length >= NEAR_SMOKE || e.x < v.x0 || e.x > v.x1 || e.y < v.y0 || e.y > v.y1)) continue;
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
        s.scale.set(0); // se queda en su capa, sin tamaño, para la próxima bocanada
        s.alpha = 0;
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
    const budget = (CREATURE_MB[this.detailMax] || CREATURE_MB[1]) * 1048576;
    const inUse = new Set([...this.creatureSprites.values()].map((s) => s.texture));
    for (const [k, old] of this.creatureCache) {
      if (this.creatureBytes <= budget) break;
      if (old === e || inUse.has(old.texture)) continue;
      this.creatureCache.delete(k);
      this.creatureBytes -= old.bytes;
      this.store.drop(old.texture);
      if (old.glow) this.store.drop(old.glow);
    }
  }

  /** Criaturas en movimiento y las piezas de sus zonas: lodo, vallas y diques. */
  _drawCreatures(grid, dayProgress) {
    const game = window.gameInstance;
    const sim = game && game.simulation;
    if (!sim) return;
    const night = isNight(dayProgress);
    const S = Math.min(CREATURE_S, this.detailS);
    const stopped = sim.isPaused || sim.speed === 0;
    const actors = this.creatures.update(stopped ? 0 : this.frameScale / 60, {
      grid, threats: sim.threats, crisis: sim.crisis, remains: sim.remains, aliens: sim.aliens, now: sim.now, daySeconds: (game.currentTickInterval || CONFIG.SIMULATION.TICK_INTERVAL_MS) / 1000,
    });
    const alive = new Set();
    let waiting = [...this.pending.keys(), ...this.queue.list.keys()].filter((k) => k.startsWith('k|')).length;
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
          if (this.queue.list.has(j.key)) { this._ask(j.key, () => ({ kind: 'creature', params: j.params }), 500); continue; }
          this._ask(j.key, () => ({ kind: 'creature', params: j.params }), 500); // se mueven: antes que los detalles
          waiting++;
        }
      }
      if (!this.workers && !e && this.frame % 4 === 0) {
        const out = renderActor(jobs[0].params);
        const texture = this.store.add(out.canvas.data, out.canvas.pw, out.canvas.ph);
        this._keepCreature(jobs[0].key, { texture, ox: out.ox, oy: out.oy, S: out.S, glow: this._glowTexture(out.glow), glowMargin: out.glow ? out.glow.margin : 0 });
      }
      if (!s.art) continue;
      const p = IsoMath.gridToIso(a.x, a.y);
      s.alpha = Math.max(0, a.alpha);
      s.scale.set(1 / s.art.S);
      s.position.set(Math.round((p.x - s.art.ox) * s.art.S) / s.art.S, Math.round((p.y - (a.lift || 0) - s.art.oy) * s.art.S) / s.art.S);
      const z = a.sky ? 9000 + a.sky : (a.x + a.y - 1) * 4 + 0.5;
      rank(s, z);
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
          rank(s.lamp, z + 0.05);
        }
      }
      // el casco de una nave recoge sus propias luces: de noche no se queda a oscuras
      if (a.ship && this.glowLayer.visible) {
        if (!s.shine) { s.shine = new Sprite(s.art.texture); this.glowLayer.addChild(s.shine); }
        s.shine.texture = s.art.texture;
        s.shine.scale.copyFrom(s.scale);
        s.shine.position.copyFrom(s.position);
        s.shine.alpha = s.alpha * HULL;
        rank(s.shine, z + 0.04);
      } else if (s.shine) { s.shine.destroy(); s.shine = null; }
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
      if (s.shine) s.shine.destroy();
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
        t = { texture: this.store.add(art.canvas.data, art.canvas.pw, art.canvas.ph), ox: art.ox, oy: art.oy };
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
    const { units, dots, floor, bang, sounds } = this.squads.update(stopped ? 0 : Math.min(0.1, this.frameScale / 60), {
      grid, crisis: sim.crisis, threats: sim.threats, actors: this.creatures.actors, now: sim.now, daySeconds: (window.gameInstance.currentTickInterval || CONFIG.SIMULATION.TICK_INTERVAL_MS) / 1000,
      dangers: window.gameInstance.dangers, bad: sim.weather.effects().street < 0.5, aliens: sim.aliens, night, hood: { plan: this.hoodPlan, districts: sim.districts, seen: this.inView },
    });
    const dark = this.glowLayer.visible;
    const alive = new Set();
    let made = 0;
    for (const u of units) {
      alive.add(u.id);
      let s = this.squadSprites.get(u.id);
      if (!s) {
        s = new Sprite(Texture.EMPTY);
        this.squadSprites.set(u.id, s);
      }
      const layer = u.light && dark ? this.glowLayer : u.ground ? this.hazardLayer : this.objectLayer; // las luces, por encima de la oscuridad
      if (s.parent !== layer) layer.addChild(s);
      const key = squadKey(u.art, night, S);
      let e = this.squadTex.get(key);
      if (!e && made < 2) { // pocas imágenes nuevas por fotograma; mientras, sigue la anterior
        made++;
        const art = squadArt(u.art, night, S);
        e = { texture: this.store.add(art.data, art.w, art.h), ox: art.ox, oy: art.oy, w: art.w / art.S, S: art.S };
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
      rank(s, u.sky ? 9000 + u.sky : u.light && u.ground ? (u.x + u.y - 2) * 4 : (u.x + u.y - 0.125) * 4);
      if (u.lit && dark) { // lo que alumbra el rayo: la misma figura sumada a la noche
        if (!s.shine) this.glowLayer.addChild(s.shine = new Sprite(s.texture));
        s.shine.texture = s.texture;
        s.shine.scale.copyFrom(s.scale);
        s.shine.position.copyFrom(s.position);
        s.shine.alpha = u.lit * u.alpha;
        rank(s.shine, (u.x + u.y) * 4 + 1);
      } else if (s.shine) { s.shine.destroy(); s.shine = null; }
    }
    for (const [id, s] of this.squadSprites) {
      if (alive.has(id)) continue;
      if (s.shine) s.shine.destroy();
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
      wipe(g);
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
    if (audio && v) for (const q of sounds) if (q.x > v.x0 && q.x < v.x1 && q.y > v.y0 && q.y < v.y1) audio.play(q.name);
  }

  /** Hojas, copos, mariposas, luciérnagas, pájaros y destellos de ventana, solo de cerca. */
  _updateAmbient(camera, dayProgress) {
    if (camera.zoom >= 1.2 && (this.frame % 60 === 0 || !this.glintSpots)) {
      this.glintSpots = [];
      for (const [, obj] of this.shown) {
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
    this.ambient.big = this.detailS >= 8;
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
    this._trimAgents();
    // cada uno conserva su sprite mientras se le vea: repartirlos por orden los cambiaba todos cada vez que alguien se iba
    const own = this.agentOwn || (this.agentOwn = new Map());
    const free = this.agentFree || (this.agentFree = []);
    const v = this.view;
    const lightTurn = this.cityLife.pace < 45 ? 5 : 3; // la luz de cada uno se recalcula cada tantos fotogramas
    let figures = 3; // peatones nuevos que se dibujan en este fotograma; los demás, con menos detalle hasta que les toque
    let drawn = false; // sin trabajadores, un coche nuevo por fotograma como mucho
    agents.forEach((a) => {
      const far = v && (a.x < v.x0 - 24 || a.x > v.x1 + 24 || a.y < v.y0 - 24 || a.y > v.y1 + 24);
      if (a.inside || far) return; // dentro de un edificio lo dibuja city-life.js
      let s = own.get(a);
      if (!s) {
        s = takeSpare(free);
        if (!s) {
          s = new Sprite(Texture.EMPTY);
          s.light = {}; // su luz de noche (street-light.js)
          s.halo = null; // el de sus faros
          s.number = this.agentSprites.push(s);
          enter(this.objectLayer, s);
        }
        own.set(a, s);
      }
      s.seenAt = this.frame;
      show(s);
      let key = agentKey(a, night, this.qLook, S);
      let e = this.agentCache.get(key);
      let q = S;
      if (!e && a.kind === 'car' && S > 1) {
        // los coches con carrocería modelada se hornean aparte; hasta que llegan, la figura sencilla
        const waiting = this.workers && !this.badSigs.has(key);
        if (waiting && !this.pending.has(key)) {
          const params = vehicleParams(a, night, this.qLook, S);
          // si ya está con menos detalle (y a esta hora), puede esperar a que todo lo demás tenga su imagen
          const good = S > 2 && this.agentCache.has(agentKey(a, night, this.qLook, S >> 1));
          const t = this.tight; // los que aún no asoman, al final: de cerca son la mayoría
          const seen = !t || (a.x > t.x0 && a.x < t.x1 && a.y > t.y0 && a.y < t.y1);
          this._ask(key, () => ({ kind: 'vehicle', params }), !seen ? RANK.SOON : good ? RANK.FINE : RANK.SEEN + 300);
        }
        if (waiting && s.artOf === a && s.artDir === a.dir && s.art.texture && !s.art.gone) e = s.art; // al anochecer cambian todos a la vez: siguen como estaban hasta que llegan
        else if (waiting || drawn) {
          for (q = S >> 1; q > 1 && !e; q >>= 1) e = this.agentCache.get(agentKey(a, night, this.qLook, q)); // la que ya se tenga
          if (!e) {
            q = 1;
            key = agentKey(a, night, this.qLook, q);
            e = this.agentCache.get(key);
          }
        } else drawn = true;
      } else if (!e && S > 1 && this.desk && this.desk.open) {
        const asked = key;
        this.desk.ask(asked, 'walker', { ...walkerParams(a, this.qLook, S), night }, (m) => {
          if (!this.agentCache.has(asked)) this._keepAgent(asked, { texture: this.store.fitted(m.fit, 'small'), px: { data: m.px, w: m.w, h: m.h }, ox: m.ox, oy: m.oy, S: m.S, glow: null, glowMargin: 0, lights: m.lights });
        });
        if (s.artOf === a && s.art.texture && !s.art.gone) e = s.art; // mientras, sigue con la anterior
        else {
          q = 1;
          key = agentKey(a, night, this.qLook, q);
          e = this.agentCache.get(key);
        }
      } else if (!e && S > 1 && --figures < 0) {
        for (q = S >> 1; q > 1 && !e; q >>= 1) e = this.agentCache.get(agentKey(a, night, this.qLook, q));
        if (!e) {
          q = 1;
          key = agentKey(a, night, this.qLook, q);
          e = this.agentCache.get(key);
        }
      }
      if (!e) {
        const out = renderAgent(a, night, this.qLook, q);
        const texture = this.store.add(out.canvas.data, out.canvas.pw, out.canvas.ph);
        const glow = night && a.kind === 'car' && a.state !== 'parked' ? nightGlow([out.canvas]) : null;
        e = { texture, ox: out.ox, oy: out.oy, S: out.S, glow: this._glowTexture(glow), glowMargin: glow ? glow.margin : 0, px: { data: out.canvas.data, w: out.canvas.pw, h: out.canvas.ph } };
        this._keepAgent(key, e);
      }
      e.used = this.frame;
      s.artOf = a;
      s.art = e;
      s.artDir = a.dir;
      if (e.glow && this.glowLayer.visible) {
        let h = s.halo;
        if (!h) {
          h = s.halo = new Sprite(e.glow);
          enter(this.glowLayer, h);
          this.agentGlows.push(h);
        }
        if (h.texture !== e.glow) h.texture = e.glow;
        this._softenGlow(e.glow);
        show(h);
        h.alpha = 1;
        h.position.set(a.x - e.ox - e.glowMargin, a.y - e.oy - e.glowMargin);
        rank(h, a.z === undefined ? (a.px + a.py) * 4 - 0.4 : a.z + 0.02);
      } else if (s.halo) hide(s.halo);
      s.scale.set(1 / e.S);
      s.position.set(Math.round((a.x - e.ox) * e.S) / e.S, Math.round((a.y - e.oy) * e.S) / e.S);
      const cut = a.kind === 'car' && a.lot && a.z !== undefined ? this._lotCut(s, a, e) : null; // lo que tiene delante en su parcela
      const texture = cut ? s.cutTex : e.texture;
      if (s.texture !== texture) s.texture = texture;
      const z = a.z === undefined ? (a.px + a.py) * 4 - 0.5 : a.z;
      rank(s, z); // justo antes de un edificio de la misma profundidad; en su parcela, delante
      s.alpha = a.alpha === undefined ? 1 : a.alpha;
      if (a.kind === 'walker') this.heads.push({ x: a.x, y: a.y, z: z / 4, seed: a.seed, alpha: s.alpha, flip: a.seed % 2 === 0 });
      if (!this.streetLight.on || !e.px) StreetLight.off(s.light);
      else if (s.lightOf === a && s.lightArt === (cut || e) && (this.frame + s.number) % lightTurn) StreetLight.follow(s.light, s, a.x, a.y);
      else {
        s.lightOf = a;
        s.lightArt = cut || e;
        if (cut) (s.cutArt = s.cutArt || {}).loose = cut;
        this.streetLight.cast(s, cut ? s.cutArt : e, () => e.px, { x: a.x, y: a.y, z, size: a.kind === 'car' ? 1.7 : 1, self: a }, s.light);
      }
    });
    for (const [a, s] of own) {
      if (s.seenAt === this.frame) continue;
      hide(s);
      if (s.halo) hide(s.halo);
      StreetLight.off(s.light);
      s.lightOf = null;
      this._dropCut(s);
      own.delete(a);
      free.push(s);
    }
  }

  /**
   * Coche dentro de una parcela: su imagen sin lo que le tapa el edificio (lot-cut.js), en la textura propia del sprite.
   * Devuelve { px, w, h } o null si se ve entero. Solo se rehace cuando se mueve o cambia algo.
   */
  _lotCut(s, a, e) {
    const obj = this.objects.get(`b${a.lot.gx},${a.lot.gy}`);
    const life = obj && obj.entry && obj.sprite && obj.entry.life;
    if (!life || !life.dep || !e.px) return null;
    const X = s.x + e.ox - (obj.sprite.x - obj.entry.offX);
    const Y = s.y + e.oy - (obj.sprite.y - obj.entry.offY);
    const was = s.cut;
    if (was && was.e === e && was.life === life && was.X === X && was.Y === Y && was.dir === a.dir) return was.loose;
    const px = cutByLot(e, { X, Y, dir: a.dir }, life);
    const { w, h } = e.px;
    s.cut = { e, life, X, Y, dir: a.dir, loose: px && { px, w, h } };
    if (!px) return null;
    if (s.cutTex && (s.cutTex.width !== w || s.cutTex.height !== h)) { s.texture = Texture.EMPTY; this.store.drop(s.cutTex); s.cutTex = null; }
    if (s.cutTex) this.store.write(s.cutTex, px); else s.cutTex = this.store.add(px, w, h, 'small', { fixed: true });
    return s.cut.loose;
  }

  /** El coche se fue: suelta las imágenes recortadas de su sprite. */
  _dropCut(s) {
    if (s.cutTex) { s.texture = Texture.EMPTY; this.store.drop(s.cutTex); }
    const lit = s.cutArt;
    if (lit) {
      if (s.light.lit && (s.light.lit.texture === lit.tex || s.light.lit.texture === lit.old)) s.light.lit.texture = Texture.EMPTY;
      for (const t of [lit.tex, lit.old]) if (t) this.store.drop(t);
    }
    s.cutTex = s.cut = s.cutArt = null;
  }

  _keepAgent(key, e) {
    e.used = this.frame;
    e.bytes = e.px.w * e.px.h * 4;
    this.agentBytes += e.bytes;
    this.agentCache.set(key, e);
  }

  /** Coches y peatones que llevan un rato sin salir dejan sitio. */
  _trimAgents() {
    if (this.agentCache.size <= 900 && this.agentBytes <= AGENT_MB * 1048576) return;
    if (this.frame < (this.nextAgentTrim || 0)) return;
    this.nextAgentTrim = this.frame + 60;
    for (const [k, e] of this.agentCache) {
      if (this.frame - e.used < 180) continue;
      for (const s of this.agentGlows) if (s.texture === e.glow) s.texture = Texture.EMPTY;
      for (const s of this.agentSprites) if (s.texture === e.texture) s.texture = Texture.EMPTY;
      this.store.drop(e.texture);
      if (e.glow) this.store.drop(e.glow);
      StreetLight.free(e, this.store);
      this.agentBytes -= e.bytes;
      this.agentCache.delete(k);
    }
  }

  /** Durante la carga, una pieza de semáforo por fotograma: dibujarlas al acercarse daba tirones. */
  _warmSignals() {
    if (!this.signalJobs) {
      this.signalJobs = [];
      for (const S of [1, 4, 8]) if (S <= this.detailMax) for (const light of Object.keys(LIGHTS)) for (const { arm } of polesOf(15)) this.signalJobs.push([signalPost, light, S, arm], [signalLine, light, S, arm]);
    }
    const job = this.signalJobs.pop();
    if (!job) return;
    const [draw, light, S, arm] = job;
    const { key, canvas } = draw(light, S, arm);
    this._signalTexture(key, canvas, 'solid');
    if (draw === signalLine) this._signalTexture(key + '+', canvas, 'light');
    else this._signalTexture(light, signalGlow(light), 'halo');
    this.signalMade.add(`${draw.name}|${light}|${S}|${arm}`);
  }

  _signalTexture(key, canvas, mode) {
    let t = this.signalTex.get(key);
    if (!t) {
      const k = mode === 'halo' ? 4 : 1; // el halo, ya difuminado
      const c = document.createElement('canvas');
      c.width = canvas.width * k;
      c.height = canvas.height * k;
      const g = c.getContext('2d', { willReadFrequently: true }); // se lee enseguida: que no pase por la GPU
      g.drawImage(canvas, 0, 0, c.width, c.height);
      const { data } = g.getImageData(0, 0, c.width, c.height);
      t = mode === 'solid' ? this.store.add(data, c.width, c.height) : this.store.add(asLight(data), c.width, c.height, 'small', { ready: true });
      this.signalTex.set(key, t);
    }
    return t;
  }

  /** Semáforos a la vista con la luz que toca (signals.js), ordenados por profundidad con coches y peatones. */
  _drawSignals(grid, dayProgress) {
    const night = isNight(dayProgress);
    const v = this.view;
    const S = this.detailS >= 4 ? this.detailS : 1;
    // al acercarse, cada pieza nueva se dibuja por turnos; mientras, la de menos detalle que ya se tenga
    let turns = 1;
    this.signalsLeft = false;
    const piece = (draw, light, arm) => {
      for (const q of [S, 4, 1]) {
        if (q > S) continue;
        const key = `${draw.name}|${light}|${q}|${arm}`;
        if (!this.signalMade.has(key)) {
          if (q > 1 && turns <= 0) { this.signalsLeft = true; continue; }
          turns--;
          this.signalMade.add(key);
        }
        return { ...draw(light, q, arm), q };
      }
      return null;
    };
    const texture = (key, canvas, mode) => this._signalTexture(key, canvas, mode);
    const cars = night ? (grid.vehicles || []).filter((a) => a.kind === 'car') : null;
    for (const { gx, gy, mask } of (v && grid.junctions) || []) {
      const iso = IsoMath.gridToIso(gx, gy);
      if (iso.x < v.x0 - 40 || iso.x > v.x1 + 40 || iso.y < v.y0 - 40 || iso.y > v.y1 + 24) continue;
      for (const pole of polesOf(mask)) {
        const light = lightOf(gx, gy, pole.axis);
        const foot = footOf(pole);
        const p = piece(signalPost, light, pole.arm);
        const poleKey = `${gx},${gy},${pole.arm}`;
        let s = this.signalSprites.get(poleKey);
        if (!s) {
          s = { post: new Sprite(Texture.EMPTY), halo: new Sprite(Texture.EMPTY), line: new Sprite(Texture.EMPTY), shine: new Sprite(Texture.EMPTY) };
          s.halo.scale.set(1 / 4);
          for (const part of [s.post, s.line]) enter(this.objectLayer, part);
          for (const part of [s.shine, s.halo]) enter(this.glowLayer, part);
          this.signalSprites.set(poleKey, s);
        }
        s.seenAt = this.frame;
        const [x, y] = [iso.x + foot.x, iso.y + foot.y];
        s.post.texture = texture(p.key, p.canvas, 'solid');
        s.post.scale.set(1 / p.q);
        s.post.position.set(x - p.ox, y - p.oy);
        const z = (gx + gy + foot.depth) * 4 - 0.5;
        rank(s.post, z);
        show(s.post);
        const strip = piece(signalLine, light, pole.arm);
        const at = lineOf(pole);
        s.line.texture = texture(strip.key, strip.canvas, 'solid');
        s.line.scale.set(1 / strip.q);
        s.line.position.set(iso.x + at.x - strip.ox, iso.y + at.y - strip.oy);
        const floor = (gx + gy + at.depth - 1) * 4; // en el suelo: por debajo de los coches que esperan
        rank(s.line, floor);
        show(s.line);
        s.post.alpha = s.line.alpha = 1;
        if (!night) { hide(s.halo); hide(s.shine); } else { // la línea también brilla
          s.shine.texture = texture(strip.key + '+', strip.canvas, 'light');
          show(s.shine);
          show(s.halo);
          s.halo.alpha = 1;
          s.shine.alpha = covered(cars, gx, gy, at) ? 0 : light === 'red' ? 1 : 0.7; // el rojo alumbra menos: se iguala
          s.shine.scale.copyFrom(s.line.scale);
          s.shine.position.copyFrom(s.line.position);
          rank(s.shine, floor);
          s.halo.texture = texture(light, signalGlow(light), 'halo');
          const glow = glowAt(light, pole.arm);
          s.halo.position.set(x + glow.x - 7, y + glow.y - 7);
          rank(s.halo, z + 0.1);
        }
      }
    }
    for (const s of this.signalSprites.values()) if (s.seenAt !== this.frame) { hide(s.post); hide(s.line); hide(s.halo); hide(s.shine); }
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
    const entry = this._ghostArt(mock, def, true);
    const s = this.planSprites[0];
    s.texture = entry ? entry.image : Texture.EMPTY;
    if (!entry) return;
    s.scale.set(entry.scale || 1 / BAKE_SCALE);
    s.position.set(o.x + entry.offX, o.y + entry.offY);
  }

  _drawGhost(grid, ghost) {
    const g = this.ghostGraphics;
    const landing = this._landing(grid, ghost);
    const active = landing || showsGhost(ghost);
    this.ghostLayer.visible = active;
    const slide = this.ghostSlide;
    if (!active || ghost.area) { slide.at = null; this.ghostLayer.position.set(0, 0); }
    if (!active) return;

    const def = CONFIG.BUILDINGS[ghost.buildingId];
    if (!def) return;
    const tw = CONFIG.CANVAS.TILE_WIDTH;
    const th = CONFIG.CANVAS.TILE_HEIGHT;
    const bSize = def.size || 1;
    this.planSprites = this.planSprites || [];

    // Construcción por área: casillas marcadas y los edificios planificados
    if (ghost.area) {
      wipe(g);
      this.ghostShape = '';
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
        const entry = this._ghostArt(mock, d);
        const iso = IsoMath.gridToIso(it.gx, it.gy);
        s.texture = entry ? entry.image : Texture.EMPTY;
        if (!entry) return;
        s.scale.set(entry.scale || 1 / BAKE_SCALE);
        s.position.set(iso.x + entry.offX, iso.y + entry.offY);
      });
      return;
    }
    this.ghostSprite.visible = true;
    for (const s of this.planSprites) s.visible = false;
    const valid = landing || grid.canBuild(ghost.gx, ghost.gy, ghost.buildingId).allowed;
    const shape = [ghost.buildingId, ghost.gx, ghost.gy, ghost.rotation, valid].join('|');
    if (shape !== this.ghostShape) { // la huella solo se repinta al cambiar
      this.ghostShape = shape;
      wipe(g);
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
    }

    const mock = { id: ghost.buildingId, level: 1, rotation: ghost.rotation || 0, size: bSize, isRoot: true, damage: 0, gx: ghost.gx, gy: ghost.gy, variant: variantAt(def, ghost.gx, ghost.gy) };
    if (def.id === 'road') Object.assign(mock, grid.roadShapeAt(ghost.gx, ghost.gy));
    const entry = this._ghostArt(mock, def, true);
    const iso = IsoMath.gridToIso(ghost.gx, ghost.gy);
    // pasa de una casilla a otra deslizándose, en vez de a saltos
    const from = slide.at;
    if (from && from.id === def.id && Math.abs(from.x - iso.x) + Math.abs(from.y - iso.y) < 160) {
      slide.x += from.x - iso.x;
      slide.y += from.y - iso.y;
    } else slide.x = slide.y = 0;
    slide.at = { id: def.id, x: iso.x, y: iso.y };
    const keep = 0.68 ** this.frameScale;
    slide.x = Math.abs(slide.x) < 0.1 ? 0 : slide.x * keep;
    slide.y = Math.abs(slide.y) < 0.1 ? 0 : slide.y * keep;
    this.ghostLayer.position.set(slide.x, slide.y);
    this.ghostSprite.texture = entry ? entry.image : Texture.EMPTY;
    if (!entry) return; // la primera imagen está en camino: de momento, su huella
    this.ghostSprite.scale.set(entry.scale || 1 / BAKE_SCALE);
    this.ghostSprite.position.set(iso.x + entry.offX, iso.y + entry.offY);
  }

  /** Recién fijada y aún sin dibujar: la silueta sigue en su sitio hasta que aparece la obra, sin dejar un hueco. */
  _landing(grid, ghost) {
    if (!ghost || !ghost.active || !ghost.settled || ghost.area) return false;
    const tile = grid.getTile(ghost.gx, ghost.gy);
    if (!tile || !tile.building || tile.building.id !== ghost.buildingId) return false;
    const obj = this.objects.get(`b${ghost.gx},${ghost.gy}`);
    return !obj || !obj.entry;
  }

  /**
   * Vista previa de lo que se va a construir. La dibuja un trabajador: al arrastrar cambia de diseño en cada casilla y
   * hacerlo aquí paraba el juego hasta 0,4 s en una tablet. Primero sale una rápida, de menos detalle; al arrastrar se
   * mantiene la que haya, y el diseño que toca en esa casilla se dibuja al detenerse.
   * @param {boolean} [alone] es la única que se enseña: la pedida antes, si no ha salido, ya no hace falta
   * @returns {object|null} con `image`, la textura que se enseña
   */
  _ghostArt(mock, def, alone = false) {
    if (!this.workers || !PIXEL_HOUSES.has(def.id)) {
      const entry = this._ghostEntry(mock, def);
      entry.image = this._combined(entry);
      return entry;
    }
    const was = this.detailS;
    const kind = mock.zone ? `${def.id}${mock.w}x${mock.h}` : def.id; // una zona de otro tamaño no sirve de muestra
    const last = this.textureCache.get(this.ghostLast.get(kind));
    const [S, look] = [Math.min(last ? 4 : mock.size > 4 ? 1 : 2, was), this.qLook];
    this.detailS = S;
    const sig = `plan|${this._signature(mock, def, 0.4, null)}`;
    this.detailS = was;
    let entry = this.textureCache.get(sig);
    const spot = `${kind},${mock.gx},${mock.gy}`;
    if (alone && spot !== this.ghostSpot) { this.ghostSpot = spot; this.ghostRest = this._tickAt + GHOST_REST; }
    if (entry) this.ghostLast.set(kind, sig);
    else if (this.badSigs.has(sig)) return null;
    else if (alone && last && this._tickAt < this.ghostRest) entry = last;
    else {
      if (alone && this.ghostWant !== sig) this.queue.list.delete(this.ghostWant);
      if (alone) this.ghostWant = sig;
      if (this.ghostFor.size > 200) this.ghostFor.clear(); // pedidas que nunca llegaron a dibujarse
      this.ghostFor.set(sig, kind);
      this._ask(sig, () => {
        if (this.textureCache.has(sig)) return null;
        const now = [this.detailS, this.qLook];
        [this.detailS, this.qLook] = [S, look];
        const job = this._pixelJob(mock, def, 0.4);
        [this.detailS, this.qLook] = now;
        job.params.asGhost = true;
        return job;
      }, RANK.NOW - 1);
      entry = last;
      if (!entry) return null;
    }
    entry.lastUsed = this.frame;
    entry.image = entry.texture;
    return entry;
  }

  /** Imagen de lo que se va a construir: se dibuja al momento, así que nunca a la densidad más cara. */
  _ghostEntry(mock, def) {
    const S = this.detailS;
    this.detailS = Math.min(4, S);
    try { return this._entryFor(mock, def, 0.4, null).entry; } finally { this.detailS = S; }
  }

  _drawScreenFx(dayProgress) {
    const g = this.screenFx;
    const w = this.app.screen.width;
    const h = this.app.screen.height;

    const sky = skyTint(dayProgress);
    const night = (sky && sky.night) || 0;
    const key = sky ? `${w},${h},${!!night},${sky.color},${sky.alpha.toFixed(2)}` : '';
    if (key !== this.skyKey || g.touched) { // el cielo cambia muy despacio: no se repinta en cada fotograma
      this.skyKey = key;
      wipe(g);
      wipe(this.nightSky);
      if (sky) (night ? this.nightSky : g).rect(0, 0, w, h).fill({ color: sky.color, alpha: sky.alpha });
    }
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
    if (this.contextLostAt) {
      // solo cuenta el tiempo con el juego delante: al volver de otra aplicación la GPU tarda un momento en regresar
      const now = performance.now();
      this.lostFor += Math.min(1000, now - this.lostTick);
      this.lostTick = now;
      if (this.lostFor > 3000) throw Object.assign(new Error(`${this.engineLabel()}: la GPU se perdió y no se recuperó`), { gpuGone: true }); // main.js vuelve a empezar
      return;
    }
    this.frame++;
    const tickNow = performance.now(); // la animación va por tiempo real, no por fotogramas
    this.animationTick += Math.min(0.1, (tickNow - (this._tickAt || tickNow)) / 1000) * 3;
    this._tickAt = tickNow;
    this.bakedThisFrame = 0;
    this.bakeDeadline = performance.now() + (this.loading ? LOAD_BAKE_MS : BAKE_MS);
    if (camera.x !== this.camX || camera.y !== this.camY || camera.zoom !== this.camZ) {
      [this.camX, this.camY, this.camZ] = [camera.x, camera.y, camera.zoom];
      this.movedAt = tickNow;
    }
    if (!this.loading) this.queue.watch(tickNow - this.lastRender, tickNow, tickNow - this.movedAt > STILL);
    this._watchPerformance(performance.now());
    if (this.pending.size) this._reapStuckJobs();
    this._updateDetail(camera);
    this._updateView(camera);

    // Cámara: un solo cambio de transformación en la GPU
    this._updateSeason(dayProgress);
    this.world.position.set(Math.round(camera.x + (camera.shakeOffsetX || 0)), Math.round(camera.y + (camera.shakeOffsetY || 0)));
    this.world.scale.set(camera.zoom);
    this.lightWorld.position.copyFrom(this.world.position);
    this.lightWorld.scale.copyFrom(this.world.scale);

    const gridChanged = grid !== this.lastGrid;
    this._takeBaked();
    this._pump();
    if (this.desk) this.desk.deliver();
    this.terrain.update(grid, this.qLook);
    if (this.laying) this._layTerrain();
    // De lejos el terreno se suaviza (con píxeles exactos el césped parpadearía al mover la cámara)
    const smooth = camera.zoom < 1;
    if (smooth !== this.terrainSmooth) {
      this.terrainSmooth = smooth;
      for (const t of this.terrainTextures) filterMode(t.source, smooth ? 'linear' : 'nearest');
    }
    if (gridChanged) {
      for (const obj of this.objects.values()) {
        obj.sprite.destroy();
        if (obj.lot) obj.lot.destroy();
        if (obj.glow) obj.glow.destroy();
        if (obj.dark) obj.dark.destroy();
      }
      this.objects.clear();
      this.shown.length = 0;
      this.lastGrid = grid;
    }

    if (this.waterLayer.visible) {
      const v = this.view;
      const look = this.frame % RANK_EVERY === 0; // cuáles asoman se mira cada pocos fotogramas
      if (look) this.waterNear.length = 0;
      for (const s of look ? this.waterSprites : this.waterNear) {
        if (s.x < v.x0 + 96 || s.x > v.x1 - 128 || s.y < v.y0 + 48 || s.y > v.y1 - 192) { hide(s); continue; }
        const f = glintFrame(this.animationTick, s.gx, s.gy);
        if (look) { show(s); this.waterNear.push(s); }
        s.alpha = f >= 0 ? 1 : 0; // (ocultarlo rehace la lista de dibujo)
        if (f >= 0) s.texture = this.glints[f];
      }
    }

    const whole = gridChanged || this.loading;
    const resting = this.syncX === this.view.x0 && this.syncY === this.view.y0 && !this.pending.size && !this.queue.size && !this.left.near;
    if (whole || this.sync || grid.redraw || this.frame - (this.syncAt || 0) >= (resting ? SYNC_REST : SYNC_BUSY)) {
      if (!this.sync) grid.redraw = false; // (con uno a medias, otro justo después)
      if (!this.sync) [this.syncAt, this.syncX, this.syncY] = [this.frame, this.view.x0, this.view.y0];
      const full = whole || this.left.missing > 0 || this.frame - this.fullSyncAt >= FULL_SYNC;
      if (full && !this.sync) this.fullSyncAt = this.frame;
      if (this._syncTurn(grid, dayProgress, full, whole)) this.cullDue = true;
      if (whole) this.cullAt = null;
      if (!this.cullAt) this._cull();
    }
    if (whole || this.frame % SYNC_EVERY === 1) this.terrainHD.update(this.view, this.detailS);
    if (this.loading) {
      // nadie ve el mapa: solo se preparan dibujos; de vez en cuando se pinta para que la GPU reciba lo que ya está
      this._drawVehicles(grid, dayProgress);
      this._warmSignals();
      if (!this.reserved && this.frame % 10 === 5 && this.store.pages.length) this.reserved = !this.store.reserve();
      if (this.frame % 10 === 0) {
        this._cull();
        this.store.flush(() => this._regroup());
        if (!this.warm) this._warmUp();
        this.app.render();
      }
      return;
    }
    this._swayTrees(camera);
    const zone = placementTarget(ghostState);
    const spot = zone ? `${zone.gx},${zone.gy},${zone.w},${zone.h}` : '';
    if (gridChanged || spot !== this.fadeSpot || this.frame % (SYNC_EVERY * 2) === 0) { // al moverla, en el mismo fotograma
      if (spot && spot !== this.fadeSpot) this.movedAt = this._tickAt; // arrastrando una obra, el juego también va antes que los detalles
      this.fadeSpot = spot;
      this._updateFadeTargets(grid, ghostState);
    }
    this._applyFades();
    this.wreckLife.jolt(this.objects.values(), this.frameScale);
    this.wreckLife.update(this.frameScale);
    this._drawDanger();
    this._drawEffects();
    this._drawGhost(grid, ghostState);
    this.streetLight.begin(this.detailS >= 4 && isNight(dayProgress) && !!this.view, this.shown, grid.vehicles || [], this.view);
    this.heads.length = 0;
    this._drawVehicles(grid, dayProgress);
    if (gridChanged || this.signalsLeft || this.frame % SYNC_EVERY === 2) this._drawSignals(grid, dayProgress);
    this.cityLife.big = this.detailS >= 8; // figuras al doble
    // con la calle llena, los vecinos avanzan en los fotogramas en que no le toca al tráfico
    this.lifeOwed = (this.lifeOwed || 0) + this.frameScale / 60;
    const rest = this.trafficTurn && !this.lifeRested && this.cityLife.shown > LIFE_TURNS && !gridChanged;
    this.cityLife.halved = this.cityLife.shown > LIFE_TURNS && (rest || this.lifeRested);
    this.lifeRested = rest;
    if (rest) this.heads.push(...this.lifeHeads);
    else {
      const from = this.heads.length;
      this.cityLife.turnMs = this._spare(1.2, this.cityLife.halved ? 5 : 3.5, 11);
      const owed = this.lifeOwed;
      this.lifeOwed = 0;
      this._liveCity(owed, grid, dayProgress);
      this.lifeHeads = this.heads.slice(from);
    }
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

    // todo lo que rehace la lista de dibujo, en el mismo fotograma; mejor en uno con poco trabajo
    const wait = this.frame - (this.tidyAt || 0);
    const tidy = wait >= RANK_LATE || (wait >= RANK_EVERY && performance.now() - (this.frameFrom || 0) < EASY_MS);
    if (tidy) this.tidyAt = this.frame;
    const lights = !tidy && this.frame - (this.lightsAt || 0) >= RANK_EVERY && this.frame > this.tidyAt + 1; // las luces, en otro
    if (lights) this.lightsAt = this.frame;
    this._cull(tidy);
    if (tidy) settleRanks(0);
    else if (lights) settleRanks(1);
    this.store.flush(() => this._regroup());
    this.app.render();
  }

  /** Hace avanzar `dt` segundos a los vecinos de los edificios a la vista. */
  _liveCity(dt, grid, dayProgress) {
    this.cityLife.update(dt, this.objects, this.view, this.detailS >= 4, (window.gameInstance && window.gameInstance.dangers.list) || [], this.streetLight, {
      traffic: window.gameInstance && window.gameInstance.traffic, grid, hour: dayProgress, style: this.qLook.snow > 0.3 ? 1 : 0, heads: this.heads, shown: this.shown,
    });
  }

  /**
   * Estrena durante la carga lo que la GPU prepara la primera vez que lo usa (el filtro de las luces y el dibujo en
   * mosaico de la lluvia y las nubes): si no, la primera noche o la primera lluvia daban un parón de medio segundo.
   */
  _warmUp() {
    this.warm = true;
    const box = new Container();
    const lights = new Container();
    lights.addChild(new Sprite(Texture.WHITE));
    lights.filters = [this.glowMix];
    const shade = new Sprite(Texture.WHITE);
    shade.blendMode = 'multiply';
    box.addChild(...this.weather.prepare().map((texture) => new TilingSprite({ texture, width: 16, height: 16 })), shade, new Graphics().rect(0, 0, 8, 8).fill({ color: 0xffffff, alpha: 0.5 }), lights);
    const target = RenderTexture.create({ width: 32, height: 32 });
    try {
      this.app.renderer.render({ container: box, target });
    } catch (e) {
      recordError(`preparación: ${(e && e.message) || e}`);
    }
    lights.filters = null;
    box.destroy({ children: true });
    target.destroy(true);
  }
}
