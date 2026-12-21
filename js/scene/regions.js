// Região possível de um furo, pintada direto na pele da escultura.
//
// Cada contorno salvo em data/pontos.json (area) é uma volta de pontos sobre a pele,
// desenhada olhando a escultura de uma das vistas abaixo. Aqui ele vira um polígono
// num plano perpendicular a essa vista (centro C, eixos U e V, direção N); o shader do
// barro (clay.js) pinta de vermelho a pele que cai dentro dele, com borda tracejada,
// como um adesivo projetado. Só recebe tinta a pele que se vê dessa vista (frame: uma
// câmera ortográfica que grava a profundidade da escultura), então a tinta não passa
// para a cabeça atrás da orelha. A conta é feita na própria superfície, e a região
// fica no mesmo lugar da pele de qualquer ângulo.
//
// Sem dependência de three.js: os testes (Node) usam estas contas direto.

export const REGION_MAX = 2; // contornos por ponto (angel fangs e mamilos têm um de cada lado)
export const REGION_VERTS = 64; // cantos por contorno depois de arredondar
export const REGION_SLOTS = Math.ceil((REGION_VERTS + 1) / 2); // vec4 por contorno (2 cantos em cada)

// direções (espaço dos pontos) das vistas de onde os contornos foram desenhados
const VIEWS = { orelha: [-0.938, 0.13, 0.321], rosto: [0.712, 0.114, 0.693], corpo: [0.043, -0.038, 0.998] };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

/** Os contornos de um ponto, sempre como lista de contornos. */
export function outlinesOf(point) {
  if (!Array.isArray(point?.area)) return [];
  return (Array.isArray(point.area[0][0]) ? point.area : [point.area]).slice(0, REGION_MAX);
}

/** Volta fechada arredondada (Catmull-Rom) com no máximo `max` cantos. */
function smooth(points, max) {
  const n = points.length;
  const steps = Math.max(1, Math.floor(max / n));
  if (n > max) throw new Error(`contorno com ${n} cantos; o máximo é ${max}`);
  const at = (i) => points[(i + n) % n];
  const out = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps; const t2 = t * t; const t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  return out;
}

/**
 * Plano e polígono de um contorno. `facing` é a direção para fora da pele (normal do furo),
 * usada para escolher o lado do plano.
 */
export function regionPlane(outline, facing, view = null) {
  const n = outline.length;
  const center = [0, 1, 2].map((k) => outline.reduce((s, p) => s + p[k], 0) / n);
  // normal de Newell: funciona mesmo com o contorno um pouco torto
  let normal = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const a = outline[i]; const b = outline[(i + 1) % n];
    normal = [normal[0] + (a[1] - b[1]) * (a[2] + b[2]), normal[1] + (a[2] - b[2]) * (a[0] + b[0]), normal[2] + (a[0] - b[0]) * (a[1] + b[1])];
  }
  normal = norm(normal);
  if (dot(normal, facing) < 0) normal = normal.map((v) => -v);
  // projeta pela vista de desenho; se o contorno está quase de lado para ela, usa a própria normal
  if (view && dot(view, normal) > 0.3) normal = norm(view);
  const helper = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(helper, normal));
  const v = cross(normal, u);
  const flat = outline.map((p) => { const q = sub(p, center); return [dot(q, u), dot(q, v)]; });
  return { center, u, v, normal, polygon: smooth(flat, REGION_VERTS) };
}

/** Dados prontos para os uniforms do shader, ou null se o ponto não tem região. */
export function regionUniforms(point) {
  const outlines = outlinesOf(point);
  if (!outlines.length) return null;
  const spots = (point.positions || []).filter((p) => p.length === 6);
  const facing = norm(spots.reduce((s, p) => [s[0] + p[3], s[1] + p[4], s[2] + p[5]], [0, 0, 0]));
  const planes = outlines.map((outline) => regionPlane(outline, spots.length ? facing : [0, 0, 1], VIEWS[point.region]));
  const packed = new Float32Array(REGION_MAX * REGION_SLOTS * 4);
  planes.forEach(({ polygon }, r) => {
    // o primeiro canto se repete no fim para fechar a volta
    [...polygon, polygon[0]].forEach(([x, y], i) => {
      packed[(r * REGION_SLOTS * 2 + i) * 2] = x;
      packed[(r * REGION_SLOTS * 2 + i) * 2 + 1] = y;
    });
  });
  // câmera da profundidade: olha pela direção da primeira região e cobre todos os contornos
  const { center, u, v, normal } = planes[0];
  const flat = outlines.flat().map((p) => { const q = sub(p, center); return [dot(q, u), dot(q, v)]; });
  const margin = 0.02;
  const bounds = [
    Math.min(...flat.map((p) => p[0])) - margin, Math.max(...flat.map((p) => p[0])) + margin,
    Math.min(...flat.map((p) => p[1])) - margin, Math.max(...flat.map((p) => p[1])) + margin,
  ];
  return { count: planes.length, planes, packed, frame: { center, u, v, normal, bounds } };
}
