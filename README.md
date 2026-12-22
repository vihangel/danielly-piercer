# Danielly Piercer

Site da Danielly Paixão, body piercing em Cuiabá-MT. Publicado em https://daniperfuraaqui.com.br/

## Estrutura

```
index.html              estrutura da página (HTML semântico, sem CSS nem JS embutidos)
duvidas/                índice de dúvidas e um texto por pasta (HTML simples, sem JavaScript)
piercing-*/, joias/, cursos/
                        uma página por serviço (o JavaScript só carrega os posts do Instagram)
css/
  tokens.css            tema: cores, fontes, medidas, camadas. Mude a identidade visual aqui.
  base.css              reset, tipografia, botões, chips e quadro de post do Instagram
  sections.css          cada seção da página, na ordem; ajustes de tela no fim
  duvidas.css           perguntas, páginas de duvidas/ e páginas de serviço
  overlays.css          pontos na escultura e o close de cada piercing
js/
  main.js               ponto de entrada: carrega a página em etapas
  pagina.js             ponto de entrada das páginas de serviço
  config.js             contatos, rótulos e caminhos
  util.js               funções pequenas compartilhadas
  store.js              estado dos pontos de piercing
  validation.js         regras de posições de cada joia (usadas pela escultura e pelos testes)
  ui/                   componentes da página (rolagem, listas, trabalhos, comentários, close, posts)
  scene/                escultura 3D (cena, barro, joias, pontos clicáveis, regiões, câmera)
data/
  pontos.json           piercings: nome, região, descrição, joia, metal, post e posições na escultura
  trabalhos.json        posts do Instagram da grade de trabalhos, com região e tipos
  depoimentos.json      comentários do Instagram
scripts/
  montar.mjs            monta a pasta _site que vai para o ar
assets/
  logo.svg              logo vetorizada (sprite usado com <use href="assets/logo.svg#logo">)
  models/               escultura completa (computador) e leve (celular), comprimidas com Draco
  icons/, img/          ícones do site e imagem de compartilhamento
```

## Como a página carrega

1. HTML e CSS: texto, menu e logo aparecem na hora.
2. Dados de `data/`: listas de piercing, trabalhos e comentários.
3. Escultura 3D: o three.js e o modelo só baixam quando o navegador fica livre. Celular e aparelhos fracos recebem o modelo leve e um barro mais simples.
4. Posts do Instagram: cada iframe só é criado quando o quadro chega perto da tela, e a grade mostra 6 trabalhos por vez.

A escultura só é redesenhada quando algo muda (câmera, giro, joias). Parada, não gasta processamento.

## Editar conteúdo

- **Textos e seções:** `index.html`.
- **Dúvidas:** `duvidas/`. Para um texto novo, copie uma pasta, troque título, descrição, canonical e JSON-LD, ponha o link em `duvidas/index.html` e o endereço em `sitemap.xml`. `npm test` acusa o que faltar.
- **Páginas de serviço:** uma pasta para cada uma (`piercing-orelha/`, `joias/`…). Para criar outra, copie uma pasta, ponha o nome em `PAGE_DIRS` (`scripts/montar.mjs`), o endereço em `sitemap.xml` e o link no rodapé das páginas.
- **Cores e fontes:** `css/tokens.css`.
- **Trabalhos e comentários:** `data/trabalhos.json` e `data/depoimentos.json`.
- **Pontos de piercing:** direto em `data/pontos.json`, um ponto por linha. `posicoes` são os furos (x, y, z e a normal nx, ny, nz da pele) no espaço da escultura, que tem 1 unidade de altura. `joia` é o tipo (`ponto`, `argola`, `aro` = argola que abraça a borda da orelha, com o furo e a borda; `barra`, `curva` e `flecha` = as duas pontas; `fangs`, `micro`, `umbigo`) e `enfeite` é o que vai na ponta (`bola`, `pedra`, `flor`, `trio`, ou `cravejada` nas argolas; pode ser uma lista, um por posição). `inclinacao` gira a `aro` em volta do furo, em radianos. `area` é o contorno da região possível do furo, pintado na pele quando o ponto é destacado: uma lista de cantos `[x, y, z]` (ou uma lista de contornos, um por lado, como em angel fangs e mamilos), desenhada olhando a escultura pela vista da orelha, do rosto ou do corpo (`js/scene/regions.js`). Rode `npm test` depois de mexer.

## Rodar localmente

```bash
python3 -m http.server 8000
```

Depois abra `http://localhost:8000`. Abrir o `index.html` direto do disco não funciona, porque a página busca os arquivos de `data/`.

## Testes e medição
- `npm test` roda as regras de posições (`tests/`) e confere o `data/pontos.json`. Precisa só do Node 20 ou mais novo, sem instalar nada.
- Compare `?perf` e `?perf&instagram=off` com cache vazio. O console mostra os tempos e a transferência visível ao navegador aos 8 s. Se a escultura ficar pronta depois, o console também registra o tempo final. Alguns recursos externos omitem dados de transferência.
- Regras dos pontos conferidas pelo `npm test`: barra, curva, aro e angel fangs precisam de posições em pares, flecha usa só um par, umbigo aceita até 2 e as demais joias de 1 a 6. Ponto sem posição continua permitido (aparece só nas listas).

## Publicação (GitHub Actions)
`.github/workflows/pages.yml` roda `npm test` em cada push e pull request. No `main`, se os testes passam, publica no GitHub Pages só os arquivos do site (sem `tests/` nem `package.json`) e publica o CSS e o JavaScript em uma pasta identificada pelo commit. Isso versiona também os módulos importados. Configuração única: em Settings > Pages, Source = "GitHub Actions".

A montagem (`scripts/montar.mjs`) também escreve no HTML os nomes dos piercings e dos trabalhos, para buscadores que não rodam JavaScript.

## Domínio
`daniperfuraaqui.com.br` fica no Registro.br (modo avançado, DNS do próprio Registro.br). Registros: quatro `A` no domínio para 185.199.108.153, 185.199.109.153, 185.199.110.153 e 185.199.111.153, e um `CNAME` de `www` para `vihangel.github.io`. No GitHub, o domínio está em Settings > Pages > Custom domain.

