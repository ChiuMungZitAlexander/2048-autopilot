/** What the controller needs from a 2048 website. One implementation per site. */
import type { Dir } from '../ai/board';

export interface GameSnapshot {
  /** `grid[y][x]` tile value, 0 for empty. */
  grid: number[][];
  /** The site's own name for the game state; `SiteAdapter.classify` explains it. */
  state: string;
  score: number;
  /** Moves in the current game (resets when a new game starts). */
  moveCount: number;
}

/** `busy`: the player is choosing a power-up target; moves wait until they finish. */
export type StateClass = 'playable' | 'won' | 'over' | 'busy' | 'unknown';

export interface SiteAdapter {
  /** Start reporting boards. Returns a function that stops it. */
  install(onSnapshot: (s: GameSnapshot) => void): () => void;
  pressKey(dir: Dir): void;
  /** Ask for the current board without moving. May do nothing (then the controller probes with a move). */
  requestSnapshot(): void;
  /** Click the win dialog's "Keep going". False if it is not showing. */
  clickContinue(): boolean;
  classify(state: string): StateClass;
}
