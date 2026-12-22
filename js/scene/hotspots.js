// Pontos clicáveis por cima da escultura. São botões HTML posicionados a cada quadro
// desenhado; só mudam de classe quando a visibilidade muda.
//
// Cada ponto tem um marcador só, mesmo com várias joias (as argolas do lóbulo). Quando os
// furos ficam longe um do outro (mamilos, angel fangs), cada um tem o seu e todos abrem o
// mesmo piercing. O destaque vem do marcador, da lista de nomes ou do mouse em cima da
// própria joia (hover). Enquanto um ponto está destacado, os outros ficam apagados e
// onFocus avisa qual é, para a escultura destacar as joias e pintar a região dele.
import * as THREE from 'three';

const world = new THREE.Vector3();
const normal = new THREE.Vector3();
const toCamera = new THREE.Vector3();
const LABEL_GAP = 16; // px entre a joia (ou a região) e o nome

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
  let jewelId = null; // joia embaixo do mouse

  const setClass = (el, name, on) => el.classList.toggle(name, on);

  return {
    rebuild(entries) {
      for (const item of items) {
        item.button.remove();
        item.extras.forEach(({ button }) => button.remove());
      }
      focused = null;
      jewelId = null;
      items = entries.map(({ point, anchor, marks = [], reach = [] }) => {
        const button = makeButton(layer, point, false);
        const extras = marks.map((mark) => ({ mark, button: makeButton(layer, point, true), on: false }));
        const item = { point, anchor, button, extras, reach: marks.length ? [] : reach, labelWidth: 0, on: false, hi: false, hover: false };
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

    /** Mouse em cima de uma joia: destaca o ponto dela como se fosse o marcador. */
    hover(id) {
      if (id === jewelId) return;
      jewelId = id;
      items.forEach(paint);
    },

    update(camera, width, height, { region, settled }) {
      for (const item of items) {
        let on = settled && Boolean(item.anchor) && (region === '*' || item.point.region === region);
        if (on) {
          const at = project(item.anchor, camera, width, height);
          if (!at) on = false;
          else {
            item.button.style.transform = `translate3d(${at[0]}px,${at[1]}px,0)`;
            if (isLit(item)) placeLabel(item, at[0], camera, width);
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

  /** O nome fica à direita das joias e da região pintada, para não cobrir nenhuma. */
  function placeLabel(item, x, camera, width) {
    item.labelWidth ||= item.button.firstElementChild.offsetWidth;
    let far = x;
    for (const p of item.reach) {
      world.copy(p).applyMatrix4(item.anchor.parent.matrixWorld).project(camera);
      far = Math.max(far, (world.x * 0.5 + 0.5) * width);
    }
    const left = Math.min(far - x + LABEL_GAP, width - x - item.labelWidth - 8);
    item.button.style.setProperty('--label', `${Math.round(left)}px`);
  }

  function isLit(item) {
    return item.hi || item.hover || item.point.id === jewelId;
  }

  function paint(item) {
    const lit = isLit(item);
    for (const el of [item.button, ...item.extras.map((e) => e.button)]) {
      setClass(el, 'is-hi', lit);
      setClass(el, 'is-focus', lit);
    }
    // com um ponto em destaque, os outros ficam apagados
    const next = items.find(isLit) || null;
    setClass(layer, 'has-focus', Boolean(next));
    if (next !== focused) {
      focused = next;
      onFocus(next?.point ?? null);
    }
  }
}
