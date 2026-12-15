import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { demoOutDir } from './demo-config.ts';
const demo = process.argv.includes('--demo');
const directory = new URL(`../${demo ? demoOutDir : 'dist'}/`, import.meta.url);
const cachePrefix = demo ? 'human-vault-demo-shell-' : 'human-vault-shell-';
if (demo) {
  // Refuse to cache or publish the full public/ copy if Vite did not replace it.
  const { referencePack } = await import('./reference-pack.ts');
  const { demoJson, index } = referencePack(true);
  const actual = await readFile(new URL('data/knowledge-base.json', directory), 'utf8');
  if (actual !== demoJson) throw new Error('Built demo data differs from the filtered reference collection.');
  console.log(`Verified ${index.length} demo nodes in ${demoOutDir}.`);
}
async function list(dir, prefix = '') {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(entries.filter(e => e.name !== 'sw.js').map(e => e.isDirectory() ? list(new URL(`${e.name}/`, dir), `${prefix}${e.name}/`) : [`${prefix}${e.name}`]));
  return files.flat().sort();
}
const assets = await list(directory);
const hash = createHash('sha256');
for (const file of assets) hash.update(await readFile(new URL(file, directory)));
const version = hash.update('offline-cache-v2-ignore-vary').digest('hex').slice(0, 16);
const worker = `// Generated from the production assets. External sources are never cached.
const CACHE = '${cachePrefix}${version}';
const RELEASE = '${version}';
const ASSETS = ${JSON.stringify(assets)};
const absolute = file => new URL(file, self.registration.scope).href;
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS.map(absolute)))));
self.addEventListener('activate', event => event.waitUntil(Promise.all([caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('${cachePrefix}') && key !== CACHE).map(key => caches.delete(key)))), self.clients.claim()])));
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
    return;
  }
  if (event.data?.type === 'GET_RELEASE') {
    const payload = { release: RELEASE, assetCount: ASSETS.length };
    if (event.ports && event.ports[0]) event.ports[0].postMessage(payload);
    else event.source?.postMessage(payload);
  }
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.open(CACHE).then(cache => cache.match(absolute('index.html')))));
  } else if (ASSETS.some(file => absolute(file) === event.request.url)) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(event.request, { ignoreVary: true })) || fetch(event.request)));
  }
});
`;
await writeFile(new URL('sw.js', directory), worker);
console.log(`Offline shell generated for ${assets.length} assets (${path.basename(new URL(directory).pathname)} ${version}).`);
