// Word Quarry — the game. State machine (title / playing / paused / over),
// selection rules, the chain, scoring, the 75-second shift, and the
// buttons. Pure logic plus a thin canvas loop; rendering lives in render.js.

import { CONFIG, SCREENS } from './config.js';
import { mulberry32 } from './random.js';
import { Grid, scoreWord } from './grid.js';
import { isWord } from './words.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import {
  W, H, tileAtPoint, drawTitle, drawPlaying, drawPaused, drawOver,
} from './render.js';
import { stageShot } from './shots.js';

const BEST_KEY = 'wordquarry-best';

export class Game {
  constructor(canvas, seed) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.seed = seed ?? (Math.floor(Math.random() * 2 ** 31) >>> 0);
    this.rng = mulberry32(this.seed);
    this.sound = new Sound();
    this.screen = SCREENS.title;
    this.best = 0;
    try {
      this.best = Number(window.localStorage.getItem(BEST_KEY) || 0) || 0;
    } catch {
      this.best = 0;
    }
    this.reset();
    this.input = new Input(canvas, {
      tileAtPoint: (x, y) => tileAtPoint(x, y),
      soundEnsure: () => this.sound.ensure(),
      tilePressed: (c, r, isDown) => this.onTile(c, r, isDown),
      outsidePressed: () => this.onOutside(),
      cursorMoved: (c, r) => { this.cursor = { col: c, row: r }; },
      submitPressed: () => this.onSubmit(),
      clearPressed: () => this.onClear(),
      shufflePressed: () => this.onShuffle(),
      hintPressed: () => this.onHint(),
      pausePressed: () => this.onPause(),
      mutePressed: () => {
        const muted = this.sound.toggleMute();
        this.feedback(muted ? 'Sound off' : 'Sound on', 'info', 1200);
      },
    });
    this.cursor = { col: 0, row: 0 };
    this.lastFrame = performance.now();
    this.timeLeft = CONFIG.shiftSeconds;
    this.lastTickSecond = -1;
    this.raf = null;
  }

  reset() {
    this.grid = new Grid(this.rng);
    this.selection = [];
    this.hintPath = null;
    this.anchor = null;
    this.chain = 1;
    this.bestChain = 1;
    this.score = 0;
    this.wordsFound = [];
    this.bestWord = null;
    this.timeLeft = CONFIG.shiftSeconds;
    this.lastTickSecond = -1;
    this.shufflesLeft = CONFIG.shuffles;
    this.hintsLeft = CONFIG.hints;
    this.feedbackMsg = null;
    this.wordValid = null;
    this.updateButtons();
  }

  start() {
    this.reset();
    this.screen = SCREENS.playing;
    this.sound.ensure();
    this.feedback('Mine any word to open the vein!', 'info', 2500);
  }

  feedback(text, kind, ms = 1800) {
    this.feedbackMsg = { text, kind, until: performance.now() + ms };
  }

  // ---- buttons (positions are set here so render + clicks agree) ----
  updateButtons() {
    const y = 400;
    this.buttons = [
      {
        id: 'mine', label: '⛏ MINE', x: 640, y, w: 180, h: 52,
        enabled: this.selection.length >= CONFIG.minWord && this.wordValid === true,
        hot: true,
      },
      {
        id: 'clear', label: 'CLEAR', x: 836, y, w: 130, h: 52,
        enabled: this.selection.length > 0,
      },
      {
        id: 'shuffle', label: `SHUFFLE (${this.shufflesLeft})`, x: 982, y, w: 130, h: 52,
        enabled: this.shufflesLeft > 0,
      },
      {
        id: 'hint', label: `HINT (${this.hintsLeft})`, x: 640, y: y + 62, w: 180, h: 44,
        enabled: this.hintsLeft > 0,
      },
    ];
  }

  buttonAt(x, y) {
    if (this.screen !== SCREENS.playing) return null;
    return this.buttons.find(
      (b) => b.enabled && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
    ) ?? null;
  }

  // ---- selection ----
  currentWord() {
    return this.selection
      .map((s) => this.grid.at(s.col, s.row).letter)
      .join('');
  }

  validateWord(word) {
    if (word.length < CONFIG.minWord) return 'short';
    if (this.anchor && word[0] !== this.anchor) return 'chain';
    if (!isWord(word)) return 'notword';
    return true;
  }

  refreshValidity() {
    this.wordValid = this.currentWord() ? this.validateWord(this.currentWord()) : null;
    this.updateButtons();
  }

  onTile(col, row, isDown) {
    if (this.screen === SCREENS.title) { this.start(); return; }
    if (this.screen === SCREENS.over) { this.screen = SCREENS.title; return; }
    if (this.screen === SCREENS.paused) { this.screen = SCREENS.playing; return; }
    if (this.screen !== SCREENS.playing) return;
    const last = this.selection[this.selection.length - 1];
    // Tapping the last tile again takes it back off.
    if (last && last.col === col && last.row === row) {
      this.selection.pop();
      this.hintPath = null;
      this.sound.unpick();
      this.refreshValidity();
      return;
    }
    // Already in the path (not last): ignore.
    if (this.selection.some((s) => s.col === col && s.row === row)) return;
    // Must be adjacent to the last tile, or start a fresh word.
    const adjacent = !last || (
      Math.abs(last.col - col) <= 1 && Math.abs(last.row - row) <= 1
    );
    if (!adjacent) {
      this.selection = [{ col, row }];
      this.hintPath = null;
      this.sound.pick(0);
      this.refreshValidity();
      return;
    }
    if (this.selection.length >= CONFIG.maxWord) {
      this.feedback(`Words stop at ${CONFIG.maxWord} letters`, 'bad', 1200);
      return;
    }
    this.selection.push({ col, row });
    this.hintPath = null;
    this.sound.pick(this.selection.length);
    this.refreshValidity();
  }

  onOutside(point) {
    if (this.screen === SCREENS.title) { this.start(); return; }
    if (this.screen === SCREENS.over) { this.screen = SCREENS.title; return; }
    if (this.screen !== SCREENS.playing || !point) return;
    const b = this.buttonAt(point.x, point.y);
    if (!b) return;
    if (b.id === 'mine') this.onSubmit();
    else if (b.id === 'clear') this.onClear();
    else if (b.id === 'shuffle') this.onShuffle();
    else if (b.id === 'hint') this.onHint();
  }

  onSubmit() {
    if (this.screen === SCREENS.title) { this.start(); return; }
    if (this.screen === SCREENS.over) { this.screen = SCREENS.title; return; }
    if (this.screen !== SCREENS.playing) return;
    const word = this.currentWord();
    const valid = this.validateWord(word);
    if (valid !== true) {
      if (valid === 'short') this.feedback('Words need 3+ letters', 'bad');
      else if (valid === 'chain') this.feedback(`The chain needs a word starting with ${this.anchor}`, 'bad');
      else this.feedback(`"${word}" is not in the word list`, 'bad');
      this.sound.invalid();
      return;
    }
    const points = scoreWord(word, this.chain);
    this.score += points;
    const entry = { word, points, chain: this.chain };
    this.wordsFound.push(entry);
    if (!this.bestWord || points > this.bestWord.points) this.bestWord = entry;
    if (this.chain > this.bestChain) this.bestChain = this.chain;
    this.sound.mine(word.length);
    if (this.chain > 1) this.sound.chain();
    this.feedback(`+${points}  ${word}${this.chain > 1 ? `  (chain ×${this.chain})` : ''}`, 'good', 2000);
    const newAnchor = word[word.length - 1];
    this.grid.mine(this.selection, newAnchor, performance.now());
    this.selection = [];
    this.hintPath = null;
    this.anchor = newAnchor;
    this.chain = Math.min(this.chain + 1, CONFIG.chainCap);
    // The chain must stay playable: if no word on the board starts with
    // the anchor, open a new vein instead of stranding the player.
    const options = this.grid.findWords().filter((w) => w.word[0] === this.anchor);
    if (options.length === 0) {
      const any = this.grid.findWords();
      if (any.length > 0) {
        const longest = any.sort((a, b) => b.word.length - a.word.length)[0];
        this.anchor = longest.word[0];
        this.chain = 1;
        this.feedback(`No word starts with ${newAnchor} — new vein: ${this.anchor}`, 'info', 2600);
      } else {
        this.grid.shuffleLetters();
        this.anchor = null;
        this.chain = 1;
        this.feedback('Board reshuffled — fresh vein!', 'info', 2600);
      }
    }
    this.refreshValidity();
  }

  onClear() {
    if (this.screen !== SCREENS.playing) return;
    if (this.selection.length === 0) return;
    this.selection = [];
    this.hintPath = null;
    this.sound.unpick();
    this.refreshValidity();
  }

  onShuffle() {
    if (this.screen !== SCREENS.playing || this.shufflesLeft <= 0) return;
    this.shufflesLeft--;
    this.grid.shuffleLetters();
    this.selection = [];
    this.hintPath = null;
    // A shuffle opens a new vein: the anchor resets to a letter that
    // starts a real word on the fresh board.
    const any = this.grid.findWords();
    this.anchor = any.length > 0 ? any[0].word[0] : null;
    this.chain = 1;
    this.sound.shuffle();
    this.feedback(`Shuffled — new vein: ${this.anchor ?? 'any word'}`, 'info', 2200);
    this.refreshValidity();
  }

  onHint() {
    if (this.screen !== SCREENS.playing || this.hintsLeft <= 0) return;
    const words = this.grid.findWords();
    const options = this.anchor
      ? words.filter((w) => w.word[0] === this.anchor)
      : words;
    if (options.length === 0) {
      this.feedback('No word to hint at right now', 'bad');
      return;
    }
    this.hintsLeft--;
    const pick = options[Math.floor(this.rng() * options.length)];
    this.hintPath = pick.path;
    this.feedback(`Hint: ${pick.word.length} letters, starts with ${pick.word[0]}`, 'info', 2600);
    this.refreshValidity();
  }

  onPause() {
    if (this.screen === SCREENS.playing) this.screen = SCREENS.paused;
    else if (this.screen === SCREENS.paused) this.screen = SCREENS.playing;
  }

  gameOver() {
    this.screen = SCREENS.over;
    this.sound.over();
    if (this.score > this.best) {
      this.best = this.score;
      try {
        window.localStorage.setItem(BEST_KEY, String(this.best));
      } catch {
        // Private mode: the best score just does not persist.
      }
    }
  }

  // ---- frame loop ----
  frame(now) {
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (this.screen === SCREENS.playing) {
      this.timeLeft -= dt;
      const sec = Math.ceil(this.timeLeft);
      if (sec <= 10 && sec !== this.lastTickSecond && sec > 0) {
        this.lastTickSecond = sec;
        this.sound.tick();
      }
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.gameOver();
      }
    }
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const dpr = window.devicePixelRatio || 1;
    ctx.scale(dpr, dpr);
    const state = {
      screen: this.screen,
      score: this.score,
      best: this.best,
      timeLeft: this.timeLeft,
      grid: this.grid,
      selection: this.selection,
      hintPath: this.hintPath,
      anchor: this.anchor,
      chain: this.chain,
      bestChain: this.bestChain,
      wordsFound: this.wordsFound,
      bestWord: this.bestWord,
      buttons: this.buttons,
      wordValid: this.wordValid,
      cursor: this.cursor,
      feedback: this.feedbackMsg,
    };
    if (this.screen === SCREENS.title) drawTitle(ctx, state);
    else if (this.screen === SCREENS.playing) drawPlaying(ctx, state, now);
    else if (this.screen === SCREENS.paused) drawPaused(ctx, state);
    else drawOver(ctx, state);
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  run() {
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }
}

// ---- boot ----
const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const seed = seedParam ? Number(seedParam) >>> 0 : undefined;
const canvas = document.getElementById('game');
const dpr = window.devicePixelRatio || 1;
canvas.width = W * dpr;
canvas.height = H * dpr;
canvas.style.width = `${W}px`;
canvas.style.height = `${H}px`;
const game = new Game(canvas, seed);
window.__quarry = game;
const shot = params.get('shot');
if (shot) {
  stageShot(game, shot);
  window.__shotReady = true;
}
game.run();
