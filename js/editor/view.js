import { REGIONS, JEWELS, METALS } from '../config.js';

const options = (map) => Object.entries(map).map(([value, label]) => `<option value="${value}">${label}</option>`).join('');

const TEMPLATE = `
<aside class="editor" id="editor" hidden aria-label="Editor de pontos de piercing">
  <div class="editor__head"><b>Pontos do mapa</b><button type="button" class="editor__btn" data-action="exit">Sair</button></div>
  <div class="editor__focus" role="group" aria-label="Enquadrar">
    ${Object.entries(REGIONS).map(([key, label]) => `<button type="button" data-focus="${key}">${label}</button>`).join('')}
    <button type="button" data-focus="tudo">Inteira</button>
  </div>
  <ul class="editor__list" id="ed-list"></ul>
  <button type="button" class="editor__btn" data-action="new">+ Novo ponto</button>
  <div class="editor__form" id="ed-form" hidden>
    <label for="ed-name">Nome</label><input id="ed-name" maxlength="40">
    <div class="editor__pair">
      <div><label for="ed-region">Região</label><select id="ed-region">${options(REGIONS)}</select></div>
      <div><label for="ed-metal">Metal</label><select id="ed-metal">${options(METALS)}</select></div>
    </div>
    <label for="ed-jewel">Joia</label><select id="ed-jewel">${options(JEWELS)}</select>
    <label for="ed-size">Tamanho da joia <span id="ed-size-value"></span></label><input type="range" id="ed-size" min=".5" max="2" step=".05">
    <label for="ed-post">Post do Instagram (link)</label><input id="ed-post" placeholder="https://www.instagram.com/p/...">
    <label for="ed-desc">Descrição</label><textarea id="ed-desc" rows="3" maxlength="400"></textarea>
    <label for="ed-photo">Foto do piercing</label>
    <img class="editor__photo" id="ed-photo-preview" alt="" hidden>
    <input type="file" id="ed-photo" accept="image/*">
    <button type="button" class="editor__btn" data-action="removephoto">Remover foto</button>
    <p class="editor__hint">Clique na escultura para adicionar uma posição a este ponto. Marque as duas pontas de cada barra. Para angel fangs, marque primeiro a bolinha e depois o cone de cada lado. Arraste para girar e use a roda do mouse para aproximar.</p>
    <p class="editor__hint editor__problems" id="ed-problems" role="alert" hidden></p>
    <div class="editor__pair"><button type="button" class="editor__btn" data-action="undo">Desfazer posição</button><button type="button" class="editor__btn" data-action="clear">Limpar posições</button></div>
    <button type="button" class="editor__btn" data-action="delete">Excluir ponto</button>
  </div>
  <div class="editor__foot">
    <button type="button" class="btn" data-action="publish">Publicar no site</button>
    <form class="editor__token" id="ed-token-row" hidden>
      <label for="ed-token">Token do GitHub</label>
      <input id="ed-token" type="password" autocomplete="off" spellcheck="false">
      <button type="button" class="editor__btn" data-action="savetoken">Salvar token</button>
    </form>
    <button type="button" class="editor__btn" data-action="forgettoken" id="ed-forget" hidden>Esquecer token neste navegador</button>
    <div class="editor__pair"><button type="button" class="editor__btn" data-action="download">Baixar pontos.json</button><button type="button" class="editor__btn" data-action="copy">Copiar JSON</button></div>
    <button type="button" class="editor__btn" data-action="reset">Restaurar padrão</button>
    <p class="editor__status" id="ed-status" role="status"></p>
    <textarea class="editor__json" id="ed-json" rows="3" hidden aria-label="JSON dos pontos"></textarea>
  </div>
</aside>`;

export function mountEditor() {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('../../css/editor.css', import.meta.url).href;
  document.head.append(link);
  document.body.insertAdjacentHTML('beforeend', TEMPLATE);
  return document.getElementById('editor');
}
