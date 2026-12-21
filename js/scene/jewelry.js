// Joias geradas a partir dos pontos de piercing (data/pontos.json).
// A escultura não tem joias no arquivo; cada ponto vira um grupo de malhas aqui.
import * as THREE from 'three';
import { usablePositions } from '../validation.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/** Direção "para baixo" ao longo da pele num ponto com normal n. */
function downAlong(n) {
  const d = V(0, -1, 0).addScaledVector(n, n.y);
  if (d.lengthSq() < 1e-5) d.set(1, 0, 0).addScaledVector(n, -n.x);
  return d.normalize();
}

// direção de quem olha a orelha de frente (a mesma vista em que as regiões foram
// desenhadas, ver regions.js), os eixos da tela nessa vista e o meio da concha,
// em coordenadas do modelo
const EAR_AXIS = V(-0.938, 0.13, 0.321).normalize();
const EAR_RIGHT = V(0, 0, 0).crossVectors(UP, EAR_AXIS).normalize(); // para o rosto
const EAR_UP = V(0, 0, 0).crossVectors(EAR_AXIS, EAR_RIGHT).normalize();
const EAR_CENTER = V(-0.045, 0.828, 0.008);
// argolas da orelha que abraçam uma borda: dir = para onde a argola sai do furo (na tela
// da vista da orelha); tilt = inclinação em relação ao furo, para aparecer como elipse fina
const EAR_WRAP = {
  helix: { dir: 'out', tilt: 0.4 }, // borda de fora da hélice
  // da concha para trás, por cima da anti-hélice e da hélice; lift traz a argola um pouco
  // para a frente, para ela passar por cima da borda em vez de sumir atrás dela
  conch: { dir: EAR_RIGHT.clone().negate().addScaledVector(EAR_UP, 0.15), tilt: 0.4, lift: 0.4 },
  lobulo: { dir: EAR_UP.clone().negate(), tilt: 0.3 }, // pendurada na borda de baixo do lóbulo
};

/** Direção em que a argola atravessa o tecido: orelha de lado, septo de lado, rosto e corpo de frente. */
function piercingAxis(point) {
  if (point.region === 'orelha') return V(-1, 0, 0);
  if (point.id === 'septo') return V(1, 0, 0);
  return V(0, 0, 1);
}

