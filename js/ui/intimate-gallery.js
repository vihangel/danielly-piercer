export const intimateWorks = [
  { post: 'catalogo-mamilo', regiao: 'corpo', titulo: 'Piercing no mamilo', tipos: ['Mamilo'], gallery: 'mamilo', count: 13 },
  { post: 'catalogo-vulva', regiao: 'corpo', titulo: 'Piercing na vulva', tipos: ['Vulva'], gallery: 'vulva', count: 1 },
];

const preference = 'dani:show-sensitive-portfolio';
let revealed = false;
try { revealed = sessionStorage.getItem(preference) === 'yes'; } catch { /* Storage is optional. */ }

export function intimateCard(work) {
  const { post, titulo, gallery, count } = work;
  return `<article class="work-card intimate-card" data-post="${post}" data-gallery="${gallery}" id="galeria-${gallery}" aria-label="${titulo}">
    <div class="embed intimate-card__frame">
      <header class="intimate-card__profile"><strong>daniperfuraaqui</strong><span>Portfólio</span></header>
      <div class="intimate-card__media">
        <div class="intimate-card__cover" data-cover>
          <p><strong>Conteúdo sensível</strong><br>Esta foto contém nudez.</p>
          <button class="btn" type="button" data-reveal>Mostrar conteúdo</button>
        </div>
        <img alt="" decoding="async" loading="lazy" hidden>
      </div>
    </div>
    <footer class="work-card__link">
      <span>${titulo}<small data-count>${count} ${count === 1 ? 'foto' : 'fotos'}</small></span>
      ${count > 1 ? '<div class="intimate-card__nav" data-photo-nav hidden><button type="button" data-step-photo="-1" aria-label="Foto anterior">‹</button><button type="button" data-step-photo="1" aria-label="Próxima foto">›</button></div>' : ''}
    </footer>
  </article>`;
}

export function initIntimateCards(grid) {
  const cards = [...grid.querySelectorAll('[data-gallery]')].map((card) => ({
    card, work: intimateWorks.find(({ gallery }) => gallery === card.dataset.gallery), index: 0,
  }));

  function showPhoto({ card, work, index }) {
    const photo = card.querySelector('img');
    photo.alt = `${work.titulo}, trabalho da Dani, foto ${index + 1}`;
    photo.src = `/assets/catalogo-corpo/${work.gallery}-${index + 1}.webp`;
    card.querySelector('[data-count]').textContent = `Foto ${index + 1} de ${work.count}`;
  }

  function revealAll() {
    for (const item of cards) {
      const { card } = item;
      card.querySelector('[data-cover]').hidden = true;
      card.querySelector('img').hidden = false;
      const nav = card.querySelector('[data-photo-nav]');
      if (nav) nav.hidden = false;
      showPhoto(item);
    }
  }

  if (revealed) revealAll();
  grid.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reveal], [data-step-photo]');
    if (!button) return;
    const item = cards.find(({ card }) => card === button.closest('[data-gallery]'));
    if (!item) return;

    if (button.hasAttribute('data-reveal')) {
      revealed = true;
      try { sessionStorage.setItem(preference, 'yes'); } catch { /* The current page still unlocks. */ }
      revealAll();
      item.card.tabIndex = -1;
      item.card.focus({ preventScroll: true });
      return;
    }

    item.index = (item.index + Number(button.dataset.stepPhoto) + item.work.count) % item.work.count;
    showPhoto(item);
  });
}

const bodyGrid = document.querySelector('[data-body-works]');
if (bodyGrid) {
  bodyGrid.insertAdjacentHTML('beforeend', intimateWorks.map(intimateCard).join(''));
  initIntimateCards(bodyGrid);
  const targetId = location.hash.slice(1);
  if (targetId === 'galeria-mamilo' || targetId === 'galeria-vulva') {
    document.getElementById(targetId)?.scrollIntoView();
  }
}
