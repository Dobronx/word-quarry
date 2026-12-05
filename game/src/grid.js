// Word Quarry — the board model. Pure logic, no DOM: a grid of letter
// tiles, word selection along adjacent tiles, mining, gravity, refill,
// and the chain rule that makes the game: every word after the first must
// start with the last letter of the word before it.

import { CONFIG, LETTER_VALUES, LETTER_WEIGHTS, VOWELS } from './config.js';
import { pickWeighted, shuffle } from './random.js';
import { WORDS, PREFIXES, isWord } from './words.js';

export function cellKey(col, row) {
  return `${col},${row}`;
}

export function neighbours(col, row) {
  const out = [];
  for (let dc = -1; dc <= 1; dc++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (dc === 0 && dr === 0) continue;
      const c = col + dc;
      const r = row + dr;
      if (c >= 0 && c < CONFIG.cols && r >= 0 && r < CONFIG.rows) {
        out.push({ col: c, row: r });
      }
    }
  }
  return out;
}

function randomLetter(rng) {
  return pickWeighted(rng, LETTER_WEIGHTS);
}

// Find a random adjacent path of `length` cells starting anywhere.
function randomPath(rng, length) {
  const startCol = Math.floor(rng() * CONFIG.cols);
  const startRow = Math.floor(rng() * CONFIG.rows);
  const path = [{ col: startCol, row: startRow }];
  const seen = new Set([cellKey(startCol, startRow)]);
  while (path.length < length) {
    const last = path[path.length - 1];
    const options = neighbours(last.col, last.row).filter(
      (n) => !seen.has(cellKey(n.col, n.row)),
    );
    if (options.length === 0) return null;
    const next = options[Math.floor(rng() * options.length)];
    path.push(next);
    seen.add(cellKey(next.col, next.row));
  }
  return path;
}

export class Grid {
  constructor(rng) {
    this.rng = rng;
    // cells[row][col] = { letter, value, born } — born stamps the drop
    // animation so new tiles slide in from above.
    this.cells = [];
    this.generate();
  }

  generate() {
    this.cells = [];
    for (let r = 0; r < CONFIG.rows; r++) {
      const row = [];
      for (let c = 0; c < CONFIG.cols; c++) {
        row.push({ letter: randomLetter(this.rng), value: 0, born: 0 });
      }
      this.cells.push(row);
    }
    for (let r = 0; r < CONFIG.rows; r++) {
      for (let c = 0; c < CONFIG.cols; c++) {
        this.cells[r][c].value = LETTER_VALUES[this.cells[r][c].letter] ?? 1;
      }
    }
    // Plant a few real words on the board so the first moves always exist.
    const plantable = WORDS.filter((w) => w.length >= 3 && w.length <= 5);
    const picks = shuffle(this.rng, plantable).slice(0, 4);
    for (const word of picks) {
      const path = randomPath(this.rng, word.length);
      if (!path) continue;
      path.forEach((cell, i) => {
        this.cells[cell.row][cell.col].letter = word[i];
        this.cells[cell.row][cell.col].value =
          LETTER_VALUES[word[i]] ?? 1;
      });
    }
    // Keep vowels common enough that words stay findable.
    let vowels = 0;
    for (const row of this.cells) {
      for (const cell of row) if (VOWELS.includes(cell.letter)) vowels++;
    }
    while (vowels < 10) {
      const c = Math.floor(this.rng() * CONFIG.cols);
      const r = Math.floor(this.rng() * CONFIG.rows);
      if (!VOWELS.includes(this.cells[r][c].letter)) {
        this.cells[r][c].letter = VOWELS[Math.floor(this.rng() * VOWELS.length)];
        this.cells[r][c].value = 1;
        vowels++;
      }
    }
  }

  at(col, row) {
    if (col < 0 || col >= CONFIG.cols || row < 0 || row >= CONFIG.rows) {
      return null;
    }
    return this.cells[row][col];
  }

