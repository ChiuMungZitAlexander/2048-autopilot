// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createOrg2048Adapter, parseGameState } from '../../src/adapter/org2048';
import type { GameSnapshot } from '../../src/adapter/types';

/** The page's saved state: `grid.cells[x][y]` is a column-major array of tiles. */
function saved(grid: number[][], extra: Partial<{ score: number; over: boolean; won: boolean; keepPlaying: boolean }> = {}) {
  const cells = [0, 1, 2, 3].map((x) =>
    [0, 1, 2, 3].map((y) => (grid[y][x] ? { position: { x, y }, value: grid[y][x] } : null)),
  );
  return JSON.stringify({ grid: { size: 4, cells }, score: 0, over: false, won: false, keepPlaying: false, ...extra });
}

const A = [
  [2, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 4, 0],
  [0, 0, 0, 2],
];
const B = [
  [2, 0, 0, 0],
  [0, 0, 0, 0],
  [4, 0, 0, 0],
  [2, 0, 0, 2],
];

/** A stand-in for the original game: on an arrow keyCode, save the next prepared state. */
function fakeGame(next: Array<string | null>) {
  const seen: Array<{ keyCode: number; which: number }> = [];
  const onKey = (e: KeyboardEvent) => {
    if (![37, 38, 39, 40].includes(e.keyCode)) return;
    seen.push({ keyCode: e.keyCode, which: e.which });
    if (!next.length) return;
    const state = next.shift()!;
    if (state === null) localStorage.removeItem('gameState');
    else localStorage.setItem('gameState', state);
  };
  document.addEventListener('keydown', onKey);
  return { seen, stop: () => document.removeEventListener('keydown', onKey) };
}

function messageBox(kind: '' | 'game-won' | 'game-over') {
  document.body.innerHTML = `
    <div class="game-message ${kind}"><p></p><div class="lower">
      <a class="keep-playing-button">Keep going</a><a class="retry-button">Try again</a>
    </div></div>`;
}

let game: ReturnType<typeof fakeGame> | null = null;
let uninstall: (() => void) | null = null;

