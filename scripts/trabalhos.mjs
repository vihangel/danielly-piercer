// Escreve as páginas de trabalhos (trabalhos/, trabalhos/orelha/, trabalhos/rosto/, trabalhos/corpo/)
// a partir de data/trabalhos.json e das fotos do portfólio do corpo.
// Uso: node scripts/trabalhos.mjs  (rode de novo sempre que mudar data/trabalhos.json;
// `npm test` acusa quando as páginas ficaram desatualizadas).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { MAP_POST, REGIONS } from '../js/config.js';
import { intimateCard, intimateWorks } from '../js/ui/intimate-gallery.js';
import { workSlug } from '../js/util.js';

const SITE = 'https://daniperfuraaqui.com.br/';
const WHATS = 'https://wa.me/5565992507788?text=';
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const REGION_PAGES = {
  orelha: {
    h1: 'Trabalhos de piercing <em>na orelha</em>',
    title: 'Trabalhos de piercing na orelha em Cuiabá',
    description: 'Fotos de piercings na orelha feitos pela Dani em Cuiabá: hélix, conch, trágus, lóbulo, composições e mais, separados por tipo de furo.',
    lead: 'Hélix, conch, trágus, lóbulo e composições. Comece pelo mapa das perfurações para achar cada parte da orelha.',
    whats: 'quero agendar um piercing na orelha',
    service: [['../../piercing-orelha/', 'Como é o piercing na orelha']],
  },
  rosto: {
    h1: 'Trabalhos de piercing <em>no rosto</em>',
    title: 'Trabalhos de piercing no rosto em Cuiabá',
    description: 'Fotos de piercings no rosto feitos pela Dani em Cuiabá: nostril, septo, bridge, labret, supercílio, fangs e microdermal.',
    lead: 'Nariz, boca e sobrancelha: nostril, septo, bridge, labret, fangs, supercílio e microdermal.',
    whats: 'quero agendar um piercing no rosto',
    service: [['../../piercing-nariz/', 'Como é o piercing no nariz'], ['../../piercing-septo/', 'Como é o piercing no septo']],
  },
  corpo: {
    h1: 'Trabalhos de piercing <em>no corpo</em>',
    title: 'Trabalhos de piercing no corpo em Cuiabá',
    description: 'Fotos de piercings no umbigo, mamilo e vulva feitos pela Dani em Cuiabá. As fotos com nudez ficam cobertas até você escolher ver.',
    lead: 'Umbigo, mamilos e vulva. As fotos com nudez ficam cobertas até você escolher ver.',
    whats: 'quero agendar um piercing no corpo',
    service: [['../../piercing-corpo/', 'Como é o piercing no corpo']],
  },
};

const igCard = (post) => `<article class="work-card">
        <div class="embed" data-embed="https://www.instagram.com/p/${post.post}/embed/" data-title="${escapeHtml(post.titulo)}, post da Dani no Instagram" data-loading="Carregando post…"></div>
        <a class="work-card__tap" href="https://www.instagram.com/p/${post.post}/" tabindex="-1" aria-hidden="true"></a>
        <a class="work-card__link" href="https://www.instagram.com/p/${post.post}/"><span>${escapeHtml(post.titulo)}</span><small>abrir no Instagram</small></a>
      </article>`;

/** Trabalhos de uma região agrupados por tipo, na ordem em que os tipos aparecem nos dados. */
export function groupByType(works) {
  const groups = new Map();
  for (const work of works) {
    for (const type of work.tipos) {
      if (!groups.has(type)) groups.set(type, []);
      groups.get(type).push(work);
    }
  }
  return groups;
}

