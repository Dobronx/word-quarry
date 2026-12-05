// Word Quarry — canvas rendering. Every screen is drawn here: title (with
// the rules, controls and twist on screen), playing (grid, chain panel,
// word bar, buttons, feedback), paused, and game over. Layout is fixed at
// 1280x720 logical pixels; main.js scales for devicePixelRatio.

import { CONFIG, PALETTE } from './config.js';

export const W = 1280;
export const H = 720;
export const GRID_X = 48;
export const GRID_Y = 128;
export const TILE = 82;
export const GAP = 8;

export function gridRect() {
  return {
    x: GRID_X,
    y: GRID_Y,
    w: CONFIG.cols * TILE + (CONFIG.cols - 1) * GAP,
    h: CONFIG.rows * TILE + (CONFIG.rows - 1) * GAP,
  };
}

export function tileCenter(col, row) {
  return {
    x: GRID_X + col * (TILE + GAP) + TILE / 2,
    y: GRID_Y + row * (TILE + GAP) + TILE / 2,
  };
}

export function tileAtPoint(x, y) {
  const g = gridRect();
  if (x < g.x || y < g.y || x >= g.x + g.w || y >= g.y + g.h) return null;
  const col = Math.floor((x - g.x) / (TILE + GAP));
  const row = Math.floor((y - g.y) / (TILE + GAP));
  if (col >= CONFIG.cols || row >= CONFIG.rows) return null;
  // Reject clicks that land in the gap between tiles.
  const lx = (x - g.x) % (TILE + GAP);
  const ly = (y - g.y) % (TILE + GAP);
  if (lx > TILE || ly > TILE) return null;
  return { col, row };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, weight = 600, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, size, color, lineHeight) {
  ctx.fillStyle = color;
  ctx.font = `500 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

function drawBackground(ctx) {
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, W, H);
  // Faint rock strata at the bottom, drawn once per frame from fixed
  // shapes (no randomness, so screenshots are stable).
  ctx.fillStyle = PALETTE.bgDeep;
  ctx.beginPath();
  ctx.moveTo(0, 660);
  ctx.lineTo(180, 620);
  ctx.lineTo(420, 655);
  ctx.lineTo(700, 618);
  ctx.lineTo(980, 652);
  ctx.lineTo(1280, 622);
  ctx.lineTo(1280, 720);
  ctx.lineTo(0, 720);
  ctx.closePath();
  ctx.fill();
}

function drawHeader(ctx, state) {
  text(ctx, '⛏ WORD QUARRY', 48, 52, 30, PALETTE.gold, 800);
  text(ctx, `SCORE  ${state.score}`, 640, 52, 26, PALETTE.cream, 800, 'center');
  const urgent = state.timeLeft <= 10 && state.screen === 'playing';
  text(
    ctx,
    `⏱ ${Math.max(0, Math.ceil(state.timeLeft))}s`,
    1232, 52, 26,
    urgent ? PALETTE.red : PALETTE.cream, 800, 'right',
  );
  // Timer bar.
  const frac = Math.max(0, state.timeLeft / CONFIG.shiftSeconds);
  ctx.fillStyle = PALETTE.rock;
  rr(ctx, 880, 76, 352, 10, 5);
  ctx.fill();
  ctx.fillStyle = urgent ? PALETTE.red : PALETTE.gold;
  if (frac > 0) {
    rr(ctx, 880, 76, Math.max(10, 352 * frac), 10, 5);
    ctx.fill();
  }
}

function drawTile(ctx, cell, col, row, selected, hinted, cursor, now) {
  const c = tileCenter(col, row);
  const drop = cell.born ? Math.max(0, 1 - (now - cell.born) / 220) : 0;
  const y = c.y - drop * 90;
  const x = c.x;
  ctx.save();
  if (drop > 0) ctx.globalAlpha = 1 - drop * 0.5;
  ctx.fillStyle = selected ? PALETTE.tileHot : hinted ? '#bfe3a8' : PALETTE.tile;
  rr(ctx, x - TILE / 2, y - TILE / 2, TILE, TILE, 12);
  ctx.fill();
  ctx.lineWidth = selected ? 4 : 2;
  ctx.strokeStyle = selected ? PALETTE.gold : PALETTE.tileEdge;
  ctx.stroke();
  text(ctx, cell.letter, x, y - 6, 40, PALETTE.ink, 800, 'center');
  text(ctx, String(cell.value), x + TILE / 2 - 10, y + TILE / 2 - 12, 13, PALETTE.inkSoft, 700, 'right');
  if (cursor && cursor.col === col && cursor.row === row) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.blue;
    ctx.setLineDash([6, 5]);
    rr(ctx, x - TILE / 2 - 4, y - TILE / 2 - 4, TILE + 8, TILE + 8, 14);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawSelectionPath(ctx, grid, selection) {
  if (selection.length < 2) return;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  selection.forEach((cell, i) => {
    const c = tileCenter(cell.col, cell.row);
    if (i === 0) ctx.moveTo(c.x, c.y);
    else ctx.lineTo(c.x, c.y);
  });
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawPanel(ctx, x, y, w, h, title) {
  ctx.fillStyle = PALETTE.rock;
  rr(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.rockEdge;
  ctx.stroke();
  text(ctx, title, x + 20, y + 26, 15, PALETTE.dim, 700);
}

function drawButton(ctx, b) {
  ctx.fillStyle = b.enabled ? (b.hot ? PALETTE.gold : PALETTE.tile) : '#3a2f28';
  rr(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = b.enabled ? PALETTE.tileEdge : '#54463a';
  ctx.stroke();
  text(
    ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 17,
    b.enabled ? PALETTE.ink : '#8a7a68', 800, 'center',
  );
}

export function drawTitle(ctx, state) {
  drawBackground(ctx);
  text(ctx, '⛏ WORD QUARRY', 640, 118, 64, PALETTE.gold, 800, 'center');
  text(ctx, 'Mine words from the rock — then chain them, letter to letter.', 640, 168, 22, PALETTE.cream, 500, 'center');

  // How-to-play panel: the rules, controls and twist, on screen.
  const px = 240;
  const py = 205;
  const pw = 800;
  const ph = 330;
  ctx.fillStyle = PALETTE.rock;
  rr(ctx, px, py, pw, ph, 16);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.rockEdge;
  ctx.stroke();
  text(ctx, 'HOW TO PLAY', px + 28, py + 32, 18, PALETTE.gold, 800);
  let y = py + 74;
  y = wrapText(ctx, '1 · Click tiles next to each other to spell a word (3+ letters). Press MINE or Enter to dig it out — the letters above fall and fresh rock drops in.', px + 28, y, pw - 56, 19, PALETTE.cream, 28) + 30;
  y = wrapText(ctx, '2 · THE CHAIN: your next word must start with the last letter of the word you just mined. Every chained word multiplies your points — ×2, ×3, up to ×5.', px + 28, y, pw - 56, 19, PALETTE.chain, 28) + 30;
  y = wrapText(ctx, '3 · Stuck? SHUFFLE (3×) opens a new vein. HINT (3×) shows a word. You have 75 seconds — dig deep, chain long.', px + 28, y, pw - 56, 19, PALETTE.cream, 28) + 26;
  wrapText(ctx, 'Controls: mouse / touch to pick tiles · arrows + Space to pick · Enter to mine · Backspace to clear · S shuffle · H hint · P pause · M mute', px + 28, y, pw - 56, 16, PALETTE.dim, 24);

  text(ctx, 'CLICK OR PRESS ENTER TO START', 640, 578, 20, PALETTE.gold, 800, 'center');
  if (state.best > 0) {
    text(ctx, `Best score: ${state.best}`, 640, 616, 18, PALETTE.dim, 600, 'center');
  }
}

export function drawPlaying(ctx, state, now) {
  drawBackground(ctx);
  drawHeader(ctx, state);
  const g = gridRect();
  ctx.fillStyle = PALETTE.rock;
  rr(ctx, g.x - 14, g.y - 14, g.w + 28, g.h + 28, 16);
  ctx.fill();

  drawSelectionPath(ctx, state.grid, state.selection);
  const selSet = new Set(state.selection.map((s) => `${s.col},${s.row}`));
  const hintSet = new Set((state.hintPath || []).map((s) => `${s.col},${s.row}`));
  for (let r = 0; r < CONFIG.rows; r++) {
    for (let c = 0; c < CONFIG.cols; c++) {
      drawTile(
        ctx, state.grid.at(c, r), c, r,
        selSet.has(`${c},${r}`), hintSet.has(`${c},${r}`),
        state.cursor, now,
      );
    }
  }

  // Right panel.
  const px = 640;
  const pw = 592;
  // Chain panel.
  drawPanel(ctx, px, 128, pw, 132, 'THE CHAIN');
  if (state.anchor) {
    text(ctx, `Next word must start with`, px + 20, 178, 18, PALETTE.cream, 500);
    text(ctx, state.anchor, px + 300, 196, 52, PALETTE.chain, 800, 'center');
    text(ctx, `Chain ×${state.chain}  —  best ×${state.bestChain}`, px + 20, 226, 17, PALETTE.dim, 600);
    text(ctx, 'chained words multiply points', px + 340, 226, 15, PALETTE.dim, 500);
  } else {
    text(ctx, 'Mine any word to open the vein.', px + 20, 186, 20, PALETTE.cream, 500);
    text(ctx, 'Its last letter becomes the next word’s first letter.', px + 20, 218, 16, PALETTE.dim, 500);
  }

  // Current word bar.
  drawPanel(ctx, px, 276, pw, 108, 'YOUR WORD');
  const word = state.selection.map((s) => state.grid.at(s.col, s.row).letter).join('');
  const valid = state.wordValid;
  text(ctx, word || '— pick tiles —', px + 20, 330, 34, word ? PALETTE.cream : PALETTE.dim, 800);
  const status = !word
    ? ''
    : valid === true
      ? '✓ a real word — mine it!'
      : valid === 'chain'
        ? `✗ must start with ${state.anchor}`
        : valid === 'short'
          ? '… keep going (3+ letters)'
          : '✗ not in the word list';
  text(ctx, status, px + 20, 364, 16, valid === true ? PALETTE.green : PALETTE.red, 600);

  // Buttons.
  state.buttons.forEach((b) => drawButton(ctx, b));

  // Words found.
  drawPanel(ctx, px, 500, pw, 150, `WORDS MINED  (${state.wordsFound.length})`);
  if (state.wordsFound.length === 0) {
    text(ctx, 'Nothing mined yet — dig in!', px + 20, 566, 17, PALETTE.dim, 500);
  } else {
    const recent = state.wordsFound.slice(-4);
    recent.forEach((w, i) => {
      text(ctx, w.word, px + 20, 556 + i * 24, 17, PALETTE.cream, 700);
      text(ctx, `+${w.points}${w.chain > 1 ? `  ×${w.chain}` : ''}`, px + pw - 20, 556 + i * 24, 17, PALETTE.gold, 700, 'right');
    });
  }

  // Feedback toast, bottom-right so it never covers the footer line.
  if (state.feedback && now < state.feedback.until) {
    const f = state.feedback;
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = f.kind === 'good' ? PALETTE.green : f.kind === 'bad' ? PALETTE.red : PALETTE.blue;
    const tw = ctx.measureText(f.text).width + 36;
    rr(ctx, 1232 - tw, 664, tw, 36, 18);
    ctx.fill();
    ctx.globalAlpha = 1;
    text(ctx, f.text, 1232 - tw / 2, 683, 17, '#101010', 700, 'center');
  }

  text(ctx, 'Arrows + Space pick · Enter mine · Backspace clear · S shuffle · H hint · P pause · M mute', 640, 700, 13, PALETTE.dim, 500, 'center');
}

export function drawPaused(ctx, state) {
  drawPlaying(ctx, state, performance.now());
  ctx.fillStyle = 'rgba(16,13,11,0.82)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', 640, 320, 56, PALETTE.gold, 800, 'center');
  text(ctx, 'Press P or click to carry on digging', 640, 380, 20, PALETTE.cream, 500, 'center');
}

export function drawOver(ctx, state) {
  drawBackground(ctx);
  text(ctx, 'SHIFT OVER', 640, 110, 54, PALETTE.gold, 800, 'center');
  text(ctx, 'The quarry rests. Here is what you dug out:', 640, 158, 20, PALETTE.cream, 500, 'center');

  const px = 390;
  const pw = 500;
  ctx.fillStyle = PALETTE.rock;
  rr(ctx, px, 200, pw, 300, 16);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.rockEdge;
  ctx.stroke();
  const rows = [
    ['FINAL SCORE', String(state.score)],
    ['Words mined', String(state.wordsFound.length)],
    ['Best chain', `×${state.bestChain}`],
    ['Best word', state.bestWord ? `${state.bestWord.word}  (+${state.bestWord.points})` : '—'],
    ['Best score', String(Math.max(state.best, state.score))],
  ];
  rows.forEach(([label, value], i) => {
    const y = 246 + i * 52;
    text(ctx, label, px + 28, y, 19, PALETTE.dim, 600);
    text(ctx, value, px + pw - 28, y, 22, i === 0 ? PALETTE.gold : PALETTE.cream, 800, 'right');
  });
  if (state.score >= state.best && state.score > 0) {
    text(ctx, '★ NEW BEST SCORE ★', 640, 540, 22, PALETTE.gold, 800, 'center');
  }
  text(ctx, 'Press Enter or click to dig another shift', 640, 600, 20, PALETTE.cream, 600, 'center');
}
