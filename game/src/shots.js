// Word Quarry — deterministic screenshot staging. ?shot=start|play|chain|end
// puts the game into a fixed, readable state (fixed seed, scripted moves
// through real game code) so the screenshots are real renders of the game
// and reproducible. Only used when the page is opened with ?shot=.

import { SCREENS } from './config.js';

// Play a real word through the game's own input path: pick its tiles in
// order, then submit. Returns the word mined, or null.
function playWord(game, word) {
  const found = game.grid.findWords().find((w) => w.word === word);
  if (!found) return null;
  for (const cell of found.path) game.onTile(cell.col, cell.row, true);
  game.onSubmit();
  return word;
}

function playAnyWord(game, startsWith) {
  const words = game.grid.findWords();
  const options = startsWith
    ? words.filter((w) => w.word[0] === startsWith)
    : words;
  if (options.length === 0) return null;
  // Prefer a mid-length word so the board state reads well.
  const pick = options.sort((a, b) => b.word.length - a.word.length)[0];
  for (const cell of pick.path) game.onTile(cell.col, cell.row, true);
  game.onSubmit();
  return pick.word;
}

// Select (but do not submit) a word on the board, so the play screenshot
// shows a live selection with its path highlighted.
function selectWord(game, startsWith) {
  const words = game.grid.findWords();
  const options = startsWith
    ? words.filter((w) => w.word[0] === startsWith)
    : words;
  if (options.length === 0) return null;
  const pick = options.sort((a, b) => b.word.length - a.word.length)[0];
  for (const cell of pick.path) game.onTile(cell.col, cell.row, true);
  return pick.word;
}

export function stageShot(game, shot) {
  if (shot === 'start') {
    game.screen = SCREENS.title;
    return;
  }
  if (shot === 'play') {
    game.start();
    // Mine two real words so the panel shows mined words and a chain.
    playAnyWord(game);
    playAnyWord(game, game.anchor);
    // Then select a third word and leave it on screen.
    selectWord(game, game.anchor);
    game.timeLeft = 61;
    return;
  }
  if (shot === 'chain') {
    game.start();
    // Build a real chain of three words so the panel shows ×4.
    playAnyWord(game);
    playAnyWord(game, game.anchor);
    playAnyWord(game, game.anchor);
    selectWord(game, game.anchor);
    game.timeLeft = 47;
    return;
  }
  if (shot === 'end') {
    game.start();
    playAnyWord(game);
    playAnyWord(game, game.anchor);
    playAnyWord(game, game.anchor);
    // End the shift with real stats on the board.
    game.timeLeft = 0;
    game.gameOver();
    return;
  }
}