beforeEach(() => {
  localStorage.clear();
  messageBox('');
});
afterEach(() => {
  game?.stop();
  game = null;
  uninstall?.();
  uninstall = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

function start(next: Array<string | null> = []) {
  const adapter = createOrg2048Adapter();
  const snaps: GameSnapshot[] = [];
  uninstall = adapter.install((s) => snaps.push(s));
  game = fakeGame(next);
  return { adapter, snaps };
}

describe('parseGameState', () => {
  test('turns the column-major cells into grid[y][x]', () => {
    expect(parseGameState(saved(A, { score: 12 }))).toEqual({
      grid: A,
      score: 12,
      over: false,
      won: false,
      keepPlaying: false,
    });
  });

  test.each([null, '', 'not json', '{"grid":{"cells":[]}}', '{"score":3}'])('rejects %s', (raw) => {
    expect(parseGameState(raw)).toBeNull();
  });
});

describe('2048.org adapter', () => {
  test('requestSnapshot reports the saved board', () => {
    localStorage.setItem('gameState', saved(A, { score: 8 }));
    const { adapter, snaps } = start();
    adapter.requestSnapshot();
    expect(snaps).toEqual([{ grid: A, state: 'playing', score: 8, moveCount: 0 }]);
    expect(adapter.classify('playing')).toBe('playable');
  });

  test('presses keys the original game understands: keydown on document with keyCode and which', () => {
    localStorage.setItem('gameState', saved(A));
    const { adapter } = start();
    adapter.pressKey('left');
    adapter.pressKey('up');
    adapter.pressKey('right');
    adapter.pressKey('down');
    expect(game!.seen).toEqual([
      { keyCode: 37, which: 37 },
      { keyCode: 38, which: 38 },
      { keyCode: 39, which: 39 },
      { keyCode: 40, which: 40 },
    ]);
  });

  test('reports the new board right after a move, and counts moves', () => {
    localStorage.setItem('gameState', saved(A));
    const { adapter, snaps } = start([saved(B, { score: 4 })]);
    adapter.requestSnapshot();
    adapter.pressKey('left');
    expect(snaps.at(-1)).toEqual({ grid: B, state: 'playing', score: 4, moveCount: 1 });
  });

  test('says nothing when a key press does not change the board', () => {
    localStorage.setItem('gameState', saved(A));
    const { adapter, snaps } = start();
    adapter.requestSnapshot();
    adapter.pressKey('left');
    expect(snaps).toHaveLength(1);
  });

  test('notices moves the player makes by hand', () => {
    localStorage.setItem('gameState', saved(A));
    const { snaps } = start([saved(B, { score: 4 })]);
    const e = new KeyboardEvent('keydown', { bubbles: true });
    Object.defineProperty(e, 'keyCode', { get: () => 40 });
    document.body.dispatchEvent(e);
    expect(snaps.at(-1)?.grid).toEqual(B);
  });

  test('a win that has not been continued is "won"', () => {
    localStorage.setItem('gameState', saved(A, { won: true }));
    const { adapter, snaps } = start();
    adapter.requestSnapshot();
    expect(snaps[0].state).toBe('won');
    expect(adapter.classify('won')).toBe('won');
  });

  /** Like the real game: Keep going closes the win message. */
  function keepGoingButton() {
    const click = vi.fn(() => document.querySelector('.game-message')!.classList.remove('game-won'));
    document.querySelector('.keep-playing-button')!.addEventListener('click', click);
    return click;
  }

  test('Keep going is clicked as soon as the save says won, before the message is drawn (hidden tabs draw nothing)', () => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    localStorage.setItem('gameState', saved(A, { won: true }));
    const { adapter } = start();
    const click = keepGoingButton();
    expect(adapter.clickContinue()).toBe(true);
    expect(click).toHaveBeenCalledTimes(1);
  });

  test('the win message the game draws after Keep going is closed in that same frame', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
    localStorage.setItem('gameState', saved(A, { won: true }));
    const { adapter } = start();
    const click = keepGoingButton();
    adapter.clickContinue();
    // The game's own frame, queued by the winning move, shows the message first.
    document.querySelector('.game-message')!.classList.add('game-won');
    frames.forEach((f) => f(0));
    expect(click).toHaveBeenCalledTimes(2);
    expect(document.querySelector('.game-message')!.classList.contains('game-won')).toBe(false);
  });

  test.each([
    ['still playing', {}],
    ['already continued', { won: true, keepPlaying: true }],
    ['lost', { won: true, over: true }],
  ])('Keep going is not clicked when the game is %s', (_label, extra) => {
    localStorage.setItem('gameState', saved(A, extra));
    const { adapter } = start();
    const click = keepGoingButton();
    expect(adapter.clickContinue()).toBe(false);
    expect(click).not.toHaveBeenCalled();
  });

  test('after Keep going the saved keepPlaying flag makes it playable again', () => {
    localStorage.setItem('gameState', saved(A, { won: true, keepPlaying: true }));
    const { adapter, snaps } = start();
    adapter.requestSnapshot();
    expect(snaps[0].state).toBe('playing');
  });

  test('game over: the page deletes its save; the losing move is replayed on the last board and counted', () => {
    const C = [
      [2, 2, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 4, 0],
      [0, 0, 0, 2],
    ];
    localStorage.setItem('gameState', saved(C, { score: 40 }));
    const { adapter, snaps } = start([null]);
    adapter.requestSnapshot();
    adapter.pressKey('left');
    expect(snaps.at(-1)).toEqual({
      grid: [
        [4, 0, 0, 0],
        [0, 0, 0, 0],
        [4, 0, 0, 0],
        [2, 0, 0, 0],
      ],
      state: 'over',
      score: 44,
      moveCount: 1,
    });
    expect(adapter.classify('over')).toBe('over');
  });

  test('a losing move made by hand is replayed too (read from the key event)', () => {
    const C = [
      [2, 2, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    localStorage.setItem('gameState', saved(C, { score: 40 }));
    const { adapter, snaps } = start([null]);
    adapter.requestSnapshot();
    const e = new KeyboardEvent('keydown', { bubbles: true });
    Object.defineProperty(e, 'keyCode', { get: () => 37 });
    document.body.dispatchEvent(e);
    expect(snaps.at(-1)).toMatchObject({ state: 'over', score: 44 });
    expect(snaps.at(-1)!.grid[0]).toEqual([4, 0, 0, 0]);
  });

  test('a new game resets the move count', () => {
    localStorage.setItem('gameState', saved(A, { score: 40 }));
    const { adapter, snaps } = start([saved(B, { score: 44 }), saved(A, { score: 0 })]);
    adapter.requestSnapshot();
    adapter.pressKey('left');
    expect(snaps.at(-1)?.moveCount).toBe(1);
    adapter.pressKey('left'); // stands in for "New Game": score drops
    expect(snaps.at(-1)).toMatchObject({ score: 0, moveCount: 0 });
  });

  test('no saved game and no game-over message: no board to report', () => {
    const { adapter, snaps } = start();
    adapter.requestSnapshot();
    expect(snaps).toEqual([]);
  });

  test('uninstall stops reporting', () => {
    localStorage.setItem('gameState', saved(A));
    const { adapter, snaps } = start([saved(B, { score: 4 })]);
    uninstall!();
    uninstall = null;
    adapter.pressKey('left');
    expect(snaps).toEqual([]);
  });
});
