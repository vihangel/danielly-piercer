// Monta a pasta _site que o GitHub Pages publica. Uso: node scripts/montar.mjs [revisão]
// - copia só o que é público;
// - põe CSS e JS numa pasta com a revisão no nome, para o navegador não usar versão antiga;
// - junta os arquivos de CSS de cada página num só e não deixa as fontes segurarem a primeira tela;
// - escreve no HTML os nomes dos piercings e dos trabalhos, que na página aberta vêm do JavaScript.
//   Assim buscadores e robôs que não rodam JavaScript também leem esse conteúdo.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { yearsSince } from '../js/util.js';

/** Pastas com páginas HTML. Pasta nova entra aqui; `npm test` acusa a que faltar. */
export const PAGE_DIRS = ['duvidas', 'piercing-orelha', 'piercing-nariz', 'piercing-septo', 'piercing-corpo', 'trabalhos', 'joias', 'cursos'];
/** Todas as páginas do site, a partir da raiz do projeto. */
export const listPages = (root = '.') => ['index.html', ...PAGE_DIRS.flatMap((dir) =>
  readdirSync(`${root}/${dir}`, { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => `${dir}/${f}`))];

const PUBLIC = ['index.html', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml', '.nojekyll', 'assets', 'data', ...PAGE_DIRS];
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Troca css/… e js/… (também ../css/…) pela pasta da revisão. */
export const versionAssets = (html, revision) =>
  html.replace(/(href|src)="((?:\.\.\/)*)(css|js)\/([^"?]+)(?:\?v=[^"]*)?"/g, `$1="$2${revision}/$3/$4"`);

const CSS_LINKS = /(?:<link rel="stylesheet" href="(?:\.\.\/)*css\/[^"]+">\s*)+/;

/** Junta os CSS seguidos da página num arquivo só. `css` é null se a página não tiver CSS próprio. */
export function bundleCss(html, readCss) {
  const block = html.match(CSS_LINKS)?.[0];
  if (!block) return { html, name: null, css: null };
  const files = [...block.matchAll(/href="((?:\.\.\/)*)css\/([^"?]+)/g)];
  const name = `${files.map(([, , file]) => file.replace('.css', '')).join('-')}.css`;
  const css = files.map(([, , file]) => readCss(file)).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '\n').trim();
  return { html: html.replace(CSS_LINKS, () => `<link rel="stylesheet" href="${files[0][1]}css/${name}">\n`), name, css };
}

/** As fontes carregam sem segurar a página: o texto aparece na fonte do aparelho e troca quando elas chegam. */
export const deferFonts = (html) =>
  html.replace(/<link rel="stylesheet" (href="https:\/\/fonts\.googleapis\.com\/[^"]+")>/, (link, href) =>
    `<link rel="stylesheet" ${href} media="print" onload="this.media='all'"><noscript>${link}</noscript>`);

/** Escreve os anos de profissão no HTML publicado; na página aberta, js/main.js refaz a conta. */
export const fillYears = (html, now) =>
  html.replace(/(data-anos-desde="(\d{4})">)\d+/g, (match, start, since) => start + yearsSince(since, now));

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
  const pages = listPages();
  for (const page of pages) {
    let html = readFileSync(page, 'utf8');
    if (page === 'index.html') html = prerender(fillYears(html), json('data/pontos.json'), json('data/trabalhos.json'));
    const bundle = bundleCss(html, (file) => readFileSync(`css/${file}`, 'utf8'));
    if (bundle.css) writeFileSync(`_site/${revision}/css/${bundle.name}`, bundle.css);
    writeFileSync(`_site/${page}`, versionAssets(deferFonts(bundle.html), revision));
  }
  console.log(`_site pronto com ${pages.length} páginas (${revision})`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) build(`rev-${process.argv[2] || 'local'}`);
