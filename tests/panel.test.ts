// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { version } from '../package.json';
import type { ControllerView } from '../src/controller';
import { createPanel } from '../src/ui/panel';

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

const noop = { onToggle() {}, onStep() {}, onSpeed() {}, onAlgorithm() {}, onClose() {} };

const VIEW: ControllerView = {
  running: false,
  status: 'idle',
  speed: 'normal',
  algorithm: 'expectimax',
  maxTile: 0,
  score: 0,
  moves: 0,
  lastGame: null,
};

const shadow = () => (document.querySelector('[data-2048-autopilot]') as HTMLElement).shadowRoot!;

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
  panel.render({ ...VIEW, running: true, status: 'running', speed: 'fast', maxTile: 2048, moves: 12 });
  const root = shadow();
  expect(root.querySelector('.max')!.textContent).toBe('2048');
  expect(root.querySelector('.moves')!.textContent).toBe('12');
  expect(root.querySelector('.toggle')!.textContent).toBe('Pause');
  expect(root.querySelector('[data-speed="fast"]')!.getAttribute('aria-pressed')).toBe('true');
  panel.destroy();
});

test('shows the score with thousands separators', () => {
  const panel = createPanel(noop);
  panel.render({ ...VIEW, score: 123456 });
  expect(shadow().querySelector('.score')!.textContent).toBe('123,456');
  panel.destroy();
});

test('the algorithm picker lists the five algorithms, shows the current one and reports changes', () => {
  const onAlgorithm = vi.fn();
  const panel = createPanel({ ...noop, onAlgorithm });
  panel.render({ ...VIEW, algorithm: 'rule' });
  const select = shadow().querySelector('select')!;
  expect([...select.options].map((o) => o.value)).toEqual([
    'rule',
    'montecarlo',
    'minimax',
    'expectimax',
    'expectimax-deep',
  ]);
  expect(select.value).toBe('rule');
  select.value = 'minimax';
  select.dispatchEvent(new Event('change'));
  expect(onAlgorithm).toHaveBeenCalledWith('minimax');
  panel.destroy();
});

test('the step button calls onStep and is disabled while running', () => {
  const onStep = vi.fn();
  const panel = createPanel({ ...noop, onStep });
  panel.render(VIEW);
  const step = shadow().querySelector<HTMLButtonElement>('.step')!;
  expect(step.textContent).toBe('Step');
  step.click();
  expect(onStep).toHaveBeenCalledTimes(1);
  panel.render({ ...VIEW, running: true, status: 'running' });
  expect(step.disabled).toBe(true);
  panel.destroy();
});

test('after a game ends, the status shows that game: algorithm, best tile, score and moves', () => {
  const panel = createPanel(noop);
  panel.render({
    ...VIEW,
    status: 'game-over',
    lastGame: { algorithm: 'minimax', maxTile: 512, score: 6789, moves: 321 },
  });
  const text = shadow().querySelector('.status')!.textContent!;
  expect(text).toContain('Minimax');
  expect(text).toContain('512');
  expect(text).toContain('6,789');
  expect(text).toContain('321');
  panel.destroy();
});

test('shows the version, so an old bookmarklet is easy to spot', () => {
  const panel = createPanel(noop);
  expect(shadow().querySelector('.version')!.textContent).toBe(`v${version}`);
  panel.destroy();
});
