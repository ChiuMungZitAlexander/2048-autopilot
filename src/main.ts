/**
 * Wires the site adapter, engine, controller and panel together.
 * `boot` is called by the bookmarklet and userscript entry files.
 */
import { SUPPORTED_SITES, adapterFor } from './adapter/index';
import { createController, type ControllerView } from './controller';
import { createEngine } from './engine';
import { loadSettings, saveSettings } from './settings';
import { createPanel, type Panel } from './ui/panel';

/** Minified AI worker code, injected by the build. */
declare const __WORKER_SOURCE__: string | undefined;

export type Mode = 'bookmarklet' | 'userscript';

interface Instance {
  start(): void;
  pause(): void;
  close(): void;
  view(): ControllerView;
}

type AutopilotWindow = Window & { __2048_autopilot__?: Instance };

export function isSupportedPage(loc: { hostname: string }): boolean {
  return adapterFor(loc.hostname) !== null;
}

/** Browsers can block localStorage (privacy settings); then nothing is remembered. */
function pageStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {} };
  }
}

/**
 * Show the panel. Play starts from its Start button; clicking the bookmarklet
 * again pauses a running game (and does nothing otherwise).
 */
export function boot(mode: Mode, opts: { hostname?: string } = {}): void {
  const hostname = opts.hostname ?? location.hostname;
  const adapter = adapterFor(hostname);
  if (!adapter) {
    if (mode === 'bookmarklet') {
      window.alert(`2048 Autopilot works on ${SUPPORTED_SITES.map((s) => `https://${s}`).join(' and ')}`);
    }
    return;
  }

  const w = window as AutopilotWindow;
  if (w.__2048_autopilot__) {
    w.__2048_autopilot__.pause();
    return;
  }

  const storage = pageStorage();
  const settings = loadSettings(storage);
  const engine = createEngine(typeof __WORKER_SOURCE__ === 'string' ? __WORKER_SOURCE__ : null);
  let panel: Panel | null = null;
  const controller = createController({
    engine,
    pressKey: adapter.pressKey,
    requestSnapshot: adapter.requestSnapshot,
    clickContinue: adapter.clickContinue,
    classify: adapter.classify,
    onChange: (view) => panel?.render(view),
  });
  controller.setAlgorithm(settings.algorithm);
  controller.setSpeed(settings.speed);
  const remember = () => {
    const { algorithm, speed } = controller.view();
    saveSettings(storage, { algorithm, speed });
  };
  const uninstall = adapter.install((s) => controller.onSnapshot(s));

  const instance: Instance = {
    start: () => controller.start(),
    pause: () => controller.pause(),
    view: () => controller.view(),
    close() {
      controller.pause();
      uninstall();
      engine.dispose();
      panel?.destroy();
      panel = null;
      delete w.__2048_autopilot__;
    },
  };
  w.__2048_autopilot__ = instance;

  const showPanel = () => {
    if (w.__2048_autopilot__ !== instance) return; // closed before the page was ready
    panel = createPanel({
      onToggle: () => controller.toggle(),
      onStep: () => controller.step(),
      onSpeed: (speed) => {
        controller.setSpeed(speed);
        remember();
      },
      onAlgorithm: (algorithm) => {
        controller.setAlgorithm(algorithm);
        remember();
      },
      onClose: () => instance.close(),
    });
    panel.render(controller.view());
  };
  if (document.body) showPanel();
  else document.addEventListener('DOMContentLoaded', showPanel, { once: true });
}