function layout({ path, title, description, h1, lead, actions, crumbs, body, extraCss = '', extraScripts = '', ld, mainAttrs = '' }) {
  const up = '../'.repeat(path.split('/').length - 1);
  const url = SITE + path;
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(title)} | Danielly Piercer</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="theme-color" content="#93a983">
<meta name="color-scheme" content="light">
<meta name="format-detection" content="telephone=no">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="Danielly Piercer">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}assets/img/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${up}assets/icons/favicon.svg" type="image/svg+xml">
<link rel="icon" href="${up}assets/icons/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="${up}assets/icons/apple-touch-icon.png">
<link rel="manifest" href="${up}manifest.webmanifest">
${ld.map((item) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...item })}</script>`).join('\n')}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT@0,9..144,300..600,0..100;1,9..144,300..600,0..100&family=Quicksand:wght@400;500;600&display=swap">
<link rel="stylesheet" href="${up}css/tokens.css?v=7">
<link rel="stylesheet" href="${up}css/base.css?v=7">
<link rel="stylesheet" href="${up}css/sections.css?v=7">
<link rel="stylesheet" href="${up}css/duvidas.css?v=7">
${extraCss}</head>
<body>
<header class="site-head is-solid">
  <a class="brand" href="${up}"><svg class="logo" viewBox="0 0 440 215" role="img" aria-label="Danielly Piercer, página inicial"><use href="${up}assets/logo.svg#logo"/></svg></a>
  <nav class="site-nav" aria-label="Principal">
    <a href="${up}#orelha">Mapa das perfurações</a>
    <a href="${up}#trabalhos">Trabalhos</a>
    <a href="${up}#joias-e-cursos">Joias e cursos</a>
    <a class="site-nav__keep" href="${up}duvidas/">Dúvidas</a>
    <a class="site-nav__cta" href="${WHATS}Oi%2C%20Dani%21%20Vim%20pelo%20site%20e%20quero%20agendar%20um%20piercing.">Agendar</a>
  </nav>
</header>
<main class="doc solid"${mainAttrs}>
  <div class="doc__head"><div class="wrap">
    <nav class="crumbs" aria-label="Você está em">${crumbs.map(([href, label]) => `<a href="${href}">${label}</a>`).join('<span aria-hidden="true">/</span>')}</nav>
    <h1>${h1}</h1>
    <p class="doc__lead">${lead}</p>
    <div class="row doc__actions">${actions}</div>
  </div></div>
${body}
</main>
<footer class="site-foot solid">
  <div class="wrap">
    <nav class="foot-links" aria-label="Serviços"><a href="${up}piercing-orelha/">Orelha</a><a href="${up}piercing-nariz/">Nariz</a><a href="${up}piercing-septo/">Septo</a><a href="${up}piercing-corpo/">Umbigo e corpo</a><a href="${up}trabalhos/">Trabalhos</a><a href="${up}joias/">Joias</a><a href="${up}cursos/">Cursos</a></nav>
    <div class="foot-row">
      <address>Danielly Paixão · Av. Rui Barbosa, 12, Cuiabá-MT · <a href="https://wa.me/5565992507788">(65) 99250-7788</a> · <a href="https://www.instagram.com/daniperfuraaqui/">@daniperfuraaqui</a></address>
      <span>© 2026 Danielly Piercer · <a href="${up}">Página inicial</a></span>
    </div>
  </div>
</footer>
<script type="module" src="${up}js/pagina.js"></script>
${extraScripts}</body>
</html>
`;
}

const breadcrumbs = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
});

