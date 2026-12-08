// Editor de pontos de piercing (abre com #editar no fim do endereço).
// Carregado sob demanda: visitantes comuns não baixam este arquivo nem css/editor.css.
//
// As edições ficam neste navegador até clicar em "Publicar no site", que grava data/pontos.json
// e as fotos novas no GitHub num único commit (o workflow publica o site em seguida).
// Precisa de um token do GitHub, colado uma vez e guardado só neste navegador.
// "Baixar pontos.json" continua como plano B.
import { REGIONS, GITHUB, POINT_IMAGES_DIR } from '../config.js';
import { commitFiles } from './github.js';
import { mountEditor } from './view.js';
import { getPoints, getPoint, setPoints, notifyChange, toJson, defaultPoints, setPendingImage, getPendingImages, imageSrc } from '../store.js';
import { escapeHtml, igCode, igUrl, byId } from '../util.js';
import { validatePoint, validatePoints, describeIssues, MAX_POSITIONS } from '../validation.js';

/** Botão que pede um segundo clique para confirmar (excluir, restaurar). */
function confirmTwice(button, label, action) {
  let armed = false;
  let timer = 0;
  const original = button.textContent;
  const disarm = () => { armed = false; button.textContent = original; button.classList.remove('is-armed'); };
  return () => {
    if (!armed) {
      armed = true;
      button.textContent = label;
      button.classList.add('is-armed');
      timer = setTimeout(disarm, 3500);
      return;
    }
    clearTimeout(timer);
    disarm();
    action();
  };
}

const TOKEN_KEY = 'dani-editor-token';
const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } },
  set: (value) => { try { localStorage.setItem(TOKEN_KEY, value); } catch { /* navegação privada */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignora */ } },
};

/** Reduz a foto no navegador (lado maior 1200 px, WebP ou JPEG) para o repositório não crescer. */
async function shrinkImage(file, max = 1200) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const toBlob = (type) => new Promise((resolve) => canvas.toBlob(resolve, type, 0.82));
  let blob = await toBlob('image/webp');
  let ext = 'webp';
  if (!blob || blob.type !== 'image/webp') { blob = await toBlob('image/jpeg'); ext = 'jpg'; }
  if (!blob) throw new Error('não foi possível converter a foto');
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return { ext, dataUrl };
}

