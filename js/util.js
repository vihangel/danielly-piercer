// Funções pequenas usadas em vários módulos.
import { WHATSAPP } from './config.js';

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const smoothstep = (t) => t * t * (3 - 2 * t);

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);

export const byId = (id) => document.getElementById(id);

export const igUrl = (code) => `https://www.instagram.com/p/${encodeURIComponent(code)}/`;
export const igEmbedUrl = (code) => `${igUrl(code)}embed/`;

/** Aceita o código do post ou o link inteiro do Instagram e devolve só o código. */
export function igCode(value) {
  const match = String(value || '').trim().match(/(?:instagram\.com\/(?:p|reel)\/)?([A-Za-z0-9_-]{6,20})\/?(?:\?.*)?$/);
  return match ? match[1] : '';
}

export const whatsappUrl = (text) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;

export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isTouch = () => matchMedia('(pointer: coarse)').matches;

/** Celulares, tablets e aparelhos fracos ganham a versão leve da escultura. */
export function isLowPower() {
  const fewCores = (navigator.hardwareConcurrency || 8) <= 4;
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  return isTouch() || innerWidth <= 900 || fewCores || saveData;
}

/**
 * Falso quando o navegador desenha 3D só com o processador (sem placa de vídeo ou com ela desligada).
 * Aí cada quadro pode travar a página, e a escultura usa o modo mais simples.
 */
export function hasGpu() {
  const canvas = document.createElement('canvas');
  const options = { failIfMajorPerformanceCaveat: true };
  const gl = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);
  if (!gl) return false;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

/** Roda quando o navegador estiver livre, depois do conteúdo aparecer. */
export function whenIdle(fn, timeout = 1200) {
  if ('requestIdleCallback' in window) requestIdleCallback(fn, { timeout });
  else setTimeout(fn, 120);
}

export async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

/** Centro de um elemento na tela, usado para abrir o close a partir dele. */
export function centerOf(element) {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** Diferença entre o ano atual e `since` (2020 → 6 em 2026, 7 em 2027). */
export const yearsSince = (since, now = new Date()) => now.getFullYear() - Number(since);

/** Texto → âncora de URL sem acento ("Forward hélix" → "forward-helix"). */
export const workSlug = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
