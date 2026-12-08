import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commitFiles } from '../js/editor/github.js';

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const fail = (status) => ({ ok: false, status, json: async () => ({}) });

/** fetch falso que registra as chamadas e responde como a API Git Data. */
function fakeGithub({ patchStatus } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const path = url.replace('https://api.github.com/repos/o/r', '');
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ method: init.method, path, body, auth: init.headers.Authorization });
    if (path === '/git/ref/heads/main') return ok({ object: { sha: 'parent1' } });
    if (path === '/git/commits/parent1') return ok({ tree: { sha: 'tree0' } });
    if (path === '/git/blobs') return ok({ sha: `blob${calls.length}` });
    if (path === '/git/trees') return ok({ sha: 'tree1' });
    if (path === '/git/commits') return ok({ sha: 'commit1', html_url: 'https://github.com/o/r/commit/commit1' });
    if (path === '/git/refs/heads/main') return patchStatus ? fail(patchStatus) : ok({});
    return fail(404);
  };
  return { calls, fetchImpl };
}

const base = { token: 'tok', owner: 'o', repo: 'r', branch: 'main', message: 'msg' };

test('faz um único commit com JSON, foto nova e exclusão da foto antiga', async () => {
  const { calls, fetchImpl } = fakeGithub();
  const result = await commitFiles({
    ...base, fetchImpl,
    files: [{ path: 'data/pontos.json', text: '[]\n' }, { path: 'assets/img/pontos/a-1.webp', base64: 'QUJD' }],
    deletions: ['assets/img/pontos/velha.webp'],
  });
  assert.equal(result.sha, 'commit1');
  assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), [
    'GET /git/ref/heads/main', 'GET /git/commits/parent1',
    'POST /git/blobs', 'POST /git/blobs', 'POST /git/trees', 'POST /git/commits', 'PATCH /git/refs/heads/main',
  ]);
  assert.deepEqual(calls[2].body, { content: '[]\n', encoding: 'utf-8' });
  assert.deepEqual(calls[3].body, { content: 'QUJD', encoding: 'base64' });
  const tree = calls[4].body;
  assert.equal(tree.base_tree, 'tree0');
  assert.equal(tree.tree.length, 3);
  assert.equal(tree.tree[2].sha, null);
  assert.deepEqual(calls[5].body.parents, ['parent1']);
  assert.ok(calls.every((c) => c.auth === 'Bearer tok'));
  assert.equal('force' in calls[6].body, false);
});

test('erros do GitHub viram mensagens em português', async () => {
  const run = (patchStatus) => commitFiles({ ...base, fetchImpl: fakeGithub({ patchStatus }).fetchImpl, files: [{ path: 'a', text: 'x' }] });
  await assert.rejects(run(401), /Token recusado/);
  await assert.rejects(run(403), /permissão de escrita/);
  await assert.rejects(run(422), /recusou/);
  await assert.rejects(run(500), /500/);
});

test('sem rede, avisa sem vazar detalhes', async () => {
  const fetchImpl = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(commitFiles({ ...base, fetchImpl, files: [] }), /Sem conexão/);
});
