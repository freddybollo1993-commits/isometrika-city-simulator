/**
 * DIAGNÓSTICO Y MOTOR GRÁFICO
 * Guarda en la sesión los últimos errores para que Ajustes los muestre: así se pueden diagnosticar
 * fallos desde el móvil, donde no hay consola a mano. También elige el motor gráfico (el jugador
 * puede probar varios) y recuerda en el dispositivo cuáles funcionaron y cuáles fallaron, para
 * arrancar con el motor compatible en vez de dejar el mapa en blanco.
 */

import { Preferences } from './preferences.js';
import { APP_BUILD } from '../version.js';

const KEY = 'isometrica_errors';
const ENGINES_KEY = 'isometrica_engines';
const LEGACY_GPU_KEY = 'isometrica_gpu_failed'; // versiones anteriores: un único fallo de la GPU

/** Motores que se pueden elegir en Ajustes. */
export const ENGINES = [
  { id: 'auto', label: 'Automático (recomendado)', short: 'Automático' },
  { id: 'webgl2', label: 'WebGL 2', short: 'WebGL 2' },
  { id: 'webgl2-safe', label: 'WebGL 2 seguro (lotes pequeños)', short: 'WebGL 2 seguro' },
  { id: 'webgl1', label: 'WebGL 1 (más compatible)', short: 'WebGL 1' },
  { id: 'webgpu', label: 'WebGPU (Vulkan en Android)', short: 'WebGPU' },
  { id: 'canvas', label: 'Compatible (sin GPU)', short: 'Compatible' },
];
export const engineName = (id) => (ENGINES.find((e) => e.id === id) || ENGINES[0]).label;

export const isMobile = () => typeof navigator !== 'undefined'
  && (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1);

/** Motor elegido por el jugador ('auto' si no eligió). */
export function engineChoice() {
  const v = Preferences.get('engine');
  return ENGINES.some((e) => e.id === v) ? v : 'auto';
}

// Automático prefiere, por este orden, un motor que ya funcionó en este dispositivo
const AUTO_ORDER = ['webgl2', 'webgpu', 'webgl2-safe', 'webgl1'];

/**
 * Motor concreto que corresponde a una elección. 'auto' usa el mejor motor que ya funcionó aquí;
 * si no hay ninguno probado, WebGL 2 seguro en móviles y WebGL 2 en escritorio.
 */
export function resolveEngine(choice) {
  if (choice !== 'auto') return choice;
  const res = engineResults();
  const ok = AUTO_ORDER.find((id) => res[id] && res[id].ok);
  if (ok) return ok;
  return isMobile() ? 'webgl2-safe' : 'webgl2';
}

/**
 * Motor con el que se arranca: el que toca y, si ese falló hace poco, otro que también use la GPU. El compatible (Canvas 2D,
 * con menos detalle) queda para cuando no va ninguno.
 */
export function startEngine(choice = engineChoice()) {
  const first = resolveEngine(choice);
  if (first === 'canvas') return first;
  const order = isMobile() ? ['webgl2-safe', 'webgl2', 'webgl1'] : ['webgl2', 'webgl2-safe', 'webgl1'];
  return [first, ...order].find((id) => !gpuFailure(id)) || 'canvas';
}

/** Todos los fallos anotados son de otra versión del juego o de otro día: no hay motivo para seguir en el compatible. */
export const onlyOldFailures = () => {
  const ids = Object.entries(engineResults()).filter(([, r]) => r && !r.ok && !r.unavailable).map(([id]) => id);
  return ids.length > 0 && ids.every((id) => !gpuFailure(id));
};

let currentEngine = 'webgl2';
export const setCurrentEngine = (id) => { currentEngine = id; };
export const getCurrentEngine = () => currentEngine;

/** Anota un error (solo su primera línea y sin repetir el último). */
export function recordError(text) {
  try {
    const line = String(text).split('\n')[0].slice(0, 220);
    const list = JSON.parse(sessionStorage.getItem(KEY) || '[]');
    if (list[list.length - 1] === line) return;
    list.push(line);
    sessionStorage.setItem(KEY, JSON.stringify(list.slice(-5)));
  } catch (e) {
    // sin almacenamiento de sesión
  }
}

export function recentErrors() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || '[]');
  } catch (e) {
    return [];
  }
}

/** Resultado de cada motor en este dispositivo: { id: { ok, info, at } }. */
export function engineResults() {
  try {
    const map = JSON.parse(localStorage.getItem(ENGINES_KEY) || '{}');
    const legacy = JSON.parse(localStorage.getItem(LEGACY_GPU_KEY) || 'null');
    if (legacy && !map.webgl2) map.webgl2 = { ok: false, info: legacy.info, at: legacy.at };
    return map;
  } catch (e) {
    return {};
  }
}

/** `unavailable`: el navegador no ofrece ese motor (no es un fallo de la GPU ni impide arrancar). */
export function setEngineResult(id, ok, info, unavailable = false) {
  try {
    const map = engineResults();
    const { losses } = map[id] || {}; // aguantar un minuto no borra la cuenta de las veces que se ha perdido
    map[id] = { ok, info: String(info).slice(0, 300), at: Date.now(), build: APP_BUILD, ...(ok && losses ? { losses } : {}), ...(unavailable ? { unavailable: true } : {}) };
    localStorage.setItem(ENGINES_KEY, JSON.stringify(map));
    localStorage.removeItem(LEGACY_GPU_KEY);
  } catch (e) {
    // sin almacenamiento
  }
}

/** La GPU falló con el motor en uso: se recuerda un tiempo (con el estado de ese momento). */
export const markGpuFailed = (info) => setEngineResult(currentEngine, false, info);

const FORGET = 24 * 3600e3; // un fallo no dura más de un día: el móvil pudo tener un mal momento
const LOSS_SPAN = 10 * 60e3;
const LOSSES = 3; // pérdidas de la GPU en ese rato que ya son un problema del motor

/**
 * El navegador ha retirado la GPU. En un móvil es normal (otra aplicación la necesita) y casi siempre vuelve: solo
 * cuenta como fallo del motor si se repite varias veces en poco rato.
 * @returns {boolean} si ya se da el motor por malo
 */
export function noteGpuLoss(info, now = Date.now()) {
  try {
    const map = engineResults();
    const was = map[currentEngine] || {};
    const losses = [...(was.losses || []).filter((t) => now - t < LOSS_SPAN), now];
    const bad = losses.length >= LOSSES;
    map[currentEngine] = bad
      ? { ok: false, info: String(info).slice(0, 300), at: now, build: APP_BUILD }
      : { ok: true, info: was.ok && was.info ? was.info : 'funciona', at: now, build: APP_BUILD, losses };
    localStorage.setItem(ENGINES_KEY, JSON.stringify(map));
    return bad;
  } catch (e) {
    return false;
  }
}

/** El fallo por el que no conviene arrancar con ese motor, o null. Se olvida al día siguiente y con cada versión del juego. */
export function gpuFailure(id = currentEngine, now = Date.now()) {
  const r = engineResults()[id];
  if (!r || r.ok || r.unavailable) return null;
  // un archivo que no se descargó es cosa de la red: se vuelve a intentar siempre
  if (/dynamically imported module|importing a module script|error loading/i.test(r.info)) return null;
  return r.build !== APP_BUILD || now - r.at > FORGET ? null : r;
}

export function clearGpuFailure(id = currentEngine) {
  try {
    const map = engineResults();
    delete map[id];
    localStorage.setItem(ENGINES_KEY, JSON.stringify(map));
    localStorage.removeItem(LEGACY_GPU_KEY);
  } catch (e) {
    // sin almacenamiento
  }
}
