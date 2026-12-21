// Fotos com nudez (mamilo e vulva) ficam no site, não no Instagram.
// Cada foto é um cartão próprio, coberto até a pessoa escolher ver.
const MAMILO_FOTOS = 13;

export const intimateWorks = [
  ...Array.from({ length: MAMILO_FOTOS }, (_, i) => ({
    post: `catalogo-mamilo-${i + 1}`, regiao: 'corpo', titulo: 'Piercing no mamilo', tipos: ['Mamilo'], gallery: 'mamilo', photo: i + 1,
  })),
  { post: 'catalogo-vulva-1', regiao: 'corpo', titulo: 'Piercing na vulva', tipos: ['Vulva'], gallery: 'vulva', photo: 1 },
];

const preference = 'dani:show-sensitive-portfolio';
let revealed = false;
try { revealed = sessionStorage.getItem(preference) === 'yes'; } catch { /* Storage is optional. */ }

export function intimateCard(work) {
  const { post, titulo, gallery, photo } = work;
  const first = photo === 1 ? ` id="galeria-${gallery}"` : '';
  return `<article class="work-card intimate-card" data-post="${post}" data-gallery="${gallery}" data-photo="${photo}"${first} aria-label="${titulo}">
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
    <footer class="work-card__link"><span>${titulo}</span></footer>
  </article>`;
}

export function initIntimateCards(grid) {
  const cards = [...grid.querySelectorAll('[data-gallery]')];

  function revealAll() {
    for (const card of cards) {
      const photo = card.querySelector('img');
      card.querySelector('[data-cover]').hidden = true;
      photo.alt = `${card.getAttribute('aria-label')}, trabalho da Dani`;
      photo.src = `/assets/catalogo-corpo/${card.dataset.gallery}-${card.dataset.photo}.webp`;
      photo.hidden = false;
    }
  }

  if (revealed) revealAll();
  grid.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reveal]');
    const card = button?.closest('[data-gallery]');
    if (!card) return;
    revealed = true;
    try { sessionStorage.setItem(preference, 'yes'); } catch { /* The current page still unlocks. */ }
    revealAll();
    card.tabIndex = -1;
    card.focus({ preventScroll: true });
  });
}

// no Node (scripts/trabalhos.mjs) não há página: só os cartões são usados
const bodyGrid = typeof document === 'undefined' ? null : document.querySelector('[data-body-works]');
if (bodyGrid) {
  bodyGrid.insertAdjacentHTML('beforeend', intimateWorks.map(intimateCard).join(''));
  initIntimateCards(bodyGrid);
  const targetId = location.hash.slice(1);
  if (targetId === 'galeria-mamilo' || targetId === 'galeria-vulva') {
    document.getElementById(targetId)?.scrollIntoView();
  }
}

// páginas de trabalhos: os cartões já vêm escritos no HTML
const prerendered = typeof document === 'undefined' ? null : document.querySelector('[data-intimate-works]');
if (prerendered) initIntimateCards(prerendered);
