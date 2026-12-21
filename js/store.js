// Estado dos pontos de piercing. Quem precisa reagir a mudanças assina onPointsChange.
//
// Formato interno de um ponto:
// { id, name, region, description, jewel, metal, size, post, image, area, positions: [[x, y, z, nx, ny, nz], ...] }
// area = região possível do furo, tracejada na escultura quando o ponto é destacado:
//   uma lista de [x, y, z] com o contorno sobre a pele, uma lista de contornos (um por
//   lado, ex.: angel fangs e mamilos), ou true para contornar só os furos.
// As posições estão em coordenadas do modelo 3D (a escultura tem 1 unidade de altura).
import { REGIONS, JEWELS, METALS } from './config.js';
import { clamp, igCode } from './util.js';
import { isFiniteNumber, isValidPosition, isValidImagePath, MAX_POSITIONS } from './validation.js';

const events = new EventTarget();
let points = [];
let defaults = [];
let index = new Map();

const round = (value) => Math.round(value * 1e5) / 1e5;

/** Converte e valida o JSON de data/pontos.json (chaves em português). */
/** Um contorno válido: [[x, y, z], ...] com pelo menos 3 cantos, ou null. */
function readOutline(value) {
  if (!Array.isArray(value)) return null;
  const outline = value.filter((p) => Array.isArray(p) && p.length === 3 && p.every(isFiniteNumber)).map((p) => p.slice());
  return outline.length >= 3 ? outline : null;
}

/** Região: um contorno, vários contornos, true, ou nada (false). */
function readArea(value) {
  if (value === true) return true;
  if (!Array.isArray(value) || !value.length) return false;
  if (Array.isArray(value[0]?.[0])) {
    const outlines = value.map(readOutline).filter(Boolean);
    return outlines.length ? outlines : false;
  }
  return readOutline(value) || false;
}

export function fromJson(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list.slice(0, 80)) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const positions = (Array.isArray(raw.posicoes) ? raw.posicoes : [])
      .slice(0, MAX_POSITIONS)
      .map((q) => q && [q.x, q.y, q.z, q.nx, q.ny, q.nz].map((n) => (n === null || n === '' ? NaN : Number(n))))
      .filter(isValidPosition);
    out.push({
      id,
      name: String(raw.nome || id).slice(0, 40),
      region: REGIONS[raw.regiao] ? raw.regiao : 'orelha',
      description: String(raw.descricao || '').slice(0, 400),
      jewel: JEWELS[raw.joia] ? raw.joia : 'ponto',
      metal: METALS[raw.metal] ? raw.metal : 'ouro',
      size: clamp(Number(raw.tamanho) || 1, 0.5, 2),
      post: igCode(raw.post),
      image: isValidImagePath(raw.imagem) ? raw.imagem : '',
      area: readArea(raw.area),
      positions,
    });
  }
  return out;
}

/** Converte de volta para o formato de data/pontos.json. */
export function toJson(list) {
  return list.map((p) => ({
    id: p.id,
    nome: p.name,
    regiao: p.region,
    descricao: p.description,
    joia: p.jewel,
    metal: p.metal,
    tamanho: p.size,
    post: p.post,
    ...(p.image ? { imagem: p.image } : {}),
    ...(p.area ? { area: p.area } : {}),
    posicoes: p.positions.map((a) => ({
      x: round(a[0]), y: round(a[1]), z: round(a[2]),
      nx: round(a[3]), ny: round(a[4]), nz: round(a[5]),
    })),
  }));
}

// Fotos escolhidas no editor que ainda não estão no repositório: caminho → data URL.
const pendingImages = new Map();
export const setPendingImage = (path, dataUrl) => pendingImages.set(path, dataUrl);
export const getPendingImages = () => pendingImages;
/** Endereço para exibir uma foto: a prévia local se ainda não foi publicada. */
export const imageSrc = (path) => pendingImages.get(path) || path;

export const clonePoints = (list) => list.map((p) => ({ ...p, positions: p.positions.map((a) => a.slice()) }));

export const getPoints = () => points;
export const getPoint = (id) => index.get(id);

export function initPoints(list) {
  defaults = clonePoints(list);
  setPoints(list);
}

export const defaultPoints = () => clonePoints(defaults);

export function setPoints(list) {
  points = list;
  index = new Map(list.map((p) => [p.id, p]));
  notifyChange();
}

/** Avisa os assinantes depois de editar um ponto no lugar (usado pelo editor). */
export function notifyChange() {
  events.dispatchEvent(new Event('change'));
}

export function onPointsChange(fn) {
  events.addEventListener('change', fn);
}
