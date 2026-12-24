// Ponto de entrada. A página carrega em etapas:
// 1. HTML e CSS: texto, menu e logo aparecem na hora.
// 2. Dados (data/*.json): listas de piercing, trabalhos e comentários.
// 3. Escultura 3D: three.js e o modelo só baixam quando o navegador fica livre.
// 4. Posts do Instagram: o que está perto da tela carrega primeiro; depois da
//    escultura, os outros vão carregando em segundo plano, um por vez.
import { DATA } from './config.js';
import { byId, centerOf, fetchJson, isLowPower, whatsappUrl, whenIdle, yearsSince } from './util.js';
import { fromJson, initPoints } from './store.js';
import { initScroll } from './ui/scroll.js';
import { initEmbeds, startBackgroundEmbeds } from './ui/embeds.js';
import { renderPointLists, initPointHover } from './ui/point-lists.js';
import { createWorks } from './ui/works.js';
import { renderVoices } from './ui/voices.js';
import { createDetail } from './ui/detail.js';

// links de WhatsApp com a mensagem pronta (o HTML já funciona sem ela)
document.querySelectorAll('[data-wa]').forEach((link) => { link.href = whatsappUrl(link.dataset.wa); });

// anos de profissão da Dani: a conta é feita a partir do ano de início escrito no HTML
document.querySelectorAll('[data-anos-desde]').forEach((el) => { el.textContent = yearsSince(el.dataset.anosDesde); });

initScroll();
const query = new URLSearchParams(location.search);
const measure = query.has('perf');
const loadInstagram = !measure || query.get('instagram') !== 'off';
initEmbeds({ enabled: loadInstagram });
initPointHover();

const loadJson = (url, fallback) => fetchJson(url).catch((error) => { console.warn(error); return fallback; });
const [pointsJson, worksJson, voicesJson] = await Promise.all([
  loadJson(DATA.points, []),
  loadJson(DATA.works, []),
  loadJson(DATA.voices, []),
]);

initPoints(fromJson(pointsJson));
renderPointLists();

createWorks({
  grid: byId('works-grid'),
  filters: byId('works-filters'),
  types: byId('works-types'),
  more: byId('works-more'),
  nav: byId('works-nav'),
}, worksJson);

renderVoices(byId('voices'), voicesJson);

const detail = createDetail({ works: worksJson });

// clique num piercing (lista, ponto na escultura ou a própria joia) abre o close
const openDetail = (id, origin) => detail.open(id, origin);
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-point]');
  if (!button || button.closest('#detail')) return;
  openDetail(button.dataset.point, centerOf(button));
});

// ---------- medição (abra o site com ?perf para ver os tempos no console) ----------
// Marcas de User Timing também aparecem na aba Desempenho do Chrome e no Safari remoto.
performance.mark('data-ready');
if (measure) {
  const report = () => {
    const nav = performance.getEntriesByType('navigation')[0];
    const at = (name) => Math.round(performance.getEntriesByName(name)[0]?.startTime ?? NaN);
    const bytes = performance.getEntriesByType('resource').reduce((sum, r) => sum + (r.transferSize || 0), 0);
    console.table({
      'HTML pronto (DOMContentLoaded, ms)': Math.round(nav?.domContentLoadedEventEnd ?? NaN),
      'Dados carregados (ms)': at('data-ready'),
      'Escultura interativa (ms)': at('scene-interactive'),
      'Transferência visível ao navegador até a amostra (KiB)': Math.round(bytes / 1024),
      'Instagram': loadInstagram ? 'ativado' : 'desativado',
      'Modelo': isLowPower() ? 'leve' : 'completo',
    });
  };
  // Usa a mesma janela nas duas medições. Em conexões lentas, reporta de novo ao renderizar.
  const sampleAt = 8000;
  setTimeout(report, Math.max(0, sampleAt - performance.now()));
  addEventListener('scene:ready', () => { if (performance.now() >= sampleAt) report(); }, { once: true });
}

// ---------- escultura 3D, depois que a página já está visível ----------
const canvas = byId('scene');
const loader = byId('scene-loader');
const scene = new Promise((resolve) => {
  whenIdle(async () => {
    try {
      const { startScene } = await import('./scene/index.js');
      resolve(await startScene({
        canvas,
        loader,
        hotspotLayer: byId('hotspots'),
        lowPower: isLowPower(),
        onPointClick: openDetail,
      }));
    } catch (error) {
      // sem WebGL ou sem rede para o three.js: a página segue sem a escultura
      console.warn('Escultura indisponível:', error);
      canvas.remove();
      loader.hidden = true;
      resolve(null);
    }
  });
});

// posts em segundo plano só depois da escultura, para não disputar a rede com ela
scene.then(() => setTimeout(startBackgroundEmbeds, 1500));

