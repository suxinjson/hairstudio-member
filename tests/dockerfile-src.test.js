import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const importPattern = /(?:from\s*|import\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g;

async function serverFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(entry => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === 'tests' || entry.name === 'node_modules' ? [] : serverFiles(path);
    return /\.(?:js|mjs)$/.test(entry.name) ? [path] : [];
  }));
  return nested.flat();
}
async function localImports(file) {
  const source = await readFile(file, 'utf8');
  return [...source.matchAll(importPattern)].map(match => resolve(dirname(file), match[1])).filter(path => /\.(?:js|mjs|json)$/.test(path));
}

test('the API image copies every source file that the server imports, directly or transitively', async () => {
  const dockerfile = await readFile(join(root, 'Dockerfile'), 'utf8');
  const apiStage = dockerfile.slice(dockerfile.indexOf('AS api'), dockerfile.indexOf('AS web'));
  const copied = new Set(), directories = new Set();
  for (const line of apiStage.split(/\r?\n/)) {
    const parts = /^COPY\s+(.+)\s+(\S+)$/.exec(line.trim())?.[1].split(/\s+/);
    for (const source of parts || []) (source.endsWith('/') || !/\.[a-z]+$/i.test(source) ? directories : copied).add(source.replace(/\/$/, '').split('/').join(sep));
  }
  const queue = await serverFiles(join(root, 'server')), seen = new Set(queue), missing = new Set();
  while (queue.length) {
    const file = queue.pop();
    for (const target of await localImports(file)) {
      const path = relative(root, target);
      if (path.startsWith('server' + sep)) { if (!seen.has(target)) { seen.add(target); queue.push(target); } continue; }
      if (!copied.has(path) && ![...directories].some(directory => path.startsWith(directory + sep))) missing.add(path);
      else if (!seen.has(target)) { seen.add(target); queue.push(target); }
    }
  }
  assert.deepEqual([...missing].sort(), [], 'Dockerfile api stage must COPY these files');
});