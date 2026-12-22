// Joias geradas a partir dos pontos de piercing (data/pontos.json).
// A escultura não tem joias no arquivo; cada ponto vira um grupo de malhas aqui.
import * as THREE from 'three';
import { JEWEL_RULES, usablePositions } from '../validation.js';
import { outlinesOf } from './regions.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const cross = (a, b) => V(0, 0, 0).crossVectors(a, b);
const between = (a, b, t = 0.5) => a.clone().lerp(b, t);
const turnTo = (from, to) => new THREE.Quaternion().setFromUnitVectors(from, to);
const basis = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));

// direção de quem olha a orelha de frente (a mesma vista das regiões, ver regions.js)
const EAR_AXIS = V(-0.938, 0.13, 0.321).normalize();
// furos do mesmo ponto mais longe que isto (os dois mamilos, os dois lados do angel fangs)
// ganham um marcador cada; mais perto, o conjunto inteiro tem um marcador só
const FAR_APART = 0.035;

/** Direção "para baixo" ao longo da pele num ponto com normal n. */
function downAlong(n) {
  const d = V(0, -1, 0).addScaledVector(n, n.y);
  if (d.lengthSq() < 1e-5) d.set(1, 0, 0).addScaledVector(n, -n.x);
  return d.normalize();
}

/** Direção em que a argola atravessa o tecido: orelha e septo de lado, rosto e corpo de frente. */
function piercingAxis(point) {
  if (point.region === 'orelha') return V(-1, 0, 0);
  if (point.id === 'septo') return V(1, 0, 0);
  return V(0, 0, 1);
}

/**
 * Pedra lapidada de raio 1, com a mesa virada para +Y. Cada faceta tem um tom próprio:
 * em peças de poucos pixels é isso que faz a pedra parecer brilhante, e não uma bolinha branca.
 */
