// Word Quarry — input. Mouse/touch picks tiles on the grid; the keyboard
// moves a cursor (arrows), selects (Space/Enter), submits (Enter), clears
// (Backspace/Escape), shuffles (S), hints (H), pauses (P) and mutes (M).
// All input goes through callbacks the game wires up, so the logic stays
// testable without a DOM. Coordinates are logical 1280x720 pixels, the
// space the renderer draws in, whatever the devicePixelRatio is.

import { W, H } from './render.js';

export class Input {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.hooks = hooks;
    this.cursor = { col: 0, row: 0 };
    this.pointerDown = false;
    canvas.addEventListener('pointerdown', (e) => this.onPointer(e, true));
    canvas.addEventListener('pointermove', (e) => {
      if (this.pointerDown) this.onPointer(e, false);
    });
    window.addEventListener('pointerup', () => {
      this.pointerDown = false;
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('blur', () => {
      this.pointerDown = false;
    });
  }

  pixels(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  }

  tileAt(clientX, clientY) {
    const p = this.pixels(clientX, clientY);
    return this.hooks.tileAtPoint(p.x, p.y);
  }

  onPointer(e, isDown) {
    e.preventDefault();
    this.hooks.soundEnsure();
    if (isDown) this.pointerDown = true;
    const tile = this.tileAt(e.clientX, e.clientY);
    if (tile) {
      this.cursor = { col: tile.col, row: tile.row };
      this.hooks.tilePressed(tile.col, tile.row, isDown);
      return;
    }
    if (isDown) this.hooks.outsidePressed(this.pixels(e.clientX, e.clientY));
  }

  onKey(e) {
    if (e.code === 'Tab') return;
    const k = this.hooks;
    switch (e.code) {
      case 'ArrowUp':
      case 'ArrowDown':
      case 'ArrowLeft':
      case 'ArrowRight': {
        e.preventDefault();
        const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
        this.cursor.col = Math.max(0, Math.min(5, this.cursor.col + d[0]));
        this.cursor.row = Math.max(0, Math.min(5, this.cursor.row + d[1]));
        k.cursorMoved(this.cursor.col, this.cursor.row);
        break;
      }
      case 'Space':
        e.preventDefault();
        k.soundEnsure();
        k.tilePressed(this.cursor.col, this.cursor.row, true);
        break;
      case 'Enter':
        e.preventDefault();
        k.soundEnsure();
        k.submitPressed();
        break;
      case 'Backspace':
      case 'Escape':
        e.preventDefault();
        k.clearPressed();
        break;
      case 'KeyS':
        k.shufflePressed();
        break;
      case 'KeyH':
        k.hintPressed();
        break;
      case 'KeyP':
        k.pausePressed();
        break;
      case 'KeyM':
        k.mutePressed();
        break;
      default:
        break;
    }
  }
}
