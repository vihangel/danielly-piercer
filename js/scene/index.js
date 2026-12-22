// Escultura 3D: monta a cena, carrega o modelo e desenha só quando algo muda
// (câmera andando, giro, balanço da abertura ou joias novas). Parada, a cena não gasta nada.
// Sem placa de vídeo (software), a câmera vai direto ao lugar, sem balanço, sombra nem textura do barro.
// São poucos os visitantes assim, mas é também como o teste de velocidade do Google abre a página.
//
// Este módulo é carregado depois que o conteúdo da página aparece (ver js/main.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MODELS, DRACO_DECODER } from '../config.js';
import { hasGpu, prefersReducedMotion } from '../util.js';
import { getPoint, getPoints } from '../store.js';
import { stageState, stageSection, sceneInView, onStageChange, scrollToStage } from '../ui/scroll.js';
import { sceneColors } from './theme.js';
import { createClayMaterial } from './clay.js';
import { regionUniforms } from './regions.js';
import { createJewelry } from './jewelry.js';
import { createHotspots } from './hotspots.js';
import { KEYFRAMES, scrollGoal } from './camera-rig.js';

/** Ambiente de estúdio usado nos reflexos do metal e no brilho do barro. */
function studioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.BoxGeometry(12, 12, 12), new THREE.MeshBasicMaterial({ color: 0x5f7656, side: THREE.BackSide })));
  for (const [color, w, h, x, y, z] of [[0xfff4e6, 4, 2.4, -4, 4, 3], [0xdfe8d2, 2, 5, 5, 1, -3], [0xffffff, 6, 1, 0, 5.5, 0], [0xc98a62, 3, 1.5, 0, -3, 4]]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  }
  const texture = pmrem.fromScene(room, 0.04).texture;
  pmrem.dispose();
  return texture;
}

