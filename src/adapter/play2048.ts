/**
 * Everything that depends on how play2048.co works lives in this file.
 *
 * How the site works (checked 2026-09):
 * - The board is drawn on a <canvas> transferred to a render Web Worker, so
 *   neither the DOM nor the canvas pixels expose the tiles.
 * - On every change the main thread posts
 *   `{ type: 'call', call: 'update', args: [state] }` to that worker, where
 *   `state.board[y][x]` is `null` or `{ value, position }` and `state.state`
 *   is one of `fresh | playing | gameWon | gameOver | selecting`.
 * - Input: a capture-phase `keydown` listener on `window` maps `event.code`
 *   (`ArrowUp`, ...) to a move. Synthetic events work, even 30 ms apart.
 * - After 2048 a dialog offers "Start Over" and "Keep Going".
 * - No event we tried (resize, visibilitychange, focus, pageshow, resizing
 *   the canvas container) makes the page re-send `update` without a move.
 */
import type { Dir } from '../ai/board';

export interface GameSnapshot {
  /** `grid[y][x]` tile value, 0 for empty. */
  grid: number[][];
  state: string;
  score: number;
  moveCount: number;
}

/** `busy`: the player is choosing a power-up target; moves wait until they finish. */
export type StateClass = 'playable' | 'won' | 'over' | 'busy' | 'unknown';

export function classifyState(state: string): StateClass {
  switch (state) {
    case 'fresh':
    case 'playing':
      return 'playable';
    case 'gameWon':
      return 'won';
    case 'gameOver':
      return 'over';
    case 'selecting':
      return 'busy';
    default:
      return 'unknown';
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** Extract a snapshot from a message the page posts to its render worker. */
export function parseUpdateMessage(msg: unknown): GameSnapshot | null {
  if (!isRecord(msg) || msg.type !== 'call' || msg.call !== 'update' || !Array.isArray(msg.args)) return null;
  const state = msg.args[0];
  if (!isRecord(state) || !Array.isArray(state.board) || state.board.length !== 4) return null;

  const grid: number[][] = [];
  for (const row of state.board) {
    if (!Array.isArray(row) || row.length !== 4) return null;
    grid.push(row.map((tile) => (isRecord(tile) && typeof tile.value === 'number' ? tile.value : 0)));
  }
  return {
    grid,
    state: typeof state.state === 'string' ? state.state : '',
    score: typeof state.score === 'number' ? state.score : 0,
    moveCount: typeof state.moveCount === 'number' ? state.moveCount : 0,
  };
}

/**
 * Watch messages posted to any Worker (including ones created later).
 * Returns a function that removes the hook.
 */
export function installHook(onSnapshot: (s: GameSnapshot) => void): () => void {
  const proto = Worker.prototype;
  const original = proto.postMessage;
  proto.postMessage = function (this: Worker, ...args: unknown[]) {
    try {
      const snapshot = parseUpdateMessage(args[0]);
      if (snapshot) onSnapshot(snapshot);
    } catch {
      // Never let our code break the game.
    }
    return (original as (...a: unknown[]) => void).apply(this, args);
  } as typeof proto.postMessage;
  return () => {
    proto.postMessage = original;
  };
}

const KEY_CODES: Record<Dir, string> = {
  up: 'ArrowUp',
  right: 'ArrowRight',
  down: 'ArrowDown',
  left: 'ArrowLeft',
};

export function pressKey(dir: Dir): void {
  const code = KEY_CODES[dir];
  window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
}

/**
 * Ask the page to re-send its board without making a move. The site has no
 * such trigger today (see the header comment), so this does nothing; callers
 * fall back to probing with a move.
 */
export function requestSnapshot(): void {}

/** Click "Keep Going" on the win dialog. False if the button is not there. */
export function clickContinue(): boolean {
  for (const button of Array.from(document.querySelectorAll('button'))) {
    if (/^keep going$/i.test((button.textContent ?? '').trim())) {
      button.click();
      return true;
    }
  }
  return false;
}
