import test from 'node:test';
import assert from 'node:assert/strict';
import { UIManager } from '../js/game/ui.js';

/** Interfaz mínima: solo la pantalla de inicio y un juego que anota las velocidades pedidas. */
function fakeUI(playSpeed) {
  const classes = new Set(['hidden']);
  const ui = Object.create(UIManager.prototype);
  ui.elTitleScreen = { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) } };
  ui.updateTitleScreen = () => {};
  ui.closeModals = () => {};
  ui.game = { playSpeed, speeds: [], setSpeed(s) { this.speeds.push(s); } };
  return ui;
}

test('el tiempo se detiene en el menú de inicio y arranca al entrar en la partida', () => {
  const ui = fakeUI(undefined);
  ui.showTitleScreen();
  assert.equal(ui.isTitleOpen(), true);
  assert.deepEqual(ui.game.speeds, [0]);
  ui.hideTitleScreen();
  assert.equal(ui.isTitleOpen(), false);
  assert.deepEqual(ui.game.speeds, [0, 1]);
});

test('al volver del menú se recupera la velocidad que llevaba la partida', () => {
  const ui = fakeUI(2);
  ui.showTitleScreen();
  ui.hideTitleScreen();
  assert.deepEqual(ui.game.speeds, [0, 2]);
});
