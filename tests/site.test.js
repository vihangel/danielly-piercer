import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

test('todos os arquivos de data/ são JSON válido', () => {
  for (const file of readdirSync(new URL('data/', root))) {
    assert.doesNotThrow(() => JSON.parse(read(`data/${file}`)), file);
  }
});

test('index.html aponta para arquivos que existem', () => {
  const html = read('index.html');
  const refs = [...html.matchAll(/(?:href|src)="((?:css|js|assets|data)\/[^"?#]+)/g)].map((m) => m[1]);
  assert.ok(refs.length > 0);
  for (const ref of refs) assert.ok(existsSync(new URL(ref, root)), `${ref} não existe`);
});

test('modelos e caminhos de config.js existem', async () => {
  const { MODELS, DATA } = await import('../js/config.js');
  for (const path of [...Object.values(MODELS), ...Object.values(DATA)]) {
    assert.ok(existsSync(new URL(path, root)), `${path} não existe`);
  }
});
