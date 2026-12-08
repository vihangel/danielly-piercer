// Publicação no GitHub sem servidor: um único commit com data/pontos.json e as fotos novas,
// feito pela API Git Data. O workflow de .github/workflows/pages.yml publica o site em seguida.
// Sem DOM, para rodar nos testes com um fetch falso.
const API = 'https://api.github.com';

const FRIENDLY = {
  401: 'Token recusado pelo GitHub. Gere um novo token e cole de novo.',
  403: 'O token não tem permissão de escrita neste repositório (Contents: Read and write).',
  404: 'Repositório ou branch não encontrado, ou o token não tem acesso a ele.',
  409: 'O site foi alterado por outra pessoa enquanto você editava. Recarregue a página e refaça a edição.',
  422: 'O GitHub recusou a alteração. Recarregue a página e tente de novo.',
};

/**
 * Cria um commit com todos os arquivos de uma vez.
 * files: [{ path, text } | { path, base64 }]; deletions: [path].
 * Devolve { sha, url }.
 */
export async function commitFiles({ token, owner, repo, branch, message, files, deletions = [], fetchImpl = fetch }) {
  const base = `${API}/repos/${owner}/${repo}`;
  async function call(method, path, body) {
    let response;
    try {
      response = await fetchImpl(base + path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new Error('Sem conexão com o GitHub. Verifique a internet e tente de novo.');
    }
    if (!response.ok) throw new Error(FRIENDLY[response.status] || `GitHub respondeu ${response.status}.`);
    return response.json();
  }

  const ref = await call('GET', `/git/ref/heads/${encodeURIComponent(branch)}`);
  const parent = ref.object.sha;
  const parentCommit = await call('GET', `/git/commits/${parent}`);

  const tree = [];
  for (const file of files) {
    const blob = await call('POST', '/git/blobs', file.base64
      ? { content: file.base64, encoding: 'base64' }
      : { content: file.text, encoding: 'utf-8' });
    tree.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  for (const path of deletions) tree.push({ path, mode: '100644', type: 'blob', sha: null });

  const newTree = await call('POST', '/git/trees', { base_tree: parentCommit.tree.sha, tree });
  const commit = await call('POST', '/git/commits', { message, tree: newTree.sha, parents: [parent] });
  // sem force: se alguém publicou no meio do caminho, o GitHub recusa (422) em vez de sobrescrever
  await call('PATCH', `/git/refs/heads/${encodeURIComponent(branch)}`, { sha: commit.sha });
  return { sha: commit.sha, url: commit.html_url };
}
