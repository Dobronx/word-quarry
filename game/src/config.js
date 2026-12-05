// Word Quarry — tuning, palette and letter values.
// One small word game: mine words from a letter grid, then chain them —
// every next word must start with the last letter of the word before it.

export const CONFIG = {
  cols: 6,
  rows: 6,
  minWord: 3,
  maxWord: 8,
  shiftSeconds: 75,
  shuffles: 3,
  hints: 3,
  // Chain multiplier grows with each chained word: 1, 2, 3, 4, 5 (capped).
  chainCap: 5,
  // A mined word scores the sum of its letter values, times 10, times the
  // chain multiplier, plus a length bonus of 25 per letter past 3.
  lengthBonus: 25,
  // New tiles drop in from above after a mine; the refill guarantees the
  // anchor letter (the chain's required first letter) is on the board.
};

// Scrabble-style letter values: common letters are cheap, rare ones pay.
export const LETTER_VALUES = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5,
  L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4,
  W: 4, X: 8, Y: 4, Z: 10,
};

// English letter frequency weights used when filling the grid, so the
// board reads like real words instead of random Scrabble tiles.
export const LETTER_WEIGHTS = {
  A: 82, B: 15, C: 28, D: 43, E: 127, F: 22, G: 20, H: 61, I: 70,
  J: 2, K: 8, L: 40, M: 24, N: 68, O: 75, P: 19, Q: 1, R: 60, S: 63,
  T: 91, U: 28, V: 10, W: 24, X: 2, Y: 20, Z: 1,
};

// Vowels are forced into the grid often enough that words stay findable.
export const VOWELS = ['A', 'E', 'I', 'O', 'U'];

export const PALETTE = {
  bg: '#171310',
  bgDeep: '#100d0b',
  rock: '#2b2320',
  rockEdge: '#4a3a30',
  tile: '#f5e6c8',
  tileEdge: '#c9a86a',
  tileHot: '#ffd97a',
  tileMined: '#8a6d3b',
  ink: '#241a12',
  inkSoft: '#6b543a',
  gold: '#f2b544',
  goldSoft: '#d99a2b',
  cream: '#f7ead0',
  dim: '#a89880',
  green: '#7fc96b',
  red: '#e26d5a',
  blue: '#7fb8d9',
  chain: '#ff9d5c',
};

export const SCREENS = {
  title: 'title',
  playing: 'playing',
  paused: 'paused',
  over: 'over',
};