  // Every valid word currently spelled on the board, as {word, path}.
  // Used for hints and for the playtest, not shown to the player.
  findWords() {
    const found = [];
    const seen = new Set();
    const walk = (path, text) => {
      if (text.length >= CONFIG.minWord && isWord(text)) {
        if (!seen.has(text)) {
          seen.add(text);
          found.push({ word: text, path: path.slice() });
        }
      }
      if (text.length >= CONFIG.maxWord) return;
      // Prune: no dictionary word continues from these letters.
      if (!PREFIXES.has(text)) return;
      const last = path[path.length - 1];
      for (const n of neighbours(last.col, last.row)) {
        if (path.some((p) => p.col === n.col && p.row === n.row)) continue;
        const cell = this.at(n.col, n.row);
        walk([...path, n], text + cell.letter);
      }
    };
    for (let r = 0; r < CONFIG.rows; r++) {
      for (let c = 0; c < CONFIG.cols; c++) {
        walk([{ col: c, row: r }], this.at(c, r).letter);
      }
    }
    return found;
  }

  // Remove the tiles of a mined word, drop the tiles above down, and fill
  // the gaps with fresh letters. If an anchor letter is required (the
  // chain's next first letter), make sure it appears on the board.
  mine(path, anchorLetter, now) {
    for (const cell of path) this.cells[cell.row][cell.col] = null;
    for (let c = 0; c < CONFIG.cols; c++) {
      let write = CONFIG.rows - 1;
      for (let r = CONFIG.rows - 1; r >= 0; r--) {
        if (this.cells[r][c] !== null) {
          if (write !== r) {
            this.cells[write][c] = this.cells[r][c];
            this.cells[r][c] = null;
          }
          write--;
        }
      }
      for (let r = write; r >= 0; r--) {
        const letter = randomLetter(this.rng);
        this.cells[r][c] = { letter, value: LETTER_VALUES[letter] ?? 1, born: now };
      }
    }
    if (anchorLetter) {
      let hasAnchor = false;
      for (const row of this.cells) {
        for (const cell of row) if (cell.letter === anchorLetter) hasAnchor = true;
      }
      if (!hasAnchor) {
        const c = Math.floor(this.rng() * CONFIG.cols);
        const r = Math.floor(this.rng() * 2);
        this.cells[r][c] = {
          letter: anchorLetter,
          value: LETTER_VALUES[anchorLetter] ?? 1,
          born: now,
        };
      }
      // The chain must stay playable: guarantee a whole word starting
      // with the anchor, not just the letter. If none is on the board,
      // plant one on a random path.
      if (!this.findWords().some((w) => w.word[0] === anchorLetter)) {
        const candidates = shuffle(
          this.rng,
          WORDS.filter(
            (w) => w[0] === anchorLetter && w.length >= 3 && w.length <= 5,
          ),
        );
        for (const word of candidates.slice(0, 40)) {
          const path = randomPath(this.rng, word.length);
          if (!path) continue;
          path.forEach((cell, i) => {
            this.cells[cell.row][cell.col].letter = word[i];
            this.cells[cell.row][cell.col].value = LETTER_VALUES[word[i]] ?? 1;
          });
          break;
        }
      }
    }
  }

  // Shuffle the letters in place (keeps the same multiset, new layout).
  shuffleLetters() {
    const letters = [];
    for (const row of this.cells) {
      for (const cell of row) letters.push(cell.letter);
    }
    const mixed = shuffle(this.rng, letters);
    let i = 0;
    for (let r = 0; r < CONFIG.rows; r++) {
      for (let c = 0; c < CONFIG.cols; c++) {
        this.cells[r][c].letter = mixed[i++];
        this.cells[r][c].value = LETTER_VALUES[this.cells[r][c].letter] ?? 1;
      }
    }
  }
}

// Score a mined word: letter values x10, +25 per letter past 3, x chain.
export function scoreWord(word, chain) {
  let base = 0;
  for (const ch of word) base += LETTER_VALUES[ch] ?? 1;
  const lengthBonus = Math.max(0, word.length - CONFIG.minWord) * CONFIG.lengthBonus;
  return (base * 10 + lengthBonus) * chain;
}
