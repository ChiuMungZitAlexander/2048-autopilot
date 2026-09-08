// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { boot, isSupportedPage } from '../src/main';

type AutopilotWindow = Window & { __2048_autopilot__?: { view(): { running: boolean } } };

describe('isSupportedPage', () => {
  test.each([
    ['play2048.co', true],
    ['example.com', false],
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
    const w = window as AutopilotWindow & { __2048_autopilot__?: { close(): void } };
    w.__2048_autopilot__?.close();
    delete w.__2048_autopilot__;
    document.body.innerHTML = '';
    (globalThis as { Worker?: unknown }).Worker = realWorker;
    vi.restoreAllMocks();
  });

  test('on an unsupported page it shows a message and installs no hook', () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const before = FakeWorker.prototype.postMessage;
    boot('bookmarklet', { hostname: 'example.com' });
    expect(alert).toHaveBeenCalledWith(expect.stringContaining('play2048.co'));
    expect(FakeWorker.prototype.postMessage).toBe(before);
    expect(document.querySelector('[data-2048-autopilot]')).toBeNull();
  });

  test('bookmarklet starts right away with one panel', () => {
    boot('bookmarklet', { hostname: 'play2048.co' });
    expect(document.querySelectorAll('[data-2048-autopilot]')).toHaveLength(1);
    expect((window as AutopilotWindow).__2048_autopilot__?.view().running).toBe(true);
  });

  test('booting twice toggles instead of adding a second panel or hook', () => {
    boot('bookmarklet', { hostname: 'play2048.co' });
    const hooked = FakeWorker.prototype.postMessage;
    boot('bookmarklet', { hostname: 'play2048.co' });
    expect(document.querySelectorAll('[data-2048-autopilot]')).toHaveLength(1);
    expect(FakeWorker.prototype.postMessage).toBe(hooked);
    expect((window as AutopilotWindow).__2048_autopilot__?.view().running).toBe(false);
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
