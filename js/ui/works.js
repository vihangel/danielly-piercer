// Grade de trabalhos do Instagram na página inicial: filtro por região e por tipo.
// Mostra só uma amostra (WORKS_SHOWN por filtro, variando os tipos); o resto fica
// nas páginas trabalhos/<região>/, com uma seção por tipo.
//
// Os cartões são criados uma vez e só escondidos ou mostrados. Assim um post que
// já carregou não recarrega ao trocar de filtro. Os iframes só nascem quando o
// quadro aparece.
import { REGIONS, WORKS_SHOWN } from '../config.js';
import { escapeHtml, igUrl, igEmbedUrl, workSlug } from '../util.js';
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

const REGION_IN = { orelha: 'na orelha', rosto: 'no rosto', corpo: 'no corpo' };

/** Até `count` posts, um de cada tipo por vez, para a amostra não repetir o mesmo furo. */
export function pickVaried(list, count) {
  const groups = new Map();
  for (const post of list) {
    const key = post.tipos[0];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(post);
  }
  const picked = [];
  for (let round = 0; picked.length < Math.min(count, list.length); round++) {
    for (const group of groups.values()) {
      if (group[round] && picked.length < count) picked.push(group[round]);
    }
  }
  return picked;
}

export function createWorks({ grid, filters, types, more, nav }, instagramPosts) {
  // uma foto de mamilo e a de vulva aparecem cedo; as outras de mamilo vão para o fim
  const [firstNipple, ...moreNipples] = intimateWorks.filter((w) => w.gallery === 'mamilo');
  const others = intimateWorks.filter((w) => w.gallery !== 'mamilo');
  const posts = [...instagramPosts.slice(0, 3), firstNipple, ...others, ...instagramPosts.slice(3), ...moreNipples];
  let region = 'todos';
  let type = '';

  grid.innerHTML = posts.map(cardHtml).join('');
  const cards = [...grid.children];
  initIntimateCards(grid);

  const countIn = (key) => (key === 'todos' ? posts.length : posts.filter((p) => p.regiao === key).length);

  function render() {
    // guarda a rolagem da linha de tipos (antes de refazer a lista) para a tag tocada não sair da tela
    const typesScroll = types.dataset.for === region ? types.scrollLeft : 0;
    const inRegion = posts.filter((p) => region === 'todos' || p.regiao === region);
    const matching = inRegion.filter((p) => !type || p.tipos.includes(type));
    const byRegion = (key) => posts.filter((p) => p.regiao === key);
    let shown;
    if (type) shown = matching.slice(0, WORKS_SHOWN);
    else if (region !== 'todos') shown = pickVaried(inRegion, WORKS_SHOWN);
    else {
      // em "Tudo", dois de cada região, intercalados
      const samples = Object.keys(REGIONS).map((key) => pickVaried(byRegion(key), 2));
      shown = [0, 1].flatMap((i) => samples.map((sample) => sample[i])).filter(Boolean);
    }
    const visible = new Set(shown.map((p) => p.post));

    for (const card of cards) {
      const show = visible.has(card.dataset.post);
      card.hidden = !show;
      if (show && !card.dataset.watched && !card.dataset.gallery) {
        card.dataset.watched = '1';
        lazyEmbed(card.querySelector('.embed'));
      }
    }

    grid.scrollLeft = 0;
    requestAnimationFrame(() => syncNav?.());

    // links para as páginas de trabalhos, onde estão todos os posts
    const link = (key, hash, text, count) =>
      `<a class="btn btn--light" href="trabalhos/${key}/${hash}">${escapeHtml(text)} <small>${count}</small></a>`;
    const target = region !== 'todos' ? region : matching[0]?.regiao;
    if (type && target) {
      more.innerHTML = link(target, `#${workSlug(type)}`, `Ver todos de ${type}`, matching.length)
        + link(target, '', `Todos os trabalhos ${REGION_IN[target]}`, byRegion(target).length);
    } else if (region !== 'todos') {
      more.innerHTML = link(region, '', `Ver todos os trabalhos ${REGION_IN[region]}`, inRegion.length);
    } else {
      more.innerHTML = Object.keys(REGIONS).map((key) => link(key, '', `Trabalhos ${REGION_IN[key]}`, byRegion(key).length)).join('');
    }

    filters.innerHTML = [['todos', 'Tudo'], ...Object.entries(REGIONS)]
      .map(([key, label]) => `<li><button type="button" data-region="${key}" aria-pressed="${key === region}">${label}<small>${countIn(key)}</small></button></li>`)
      .join('');

    // os tipos abrem logo abaixo da região escolhida; no celular viram uma linha que rola para o lado
    const typeList = [...new Set(inRegion.flatMap((p) => p.tipos))];
    types.dataset.for = region;
    types.hidden = !typeList.length;
    types.innerHTML = typeList.length
      ? ['', ...typeList]
          .map((t) => `<li><button type="button" class="chip" data-type="${escapeHtml(t)}" aria-pressed="${t === type}">${t ? escapeHtml(t) : 'Todas'}<small>${inRegion.filter((p) => !t || p.tipos.includes(t)).length}</small></button></li>`)
          .join('')
      : '';
    const open = filters.querySelector(`[data-region="${region}"]`).parentElement;
    open.classList.add('is-open');
    open.append(types);
    types.scrollLeft = typesScroll;
  }

  filters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-region]');
    if (!button) return;
    region = button.dataset.region;
    type = '';
    render();
  });
  types.addEventListener('click', (event) => {
    const button = event.target.closest('[data-type]');
    if (!button) return;
    type = button.dataset.type;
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
      render();
    },
  };
}