function regionPage(region, works) {
  const info = REGION_PAGES[region];
  const groups = groupByType(works);
  const label = REGIONS[region];
  const total = works.length;
  const typeNav = `<nav class="work-types" aria-label="Tipos de piercing"><ul>${[
    ...(region === 'orelha' ? [['mapa', 'Mapa dos furos']] : []),
    ...[...groups.keys()].map((type) => [workSlug(type), type]),
  ].map(([id, name]) => `<li><a class="chip" href="#${id}">${escapeHtml(name)}</a></li>`).join('')}</ul></nav>`;

  const sections = [];
  if (region === 'orelha') {
    sections.push(`  <section class="doc__works doc__works--type" id="mapa" aria-labelledby="mapa-titulo"><div class="wrap">
    <h2 id="mapa-titulo">Mapa das perfurações</h2>
    <p class="work-type__note">O nome de cada parte da orelha, para você achar o furo que quer.</p>
    <div class="work-grid work-grid--one">
      ${igCard({ post: MAP_POST, titulo: 'Mapa das perfurações da orelha' })}
    </div>
  </div></section>`);
  }
  for (const [type, list] of groups) {
    const id = workSlug(type);
    const cards = list.map((work) => (work.gallery ? intimateCard(work).replace(/ id="galeria-[a-z]+"/, '') : igCard(work))).join('');
    sections.push(`  <section class="doc__works doc__works--type" id="${id}" aria-labelledby="${id}-titulo"><div class="wrap">
    <h2 id="${id}-titulo">${escapeHtml(type)} <small>${list.length} ${list.length === 1 ? 'trabalho' : 'trabalhos'}</small></h2>
    <div class="work-grid">
      ${cards}
    </div>
  </div></section>`);
  }

  const others = Object.keys(REGIONS).filter((key) => key !== region)
    .map((key) => `<li><a class="topic" href="../${key}/"><strong>Trabalhos ${key === 'orelha' ? 'na orelha' : key === 'rosto' ? 'no rosto' : 'no corpo'}</strong><span>${REGION_PAGES[key].lead}</span></a></li>`).join('');
  const body = `  <div class="doc__body doc__body--types"><div class="wrap">${typeNav}</div></div>
${sections.join('\n')}
  <div class="doc__works doc__works--end"><div class="wrap"><a class="works-profile" href="https://www.instagram.com/daniperfuraaqui/">Ver mais em @daniperfuraaqui</a></div></div>
  <aside class="doc__body" aria-labelledby="mais"><div class="wrap"><h2 id="mais">Outros trabalhos</h2><ul class="topics">${others}</ul></div></aside>`;

  const path = `trabalhos/${region}/`;
  const hasIntimate = works.some((work) => work.gallery);
  return layout({
    path,
    title: info.title,
    description: info.description,
    h1: info.h1,
    lead: `${info.lead} São ${total} trabalhos da Dani.`,
    actions: `<a class="btn" href="${WHATS}${encodeURIComponent(`Oi, Dani! Vim pelo site e ${info.whats}.`)}">Agendar pelo WhatsApp</a>${info.service.map(([href, text]) => `<a class="btn btn--light" href="${href}">${text}</a>`).join('')}`,
    crumbs: [['../../', 'Início'], ['../', 'Trabalhos']],
    body,
    mainAttrs: hasIntimate ? ' data-intimate-works' : '',
    extraCss: hasIntimate ? '<link rel="stylesheet" href="../../css/intimate-gallery.css">\n' : '',
    extraScripts: hasIntimate ? '<script type="module" src="../../js/ui/intimate-gallery.js"></script>\n' : '',
    ld: [
      { '@type': 'CollectionPage', name: info.title, description: info.description, url: SITE + path, about: { '@id': `${SITE}#negocio` } },
      breadcrumbs([['Início', SITE], ['Trabalhos', `${SITE}trabalhos/`], [label, SITE + path]]),
    ],
  });
}

function hubPage(byRegion) {
  const items = Object.keys(REGIONS).map((key) => `<li><a class="topic" href="${key}/"><strong>Trabalhos ${key === 'orelha' ? 'na orelha' : key === 'rosto' ? 'no rosto' : 'no corpo'}</strong><span>${REGION_PAGES[key].lead} ${byRegion[key].length} trabalhos.</span></a></li>`).join('');
  const title = 'Trabalhos de body piercing em Cuiabá';
  const description = 'Veja os trabalhos da Dani separados por região: orelha, rosto e corpo. Cada página mostra as fotos por tipo de piercing.';
  return layout({
    path: 'trabalhos/',
    title,
    description,
    h1: 'Trabalhos <em>da Dani</em>',
    lead: 'Escolha a região para ver as fotos separadas por tipo de piercing.',
    actions: `<a class="btn" href="${WHATS}Oi%2C%20Dani%21%20Vim%20pelo%20site%20e%20quero%20agendar%20um%20piercing.">Agendar pelo WhatsApp</a>`,
    crumbs: [['../', 'Início']],
    body: `  <div class="doc__body"><div class="wrap"><ul class="topics">${items}</ul></div></div>`,
    ld: [
      { '@type': 'CollectionPage', name: title, description, url: `${SITE}trabalhos/`, about: { '@id': `${SITE}#negocio` } },
      breadcrumbs([['Início', SITE], ['Trabalhos', `${SITE}trabalhos/`]]),
    ],
  });
}

/** Caminho → HTML de cada página de trabalhos. */
export function worksPages(instagramWorks) {
  const all = [...instagramWorks, ...intimateWorks];
  const byRegion = Object.fromEntries(Object.keys(REGIONS).map((key) => [key, all.filter((work) => work.regiao === key)]));
  return {
    'trabalhos/index.html': hubPage(byRegion),
    ...Object.fromEntries(Object.keys(REGIONS).map((key) => [`trabalhos/${key}/index.html`, regionPage(key, byRegion[key])])),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pages = worksPages(JSON.parse(readFileSync('data/trabalhos.json', 'utf8')));
  for (const [path, html] of Object.entries(pages)) {
    mkdirSync(path.replace(/[^/]+$/, ''), { recursive: true });
    writeFileSync(path, html);
  }
  console.log(`${Object.keys(pages).length} páginas de trabalhos escritas`);
}
