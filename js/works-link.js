// Para onde o close de um piercing leva: a seção daquele furo em trabalhos/<região>/.
// Fica fora de ui/detail.js para os testes (Node) usarem sem página aberta.
import { workSlug } from './util.js';

const REGION_IN = { orelha: 'na orelha', rosto: 'no rosto', corpo: 'no corpo' };
/** Pontos cujas fotos ficam no portfólio do site, e não num post. */
const GALLERY_TYPE = { mamilos: 'Mamilo', vulva: 'Vulva' };

/**
 * Seção de trabalhos de um ponto: o tipo do post dele em data/trabalhos.json.
 * Sem trabalho próprio, vai para a página da região (na orelha, para o mapa dos furos).
 */
export function worksLink(point, works) {
  const type = GALLERY_TYPE[point.id] || works.find((w) => w.post === point.post && w.regiao === point.region)?.tipos[0];
  const page = `trabalhos/${point.region}/`;
  if (type) return { href: `${page}#${workSlug(type)}`, text: `Ver trabalhos de ${type}` };
  if (point.region === 'orelha') return { href: `${page}#mapa`, text: 'Ver o mapa e outros trabalhos na orelha' };
  return { href: page, text: `Ver trabalhos ${REGION_IN[point.region]}` };
}
