// Regras de posições de cada joia. Sem DOM e sem three.js, para rodar também nos testes (npm test).
//
// Uma posição é [x, y, z, nx, ny, nz]: ponto na superfície e direção da pele (normal).
export const MAX_POSITIONS = 6;

/**
 * Quantas posições cada joia usa.
 * - step: as posições formam grupos desse tamanho (barra, curva e flecha = as duas pontas;
 *   aro = o furo e o ponto da borda por onde a argola sai; fangs = bolinha + cone).
 * - max: limite de posições úteis.
 */
export const JEWEL_RULES = {
  ponto: { step: 1, max: MAX_POSITIONS },
  argola: { step: 1, max: MAX_POSITIONS },
  micro: { step: 1, max: MAX_POSITIONS },
  aro: { step: 2, max: MAX_POSITIONS },
  barra: { step: 2, max: MAX_POSITIONS },
  curva: { step: 2, max: MAX_POSITIONS },
  flecha: { step: 2, max: 2 },
  fangs: { step: 2, max: MAX_POSITIONS },
  umbigo: { step: 1, max: 2 },
};

/** Foto de um ponto: só arquivos da pasta assets/img/pontos/ (impede caminhos de fora do site). */
export const isValidImagePath = (value) => typeof value === 'string' && /^assets\/img\/pontos\/[a-z0-9_-]+\.(webp|jpg)$/i.test(value);

export const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** Posição com 6 números finitos e normal com comprimento maior que zero. */
export function isValidPosition(a) {
  if (!Array.isArray(a) || a.length !== 6 || !a.every(isFiniteNumber)) return false;
  return Math.hypot(a[3], a[4], a[5]) > 1e-3;
}

/** Posições que a joia consegue desenhar: descarta as inválidas e a ponta sem par. */
export function usablePositions(point) {
  const rule = JEWEL_RULES[point.jewel] || JEWEL_RULES.ponto;
  const valid = (point.positions || []).filter(isValidPosition).slice(0, rule.max);
  return valid.slice(0, valid.length - (valid.length % rule.step));
}

/**
 * Problemas de um ponto, em português (os testes conferem data/pontos.json com isto).
 * Ponto sem nenhuma posição é permitido: aparece só nas listas, sem joia na escultura.
 */
export function validatePoint(point) {
  const problems = [];
  const positions = point.positions || [];
  const rule = JEWEL_RULES[point.jewel];
  if (!rule) { problems.push(`joia desconhecida “${point.jewel}”`); return problems; }
  const invalid = positions.filter((a) => !isValidPosition(a)).length;
  if (invalid) problems.push(`${invalid} posição(ões) com números inválidos`);
  if (positions.length > rule.max) problems.push(`máximo de ${rule.max} posições`);
  if (positions.length % rule.step !== 0) {
    problems.push({
      fangs: 'cada lado precisa de bolinha e cone (falta uma posição)',
      aro: 'cada argola precisa do furo e da borda (falta uma posição)',
    }[point.jewel] || 'cada barra precisa das duas pontas (falta uma posição)');
  }
  return problems;
}

/** Valida a lista inteira. Devolve [{ id, name, problems }] só dos pontos com problema. */
export function validatePoints(points) {
  const out = [];
  const ids = new Set();
  for (const point of points) {
    const problems = validatePoint(point);
    if (ids.has(point.id)) problems.push('id repetido');
    ids.add(point.id);
    if (problems.length) out.push({ id: point.id, name: point.name, problems });
  }
  return out;
}

export const describeIssues = (issues) => issues.map((i) => `${i.name}: ${i.problems.join('; ')}`).join(' | ');
