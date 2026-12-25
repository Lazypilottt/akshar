import { readFileSync } from 'node:fs';

const folder = 'apps/viewer/dist';
/** Every script that the page asks for before it shows anything. */
const scripts = [
  ...readFileSync(`${folder}/index.html`, 'utf8').matchAll(/(?:src|href)="\.\/([^"]+\.js)"/g),
].map(([, path]) => `${folder}/${path}`);

export default [{ name: 'Viewer shell, first load', path: scripts, limit: '200 kB', gzip: true }];
