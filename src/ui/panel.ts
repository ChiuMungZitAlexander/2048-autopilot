/**
 * The small control panel in the bottom-right corner. Lives in a Shadow DOM
 * so the page's styles and ours never touch.
 */
import { version } from '../../package.json';
import { ALGORITHMS, type Algorithm } from '../ai/algorithms';
import type { ControllerView, GameSummary, Speed, Status } from '../controller';

export interface PanelHandlers {
  onToggle(): void;
  onStep(): void;
  onSpeed(speed: Speed): void;
  onAlgorithm(algorithm: Algorithm): void;
  onClose(): void;
}

const num = (n: number) => n.toLocaleString('en-US');

export interface Panel {
  render(view: ControllerView): void;
  destroy(): void;
}

const STRINGS = {
  en: {
    start: 'Start',
    pause: 'Pause',
    step: 'Step',
    close: 'Close',
    best: 'Best tile',
    score: 'Score',
    moves: 'Moves',
    algorithm: 'Algorithm',
    algorithms: {
      rule: 'Corner rule',
      montecarlo: 'Monte Carlo',
      minimax: 'Minimax (worst-case tiles)',
      expectimax: 'Expectimax (standard)',
      'expectimax-deep': 'Expectimax (deep)',
    } as Record<Algorithm, string>,
    summary: (name: string, g: GameSummary) =>
      `Game over. ${name}: best tile ${g.maxTile}, score ${num(g.score)}, ${num(g.moves)} moves.`,
    speeds: { fast: 'Fast', normal: 'Normal', slow: 'Slow' } as Record<Speed, string>,
    status: {
      idle: 'Ready. Press Start.',
      waiting: 'Waiting for the board…',
      running: 'Playing',
      paused: 'Paused',
      stuck: 'The page is not responding. The site may have changed — press Start to retry.',
      'no-board': "Couldn't read the board. Make sure a game is in progress, then press Start.",
      'game-over': 'Game over',
      'tile-too-big': 'A tile above 32768 — stopped.',
    } as Record<Status, string>,
  },
  zh: {
    start: '开始',
    pause: '暂停',
    step: '走一步',
    close: '关闭',
    best: '最大方块',
    score: '分数',
    moves: '步数',
    algorithm: '算法',
    algorithms: {
      rule: '固定规则（角落）',
      montecarlo: '蒙特卡洛（随机模拟）',
      minimax: 'Minimax（防最坏出块）',
      expectimax: 'Expectimax（标准）',
      'expectimax-deep': 'Expectimax（深搜）',
    } as Record<Algorithm, string>,
    summary: (name: string, g: GameSummary) =>
      `游戏结束：${name}，最大 ${g.maxTile}，分数 ${num(g.score)}，共 ${num(g.moves)} 步。`,
    speeds: { fast: '快', normal: '中', slow: '慢' } as Record<Speed, string>,
    status: {
      idle: '准备好了，点"开始"。',
      waiting: '正在等待棋盘数据…',
      running: '自动游戏中',
      paused: '已暂停',
      stuck: '页面没有反应，网站可能改版了。点"开始"重试。',
      'no-board': '读不到棋盘。请确认游戏正在进行中，然后点"开始"。',
      'game-over': '游戏结束',
      'tile-too-big': '出现了超过 32768 的方块，已停止。',
    } as Record<Status, string>,
  },
};

function pickStrings() {
  const lang = typeof navigator !== 'undefined' ? navigator.language || '' : '';
  return lang.toLowerCase().startsWith('zh') ? STRINGS.zh : STRINGS.en;
}

const HOST_STYLE: Record<string, string> = {
  display: 'block',
  visibility: 'visible',
  opacity: '1',
  position: 'static',
  width: '0',
  height: '0',
  margin: '0',
  padding: '0',
  border: '0',
  transform: 'none',
  filter: 'none',
  'pointer-events': 'auto',
};

