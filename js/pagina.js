// Páginas de serviço (piercing-orelha/, joias/…): só carrega os posts do Instagram, cada um perto da tela.
import { initEmbeds } from './ui/embeds.js';

initEmbeds();

// Link com âncora (ex.: trabalhos/orelha/#conch): os posts acima da seção mudam de
// altura quando carregam e empurram a página. Por alguns segundos a seção é mantida
// no topo, até a pessoa rolar ou tocar na tela.
const target = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
if (target && 'ResizeObserver' in window) {
  let holding = true;
  const release = () => { holding = false; };
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(type, release, { once: true, passive: true });
  const observer = new ResizeObserver(() => { if (holding) target.scrollIntoView({ block: 'start', behavior: 'instant' }); });
  observer.observe(document.body);
  setTimeout(() => { release(); observer.disconnect(); }, 5000);
}
