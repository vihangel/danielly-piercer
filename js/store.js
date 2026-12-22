// Pontos de piercing, lidos uma vez de data/pontos.json.
//
// Formato interno de um ponto:
// { id, name, region, description, jewel, metal, size, post, image, area, positions: [[x, y, z, nx, ny, nz], ...] }
// area = região possível do furo, tracejada na escultura quando o ponto é destacado:
//   uma lista de [x, y, z] com o contorno sobre a pele, ou uma lista de contornos (um por
//   lado, ex.: angel fangs e mamilos). Pintada direto na pele (js/scene/regions.js).
// As posições estão em coordenadas do modelo 3D (a escultura tem 1 unidade de altura).
import { REGIONS, JEWELS, METALS, ORNAMENTS } from './config.js';
import { clamp, igCode } from './util.js';
import { isFiniteNumber, isValidPosition, isValidImagePath, MAX_POSITIONS } from './validation.js';

let points = [];
let index = new Map();

const round = (value) => Math.round(value * 1e5) / 1e5;

/** Converte e valida o JSON de data/pontos.json (chaves em português). */
/** Um contorno válido: [[x, y, z], ...] com pelo menos 3 cantos, ou null. */
function readOutline(value) {
  if (!Array.isArray(value)) return null;
  const outline = value.filter((p) => Array.isArray(p) && p.length === 3 && p.every(isFiniteNumber)).map((p) => p.slice());
  return outline.length >= 3 ? outline : null;
}

/** Região: um contorno, vários contornos, ou nada (false). */
function readArea(value) {
  if (!Array.isArray(value) || !value.length) return false;
  if (Array.isArray(value[0]?.[0])) {
    const outlines = value.map(readOutline).filter(Boolean);
    return outlines.length ? outlines : false;
  }
  return readOutline(value) || false;
}

/** Enfeite: um para todas as pontas ou uma lista, um por posição. Desconhecido vira bolinha. */
function readOrnament(value) {
  const one = (name) => (Object.hasOwn(ORNAMENTS, String(name)) ? name : 'bola');
  return Array.isArray(value) && value.length ? value.map(one) : one(value);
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
      ornament: readOrnament(raw.enfeite),
      tilt: clamp(Number(raw.inclinacao ?? 0.35) || 0, -1.4, 1.4),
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
    ...(p.ornament !== 'bola' ? { enfeite: p.ornament } : {}),
    ...(p.tilt !== 0.35 ? { inclinacao: p.tilt } : {}),
    post: p.post,
    ...(p.image ? { imagem: p.image } : {}),
    ...(p.area ? { area: p.area } : {}),
    posicoes: p.positions.map((a) => ({
      x: round(a[0]), y: round(a[1]), z: round(a[2]),
      nx: round(a[3]), ny: round(a[4]), nz: round(a[5]),
    })),
  }));
}

export const getPoints = () => points;
export const getPoint = (id) => index.get(id);

export function initPoints(list) {
  points = list;
  index = new Map(list.map((p) => [p.id, p]));
}