function addLights(scene, lowPower) {
  const linear = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  scene.add(new THREE.HemisphereLight(linear(0xfff3e4), linear(0x5d7553), 0.5));
  const key = new THREE.DirectionalLight(linear(0xfff0dc), 2.4);
  key.position.set(-3, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -3, near: 0.5, far: 15 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const rim = new THREE.DirectionalLight(linear(0xf3f7e8), 1.3);
  rim.position.set(3.5, 2, -4);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(linear(0xffffff), 0.45);
  fill.position.set(3, 0, 5);
  scene.add(fill);
}

export async function startScene({ canvas, hotspotLayer, loader, lowPower, onPointClick }) {
  const software = !hasGpu();
  if (software) lowPower = true;
  let still = software || prefersReducedMotion(); // câmera direta e sem balanço
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !software, alpha: true, powerPreference: lowPower ? 'low-power' : 'high-performance' });
  renderer.setPixelRatio(software ? 0.75 : Math.min(devicePixelRatio, lowPower ? 1.5 : 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = lowPower ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

  const colors = sceneColors();
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(colors.fog, 9, 16);
  if (!software) scene.environment = studioEnvironment(renderer);
  addLights(scene, lowPower);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);

  const root = new THREE.Group();
  scene.add(root);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 3, lowPower ? 40 : 72), software ? new THREE.MeshLambertMaterial({ color: colors.plinth }) : new THREE.MeshStandardMaterial({ color: colors.plinth, roughness: 0.92 }));
  plinth.position.set(0, -2.12, -0.05);
  plinth.receiveShadow = true;
  root.add(plinth);

  // o modelo tem 1 unidade de altura; os pontos de piercing estão nesse espaço
  const model = new THREE.Group();
  model.scale.setScalar(2.7);
  model.position.set(0.038, -0.62, -0.12);
  root.add(model);

  const materials = software ? {
    clay: new THREE.MeshLambertMaterial({ color: colors.clay }),
    ouro: new THREE.MeshLambertMaterial({ color: colors.gold }),
    prata: new THREE.MeshLambertMaterial({ color: colors.silver }),
    pedra: new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }),
  } : {
    clay: createClayMaterial(colors.clay, { lowQuality: lowPower }),
    ouro: new THREE.MeshStandardMaterial({ color: colors.gold, roughness: 0.18, metalness: 1, envMapIntensity: 2 }),
    prata: new THREE.MeshStandardMaterial({ color: colors.silver, roughness: 0.14, metalness: 1, envMapIntensity: 2 }),
    pedra: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.35, envMapIntensity: 1.3, vertexColors: true }),
  };

  // ---------- estado ----------
  let width = 0;
  let height = 0;
  let narrow = false;
  let needsRender = true;
  let drawnAt = 0;
  let slowFrames = 0;
  let loaded = false;
  let region = '';
  let rotation = 0;
  let rotationGoal = 0;
  let press = null;
  const meshes = [];
  const cameraPos = KEYFRAMES[0].p.clone();
  const cameraTarget = KEYFRAMES[0].t.clone();
  const goalPos = new THREE.Vector3();
  const goalTarget = new THREE.Vector3();
  const invalidate = () => { needsRender = true; };

  // ---------- joias e pontos ----------
  const jewelry = createJewelry(model, materials);
  // região possível do ponto em destaque, pintada na pele (sem placa de vídeo, só os pontos)
  let focusPoint = null;
  let toMesh = null; // espaço dos pontos → espaço da malha, conhecido depois de carregar
  // profundidade da escultura vista pela câmera da região, para pintar só a pele visível
  const depthScene = new THREE.Scene();
  const depthTarget = new THREE.WebGLRenderTarget(512, 512);
  const depthCamera = new THREE.OrthographicCamera();
  const depthBasis = new THREE.Matrix4();
  const depthMatrix = new THREE.Matrix4();
  const clearColor = new THREE.Color();
  const v3 = (a) => new THREE.Vector3().fromArray(a);
  function renderRegionDepth({ center, u, v, normal, bounds }) {
    const c = v3(center).applyMatrix4(toMesh);
    const [x, y, z] = [u, v, normal].map((a) => v3(a).transformDirection(toMesh));
    depthBasis.makeBasis(x, y, z);
    depthCamera.position.copy(c).addScaledVector(z, 0.25);
    depthCamera.quaternion.setFromRotationMatrix(depthBasis);
    [depthCamera.left, depthCamera.right, depthCamera.bottom, depthCamera.top] = bounds;
    depthCamera.near = 0.01;
    depthCamera.far = 0.5;
    depthCamera.updateProjectionMatrix();
    depthCamera.updateMatrixWorld();
    renderer.getClearColor(clearColor);
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0xffffff, 1);
    renderer.setRenderTarget(depthTarget);
    renderer.render(depthScene, depthCamera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(clearColor, alpha);
    return depthMatrix.multiplyMatrices(depthCamera.projectionMatrix, depthCamera.matrixWorldInverse);
  }
  function paintRegion() {
    const data = focusPoint && toMesh && materials.clay.userData.setRegion ? regionUniforms(focusPoint) : null;
    const depth = data ? { texture: depthTarget.texture, matrix: renderRegionDepth(data.frame) } : null;
    materials.clay.userData.setRegion?.(data, toMesh, depth);
    invalidate();
  }
  const hotspots = createHotspots(hotspotLayer, {
    onFocus(point) {
      focusPoint = point;
      jewelry.setFocus(point?.id ?? null);
      paintRegion();
    },
  });
  function rebuildJewelry() {
    hotspots.rebuild(jewelry.rebuild(getPoints()));
    hotspots.setRegion(region);
    jewelry.setRegion(region);
    invalidate();
  }
  rebuildJewelry();
  document.addEventListener('point:hover', (event) => hotspots.highlight(event.detail));

  // ---------- modelo ----------
  const loaderDelay = setTimeout(() => { loader.hidden = false; }, 400);
  const draco = new DRACOLoader().setDecoderPath(DRACO_DECODER);
  new GLTFLoader().setDRACOLoader(draco).load(
    lowPower ? MODELS.light : MODELS.full,
    (gltf) => {
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.material = materials.clay;
        o.castShadow = true;
        o.receiveShadow = true;
        meshes.push(o);
      });
      model.add(gltf.scene);
      model.updateMatrixWorld(true);
      if (meshes[0]) {
        const toFirst = new THREE.Matrix4().copy(meshes[0].matrixWorld).invert();
        toMesh = toFirst.clone().multiply(model.matrixWorld);
        const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        for (const mesh of meshes) {
          const copy = new THREE.Mesh(mesh.geometry, depthMaterial);
          copy.matrixAutoUpdate = false;
          copy.matrix.multiplyMatrices(toFirst, mesh.matrixWorld);
          depthScene.add(copy);
        }
        depthScene.updateMatrixWorld(true);
        paintRegion();
      }
      loaded = true;
      clearTimeout(loaderDelay);
      loader.hidden = true;
      draco.dispose();
      invalidate();
    },
    (event) => {
      if (event.total) loader.textContent = `Carregando a escultura… ${Math.round((event.loaded / event.total) * 100)}%`;
    },
    () => {
      clearTimeout(loaderDelay);
      loader.hidden = false;
      loader.textContent = 'Não foi possível carregar a escultura.';
      setTimeout(() => { loader.hidden = true; }, 4000);
    },
  );

  // ---------- tamanho e câmera ----------
  function resize() {
    width = innerWidth;
    height = innerHeight;
    narrow = width <= 900;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    invalidate();
  }
  addEventListener('resize', resize);
  resize();

  function setRegion(section) {
    region = section?.dataset.region || '';
    hotspots.setRegion(region);
    hotspots.hover(null);
    jewelry.setRegion(region);
  }
  setRegion(stageSection(stageState().index));
  onStageChange((index, section) => {
    setRegion(section);
    rotationGoal = 0;
    invalidate();
  });

  // ---------- interação na página ----------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const aim = (x, y) => {
    ndc.set((x / width) * 2 - 1, -(y / height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  };
  function jewelAt(x, y) {
    aim(x, y);
    return raycaster.intersectObjects(jewelry.targets())[0]?.object.userData.pointId ?? null;
  }
  const overInterface = (event) => event.target.closest('a,button,input,select,textarea,.solid,.detail');

  addEventListener('pointerdown', (event) => {
    if (overInterface(event) || !sceneInView()) return;
    press = { x: event.clientX, y: event.clientY, rotation: rotationGoal, moved: false };
  });
  let hoverAt = null; // última posição do mouse, conferida uma vez por quadro
  function hoverJewel() {
    const { x, y } = hoverAt;
    hoverAt = null;
    const id = jewelAt(x, y);
    document.body.style.cursor = id ? 'pointer' : '';
    // o destaque só vale para a região da parada atual, a mesma dos marcadores
    hotspots.hover(id && getPoint(id)?.region === region ? id : null);
  }
  addEventListener('pointermove', (event) => {
    if (press) {
      const dx = event.clientX - press.x;
      if (Math.abs(dx) > 6) press.moved = true;
      if (press.moved) {
        rotationGoal = press.rotation + dx * 0.008;
        invalidate();
      }
      return;
    }
    // mouse em cima de uma joia: cursor de mão e destaque do ponto dela
    if (event.pointerType !== 'mouse' || !loaded) return;
    if (!sceneInView() || overInterface(event)) {
      document.body.style.cursor = '';
      hotspots.hover(null);
      return;
    }
    if (!hoverAt) requestAnimationFrame(hoverJewel);
    hoverAt = { x: event.clientX, y: event.clientY };
  }, { passive: true });
  addEventListener('pointerup', (event) => {
    if (!press) return;
    const { moved } = press;
    press = null;
    if (moved) return;
    const id = jewelAt(event.clientX, event.clientY);
    if (id) onPointClick(id, { x: event.clientX, y: event.clientY });
    // no início, tocar na escultura fora das joias desce para a próxima parada
    else if (stageState().index === 0 && scrollY < innerHeight * 0.3) scrollToStage(1);
  });
  addEventListener('pointercancel', () => { press = null; });

  // ---------- desenho ----------
  let frameAt = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const previousFrame = frameAt;
    frameAt = now;
    if (!sceneInView()) return;
    // sem placa de vídeo: espera o modelo e deixa folga entre um quadro e outro
    if (software && (!loaded || now - drawnAt < 200)) return;

    const state = stageState();
    scrollGoal(state, camera.aspect, narrow, goalPos, goalTarget);

    const follow = still ? 1 : 0.07;
    const cameraMoving = cameraPos.distanceToSquared(goalPos) > 1e-7 || cameraTarget.distanceToSquared(goalTarget) > 1e-7;
    if (cameraMoving) {
      cameraPos.lerp(goalPos, follow);
      cameraTarget.lerp(goalTarget, follow);
    }

    const rotating = Math.abs(rotationGoal - rotation) > 1e-4;
    if (rotating) rotation += (rotationGoal - rotation) * (still ? 1 : 0.08);
    // balanço suave na abertura, só no computador
    const sway = !lowPower && !still && !press && state.index === 0 ? Math.sin(now * 0.00035) * 0.3 : 0;
    const targetRotation = rotation + sway;

    if (!needsRender && !cameraMoving && !rotating && root.rotation.y === targetRotation) return;
    // aparelho que não dá conta: depois de 6 quadros lentos seguidos, a escultura para de se mexer sozinha
    if (!still && loaded) {
      slowFrames = now - previousFrame > 120 ? slowFrames + 1 : 0;
      still = slowFrames >= 6;
    }
    needsRender = false;
    root.rotation.y = targetRotation;
    camera.position.copy(cameraPos);
    camera.lookAt(cameraTarget);
    renderer.render(scene, camera);
    drawnAt = performance.now();
    if (loaded && !canvas.classList.contains('is-ready')) {
      canvas.classList.add('is-ready');
      performance.mark('scene-interactive');
      dispatchEvent(new Event('scene:ready'));
    }

    const settled = cameraPos.distanceTo(goalPos) < 0.12;
    hotspots.update(camera, width, height, { region, settled });
  }
  requestAnimationFrame(frame);
}
