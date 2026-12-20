// Posts do Instagram pesam cerca de 1 MB cada, então entram numa fila:
// - o post que está (ou quase está) na tela carrega primeiro, no máximo 2 ao mesmo tempo;
// - junto com ele entra o próximo do carrossel, para já estar pronto ao arrastar;
// - no computador, depois que a pessoa começa a usar a página, os outros posts vão
//   carregando em segundo plano, um por vez e só com o navegador ocioso.
//   No celular não: seriam mais de 10 MB do plano de dados de quem talvez nem role até lá.
// Até o iframe carregar, o quadro mostra o texto de data-loading.
//
// Uso no HTML: <div class="embed" data-embed="URL" data-title="..." data-loading="Carregando…"></div>
//
// O Instagram informa a altura do post. Na grade, o iframe mantém a altura
// informada dentro de um quadro de tamanho fixo, com rolagem para posts mais altos.
import { isTouch, whenIdle } from '../util.js';

const MAX_ACTIVE = 2; // posts carregando ao mesmo tempo
const LOAD_TIMEOUT = 10000; // se o Instagram não responder, libera a vaga depois disso

let enabled = true;
const waiting = new Set(); // quadros registrados que ainda não têm iframe
const urgent = []; // quadros que chegaram perto da tela, em ordem de chegada
let active = 0;
let background = false;
let backgroundScheduled = false;

const observer = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        for (const el of [entry.target, nextInCarousel(entry.target)]) {
          if (el && !urgent.includes(el)) urgent.push(el);
        }
      }
      pump();
    }, { rootMargin: '800px 400px' })
  : null;

const isMounted = (el) => el.dataset.mounted === el.dataset.embed;
const isShown = (el) => el.isConnected && el.getClientRects().length > 0;

const nextInCarousel = (el) => {
  const next = el.parentElement.nextElementSibling;
  return next && !next.hidden ? next.querySelector('.embed[data-embed]') : null;
};

/** Próximo quadro em segundo plano: o primeiro visível na ordem da página. */
function nextInBackground() {
  let best = null;
  for (const el of waiting) {
    if (!isShown(el)) continue;
    if (!best || best.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING) best = el;
  }
  return best;
}

function pump() {
  while (active < MAX_ACTIVE) {
    let el = null;
    while (urgent.length && !el) {
      const candidate = urgent.shift();
      if (waiting.has(candidate) && !isMounted(candidate)) el = candidate;
    }
    // segundo plano só com a fila vazia, um por vez
    if (!el && background && active === 0) {
      if (!backgroundScheduled) {
        backgroundScheduled = true;
        whenIdle(() => {
          backgroundScheduled = false;
          const next = active === 0 ? nextInBackground() : null;
          if (next) start(next);
        }, 3000);
      }
      return;
    }
    if (!el) return;
    start(el);
  }
}

function start(el) {
  active += 1;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    active -= 1;
    pump();
  };
  const timer = setTimeout(finish, LOAD_TIMEOUT);
  el._finishLoading = finish;
  mount(el, finish);
}

function mount(el, onLoad) {
  const src = el.dataset.embed;
  waiting.delete(el);
  observer?.unobserve(el);
  if (!src || el.dataset.mounted === src) { onLoad?.(); return; }
  el.querySelector('iframe')?.remove();
  el.classList.remove('is-loaded', 'is-measured');
  el.dataset.mounted = src;
  const frame = document.createElement('iframe');
  frame.src = src;
  frame.title = el.dataset.title || 'Post do Instagram';
  frame.setAttribute('allowtransparency', 'true');
  frame.setAttribute('scrolling', 'no');
  frame.addEventListener('load', () => {
    el.classList.add('is-loaded');
    onLoad?.();
  }, { once: true });
  el.append(frame);
}

function isInstagram(origin) {
  try { return /(^|\.)instagram\.com$/.test(new URL(origin).hostname); } catch { return false; }
}

addEventListener('message', (event) => {
  if (!isInstagram(event.origin)) return;
  let data = event.data;
  if (typeof data === 'string') {
    try { data = JSON.parse(data); } catch { return; }
  }
  const height = data?.type === 'MEASURE' ? Number(data.details?.height) : 0;
  if (!height) return;
  for (const frame of document.querySelectorAll('.embed iframe')) {
    if (frame.contentWindow !== event.source) continue;
    frame.style.height = `${Math.ceil(height)}px`;
    if (!frame.closest('.work-card')) frame.parentElement.classList.add('is-measured');
    break;
  }
});

/** Põe o quadro na fila: carrega quando chegar perto da tela ou em segundo plano. */
export function lazyEmbed(el) {
  if (!enabled) return;
  if (!observer) { mount(el); return; }
  if (isMounted(el)) return;
  waiting.add(el);
  observer.observe(el);
  pump();
}

/**
 * Libera o carregamento em segundo plano no primeiro movimento da pessoa. Fica desligado
 * no celular, com economia de dados ou em 2G: aí cada post só carrega perto da tela.
 */
export function startBackgroundEmbeds() {
  if (!enabled) return;
  const connection = navigator.connection;
  if (isTouch() || innerWidth <= 900 || connection?.saveData || /2g/.test(connection?.effectiveType || '')) return;
  const begin = () => {
    if (background) return;
    background = true;
    pump();
  };
  if (scrollY > 0) begin();
  else for (const type of ['scroll', 'pointermove', 'keydown']) addEventListener(type, begin, { once: true, passive: true });
}

/** Troca o post de um quadro. immediate = carrega já, fora da fila (usado no close). */
export function setEmbed(el, src, title, { immediate = false } = {}) {
  if (!enabled) return;
  el.dataset.embed = src;
  if (title) el.dataset.title = title;
  if (immediate) mount(el);
  else lazyEmbed(el);
}

/** Remove o iframe para liberar memória (ex.: ao fechar o close). */
export function clearEmbed(el) {
  observer?.unobserve(el);
  waiting.delete(el);
  el.querySelector('iframe')?.remove();
  el.classList.remove('is-loaded', 'is-measured');
  delete el.dataset.mounted;
  el._finishLoading?.();
}

/** Ativa todos os quadros que já vêm prontos no HTML. */
export function initEmbeds({ enabled: shouldLoad = true } = {}) {
  enabled = shouldLoad;
  if (!enabled) return;
  document.querySelectorAll('.embed[data-embed]').forEach(lazyEmbed);
}