const CSS = `
:host { all: initial; }
.panel {
  position: fixed; right: 16px; bottom: 16px; z-index: 2147483647;
  width: 224px; box-sizing: border-box; padding: 12px 14px 14px;
  font: 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: #f7f3ec; background: rgba(32, 29, 26, 0.94);
  border-radius: 12px; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
}
.head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.title { font-weight: 700; font-size: 14px; letter-spacing: 0.01em; }
.version { margin-left: 1px; font-weight: 400; font-size: 11px; color: #8f887d; }
.close { all: unset; cursor: pointer; padding: 0 4px; font-size: 18px; line-height: 1; color: #b9b2a7; }
.close:hover, .close:focus-visible { color: #fff; }
.status { min-height: 2.8em; color: #ddd5c8; }
.stats { display: flex; gap: 12px; margin: 6px 0 10px; }
.stat b { display: block; font-size: 16px; color: #fff; font-variant-numeric: tabular-nums; }
.stat span { font-size: 11px; color: #b9b2a7; }
.algo { display: flex; flex-direction: column; gap: 3px; margin-bottom: 8px; font-size: 11px; color: #b9b2a7; }
.algo select {
  width: 100%; font: inherit; font-size: 12px; color: #f7f3ec; background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 6px; padding: 3px 4px;
}
.algo option { color: #201d1a; background: #fff; }
.buttons { display: flex; gap: 6px; }
.toggle, .step {
  all: unset; box-sizing: border-box; text-align: center; cursor: pointer;
  padding: 8px 0; border-radius: 8px; font-weight: 700;
}
.toggle { flex: 2; color: #201d1a; background: #f2c14e; }
.toggle:hover { background: #f6cf6e; }
.step { flex: 1; color: #f7f3ec; background: rgba(255, 255, 255, 0.12); }
.step:hover { background: rgba(255, 255, 255, 0.2); }
.step[disabled] { opacity: 0.4; cursor: default; }
.toggle:focus-visible, .step:focus-visible, .algo select:focus-visible, .speed button:focus-visible {
  outline: 2px solid #fff; outline-offset: 2px;
}
.speed { display: flex; gap: 4px; margin-top: 8px; }
.speed button {
  all: unset; flex: 1; text-align: center; cursor: pointer; padding: 4px 0; border-radius: 6px;
  color: #ddd5c8; background: rgba(255, 255, 255, 0.08);
}
.speed button[aria-pressed="true"] { color: #201d1a; background: #e9e1d4; font-weight: 600; }
`;

export function createPanel(handlers: PanelHandlers): Panel {
  const t = pickStrings();
  const host = document.createElement('div');
  host.setAttribute('data-2048-autopilot', '');
  // play2048.co's own CSS hides unknown elements in <body> (visibility, opacity).
  // Page rules beat `:host` rules, so pin the host's look with inline !important.
  for (const [prop, value] of Object.entries(HOST_STYLE)) host.style.setProperty(prop, value, 'important');
  const root = host.attachShadow({ mode: 'open' });

  root.innerHTML = `
    <style>${CSS}</style>
    <div class="panel" role="region" aria-label="2048 Autopilot">
      <div class="head">
        <span class="title">2048 Autopilot <span class="version">v${version}</span></span>
        <button class="close" type="button" aria-label="${t.close}" title="${t.close}">×</button>
      </div>
      <div class="status" aria-live="polite"></div>
      <div class="stats">
        <div class="stat"><b class="max">–</b><span>${t.best}</span></div>
        <div class="stat"><b class="score">0</b><span>${t.score}</span></div>
        <div class="stat"><b class="moves">0</b><span>${t.moves}</span></div>
      </div>
      <label class="algo"><span>${t.algorithm}</span><select>
        ${ALGORITHMS.map((a) => `<option value="${a}">${t.algorithms[a]}</option>`).join('')}
      </select></label>
      <div class="buttons">
        <button class="toggle" type="button"></button>
        <button class="step" type="button">${t.step}</button>
      </div>
      <div class="speed" role="group">
        ${(['fast', 'normal', 'slow'] as Speed[])
          .map((s) => `<button type="button" data-speed="${s}" aria-pressed="false">${t.speeds[s]}</button>`)
          .join('')}
      </div>
    </div>`;

  const $ = <T extends Element>(sel: string) => root.querySelector(sel) as T;
  $<HTMLButtonElement>('.close').addEventListener('click', () => handlers.onClose());
  $<HTMLButtonElement>('.toggle').addEventListener('click', () => handlers.onToggle());
  $<HTMLButtonElement>('.step').addEventListener('click', () => handlers.onStep());
  const select = $<HTMLSelectElement>('select');
  select.addEventListener('change', () => handlers.onAlgorithm(select.value as Algorithm));
  root.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) =>
    b.addEventListener('click', () => handlers.onSpeed(b.dataset.speed as Speed)),
  );

  (document.body ?? document.documentElement).appendChild(host);

  return {
    render(view) {
      $<HTMLElement>('.status').textContent =
        view.status === 'game-over' && view.lastGame
          ? t.summary(t.algorithms[view.lastGame.algorithm], view.lastGame)
          : t.status[view.status];
      $<HTMLElement>('.max').textContent = view.maxTile ? String(view.maxTile) : '–';
      $<HTMLElement>('.score').textContent = num(view.score);
      $<HTMLElement>('.moves').textContent = num(view.moves);
      $<HTMLElement>('.toggle').textContent = view.running ? t.pause : t.start;
      $<HTMLButtonElement>('.step').disabled = view.running;
      if (select.value !== view.algorithm) select.value = view.algorithm;
      root.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset.speed === view.speed)),
      );
    },
    destroy() {
      host.remove();
    },
  };
}