export function createEditor({ scene, setPointHandler }) {
  const root = mountEditor();
  let selectedId = null;
  let dirty = false;
  let publishing = false;
  /** Fotos que já estão no repositório; as que saírem de uso são apagadas na publicação. */
  let committedImages = new Set(getPoints().map((p) => p.image).filter(Boolean));

  const selected = () => getPoint(selectedId);
  const status = (text) => { byId('ed-status').textContent = text; };
  const markDirty = () => { dirty = true; status('Alterações não publicadas. Clique em “Publicar no site”.'); };

  function renderList() {
    byId('ed-list').innerHTML = Object.entries(REGIONS).map(([key, label]) =>
      `<li class="editor__group">${label}</li>` + getPoints().filter((p) => p.region === key).map((p) =>
        `<li><button type="button" class="editor__item" data-select="${escapeHtml(p.id)}" aria-pressed="${p.id === selectedId}">${escapeHtml(p.name)}<small>${validatePoint(p).length ? '⚠ ' : ''}${p.positions.length ? `${p.positions.length} pos.` : 'sem posição'}</small></button></li>`,
      ).join(''),
    ).join('');
  }

  function renderForm() {
    const point = selected();
    byId('ed-form').hidden = !point;
    if (!point) return;
    byId('ed-name').value = point.name;
    byId('ed-region').value = point.region;
    byId('ed-jewel').value = point.jewel;
    byId('ed-metal').value = point.metal;
    byId('ed-size').value = point.size;
    byId('ed-size-value').textContent = `${Math.round(point.size * 100)}%`;
    byId('ed-post').value = point.post ? igUrl(point.post) : '';
    byId('ed-desc').value = point.description;
    renderPhoto();
    renderProblems();
  }
  function renderPhoto() {
    const point = selected();
    const preview = byId('ed-photo-preview');
    preview.hidden = !point?.image;
    if (point?.image) preview.src = imageSrc(point.image); else preview.removeAttribute('src');
    byId('ed-photo').value = '';
  }
  function renderToken() {
    const has = Boolean(tokenStore.get());
    byId('ed-forget').hidden = !has;
    if (has) byId('ed-token-row').hidden = true;
  }

  /** Mostra no formulário o que falta no ponto selecionado (ex.: barra com uma ponta só). */
  function renderProblems() {
    const point = selected();
    const problems = point ? validatePoint(point) : [];
    byId('ed-problems').hidden = !problems.length;
    byId('ed-problems').textContent = problems.length ? `Atenção: ${problems.join('; ')}.` : '';
  }
  function setFocus(region) {
    scene.focus(region);
    root.querySelectorAll('[data-focus]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.focus === region)));
  }

  function select(id) {
    selectedId = id;
    scene.setSelected(id);
    renderList();
    renderForm();
    const point = selected();
    if (point) setFocus(point.region);
  }

  /** Cada edição muda o ponto no lugar e avisa a página (listas e joias se refazem). */
  function edit(change) {
    const point = selected();
    if (!point) return;
    change(point);
    markDirty();
    notifyChange();
    renderList();
    renderProblems();
  }

  // campos do formulário
  const fields = {
    'ed-name': (p, v) => { p.name = v.slice(0, 40) || 'Sem nome'; },
    'ed-region': (p, v) => { p.region = v; setFocus(v); },
    'ed-jewel': (p, v) => { p.jewel = v; },
    'ed-metal': (p, v) => { p.metal = v; },
    'ed-size': (p, v) => { p.size = Number(v); byId('ed-size-value').textContent = `${Math.round(p.size * 100)}%`; },
    'ed-post': (p, v) => { p.post = igCode(v); },
    'ed-desc': (p, v) => { p.description = v.slice(0, 400); },
  };
  for (const [id, apply] of Object.entries(fields)) {
    byId(id).addEventListener('input', (event) => edit((p) => apply(p, event.target.value)));
  }

  /** Só exporta se todos os pontos seguem as regras; senão seleciona o primeiro com problema. */
  function exportable() {
    const issues = validatePoints(getPoints());
    if (!issues.length) return true;
    select(issues[0].id);
    status(`Corrija antes de exportar: ${describeIssues(issues)}`);
    return false;
  }
  function download() {
    if (!exportable()) return;
    const blob = new Blob([JSON.stringify(toJson(getPoints()), null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'pontos.json';
    link.click();
    URL.revokeObjectURL(link.href);
    dirty = false;
    status('Arquivo baixado. Substitua data/pontos.json no repositório para publicar.');
  }

  function copy() {
    if (!exportable()) return;
    const text = JSON.stringify(toJson(getPoints()), null, 2);
    const fallback = byId('ed-json');
    navigator.clipboard.writeText(text)
      .then(() => status('JSON copiado.'))
      .catch(() => { fallback.hidden = false; fallback.value = text; fallback.select(); status('Copie o texto selecionado abaixo.'); });
  }

  /** Foto escolhida: reduz, guarda como prévia e liga ao ponto. Vai ao GitHub só na publicação. */
  byId('ed-photo').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    const point = selected();
    if (!file || !point) return;
    status('Preparando a foto…');
    try {
      const { ext, dataUrl } = await shrinkImage(file);
      const path = `${POINT_IMAGES_DIR}${point.id}-${Date.now().toString(36)}.${ext}`;
      setPendingImage(path, dataUrl);
      edit((p) => { p.image = path; });
      renderPhoto();
      status('Foto adicionada. Clique em “Publicar no site” para enviar.');
    } catch (error) {
      console.warn(error);
      status('Não consegui ler essa foto. Tente outra (JPG, PNG ou WebP).');
    }
  });

  async function publish() {
    if (publishing) return;
    const token = tokenStore.get();
    if (!token) {
      byId('ed-token-row').hidden = false;
      byId('ed-token').focus();
      status('Cole o token do GitHub e clique em “Salvar token”. Ele fica só neste navegador.');
      return;
    }
    if (!exportable()) return;
    const points = getPoints();
    const used = new Set(points.map((p) => p.image).filter(Boolean));
    const pending = getPendingImages();
    const files = [{ path: 'data/pontos.json', text: `${JSON.stringify(toJson(points), null, 2)}\n` }];
    for (const path of used) {
      if (!committedImages.has(path) && pending.has(path)) files.push({ path, base64: pending.get(path).split(',')[1] });
    }
    const deletions = [...committedImages].filter((path) => !used.has(path));
    publishing = true;
    status('Publicando…');
    try {
      await commitFiles({ ...GITHUB, token, files, deletions, message: 'Atualiza pontos de piercing pelo editor' });
      committedImages = used;
      dirty = false;
      status('Publicado. O site atualiza em cerca de 1 a 2 minutos (recarregue depois).');
    } catch (error) {
      if (/Token recusado/.test(error.message)) tokenStore.clear();
      renderToken();
      status(error.message);
    } finally {
      publishing = false;
    }
  }

  function addPoint() {
    const active = root.querySelector('[data-focus][aria-pressed="true"]')?.dataset.focus;
    const point = { id: `ponto-${Date.now().toString(36)}`, name: 'Novo ponto', region: REGIONS[active] ? active : 'orelha', description: '', jewel: 'ponto', metal: 'ouro', size: 1, post: '', image: '', positions: [] };
    setPoints([...getPoints(), point]);
    markDirty();
    select(point.id);
    status('Clique na escultura para posicionar o novo ponto.');
    byId('ed-name').focus();
  }

  const actions = {
    exit: () => { history.replaceState(null, '', location.pathname + location.search); close(); },
    new: addPoint,
    undo: () => edit((p) => p.positions.pop()),
    clear: () => edit((p) => { p.positions = []; }),
    delete: confirmTwice(root.querySelector('[data-action="delete"]'), 'Clique de novo para excluir', () => {
      setPoints(getPoints().filter((p) => p.id !== selectedId));
      selectedId = null;
      markDirty();
      renderList();
      renderForm();
    }),
    reset: confirmTwice(root.querySelector('[data-action="reset"]'), 'Clique de novo para restaurar', () => {
      setPoints(defaultPoints());
      selectedId = null;
      markDirty();
      renderList();
      renderForm();
    }),
    removephoto: () => { edit((p) => { p.image = ''; }); renderPhoto(); },
    publish: confirmTwice(root.querySelector('[data-action="publish"]'), 'Clique de novo para publicar no site', publish),
    savetoken: () => {
      const value = byId('ed-token').value.trim();
      if (!value) { status('Cole o token antes de salvar.'); return; }
      tokenStore.set(value);
      byId('ed-token').value = '';
      renderToken();
      status('Token salvo neste navegador. Clique em “Publicar no site”.');
    },
    forgettoken: () => { tokenStore.clear(); renderToken(); status('Token apagado deste navegador.'); },
    download,
    copy,
  };

  byId('ed-token-row').addEventListener('submit', (event) => { event.preventDefault(); actions.savetoken(); });
  root.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]');
    if (action) { actions[action.dataset.action]?.(); return; }
    const pick = event.target.closest('[data-select]');
    if (pick) { select(pick.dataset.select); return; }
    const focus = event.target.closest('[data-focus]');
    if (focus) setFocus(focus.dataset.focus);
  });

  /** Clique na escultura: adiciona a posição ao ponto selecionado. */
  function onSurfaceClick(position) {
    const point = selected();
    if (!point) { status('Escolha um ponto na lista ou crie um novo antes de clicar na escultura.'); return; }
    if (point.positions.length >= MAX_POSITIONS) { status(`Este ponto já tem ${MAX_POSITIONS} posições. Use “Desfazer posição” para trocar.`); return; }
    edit((p) => p.positions.push(position));
  }

  function open() {
    root.hidden = false;
    document.body.classList.add('is-editing');
    document.documentElement.style.overflow = 'hidden';
    scene.setEditing(true, { onSurfaceClick });
    setPointHandler((id) => select(id));
    setFocus('orelha');
    renderList();
    renderForm();
    renderToken();
    status(dirty ? 'Alterações não publicadas. Clique em “Publicar no site”.' : 'Escolha um ponto na lista para editar.');
  }

  function close() {
    root.hidden = true;
    document.body.classList.remove('is-editing');
    document.documentElement.style.overflow = '';
    scene.setEditing(false);
    scene.setSelected(null);
    setPointHandler(null);
  }

  return { open, close };
}
