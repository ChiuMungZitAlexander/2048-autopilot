/**
 * Builds everything into dist/:
 *   dist/site/index.html              install page (GitHub Pages)
 *   dist/site/2048-autopilot.user.js  userscript
 *   dist/bookmarklet.txt              the bookmarklet URL
 */
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const pkg = JSON.parse(await readFile('package.json', 'utf8')) as {
  version: string;
  homepage: string;
  repository: { url: string };
};
const homepage = pkg.homepage.endsWith('/') ? pkg.homepage : `${pkg.homepage}/`;
const repoUrl = pkg.repository.url;
const userscriptName = '2048-autopilot.user.js';
const userscriptUrl = `${homepage}${userscriptName}`;
const BOOKMARKLET_WARN_BYTES = 64 * 1024;

async function bundle(entry: string, minify: boolean, define: Record<string, string> = {}): Promise<string> {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    format: 'iife',
    target: 'es2020',
    minify,
    write: false,
    legalComments: 'none',
    define,
  });
  return result.outputFiles[0].text.trim();
}

const workerSource = await bundle('src/ai/worker.ts', true);
const define = { __WORKER_SOURCE__: JSON.stringify(workerSource) };

const header = `// ==UserScript==
// @name         2048 Autopilot
// @namespace    ${repoUrl}
// @version      ${pkg.version}
// @description  Plays 2048 for you on play2048.co and 2048.org. Use the panel in the bottom-right corner.
// @match        https://play2048.co/*
// @match        https://2048.org/*
// @match        https://www.2048.org/*
// @run-at       document-start
// @grant        none
// @sandbox      raw
// @inject-into  page
// @homepageURL  ${repoUrl}
// @supportURL   ${repoUrl}/issues
// @downloadURL  ${userscriptUrl}
// @updateURL    ${userscriptUrl}
// @license      MIT
// ==/UserScript==
`;
const userscript = `${header}\n${await bundle('src/entry-userscript.ts', false, define)}\n`;

const bookmarkletCode = await bundle('src/entry-bookmarklet.ts', true, define);
const bookmarklet = `javascript:${encodeURIComponent(bookmarkletCode)}`;
if (bookmarklet.length > BOOKMARKLET_WARN_BYTES) {
  console.warn(`warning: bookmarklet is ${bookmarklet.length} bytes (> ${BOOKMARKLET_WARN_BYTES})`);
}

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const page = (await readFile('site/index.html', 'utf8'))
  .replaceAll('{{BOOKMARKLET_HREF}}', escapeAttr(bookmarklet))
  .replaceAll('{{USERSCRIPT_URL}}', escapeAttr(userscriptName))
  .replaceAll('{{REPO_URL}}', escapeAttr(repoUrl))
  .replaceAll('{{VERSION}}', escapeAttr(pkg.version));

await mkdir('dist/site', { recursive: true });
await writeFile(`dist/site/${userscriptName}`, userscript);
await writeFile('dist/site/index.html', page);
await writeFile('dist/bookmarklet.txt', `${bookmarklet}\n`);

console.log(`userscript   dist/site/${userscriptName}  ${(userscript.length / 1024).toFixed(1)} KB`);
console.log(`bookmarklet  dist/bookmarklet.txt  ${(bookmarklet.length / 1024).toFixed(1)} KB`);
console.log(`install page dist/site/index.html`);
