/**
 * Everything that depends on how 2048.org works lives in this file.
 *
 * How the site works (checked 2026-12): it runs the original open-source 2048.
 * - The game saves itself to `localStorage.gameState` after every move:
 *   `{ grid: { cells }, score, over, won, keepPlaying }`, where `cells[x][y]`
 *   is `null` or `{ value }`. When the game is lost the save is deleted.
 * - Input: a `keydown` listener on `document` reads `event.which`; an event
 *   without `keyCode` / `which` is ignored. The save updates synchronously.
 * - The save is deleted by the losing move itself, so that move's board and
 *   points are never saved; we replay the move on the last board we saw.
 * - After 2048, `.game-message` gets the class `game-won` (on the next frame)
 *   and offers `.keep-playing-button`. Clicking it does not save; the saved
 *   `keepPlaying` flag only turns true with the next move.
 * - The button works before the message is drawn (in a hidden tab, frames wait
 *   until the tab is shown), but the late frame then still shows "You win!".
 */
import { fromGrid, move, toGrid, type Dir } from '../ai/board';
import type { GameSnapshot, SiteAdapter, StateClass } from './types';

export interface SavedGame {
  /** `grid[y][x]` tile value, 0 for empty. */
  grid: number[][];
  score: number;
  over: boolean;
  won: boolean;
  keepPlaying: boolean;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** Read the page's save. Null if there is none or it does not look like a 4×4 game. */
export function parseGameState(raw: string | null): SavedGame | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data) || !isRecord(data.grid) || !Array.isArray(data.grid.cells)) return null;
  const cells = data.grid.cells as unknown[];
  if (cells.length !== 4 || !cells.every((col) => Array.isArray(col) && col.length === 4)) return null;

  const grid = [0, 1, 2, 3].map((y) =>
    [0, 1, 2, 3].map((x) => {
      const tile = (cells[x] as unknown[])[y];
      return isRecord(tile) && typeof tile.value === 'number' ? tile.value : 0;
    }),
  );
  return {
    grid,
    score: typeof data.score === 'number' ? data.score : 0,
    over: data.over === true,
    won: data.won === true,
    keepPlaying: data.keepPlaying === true,
  };
}

const KEY_CODES: Record<Dir, number> = { up: 38, right: 39, down: 40, left: 37 };
/** The original game's key map: arrows, vim keys (hjkl) and WASD. */
const KEY_DIRS: Record<number, Dir> = {
  38: 'up', 39: 'right', 40: 'down', 37: 'left',
  75: 'up', 76: 'right', 74: 'down', 72: 'left',
  87: 'up', 68: 'right', 83: 'down', 65: 'left',
};

function dirOf(e: KeyboardEvent): Dir | undefined {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return undefined; // the game ignores these
  return KEY_DIRS[e.which || e.keyCode];
}
const CODES: Record<Dir, string> = { up: 'ArrowUp', right: 'ArrowRight', down: 'ArrowDown', left: 'ArrowLeft' };

function classify(state: string): StateClass {
  switch (state) {
    case 'playing':
      return 'playable';
    case 'won':
      return 'won';
    case 'over':
      return 'over';
    default:
      return 'unknown';
  }
}

function tileCount(grid: number[][]): number {
  let n = 0;
  for (const row of grid) for (const v of row) if (v) n++;
  return n;
}

export function createOrg2048Adapter(): SiteAdapter {
  let onSnapshot: ((s: GameSnapshot) => void) | null = null;
  let last: GameSnapshot | null = null;
  let lastKey = '';

  /** `moved`: the move just made, used to finish the board when the save is gone. */
  function read(moved?: Dir): Omit<GameSnapshot, 'moveCount'> | null {
    const saved = parseGameState(localStorage.getItem('gameState'));
    if (saved) {
      const state = saved.over ? 'over' : saved.won && !saved.keepPlaying ? 'won' : 'playing';
      return { grid: saved.grid, state, score: saved.score };
    }
    // The save is deleted when the game is lost: replay the losing move on the
    // last board (its new tile is unknown, its merges and points are not).
    if (last) {
      if (moved && last.state !== 'over') {
        try {
          const r = move(fromGrid(last.grid), moved);
          if (r.moved) return { grid: toGrid(r.rows), state: 'over', score: last.score + r.gained };
        } catch {
          // a tile the AI board cannot hold: keep the last board
        }
      }
      return { grid: last.grid, state: 'over', score: last.score };
    }
    if (document.querySelector('.game-message.game-over')) {
      return { grid: [0, 1, 2, 3].map(() => [0, 0, 0, 0]), state: 'over', score: 0 };
    }
    return null;
  }

  /** Report the board if it changed (or always, with `force`). */
  function report(force: boolean, moved?: Dir): void {
    if (!onSnapshot) return;
    const now = read(moved);
    if (!now) return;
    const key = JSON.stringify(now);
    if (!force && key === lastKey) return;

    let moveCount = last?.moveCount ?? 0;
    const newGame = last !== null && (now.score < last.score || (now.score === 0 && tileCount(now.grid) <= 2));
    if (newGame) moveCount = 0;
    else if (last && key !== lastKey) {
      const lostJustNow = now.state === 'over' && last.state !== 'over';
      if (lostJustNow || JSON.stringify(now.grid) !== JSON.stringify(last.grid)) moveCount++;
    }

    lastKey = key;
    last = { ...now, moveCount };
    onSnapshot(last);
  }

  // The game listens on `document`; a listener on `window` runs after it.
  const onKey = (e: KeyboardEvent) => report(false, dirOf(e));
  // New Game / Try again / Keep going are links handled on click.
  const onClick = () => setTimeout(() => report(false), 0);

  return {
    install(callback) {
      onSnapshot = callback;
      window.addEventListener('keydown', onKey);
      document.addEventListener('click', onClick, true);
      return () => {
        onSnapshot = null;
        window.removeEventListener('keydown', onKey);
        document.removeEventListener('click', onClick, true);
      };
    },
    pressKey(dir) {
      const event = new KeyboardEvent('keydown', { key: CODES[dir], code: CODES[dir], bubbles: true, cancelable: true });
      Object.defineProperty(event, 'keyCode', { get: () => KEY_CODES[dir] });
      Object.defineProperty(event, 'which', { get: () => KEY_CODES[dir] });
      document.dispatchEvent(event);
    },
    requestSnapshot() {
      report(true);
    },
    clickContinue() {
      // Go by the save, not the message: the message is drawn on a later frame,
      // and a hidden tab draws no frames, but the button works all the same.
      const saved = parseGameState(localStorage.getItem('gameState'));
      const button = document.querySelector<HTMLElement>('.keep-playing-button');
      if (!saved?.won || saved.keepPlaying || saved.over || !button) return false;
      button.click();
      // The game's own frame for the winning move still shows "You win!" when it
      // runs. Ours is queued after it: close the message again before it is seen.
      requestAnimationFrame(() => {
        if (document.querySelector('.game-message')?.classList.contains('game-won')) button.click();
      });
      return true;
    },
    classify,
  };
}
