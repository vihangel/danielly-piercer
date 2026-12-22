import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { usablePositions, validatePoint, validatePoints, isValidPosition } from '../js/validation.js';

const pos = (x = 0) => [x, 0.8, 0, 0, 0, 1];
const point = (jewel, n, extra = {}) => ({ id: jewel, name: jewel, jewel, positions: Array.from({ length: n }, (_, i) => pos(i / 100)), ...extra });

test('ponto sem posição é permitido (aparece só na lista)', () => {
  for (const jewel of ['ponto', 'argola', 'aro', 'barra', 'curva', 'flecha', 'fangs', 'micro', 'umbigo']) {
    assert.deepEqual(validatePoint(point(jewel, 0)), []);
    assert.deepEqual(usablePositions(point(jewel, 0)), []);
  }
});

test('transversal/barra com uma posição é inválida e não desenha nada', () => {
  assert.equal(validatePoint(point('barra', 1)).length, 1);
  assert.deepEqual(usablePositions(point('barra', 1)), []);
});

test('angel fangs com uma posição ou com número ímpar é inválido', () => {
  assert.equal(validatePoint(point('fangs', 1)).length, 1);
  assert.equal(validatePoint(point('fangs', 3)).length, 1);
  assert.equal(usablePositions(point('fangs', 3)).length, 2);
  assert.deepEqual(validatePoint(point('fangs', 4)), []);
});

test('barra com 2 e 4 posições é válida (uma ou duas barras)', () => {
  assert.deepEqual(validatePoint(point('barra', 2)), []);
  assert.equal(usablePositions(point('barra', 4)).length, 4);
});

test('aro, curva e flecha usam posições em pares; flecha é uma só', () => {
  for (const jewel of ['aro', 'curva', 'flecha']) {
    assert.deepEqual(validatePoint(point(jewel, 2)), []);
    assert.equal(validatePoint(point(jewel, 1)).length, 1);
  }
  assert.deepEqual(validatePoint(point('aro', 6)), []);
  assert.equal(validatePoint(point('flecha', 4)).length, 1);
});

test('enfeite desconhecido vira bolinha; lista vale uma por posição', async () => {
  const { fromJson } = await import('../js/store.js');
  const read = (enfeite) => fromJson([{ id: 'a', enfeite }])[0].ornament;
  assert.equal(read(undefined), 'bola');
  assert.equal(read('xyz'), 'bola');
  assert.deepEqual(read(['flor', 'nada']), ['flor', 'bola']);
});

test('joias de uma posição aceitam 1 a 6; umbigo aceita no máximo 2', () => {
  assert.deepEqual(validatePoint(point('argola', 3)), []);
  assert.deepEqual(validatePoint(point('umbigo', 2)), []);
  assert.equal(validatePoint(point('umbigo', 3)).length, 1);
  assert.equal(usablePositions(point('umbigo', 3)).length, 2);
  assert.equal(validatePoint(point('ponto', 7)).length, 1);
});

test('posição com NaN, tamanho errado ou normal zerada é inválida', () => {
  assert.equal(isValidPosition([0, 0, 0, 0, 0, 0]), false);
  assert.equal(isValidPosition([NaN, 0, 0, 0, 0, 1]), false);
  assert.equal(isValidPosition([0, 0, 0, 0, 1]), false);
  assert.equal(isValidPosition(pos()), true);
  assert.equal(validatePoint({ ...point('ponto', 1), positions: [[NaN, 0, 0, 0, 0, 1]] }).length, 1);
});

test('joia desconhecida e ids repetidos são apontados', () => {
  assert.match(validatePoint(point('xyz', 1))[0], /desconhecida/);
  const issues = validatePoints([point('ponto', 1), point('ponto', 1)]);
  assert.equal(issues.length, 1);
  assert.ok(issues[0].problems.includes('id repetido'));
});

test('data/pontos.json atual passa em todas as regras', async () => {
  // store.js importa config/util, que não tocam no DOM ao carregar
  const { fromJson } = await import('../js/store.js');
  const raw = JSON.parse(readFileSync(new URL('../data/pontos.json', import.meta.url), 'utf8'));
  const points = fromJson(raw);
  assert.equal(points.length, raw.length);
  assert.deepEqual(validatePoints(points), []);
});

test('fromJson descarta posições inválidas em vez de aceitá-las', async () => {
  const { fromJson } = await import('../js/store.js');
  const [p] = fromJson([{ id: 'a', joia: 'barra', posicoes: [
    { x: 0, y: 1, z: 0, nx: 0, ny: 0, nz: 1 },
    { x: null, y: 1, z: 0, nx: 0, ny: 0, nz: 1 },
    { x: 0, y: 1, z: 0, nx: 0, ny: 0, nz: 0 },
  ] }]);
  assert.equal(p.positions.length, 1);
});

test('foto do ponto só aceita arquivos de assets/img/pontos/', async () => {
  const { isValidImagePath } = await import('../js/validation.js');
  assert.equal(isValidImagePath('assets/img/pontos/helix-abc1.webp'), true);
  assert.equal(isValidImagePath('assets/img/pontos/helix.jpg'), true);
  for (const bad of ['../x.webp', 'assets/img/pontos/../../x.webp', 'https://x.com/a.webp', 'assets/img/pontos/a.svg', 'assets/img/pontos/a b.webp', '', null]) {
    assert.equal(isValidImagePath(bad), false, String(bad));
  }
});

test('fromJson/toJson preservam a foto e descartam caminho inválido', async () => {
  const { fromJson, toJson } = await import('../js/store.js');
  const [a, b] = fromJson([
    { id: 'a', imagem: 'assets/img/pontos/a-1.webp' },
    { id: 'b', imagem: 'https://evil.example/x.webp' },
  ]);
  assert.equal(a.image, 'assets/img/pontos/a-1.webp');
  assert.equal(b.image, '');
  const out = toJson([a, b]);
  assert.equal(out[0].imagem, 'assets/img/pontos/a-1.webp');
  assert.equal('imagem' in out[1], false);
});

test('a região de um ponto aceita um contorno ou vários contornos', async () => {
  const { fromJson, toJson } = await import('../js/store.js');
  const base = { id: 'x', nome: 'X', regiao: 'rosto', descricao: '', joia: 'ponto', metal: 'ouro', tamanho: 1, post: '', posicoes: [] };
  const tri = [[0, 0, 0], [1, 0, 0], [0, 1, 0]];
  const [one, many, flag, bad] = fromJson([{ ...base, area: tri }, { ...base, id: 'y', area: [tri, tri] }, { ...base, id: 'z', area: true }, { ...base, id: 'w', area: [[0, 0]] }]);
  assert.deepEqual(one.area, tri);
  assert.equal(many.area.length, 2);
  assert.equal(flag.area, false);
  assert.equal(bad.area, false);
  assert.deepEqual(toJson([one])[0].area, tri);
});

test('todas as regiões de data/pontos.json cabem no shader', async () => {
  const { fromJson } = await import('../js/store.js');
  const { regionUniforms, REGION_VERTS } = await import('../js/scene/regions.js');
  const points = fromJson(JSON.parse(readFileSync(new URL('../data/pontos.json', import.meta.url))));
  for (const point of points) {
    const data = regionUniforms(point);
    if (data) for (const plane of data.planes) assert.ok(plane.polygon.length <= REGION_VERTS, point.id);
  }
});
