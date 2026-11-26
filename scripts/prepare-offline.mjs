import { createHash } from 'node:crypto';
import { access, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';

const output = new URL('../out/', import.meta.url);
const workerPath = new URL('sw.js', output);
const buildSettings = /const BUILD_ID = 'development';\r?\nconst BUILD_ASSETS = \[\];/;
const precachedExtensions = new Set(['.js', '.css', '.woff', '.woff2', '.wasm']);

const [shell, worker, files, manifest] = await Promise.all([
  readFile(new URL('index.html', output)),
  readFile(workerPath, 'utf8'),
  readdir(new URL('_next/static/', output), { recursive: true }),
  readFile(new URL('manifest.json', output), 'utf8').then(JSON.parse),
]);

await Promise.all(manifest.icons.map(icon => access(new URL(icon.src, output))));

const assets = files
  .filter(file => precachedExtensions.has(extname(file)))
  .map(file => `./${join('_next', 'static', file).split(sep).join('/')}`)
  .sort();

if (!assets.some(asset => asset.endsWith('.js')) || !buildSettings.test(worker)) {
  throw new Error('Nie udało się przygotować zasobów do pracy bez internetu.');
}

const assetList = JSON.stringify(assets);
const buildId = createHash('sha256').update(shell).update(worker).update(assetList).digest('hex').slice(0, 12);
await writeFile(workerPath, worker.replace(buildSettings, () =>
  `const BUILD_ID = '${buildId}';\nconst BUILD_ASSETS = ${assetList};`,
));

console.log(`Przygotowano ${assets.length} plików aplikacji do pracy bez internetu.`);