function buildJewel(point, materials) {
  const group = new THREE.Group();
  const material = materials[point.metal] || materials.ouro;
  const size = point.size || 1;
  const spots = usablePositions(point).map((a) => ({ p: V(a[0], a[1], a[2]), n: V(a[3], a[4], a[5]).normalize() }));
  let anchor = null;

  const add = (geometry, position, quaternion, mat = material) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.copy(position);
    if (quaternion) mesh.quaternion.copy(quaternion);
    group.add(mesh);
    return mesh;
  };
  const ball = (r, at, n, offset = r * 0.3) => add(new THREE.SphereGeometry(r, 18, 12), at.clone().addScaledVector(n, offset));

  // a argola passa pelo tecido na direção T e abraça a borda e, levemente inclinada para aparecer
  const axis = piercingAxis(point);
  const ring = (R, tube, at, n) => {
    const wrap = EAR_WRAP[point.id];
    if (wrap) {
      // a argola passa pelo furo e abraça a borda mais próxima: a de fora da orelha
      // (hélix, conch) ou a de baixo (lóbulo). O furo fica na argola, que sai para a borda.
      const from = wrap.dir === 'out' ? at.clone().sub(EAR_CENTER) : wrap.dir.clone();
      const edge = from.addScaledVector(EAR_AXIS, -from.dot(EAR_AXIS)).normalize();
      const side = V(0, 0, 0).crossVectors(EAR_AXIS, edge).normalize();
      const through = EAR_AXIS.clone().multiplyScalar(Math.cos(wrap.tilt)).addScaledVector(side, Math.sin(wrap.tilt)).normalize();
      const normal = V(0, 0, 0).crossVectors(edge, through).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(edge, through, normal));
      return add(new THREE.TorusGeometry(R, tube, 12, 48), at.clone().addScaledVector(edge, R * 0.92).addScaledVector(through, R * (wrap.lift || 0)), q);
    }
    let edge = n.clone().addScaledVector(axis, -n.dot(axis));
    if (edge.lengthSq() < 0.06) edge = V(0, 1, 0).addScaledVector(axis, -axis.y);
    edge.normalize();
    const side = V(0, 0, 0).crossVectors(axis, edge).normalize();
    const through = axis.clone().multiplyScalar(Math.cos(0.6)).addScaledVector(side, Math.sin(0.6)).normalize();
    const normal = V(0, 0, 0).crossVectors(edge, through).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(edge, through, normal));
    return add(new THREE.TorusGeometry(R, tube, 12, 48), at.clone().addScaledVector(edge, -R * 0.72), q);
  };

  // os outros furos do mesmo ponto (outro lado do angel fangs, outro mamilo, outro lóbulo)
  // ganham um marcador próprio; o primeiro já é o anchor
  const step = point.jewel === 'barra' || point.jewel === 'fangs' ? 2 : point.jewel === 'umbigo' ? Math.max(spots.length, 1) : 1;
  const marks = [];
  for (let i = step; i + step <= spots.length; i += step) {
    const set = spots.slice(i, i + step);
    const mark = new THREE.Object3D();
    if (point.jewel === 'barra') mark.position.copy(set[0].p).add(set[1].p).multiplyScalar(0.5);
    else mark.position.copy(set[0].p);
    mark.userData.normal = set.reduce((n, s) => n.add(s.n), V(0, 0, 0)).normalize();
    group.add(mark);
    marks.push(mark);
  }

  if (!spots.length) return { group, anchor, marks };

  if (point.jewel === 'barra') {
    // cada par de posições é uma barra, com uma bolinha em cada ponta
    for (let i = 0; i + 1 < spots.length; i += 2) {
      const a = spots[i].p.clone().addScaledVector(spots[i].n, 0.0009);
      const b = spots[i + 1].p.clone().addScaledVector(spots[i + 1].n, 0.0009);
      const bar = add(
        new THREE.CylinderGeometry(0.0008 * size, 0.0008 * size, a.distanceTo(b), 10),
        a.clone().add(b).multiplyScalar(0.5),
        new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()),
      );
      ball(0.002 * size, a, spots[i].n, 0);
      ball(0.002 * size, b, spots[i + 1].n, 0);
      if (i === 0) {
        anchor = new THREE.Object3D();
        anchor.position.copy(bar.position);
        anchor.userData.normal = spots[0].n.clone().add(spots[1].n).normalize();
        group.add(anchor);
      }
    }
    return { group, anchor, marks };
  }
  if (point.jewel === 'umbigo') {
    const top = spots[0];
    anchor = ring(0.008 * size, 0.0012 * size, top.p, top.n);
    add(new THREE.SphereGeometry(0.0042 * size, 18, 12), top.p.clone().addScaledVector(downAlong(top.n), 0.016 * size).addScaledVector(top.n, 0.002), null, materials.prata);
    if (spots[1]) ball(0.004 * size, spots[1].p, spots[1].n);
  } else {
    spots.forEach((spot, i) => {
      let mesh;
      if (point.jewel === 'argola') {
        mesh = ring(0.0062 * size, 0.00095 * size, spot.p, spot.n);
      } else if (point.jewel === 'fangs' && i % 2 === 1) {
        // angel fangs: a segunda posição de cada par é a ponta cônica junto à boca
        const d = downAlong(spot.n).addScaledVector(spot.n, 0.45).normalize();
        mesh = add(
          new THREE.ConeGeometry(0.0019 * size, 0.005 * size, 18),
          spot.p.clone().addScaledVector(spot.n, 0.0014 * size).addScaledVector(d, 0.0018 * size),
          new THREE.Quaternion().setFromUnitVectors(UP, d),
        );
      } else if (point.jewel === 'micro') {
        add(new THREE.CylinderGeometry(0.003 * size, 0.003 * size, 0.0006, 20), spot.p.clone().addScaledVector(spot.n, 0.0001), new THREE.Quaternion().setFromUnitVectors(UP, spot.n));
        mesh = ball(0.002 * size, spot.p, spot.n, 0.0012);
      } else {
        mesh = ball(0.0025 * size, spot.p, spot.n);
      }
      if (i === 0) anchor = mesh;
    });
  }
  if (anchor) anchor.userData.normal = spots[0].n;
  return { group, anchor, marks };
}

/** Cria o grupo das joias dentro do modelo e devolve rebuild(points) → [{ point, anchor }]. */
export function createJewelry(model, materials) {
  const group = new THREE.Group();
  model.add(group);

  function rebuild(points) {
    group.traverse((o) => o.geometry?.dispose());
    group.clear();
    return points.map((point) => {
      const jewel = buildJewel(point, materials);
      jewel.group.userData.pointId = point.id;
      group.add(jewel.group);
      return { point, anchor: jewel.anchor, marks: jewel.marks };
    });
  }

  return { group, rebuild };
}
