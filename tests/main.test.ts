// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { boot, isSupportedPage } from '../src/main';
import { SETTINGS_KEY } from '../src/settings';

type Instance = {
  start(): void;
  close(): void;
  view(): { running: boolean; algorithm: string; speed: string };
};
type AutopilotWindow = Window & { __2048_autopilot__?: Instance };
const instance = () => (window as AutopilotWindow).__2048_autopilot__;
const shadow = () => (document.querySelector('[data-2048-autopilot]') as HTMLElement).shadowRoot!;

describe('isSupportedPage', () => {
  test.each([
    ['play2048.co', true],
    ['2048.org', true],
    ['www.2048.org', true],
    ['example.com', false],
    ['evil2048.org', false],
    ['2048.org.evil.com', false],
    ['next.play2048.co', false],
    ['play2048.co.evil.com', false],
  ])('%s -> %s', (hostname, expected) => {
    expect(isSupportedPage({ hostname })).toBe(expected);
  });
});

describe('boot', () => {
  const realWorker = (globalThis as { Worker?: unknown }).Worker;
  let FakeWorker: { prototype: { postMessage: unknown } };

  beforeEach(() => {
    class W {
      postMessage() {}
    }
    FakeWorker = W;
    (globalThis as { Worker?: unknown }).Worker = W;
  });

  afterEach(() => {
    instance()?.close();
    delete (window as AutopilotWindow).__2048_autopilot__;
    document.body.innerHTML = '';
    localStorage.clear();
    (globalThis as { Worker?: unknown }).Worker = realWorker;
    vi.restoreAllMocks();
  });

  test('on an unsupported page it shows a message and installs no hook', () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const before = FakeWorker.prototype.postMessage;
    boot('bookmarklet', { hostname: 'example.com' });
    expect(alert).toHaveBeenCalledWith(expect.stringContaining('play2048.co'));
    expect(alert).toHaveBeenCalledWith(expect.stringContaining('2048.org'));
    expect(FakeWorker.prototype.postMessage).toBe(before);
    expect(document.querySelector('[data-2048-autopilot]')).toBeNull();
  });

  test('bookmarklet opens one panel and waits for Start', () => {
    boot('bookmarklet', { hostname: 'play2048.co' });
    expect(document.querySelectorAll('[data-2048-autopilot]')).toHaveLength(1);
    expect(instance()?.view().running).toBe(false);
  });

  test('clicking the bookmarklet again pauses a running game but never starts one', () => {
    boot('bookmarklet', { hostname: 'play2048.co' });
    const hooked = FakeWorker.prototype.postMessage;
    instance()!.start();
    boot('bookmarklet', { hostname: 'play2048.co' });
    expect(document.querySelectorAll('[data-2048-autopilot]')).toHaveLength(1);
    expect(FakeWorker.prototype.postMessage).toBe(hooked);
    expect(instance()?.view().running).toBe(false);
    boot('bookmarklet', { hostname: 'play2048.co' });
    expect(instance()?.view().running).toBe(false);
  });

  test('remembers the algorithm and speed between visits', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ algorithm: 'minimax', speed: 'slow' }));
    boot('bookmarklet', { hostname: 'play2048.co' });
    expect(instance()?.view()).toMatchObject({ algorithm: 'minimax', speed: 'slow' });
    const select = shadow().querySelector('select')!;
    select.value = 'rule';
    select.dispatchEvent(new Event('change'));
    shadow().querySelector<HTMLButtonElement>('[data-speed="fast"]')!.click();
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!)).toEqual({ algorithm: 'rule', speed: 'fast' });
  });

  test('on 2048.org it reads the saved game and presses keys the page understands', async () => {
    const cells = [0, 1, 2, 3].map((x) => [0, 1, 2, 3].map((y) => (x === 0 && y < 2 ? { value: 2 } : null)));
    localStorage.setItem('gameState', JSON.stringify({ grid: { size: 4, cells }, score: 0, over: false, won: false }));
    const keyCodes: number[] = [];
    const onKey = (e: KeyboardEvent) => void keyCodes.push(e.keyCode);
    document.addEventListener('keydown', onKey);
    const before = FakeWorker.prototype.postMessage;
    try {
      boot('bookmarklet', { hostname: 'www.2048.org' });
      expect(FakeWorker.prototype.postMessage).toBe(before); // no play2048.co hook here
      shadow().querySelector<HTMLButtonElement>('.toggle')!.click();
      await vi.waitFor(() => expect(keyCodes.length).toBeGreaterThan(0));
      expect([37, 38, 39, 40]).toContain(keyCodes[0]);
    } finally {
      document.removeEventListener('keydown', onKey);
    }
  });

  test('userscript shows the panel but waits for the user to press Start', () => {
    boot('userscript', { hostname: 'play2048.co' });
    expect(document.querySelectorAll('[data-2048-autopilot]')).toHaveLength(1);
    expect((window as AutopilotWindow).__2048_autopilot__?.view().running).toBe(false);
  });

  test('closing removes the panel and the hook', () => {
    const before = FakeWorker.prototype.postMessage;
    boot('bookmarklet', { hostname: 'play2048.co' });
    (window as AutopilotWindow & { __2048_autopilot__?: { close(): void } }).__2048_autopilot__?.close();
    expect(document.querySelector('[data-2048-autopilot]')).toBeNull();
    expect(FakeWorker.prototype.postMessage).toBe(before);
    expect((window as AutopilotWindow).__2048_autopilot__).toBeUndefined();
  });
});
