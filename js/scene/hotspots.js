// Pontos clicáveis por cima da escultura. São botões HTML posicionados a cada quadro
// desenhado; só mudam de classe quando a visibilidade muda.
//
// Um ponto com mais de um furo separado (angel fangs, mamilos, lóbulo) ganha um
// marcador menor em cada furo extra, que abre o mesmo piercing. Enquanto um ponto
// está destacado, os outros ficam apagados e onFocus avisa qual é, para a escultura
// pintar a região possível dele na pele (regions.js).
import * as THREE from 'three';

const world = new THREE.Vector3();
const normal = new THREE.Vector3();
const toCamera = new THREE.Vector3();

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

export function createHotspots(layer, { onFocus = () => {} } = {}) {
  let items = [];
  let focused = null;

  const setClass = (el, name, on) => el.classList.toggle(name, on);

  return {
    rebuild(entries) {
      for (const item of items) {
        item.button.remove();
        item.extras.forEach(({ button }) => button.remove());
      }
      focused = null;
      items = entries.map(({ point, anchor, marks = [] }) => {
        const button = makeButton(layer, point, false);
        const extras = marks.map((mark) => ({ mark, button: makeButton(layer, point, true), on: false }));
        const item = { point, anchor, button, extras, on: false, hi: false, hover: false };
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

    update(camera, width, height, { region, settled }) {
      for (const item of items) {
        let on = settled && Boolean(item.anchor) && (region === '*' || item.point.region === region);
        if (on) {
          const at = project(item.anchor, camera, width, height);
          if (!at) on = false;
          else {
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
            extra.button.style.transform = `translate3d(${at[0]}px,${at[1]}px,0)`;
          }
          if (Boolean(at) !== extra.on) {
            extra.on = Boolean(at);
            extra.button.classList.toggle('is-on', extra.on);
          }
        }
      }
    },
  };

  function paint(item) {
    const lit = item.hi || item.hover;
    for (const el of [item.button, ...item.extras.map((e) => e.button)]) {
      setClass(el, 'is-hi', el === item.button ? item.hi : lit);
      setClass(el, 'is-focus', lit);
    }
    // com um ponto em destaque, os outros ficam apagados
    const next = items.find((i) => i.hi || i.hover) || null;
    setClass(layer, 'has-focus', Boolean(next));
    if (next !== focused) {
      focused = next;
      onFocus(next?.point ?? null);
    }
  }

}