function gemGeometry() {
  const SIDES = 8;
  const TONES = [1, 0.5, 0.86, 0.36, 0.95, 0.62, 0.78, 0.44];
  const ringAt = (r, y, shift) => Array.from({ length: SIDES }, (_, i) => {
    const angle = ((i + shift) / SIDES) * Math.PI * 2;
    return [Math.sin(angle) * r, y, Math.cos(angle) * r];
  });
  const girdle = ringAt(1, 0, 0);
  const crown = ringAt(0.74, 0.34, 0.5);
  const table = ringAt(0.4, 0.5, 0);
  const positions = [];
  const colors = [];
  const facet = (tone, ...corners) => {
    for (const corner of corners) {
      positions.push(...corner);
      colors.push(tone * 0.96, tone * 0.98, tone);
    }
  };
  for (let i = 0; i < SIDES; i += 1) {
    const next = (i + 1) % SIDES;
    facet(TONES[i], girdle[i], girdle[next], crown[i]);
    facet(TONES[(i + 3) % SIDES], crown[i], girdle[next], crown[next]);
    facet(TONES[(i + 5) % SIDES], table[i], crown[i], table[next]);
    facet(TONES[(i + 2) % SIDES], table[next], crown[i], crown[next]);
    facet(i % 2 ? 1 : 0.82, [0, 0.5, 0], table[i], table[next]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function buildJewel(point) {
  const group = new THREE.Group();
  const hits = [];
  const size = point.size || 1;
  const spots = usablePositions(point).map((a) => ({ p: V(a[0], a[1], a[2]), n: V(a[3], a[4], a[5]).normalize() }));
  const ornament = (i) => (Array.isArray(point.ornament) ? point.ornament[i % point.ornament.length] : point.ornament) || 'bola';

  // ---------- peças ----------
  const add = (geometry, position, quaternion, material = point.metal) => {
    const mesh = new THREE.Mesh(geometry);
    mesh.position.copy(position);
    if (quaternion) mesh.quaternion.copy(quaternion);
    mesh.userData.material = material;
    group.add(mesh);
    return mesh;
  };
  // área invisível, maior que a joia, para o mouse e o dedo acertarem sem mirar
  const addHit = (geometry, position, quaternion) => {
    const mesh = add(geometry, position, quaternion, 'hit');
    mesh.userData.pointId = point.id;
    hits.push(mesh);
  };
  const ball = (r, at, n, offset = r * 0.3) => {
    addHit(new THREE.SphereGeometry(Math.max(r * 1.7, 0.0032), 8, 6), at);
    return add(new THREE.SphereGeometry(r, 18, 12), at.clone().addScaledVector(n, offset));
  };
  const rod = (r, a, b) => {
    const length = a.distanceTo(b);
    const turn = turnTo(UP, b.clone().sub(a).normalize());
    addHit(new THREE.CylinderGeometry(0.0028, 0.0028, length, 6), between(a, b), turn);
    return add(new THREE.CylinderGeometry(r, r, length, 10), between(a, b), turn);
  };
  /** Pedra com aro de metal, virada para n. */
  const gem = (r, at, n) => {
    const turn = turnTo(UP, n);
    add(new THREE.CylinderGeometry(r * 1.16, r * 0.8, r * 0.7, 18), at, turn);
    add(gemGeometry(), at.clone().addScaledVector(n, r * 0.36), turn, 'pedra').scale.setScalar(r);
  };
  /** Pedras em volta de um centro: flor (6 pétalas) ou trio. */
  const cluster = (count, r, distance, at, n, start) => {
    const down = downAlong(n);
    const side = cross(n, down);
    for (let i = 0; i < count; i += 1) {
      const angle = start + (i / count) * Math.PI * 2;
      gem(r, at.clone().addScaledVector(down, Math.cos(angle) * distance).addScaledVector(side, Math.sin(angle) * distance), n);
    }
  };
  /** O que aparece na ponta da joia: bolinha, pedra, flor ou trio. Devolve o meio da peça. */
  const finish = (i, at, n) => {
    const kind = ornament(i);
    if (kind === 'bola') return ball(0.0022 * size, at, n).position.clone();
    // na orelha a peça fica virada para quem olha, mesmo onde a pele faz curva
    const facing = point.region === 'orelha' ? n.clone().multiplyScalar(0.35).add(EAR_AXIS).normalize() : n;
    const seat = at.clone().addScaledVector(facing, 0.0022 * size);
    addHit(new THREE.SphereGeometry(0.0042 * size, 8, 6), at);
    if (kind === 'flor') {
      cluster(6, 0.00125 * size, 0.0027 * size, seat, facing, 0);
      gem(0.0014 * size, seat.clone().addScaledVector(facing, 0.0004 * size), facing);
    } else if (kind === 'trio') cluster(3, 0.00155 * size, 0.0019 * size, seat, facing, Math.PI);
    else gem(0.0023 * size, seat, facing);
    return seat.clone().addScaledVector(facing, 0.001 * size);
  };

  /** Argola no plano (x, y) com centro dado; cravejada = pedrinhas na volta de fora. */
  const hoop = (R, tube, center, x, y) => {
    const z = cross(x, y).normalize();
    const turn = basis(x, y, z);
    add(new THREE.TorusGeometry(R, tube, 12, 56), center, turn);
    addHit(new THREE.TorusGeometry(R, Math.max(tube * 2.4, 0.0026), 6, 20), center, turn);
    if (ornament(0) !== 'cravejada') return;
    const r = tube * 1.2;
    const count = Math.floor((Math.PI * 2 * (R + tube)) / (r * 2.05));
    const stones = new THREE.InstancedMesh(gemGeometry(), undefined, count);
    const matrix = new THREE.Matrix4();
    const scale = V(r, r, r);
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const out = x.clone().multiplyScalar(Math.cos(angle)).addScaledVector(y, Math.sin(angle));
      stones.setMatrixAt(i, matrix.compose(center.clone().addScaledVector(out, R + tube * 0.6), turnTo(UP, out), scale));
    }
    stones.userData.material = 'pedra';
    stones.frustumCulled = false;
    group.add(stones);
  };
  /** Argola solta num furo só (septo, umbigo): atravessa o tecido e contorna a borda. */
  const ring = (R, tube, at, n) => {
    const axis = piercingAxis(point);
    const edge = n.clone().addScaledVector(axis, -n.dot(axis));
    if (edge.lengthSq() < 0.06) edge.set(0, 1, 0).addScaledVector(axis, -axis.y);
    edge.normalize();
    const side = cross(axis, edge).normalize();
    const through = axis.clone().multiplyScalar(Math.cos(0.6)).addScaledVector(side, Math.sin(0.6)).normalize();
    const center = at.clone().addScaledVector(edge, -R * 0.72);
    hoop(R, tube, center, edge, through);
    return center;
  };

  // ---------- joias ----------
  // cada conjunto de posições (um furo, ou as duas pontas) devolve onde o marcador fica
  const step = point.jewel === 'umbigo' ? Math.max(spots.length, 1) : (JEWEL_RULES[point.jewel] || JEWEL_RULES.ponto).step;
  const draw = {
    barra(a, b) {
      const from = a.p.clone().addScaledVector(a.n, 0.0009);
      const to = b.p.clone().addScaledVector(b.n, 0.0009);
      rod(0.0008 * size, from, to);
      ball(0.002 * size, from, a.n, 0);
      ball(0.002 * size, to, b.n, 0);
      return between(from, to);
    },
    // transversal: a haste atravessa as duas bordas da orelha; penas de um lado, ponta do outro
    flecha(a, b) {
      const along = b.p.clone().sub(a.p).normalize();
      const turn = turnTo(UP, along);
      rod(0.0008 * size, a.p, b.p);
      add(new THREE.ConeGeometry(0.0024 * size, 0.0062 * size, 4), b.p.clone().addScaledVector(along, 0.0028 * size), turn);
      addHit(new THREE.SphereGeometry(0.0045, 8, 6), a.p);
      addHit(new THREE.SphereGeometry(0.0045, 8, 6), b.p);
      // as penas ficam no plano de quem olha a orelha
      const flat = EAR_AXIS.clone().addScaledVector(along, -EAR_AXIS.dot(along)).normalize();
      const across = cross(flat, along);
      for (let i = 0; i < 4; i += 1) {
        for (const way of [1, -1]) {
          const root = a.p.clone().addScaledVector(along, (i * 0.0014 - 0.0012) * size);
          const tip = root.clone().addScaledVector(across, 0.0029 * way * size).addScaledVector(along, -0.0026 * size);
          const dir = tip.clone().sub(root);
          add(new THREE.CylinderGeometry(0.00035 * size, 0.0005 * size, dir.length(), 6), between(root, tip), turnTo(UP, dir.normalize()));
        }
      }
      return between(a.p, b.p);
    },
    // barra curva (rook): entra por cima da dobra e sai por baixo, escondida no tecido
    curva(a, b, i) {
      const deep = between(a.p, b.p).addScaledVector(EAR_AXIS, -a.p.distanceTo(b.p) * 0.3);
      add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a.p, deep, b.p), 16, 0.0008 * size, 8), V(0, 0, 0));
      finish(i, a.p, a.n);
      finish(i + 1, b.p, b.n);
      return between(a.p, b.p).addScaledVector(EAR_AXIS, 0.001);
    },
    // argola que abraça uma borda: a primeira posição é o furo, a segunda é por onde ela sai
    aro(a, b) {
      const edge = b.p.clone().sub(a.p).normalize();
      const axis = EAR_AXIS.clone().addScaledVector(edge, -EAR_AXIS.dot(edge)).normalize();
      const through = axis.applyAxisAngle(edge, point.tilt);
      const R = a.p.distanceTo(b.p) / 2;
      const center = between(a.p, b.p);
      hoop(R, 0.00085 * size, center, edge, through);
      return center.clone().addScaledVector(through, R);
    },
    argola(a) {
      ring(0.0062 * size, 0.00095 * size, a.p, a.n);
      return a.p.clone();
    },
    // angel fangs: a segunda posição de cada par é a ponta cônica junto à boca
    fangs(a, b) {
      ball(0.0025 * size, a.p, a.n);
      const d = downAlong(b.n).addScaledVector(b.n, 0.45).normalize();
      const at = b.p.clone().addScaledVector(b.n, 0.0014 * size).addScaledVector(d, 0.0018 * size);
      add(new THREE.ConeGeometry(0.0019 * size, 0.005 * size, 18), at, turnTo(UP, d));
      addHit(new THREE.SphereGeometry(0.004 * size, 8, 6), at);
      return a.p.clone();
    },
    micro(a) {
      add(new THREE.CylinderGeometry(0.003 * size, 0.003 * size, 0.0006, 20), a.p.clone().addScaledVector(a.n, 0.0001), turnTo(UP, a.n));
      ball(0.002 * size, a.p, a.n, 0.0012);
      return a.p.clone();
    },
    umbigo(a, b) {
      const at = ring(0.008 * size, 0.0012 * size, a.p, a.n);
      const pendant = a.p.clone().addScaledVector(downAlong(a.n), 0.016 * size).addScaledVector(a.n, 0.002);
      add(new THREE.SphereGeometry(0.0042 * size, 18, 12), pendant, null, 'prata');
      addHit(new THREE.SphereGeometry(0.007 * size, 8, 6), pendant);
      if (b) ball(0.004 * size, b.p, b.n);
      return at;
    },
    ponto(a, _, i) {
      return finish(i, a.p, a.n);
    },
  };
  const sets = [];
  for (let i = 0; i + step <= spots.length; i += step) {
    const set = spots.slice(i, i + step);
    const mark = new THREE.Object3D();
    mark.position.copy((draw[point.jewel] || draw.ponto)(set[0], set[1], i));
    mark.userData.normal = set.reduce((n, s) => n.add(s.n), V(0, 0, 0)).normalize();
    group.add(mark);
    sets.push(mark);
  }

  // um marcador por conjunto, na joia do meio; um por furo só quando ficam longe um do outro
  const apart = sets.some((a) => sets.some((b) => a.position.distanceTo(b.position) > FAR_APART));
  const middle = sets[Math.floor(sets.length / 2)] || null;
  return { group, hits, reach: [...spots.map((s) => s.p), ...outlinesOf(point).flat().map((p) => V(...p))], anchor: apart ? sets[0] : middle, marks: apart ? sets.slice(1) : [] };
}

