// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { createPanel } from '../src/ui/panel';

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

const noop = { onToggle() {}, onSpeed() {}, onClose() {} };

test('stays visible when the page hides unknown elements in body', () => {
  // play2048.co ends up with visibility: hidden and opacity: 0 on our host element.
  document.head.innerHTML = '<style>body > div { visibility: hidden; opacity: 0; display: none; }</style>';
  const panel = createPanel(noop);
  const host = document.querySelector('[data-2048-autopilot]') as HTMLElement;
  const style = getComputedStyle(host);
  expect(style.visibility).toBe('visible');
  expect(style.opacity).toBe('1');
  expect(style.display).toBe('block');
  panel.destroy();
});

test('renders status, best tile, moves and the toggle label', () => {
  const panel = createPanel(noop);
  panel.render({ running: true, status: 'running', speed: 'fast', maxTile: 2048, moves: 12 });
  const root = (document.querySelector('[data-2048-autopilot]') as HTMLElement).shadowRoot!;
  expect(root.querySelector('.max')!.textContent).toBe('2048');
  expect(root.querySelector('.moves')!.textContent).toBe('12');
  expect(root.querySelector('.toggle')!.textContent).toBe('Pause');
  expect(root.querySelector('[data-speed="fast"]')!.getAttribute('aria-pressed')).toBe('true');
  panel.destroy();
});
