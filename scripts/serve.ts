/**
 * A small static file server for tests and local reports: tsx scripts/serve.ts <folder> [port] [--spa]
 * With --spa, addresses that are not files open index.html, for apps with their own router.
 */
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { createGzip } from 'node:zlib';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
};
const spa = process.argv.includes('--spa');
const folder = resolve(process.argv[2] ?? '.');
const port = Number(process.argv[3] ?? 4800);

createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname));
  let file = join(folder, path);
  try {
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    statSync(file);
  } catch {
    file = spa && !extname(path) ? join(folder, 'index.html') : '';
  }
  if (!file) {
    response.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    return;
  }
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  const headers: Record<string, string> = {
    'content-type': type,
    'cache-control': 'public, max-age=3600',
  };
  if (/text|json|svg|wasm/.test(type) && request.headers['accept-encoding']?.includes('gzip')) {
    response.writeHead(200, { ...headers, 'content-encoding': 'gzip' });
    createReadStream(file).pipe(createGzip()).pipe(response);
  } else {
    response.writeHead(200, headers);
    createReadStream(file).pipe(response);
  }
}).listen(port, '127.0.0.1', () => console.log(`Serving ${folder} at http://127.0.0.1:${port}`));
