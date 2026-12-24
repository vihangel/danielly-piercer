import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bundleCss, deferFonts, fillYears, listPages, prerender, versionAssets } from '../scripts/montar.mjs';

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

const SITE = 'https://daniperfuraaqui.com.br/';
const pages = listPages(fileURLToPath(root));

test('cada página tem título, descrição, um h1, canonical próprio e está no sitemap', () => {
  const sitemap = read('sitemap.xml');
  const titles = new Set();
  for (const page of pages) {
    const html = read(page);
    const url = SITE + page.replace(/index\.html$/, '');
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, `${page}: h1`);
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`), `${page}: canonical`);
    assert.ok(sitemap.includes(`<loc>${url}</loc>`), `${page}: sitemap`);
    const description = html.match(/<meta name="description" content="([^"]+)"/)[1];
    assert.ok(description.length >= 70 && description.length <= 160, `${page}: descrição com ${description.length} caracteres`);
    titles.add(html.match(/<title>([^<]+)<\/title>/)[1]);
    for (const [, ld] of html.matchAll(/<script type="application\/ld\+json">(.+?)<\/script>/g)) assert.doesNotThrow(() => JSON.parse(ld), page);
  }
  assert.equal(titles.size, pages.length, 'títulos repetidos');
});

test('toda pasta com página entra na montagem, e o sitemap só tem páginas que existem', () => {
  const folders = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !/^(_site|node_modules|\.)/.test(d.name) && existsSync(new URL(`${d.name}/index.html`, root)));
  for (const { name } of folders) assert.ok(pages.includes(`${name}/index.html`), `${name}/ falta em PAGE_DIRS (scripts/montar.mjs)`);
  const listed = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => `${m[1].replace(SITE, '')}index.html`);
  assert.deepEqual(listed.sort(), [...pages].sort());
});

test('páginas de serviço só mostram posts de data/trabalhos.json (e o mapa das perfurações)', async () => {
  const { MAP_POST } = await import('../js/config.js');
  const known = new Set([MAP_POST, ...JSON.parse(read('data/trabalhos.json')).map((w) => w.post)]);
  for (const page of pages.filter((p) => p !== 'index.html')) {
    for (const [, code] of read(page).matchAll(/data-embed="https:\/\/www\.instagram\.com\/p\/([^/]+)\/embed\/"/g)) assert.ok(known.has(code), `${page}: ${code}`);
  }
});

test('links internos e âncoras das páginas existem', () => {
  for (const page of pages) {
    for (const [, href] of read(page).matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^https?:/.test(href)) continue;
      const target = new URL(href.replace(/\?[^#]*/, ''), new URL(page, 'file:///'));
      const path = target.pathname.slice(1).replace(/(^|\/)$/, '$1index.html');
      assert.ok(existsSync(new URL(path, root)), `${page}: ${href}`);
      if (target.hash && path.endsWith('.html')) assert.ok(read(path).includes(`id="${target.hash.slice(1)}"`), `${page}: ${href}`);
    }
  }
});

test('a montagem escreve os piercings no HTML e versiona CSS e JS', () => {
  const html = versionAssets(prerender(read('index.html'), JSON.parse(read('data/pontos.json')), JSON.parse(read('data/trabalhos.json'))), 'rev-x');
  assert.ok(html.includes('data-point="helix"'));
  assert.ok(html.includes('href="https://www.instagram.com/p/DOuScdvER7j/">Septo</a>'));
  assert.ok(html.includes('src="rev-x/js/main.js"'));
  assert.ok(versionAssets(read('duvidas/index.html'), 'rev-x').includes('href="../rev-x/css/duvidas.css"'));
});

test('a montagem junta o CSS de cada página num arquivo e não deixa as fontes segurarem a tela', () => {
  for (const page of ['index.html', 'duvidas/index.html', 'duvidas/perfuracao-limpa/index.html', 'piercing-corpo/index.html']) {
    const source = read(page);
    const { html, name, css } = bundleCss(source, (file) => read(`css/${file}`));
    const links = html.match(/<link rel="stylesheet" href="(?:\.\.\/)*css\/[^"]+">/g);
    assert.equal(links.length, 1, page);
    assert.ok(links[0].includes(`css/${name}`), page);
    for (const [, file] of source.matchAll(/css\/([a-z]+)\.css/g)) assert.ok(name.includes(file), `${page}: ${file}`);
    const braces = (text) => [text.split('{').length, text.split('}').length];
    assert.equal(...braces(css));
    assert.ok(css.includes('--color-text') && !css.includes('/*'));
    assert.match(deferFonts(source), /media="print" onload="this\.media='all'"><noscript><link rel="stylesheet" href="https:\/\/fonts/);
  }
});

test('as páginas de trabalhos estão em dia com data/trabalhos.json (senão rode node scripts/trabalhos.mjs)', async () => {
  const { worksPages } = await import('../scripts/trabalhos.mjs');
  const pages = worksPages(JSON.parse(read('data/trabalhos.json')));
  for (const [path, html] of Object.entries(pages)) assert.equal(read(path), html, path);
  assert.ok(pages['trabalhos/orelha/index.html'].includes('id="mapa"'));
  assert.ok(pages['trabalhos/rosto/index.html'].includes('id="labret"'));
  assert.ok(pages['trabalhos/corpo/index.html'].includes('data-gallery="mamilo"'));
});

test('o close de cada ponto leva a uma seção que existe na página de trabalhos', async () => {
  const { worksLink } = await import('../js/works-link.js');
  const { fromJson } = await import('../js/store.js');
  const works = JSON.parse(read('data/trabalhos.json'));
  for (const point of fromJson(JSON.parse(read('data/pontos.json')))) {
    const { href } = worksLink(point, works);
    const [path, hash] = href.split('#');
    const html = read(`${path}index.html`);
    if (hash) assert.ok(html.includes(`id="${hash}"`), `${point.id}: ${href}`);
  }
  const conch = fromJson(JSON.parse(read('data/pontos.json'))).find((p) => p.id === 'conch');
  assert.equal(worksLink(conch, works).href, 'trabalhos/orelha/#conch');
});

test('anos de profissão da Dani são contados desde 2020 e mudam sozinhos na virada do ano', () => {
  const html = read('index.html');
  assert.match(html, /data-anos-desde="2020">\d+</);
  for (const [year, expected] of [[2026, 6], [2027, 7], [2030, 10]]) {
    assert.ok(fillYears(html, new Date(year, 0, 1)).includes(`data-anos-desde="2020">${expected}<`), `${year}`);
  }
});
