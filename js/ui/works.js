// Grade de trabalhos do Instagram: filtro por região e por tipo, páginas de
// WORKS_PAGE_SIZE posts e iframes criados só quando o quadro aparece.
//
// Os cartões são criados uma vez e só escondidos ou mostrados. Assim um post que
// já carregou não recarrega ao trocar de filtro.
import { REGIONS, WORKS_PAGE_SIZE } from '../config.js';
import { escapeHtml, igUrl, igEmbedUrl } from '../util.js';
import { lazyEmbed } from './embeds.js';
import { initIntimateCards, intimateCard, intimateWorks } from './intimate-gallery.js';

function cardHtml(post) {
  if (post.gallery) return intimateCard(post);
  return `<article class="work-card" data-post="${escapeHtml(post.post)}" hidden>
    <div class="embed" data-embed="${igEmbedUrl(post.post)}" data-title="${escapeHtml(post.titulo)}, post da Dani no Instagram" data-loading="Carregando post…"></div>
    <a class="work-card__tap" href="${igUrl(post.post)}" tabindex="-1" aria-hidden="true"></a>
    <a class="work-card__link" href="${igUrl(post.post)}"><span>${escapeHtml(post.titulo)}</span><small>${REGIONS[post.regiao] || ''} · abrir no Instagram</small></a>
  </article>`;
}

export function createWorks({ grid, filters, types, more, nav }, instagramPosts) {
  // uma foto de mamilo e a de vulva aparecem cedo; as outras de mamilo vão para o fim
  const [firstNipple, ...moreNipples] = intimateWorks.filter((w) => w.gallery === 'mamilo');
  const others = intimateWorks.filter((w) => w.gallery !== 'mamilo');
  const posts = [...instagramPosts.slice(0, 3), firstNipple, ...others, ...instagramPosts.slice(3), ...moreNipples];
  let region = 'todos';
  let type = '';
  let limit = WORKS_PAGE_SIZE;

  grid.innerHTML = posts.map(cardHtml).join('');
  const cards = [...grid.children];
  initIntimateCards(grid);

  const countIn = (key) => (key === 'todos' ? posts.length : posts.filter((p) => p.regiao === key).length);

  function render() {
    const inRegion = posts.filter((p) => region === 'todos' || p.regiao === region);
    const matching = inRegion.filter((p) => !type || p.tipos.includes(type));
    const visible = new Set(matching.slice(0, limit).map((p) => p.post));

    for (const card of cards) {
      const show = visible.has(card.dataset.post);
      card.hidden = !show;
      if (show && !card.dataset.watched && !card.dataset.gallery) {
        card.dataset.watched = '1';
        lazyEmbed(card.querySelector('.embed'));
      }
    }

    grid.scrollLeft = 0;
    const remaining = matching.length - limit;
    more.hidden = remaining <= 0;
    more.textContent = `Ver mais trabalhos (${remaining})`;
    requestAnimationFrame(() => syncNav?.());

    filters.innerHTML = [['todos', 'Tudo'], ...Object.entries(REGIONS)]
      .map(([key, label]) => `<li><button type="button" data-region="${key}" aria-pressed="${key === region}">${label}<small>${countIn(key)}</small></button></li>`)
      .join('');

    // os tipos ficam sempre abertos; no celular viram uma linha que rola para o lado
    const typeList = [...new Set(inRegion.flatMap((p) => p.tipos))];
    // guarda a rolagem da linha de tipos para a tag tocada não sair da tela
    const typesScroll = types.dataset.for === region ? types.scrollLeft : 0;
    types.dataset.for = region;
    types.hidden = !typeList.length;
    types.innerHTML = typeList.length
      ? ['', ...typeList]
          .map((t) => `<li><button type="button" class="chip" data-type="${escapeHtml(t)}" aria-pressed="${t === type}">${t ? escapeHtml(t) : 'Todas'}<small>${inRegion.filter((p) => !t || p.tipos.includes(t)).length}</small></button></li>`)
          .join('')
      : '';
    types.scrollLeft = typesScroll;
  }

  filters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-region]');
    if (!button) return;
    region = button.dataset.region;
    type = '';
    limit = WORKS_PAGE_SIZE;
    render();
  });
  types.addEventListener('click', (event) => {
    const button = event.target.closest('[data-type]');
    if (!button) return;
    type = button.dataset.type;
    limit = WORKS_PAGE_SIZE;
    render();
  });
  more.addEventListener('click', () => {
    limit += WORKS_PAGE_SIZE;
    render();
  });

  // setas do carrossel (celular): andam um cartão por vez
  const step = (direction) => {
    const card = cards.find((c) => !c.hidden);
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 12;
    grid.scrollBy({ left: direction * ((card?.offsetWidth || grid.clientWidth) + gap), behavior: 'smooth' });
  };
  const syncNav = () => {
    const [prev, next] = nav.querySelectorAll('[data-step]');
    prev.disabled = grid.scrollLeft <= 4;
    next.disabled = grid.scrollLeft + grid.clientWidth >= grid.scrollWidth - 4;
  };
  nav.addEventListener('click', (event) => {
    const button = event.target.closest('[data-step]');
    if (button) step(Number(button.dataset.step));
  });
  grid.addEventListener('scroll', () => requestAnimationFrame(syncNav), { passive: true });

  render();
  syncNav();

  return {
    /** Abre a grade já filtrada por uma região (usado pelo close). */
    showRegion(key) {
      region = REGIONS[key] ? key : 'todos';
      type = '';
      limit = WORKS_PAGE_SIZE;
      render();
    },
  };
}
