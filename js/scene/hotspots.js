// Pontos clicáveis por cima da escultura. São botões HTML posicionados a cada quadro
// desenhado; só mudam de classe quando a visibilidade muda.
//
// Um ponto com mais de um furo separado (angel fangs, mamilos, lóbulo) ganha um
// marcador menor em cada furo extra, que abre o mesmo piercing. Pontos com área
// mostram, ao serem destacados, a região possível tracejada: o contorno salvo nos
// dados (orelha) ou, com area: true, um contorno em volta dos furos. Enquanto um
// ponto está destacado, os outros ficam apagados.
import * as THREE from 'three';

const world = new THREE.Vector3();
const normal = new THREE.Vector3();
const toCamera = new THREE.Vector3();
const side = new THREE.Vector3();
const SVG = 'http://www.w3.org/2000/svg';
// raio da área em volta de cada furo, em unidades da cena
const AREA_RADIUS = 0.04;

function makeButton(layer, point, extra) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = extra ? 'hot hot--extra' : 'hot';
  button.dataset.point = point.id;
  button.tabIndex = -1;
  button.setAttribute('aria-label', `Ver ${point.name}`);
  if (extra) button.setAttribute('aria-hidden', 'true');
  else {
    const label = document.createElement('span');
    label.textContent = point.name;
    button.append(label);
  }
  layer.append(button);
  return button;
}

/** Projeta um marcador; devolve [x, y] em pixels ou null se a pele está virada para o outro lado. */
function project(object, camera, width, height) {
  object.getWorldPosition(world);
  normal.copy(object.userData.normal).transformDirection(object.parent.matrixWorld);
  toCamera.copy(camera.position).sub(world).normalize();
  if (normal.dot(toCamera) < 0.05) return null;
  world.project(camera);
  return [(world.x * 0.5 + 0.5) * width, (-world.y * 0.5 + 0.5) * height];
}

/** Casco convexo (cadeia monótona) de uma lista de [x, y]. */
function hull(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** Caminho fechado e arredondado (Catmull-Rom) passando pelos cantos. */
function smoothPath(points) {
  const n = points.length;
  const at = (i) => points[(i + n) % n];
  const f = (v) => v.toFixed(1);
  let d = `M${f(at(0)[0])},${f(at(0)[1])}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)},${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)},${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])},${f(p2[1])}`;
  }
  return `${d}Z`;
}

export function createHotspots(layer) {
  let items = [];
  const areas = document.createElementNS(SVG, 'svg');
  areas.setAttribute('class', 'hot-areas');
  areas.setAttribute('aria-hidden', 'true');
  layer.append(areas);

  const setClass = (el, name, on) => el.classList.toggle(name, on);

  return {
    rebuild(entries) {
      for (const item of items) {
        item.button.remove();
        item.extras.forEach(({ button }) => button.remove());
        item.area?.remove();
      }
      items = entries.map(({ point, anchor, marks = [] }) => {
        const button = makeButton(layer, point, false);
        const extras = marks.map((mark) => ({ mark, button: makeButton(layer, point, true), on: false }));
        let area = null;
        // um contorno ou vários (um por lado); cada canto vira um ponto 3D
        const outlines = !Array.isArray(point.area) ? null
          : (Array.isArray(point.area[0][0]) ? point.area : [point.area]).map((o) => o.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
        if (point.area && anchor) {
          area = document.createElementNS(SVG, 'path');
          area.setAttribute('class', 'hot-area');
          areas.append(area);
        }
        const item = { point, anchor, button, extras, area, outlines, on: false, hi: false, hover: false, selected: false };
        // passar o mouse num furo acende todos os furos do mesmo ponto
        for (const el of [button, ...extras.map((e) => e.button)]) {
          el.addEventListener('pointerenter', () => { item.hover = true; paint(item); });
          el.addEventListener('pointerleave', () => { item.hover = false; paint(item); });
        }
        return item;
      });
    },

    /** Só os pontos da região atual entram na ordem do Tab (os furos extras nunca entram). */
    setRegion(region) {
      for (const item of items) item.button.tabIndex = item.point.region === region ? 0 : -1;
    },

    highlight(id) {
      for (const item of items) { item.hi = item.point.id === id; paint(item); }
    },

    setSelected(id) {
      for (const item of items) { item.selected = item.point.id === id; paint(item); }
    },

    update(camera, width, height, { region, settled }) {
      for (const item of items) {
        let on = settled && Boolean(item.anchor) && (region === '*' || item.point.region === region);
        const spots = [];
        if (on) {
          const at = project(item.anchor, camera, width, height);
          if (!at) on = false;
          else {
            spots.push(at);
            item.button.style.transform = `translate3d(${at[0]}px,${at[1]}px,0)`;
          }
        }
        if (on !== item.on) {
          item.on = on;
          item.button.classList.toggle('is-on', on);
        }
        for (const extra of item.extras) {
          const at = on ? project(extra.mark, camera, width, height) : null;
          if (at) {
            spots.push(at);
            extra.button.style.transform = `translate3d(${at[0]}px,${at[1]}px,0)`;
          }
          if (Boolean(at) !== extra.on) {
            extra.on = Boolean(at);
            extra.button.classList.toggle('is-on', extra.on);
          }
        }
        if (item.area) drawArea(item, spots, camera, width, height);
      }
    },
  };

  function paint(item) {
    const lit = item.hi || item.hover;
    for (const el of [item.button, ...item.extras.map((e) => e.button)]) {
      setClass(el, 'is-hi', el === item.button ? item.hi : lit);
      setClass(el, 'is-selected', item.selected);
      setClass(el, 'is-focus', lit || item.selected);
    }
    if (item.area) setClass(item.area, 'is-lit', lit || item.selected);
    // com um ponto em destaque, os outros ficam apagados
    setClass(layer, 'has-focus', items.some((i) => i.hi || i.hover || i.selected));
  }

  /** Região possível do ponto: o contorno salvo, ou o contorno arredondado em volta de todos os furos. */
  function drawArea(item, spots, camera, width, height) {
    if (!item.on || !spots.length) {
      item.area.setAttribute('d', '');
      return;
    }
    if (item.outlines) {
      const matrix = item.anchor.parent.matrixWorld;
      const paths = item.outlines.map((outline) => smoothPath(outline.map((p) => {
        world.copy(p).applyMatrix4(matrix).project(camera);
        return [(world.x * 0.5 + 0.5) * width, (-world.y * 0.5 + 0.5) * height];
      })));
      item.area.setAttribute('d', paths.join(''));
      return;
    }
    // raio em pixels: projeta um deslocamento lateral do tamanho de AREA_RADIUS
    item.anchor.getWorldPosition(world);
    side.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(AREA_RADIUS).add(world);
    world.project(camera);
    side.project(camera);
    const r = Math.max(10, Math.abs(side.x - world.x) * 0.5 * width);
    const ring = [];
    for (const [x, y] of spots) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        ring.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
      }
    }
    const outline = hull(ring);
    item.area.setAttribute('d', `M${outline.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z`);
  }
}
