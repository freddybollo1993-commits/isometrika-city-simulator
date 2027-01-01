/**
 * ORDEN DE DIBUJO DE LO QUE SE MUEVE
 * Cada cambio de `zIndex` obliga a Pixi a reordenar y rehacer la lista de dibujo. Con decenas de personas y coches
 * andando pasaba en todos los fotogramas; aquí los cambios pequeños, quien aparece y quien se va esperan y se aplican
 * juntos cada pocos fotogramas.
 */

const JUMP = 4; // una casilla: con más diferencia ha cambiado de sitio y se aplica ya
const later = new Map(); // sprite → orden que le toca

export function rank(sprite, z) {
  if (!sprite.visible) { later.set(sprite, z); return; } // aún no se ve: se coloca al aparecer
  const d = sprite.zIndex - z;
  if (d < JUMP && d > -JUMP) {
    if (d) later.set(sprite, z);
    else if (later.size) later.delete(sprite);
    return;
  }
  later.delete(sprite);
  sprite.zIndex = z;
}

const leaving = new Set(); // los que ya no se ven y aún figuran en la lista
const arriving = new Set(); // los que aparecen con el próximo repaso

/** Deja de verse ya (transparente) y sale de la lista con el próximo repaso: encender y apagar también la rehace. */
export function hide(sprite) {
  if (!sprite.visible) { arriving.delete(sprite); return; }
  if (sprite.gone) return;
  sprite.gone = true;
  sprite.alpha = 0;
  leaving.add(sprite);
}

/** Vuelve a verse con el próximo repaso (o ya, si aún figura en la lista); la opacidad la pone quien llama. */
export function show(sprite) {
  if (sprite.gone) {
    sprite.gone = false;
    leaving.delete(sprite);
  }
  if (!sprite.visible) arriving.add(sprite);
}

/** Saca de una lista de sprites sin dueño uno que ya no figure en la de dibujo: cambiarlo de sitio no la rehace. */
export function takeSpare(free) {
  for (let i = free.length - 1; i >= 0; i--) if (!free[i].gone) return free.splice(i, 1)[0];
  return undefined;
}

const entering = []; // sprites nuevos y la capa a la que van
/** Añade un sprite recién creado a su capa con el próximo repaso. Las capas de luz (`layer.lane` = 1) llevan repaso propio. */
export function enter(layer, sprite) {
  if (layer.lane) sprite.lane = layer.lane;
  entering.push([layer, sprite]);
}

/** Aplica los pendientes; con `lane`, solo los de la ciudad (0) o los de las luces (1): cada una rehace su propia lista. */
export function settleRanks(lane = -1) {
  const turn = (sprite) => lane < 0 || (sprite.lane || 0) === lane;
  const wait = [];
  for (const pair of entering) {
    const [layer, sprite] = pair;
    if (!turn(sprite)) wait.push(pair);
    else if (!sprite.destroyed && !layer.destroyed) layer.addChild(sprite);
  }
  entering.length = 0;
  entering.push(...wait);
  for (const sprite of leaving) {
    if (!turn(sprite)) continue;
    leaving.delete(sprite);
    sprite.gone = false;
    if (!sprite.destroyed) sprite.visible = false;
  }
  for (const sprite of arriving) {
    if (!turn(sprite)) continue;
    arriving.delete(sprite);
    if (!sprite.destroyed) sprite.visible = true;
  }
  for (const [sprite, z] of later) {
    if (!turn(sprite)) continue;
    later.delete(sprite);
    if (!sprite.destroyed) sprite.zIndex = z;
  }
}