/** Versões do material para o destaque: a joia escolhida brilha, as outras ficam apagadas. */
function materialStates(material) {
  const lit = material.clone();
  if (lit.emissive) lit.emissive.copy(material.color).multiplyScalar(0.28);
  const faded = material.clone();
  faded.transparent = true;
  faded.opacity = 0.2;
  faded.depthWrite = false;
  return { base: material, lit, faded };
}

/** Cria o grupo das joias dentro do modelo. materials = { ouro, prata, pedra }. */
export function createJewelry(model, materials) {
  const group = new THREE.Group();
  model.add(group);
  const states = Object.fromEntries(['ouro', 'prata', 'pedra'].map((name) => [name, materialStates(materials[name])]));
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  let jewels = [];

  function dress(jewel, state) {
    jewel.group.traverse((o) => {
      const name = o.userData.material;
      if (name) o.material = name === 'hit' ? hidden : (states[name] || states.ouro)[state];
    });
  }

  return {
    /** Refaz as joias e devolve [{ point, anchor, marks, reach }] (reach = até onde vão as joias e a região). */
    rebuild(points) {
      group.traverse((o) => o.geometry?.dispose());
      group.clear();
      jewels = points.map((point) => ({ point, ...buildJewel(point) }));
      for (const jewel of jewels) {
        dress(jewel, 'base');
        group.add(jewel.group);
      }
      return jewels;
    },

    /** Destaca um ponto (todas as joias dele) e apaga as outras; null volta ao normal. */
    setFocus(id) {
      for (const jewel of jewels) dress(jewel, !id ? 'base' : jewel.point.id === id ? 'lit' : 'faded');
    },

    /** Na parada da orelha, só as joias da orelha aparecem: as do rosto ficariam sem marcador. */
    setRegion(region) {
      for (const jewel of jewels) jewel.group.visible = region !== 'orelha' || jewel.point.region === 'orelha';
    },

    /** Áreas que o mouse e o dedo acertam, só das joias à vista (userData.pointId diz de quem são). */
    targets: () => jewels.filter((jewel) => jewel.group.visible).flatMap((jewel) => jewel.hits),
  };
}
