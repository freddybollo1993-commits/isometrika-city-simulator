/**
 * TRABAJADOR DEL TALLER
 * Fabrica las tomas fuera del hilo principal, para que el juego no dé tirones. Recibe { id, name, seed } y devuelve
 * { id, pcm } con las muestras (transferidas, sin copiarlas).
 */

import { forge } from './recipes.js';

self.onmessage = (e) => {
  const { id, name, seed } = e.data;
  try {
    const pcm = forge(name, seed);
    self.postMessage({ id, pcm }, [pcm.buffer]);
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
