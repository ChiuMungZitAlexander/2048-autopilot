// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import fixture from '../fixtures/update-message.json';
import {
  classifyState,
  clickContinue,
  installHook,
  parseUpdateMessage,
  pressKey,
} from '../../src/adapter/play2048';

describe('parseUpdateMessage', () => {
  test('parses the recorded update message', () => {
    expect(parseUpdateMessage(fixture)).toEqual({
      grid: [
        [4, 0, 0, 0],
        [4, 0, 0, 0],
        [0, 0, 0, 0],
        [2, 0, 2, 0],
      ],
      state: 'playing',
      score: 0,
      moveCount: 2,
    });
  });

  test('ignores other messages', () => {
    expect(parseUpdateMessage({ type: 'call', call: 'destroy', args: [] })).toBeNull();
    expect(parseUpdateMessage({ type: 'addListener', event: 'fps' })).toBeNull();
    expect(parseUpdateMessage({ id: 1, grid: [[0]] })).toBeNull();
    expect(parseUpdateMessage(null)).toBeNull();
    expect(parseUpdateMessage({ type: 'call', call: 'update', args: [{ board: 'nope' }] })).toBeNull();
  });
});

describe('classifyState', () => {
  test.each([
    ['fresh', 'playable'],
    ['playing', 'playable'],
    ['gameWon', 'won'],
    ['gameOver', 'over'],
    ['selecting', 'busy'],
    ['something-new', 'unknown'],
  ])('%s -> %s', (state, expected) => {
    expect(classifyState(state)).toBe(expected);
  });
});

describe('installHook', () => {
  const realWorker = (globalThis as { Worker?: unknown }).Worker;
  afterEach(() => {
    (globalThis as { Worker?: unknown }).Worker = realWorker;
  });

  function fakeWorkerClass() {
    const posted: unknown[] = [];
    class FakeWorker {
      postMessage(msg: unknown) {
        posted.push(msg);
      }
    }
    (globalThis as { Worker?: unknown }).Worker = FakeWorker;
    return { FakeWorker, posted };
  }

  test('sees updates from workers created after install, and still delivers them', () => {
    const { FakeWorker, posted } = fakeWorkerClass();
    const onSnapshot = vi.fn();
    installHook(onSnapshot);

    const worker = new FakeWorker();
    worker.postMessage(fixture);
    worker.postMessage({ type: 'call', call: 'destroy', args: [] });

    expect(onSnapshot).toHaveBeenCalledTimes(1);
    expect(onSnapshot.mock.calls[0][0].moveCount).toBe(2);
    expect(posted).toEqual([fixture, { type: 'call', call: 'destroy', args: [] }]);
  });

  test('uninstall restores the original postMessage', () => {
    const { FakeWorker } = fakeWorkerClass();
    const original = FakeWorker.prototype.postMessage;
    const uninstall = installHook(() => {});
    expect(FakeWorker.prototype.postMessage).not.toBe(original);
    uninstall();
    expect(FakeWorker.prototype.postMessage).toBe(original);
  });

  test('a throwing callback does not break the page', () => {
    const { FakeWorker, posted } = fakeWorkerClass();
    installHook(() => {
      throw new Error('boom');
    });
    new FakeWorker().postMessage(fixture);
    expect(posted).toEqual([fixture]);
  });
});

describe('pressKey', () => {
  test('dispatches the arrow code on window', () => {
    const codes: string[] = [];
    const listener = (e: KeyboardEvent) => codes.push(e.code);
    window.addEventListener('keydown', listener, true);
    pressKey('left');
    pressKey('up');
    pressKey('right');
    pressKey('down');
    window.removeEventListener('keydown', listener, true);
    expect(codes).toEqual(['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']);
  });
});

describe('clickContinue', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('clicks the Keep Going button', () => {
    document.body.innerHTML = '<button id="a">Start Over</button><button id="b"> Keep Going </button>';
    const clicked: string[] = [];
    document.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => clicked.push(b.id)));
    expect(clickContinue()).toBe(true);
    expect(clicked).toEqual(['b']);
  });

  test('returns false when there is no such button', () => {
    document.body.innerHTML = '<button>Start Over</button>';
    expect(clickContinue()).toBe(false);
  });
});
