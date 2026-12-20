// Close de cada piercing. No computador abre num círculo a partir de onde a pessoa
// tocou; no celular abre com fade (ver css/overlays.css).
import { REGIONS, REGION_POST, MAP_POST, INSTAGRAM } from '../config.js';
import { getPoint, imageSrc } from '../store.js';
import { byId, igUrl, igEmbedUrl, whatsappUrl, prefersReducedMotion } from '../util.js';
import { setEmbed, clearEmbed } from './embeds.js';

export function createDetail({ onShowWorks }) {
  const root = byId('detail');
  const media = byId('detail-media');
  const embed = byId('detail-embed');
  const photo = byId('detail-photo');
  const link = byId('detail-link');
  let current = null;
  let lastFocus = null;

  function fill(point) {
    const region = REGIONS[point.region];
    byId('detail-name').textContent = point.name;
    byId('detail-region').textContent = region;
    byId('detail-desc').textContent = point.description;
    byId('detail-works').textContent = `Ver trabalhos de ${region.toLowerCase()}`;
    byId('detail-book').href = whatsappUrl(`Oi, Dani! Vim pelo site e quero agendar um piercing: ${point.name}.`);

    const gallery = { mamilos: 'mamilo', vulva: 'vulva' }[point.id];
    const code = gallery ? '' : point.post || REGION_POST[point.region];
    media.querySelector('.detail__empty').textContent = gallery
      ? 'As fotos estão no portfólio, com aviso de nudez antes de abrir.'
      : 'Peça fotos desse piercing pelo WhatsApp.';
    media.classList.toggle('is-empty', !code && !point.image);
    media.classList.toggle('no-embed', !code);
    photo.hidden = !point.image;
    if (point.image) {
      photo.src = imageSrc(point.image);
      photo.alt = `Piercing ${point.name}, trabalho da Dani`;
    } else {
      photo.removeAttribute('src');
    }
    if (code) {
      setEmbed(embed, igEmbedUrl(code), `${point.name}: trabalho da Dani no Instagram`, { immediate: true });
      link.href = igUrl(code);
      link.textContent = code === MAP_POST ? 'Ver o Mapa das Perfurações no Instagram' : 'Abrir no Instagram';
    } else {
      clearEmbed(embed);
      link.href = gallery ? `./piercing-corpo/#galeria-${gallery}` : INSTAGRAM;
      link.textContent = gallery ? 'Ver portfólio de perfurações' : 'Ver todos os trabalhos no Instagram';
    }
  }

  function open(id, origin) {
    const point = getPoint(id);
    if (!point) return;
    current = point;
    lastFocus = document.activeElement;
    fill(point);
    root.style.setProperty('--cx', `${origin.x}px`);
    root.style.setProperty('--cy', `${origin.y}px`);
    root.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-open')));
    document.documentElement.style.overflow = 'hidden';
    setTimeout(() => byId('detail-close').focus({ preventScroll: true }), prefersReducedMotion() ? 0 : 400);
  }

  function close() {
    if (root.hidden) return;
    root.classList.remove('is-open');
    document.documentElement.style.overflow = '';
    setTimeout(() => {
      if (root.classList.contains('is-open')) return;
      root.hidden = true;
      clearEmbed(embed);
    }, prefersReducedMotion() ? 0 : 820);
    lastFocus?.focus({ preventScroll: true });
  }

  byId('detail-close').addEventListener('click', close);
  byId('detail-works').addEventListener('click', () => {
    const region = current?.region;
    close();
    onShowWorks(region);
  });
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });

  return { open, close };
}
