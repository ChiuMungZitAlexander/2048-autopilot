/** Picks the adapter for the current website. */
import { createOrg2048Adapter } from './org2048';
import { play2048Adapter } from './play2048';
import type { SiteAdapter } from './types';

/** Sites the autopilot knows, as shown to users. */
export const SUPPORTED_SITES = ['play2048.co', '2048.org'] as const;

export function adapterFor(hostname: string): SiteAdapter | null {
  switch (hostname) {
    case 'play2048.co':
      return play2048Adapter;
    case '2048.org':
    case 'www.2048.org':
      return createOrg2048Adapter();
    default:
      return null;
  }
}
