// Monta a pasta _site que o GitHub Pages publica. Uso: node scripts/montar.mjs [revisão]
// - copia só o que é público;
// - põe CSS e JS numa pasta com a revisão no nome, para o navegador não usar versão antiga;
// - escreve no HTML os nomes dos piercings e dos trabalhos, que na página aberta vêm do JavaScript.
//   Assim buscadores e robôs que não rodam JavaScript também leem esse conteúdo.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const PUBLIC = ['index.html', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml', '.nojekyll', 'assets', 'data', 'duvidas'];
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Troca css/… e js/… (também ../css/…) pela pasta da revisão. */
export const versionAssets = (html, revision) =>
  html.replace(/(href|src)="((?:\.\.\/)*)(css|js)\/([^"?]+)(?:\?v=[^"]*)?"/g, `$1="$2${revision}/$3/$4"`);

/** Preenche as listas que o JavaScript refaz quando a página abre. */
export function prerender(html, points, works) {
  for (const region of ['orelha', 'rosto', 'corpo']) {
    const items = points.filter((p) => p.regiao === region)
      .map((p) => `<li><button type="button" class="chip" data-point="${escapeHtml(p.id)}">${escapeHtml(p.nome)}</button></li>`).join('');
    html = html.replace(`<ul class="point-list" data-region="${region}"></ul>`, () => `<ul class="point-list" data-region="${region}">${items}</ul>`);
  }
  const cards = works.map((w) => `<a href="https://www.instagram.com/p/${encodeURIComponent(w.post)}/">${escapeHtml(w.titulo)}</a>`).join(' ');
  return html.replace('id="works-grid" aria-live="polite"></div>', () => `id="works-grid" aria-live="polite">${cards}</div>`);
}

function build(revision) {
  rmSync('_site', { recursive: true, force: true });
  mkdirSync(`_site/${revision}`, { recursive: true });
  for (const path of PUBLIC) cpSync(path, `_site/${path}`, { recursive: true });
  for (const path of ['css', 'js']) cpSync(path, `_site/${revision}/${path}`, { recursive: true });

  const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
  const pages = ['index.html', ...readdirSync('duvidas', { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => `duvidas/${f}`)];
  for (const page of pages) {
    let html = readFileSync(page, 'utf8');
    if (page === 'index.html') html = prerender(html, json('data/pontos.json'), json('data/trabalhos.json'));
    writeFileSync(`_site/${page}`, versionAssets(html, revision));
  }
  console.log(`_site pronto com ${pages.length} páginas (${revision})`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) build(`rev-${process.argv[2] || 'local'}`);
