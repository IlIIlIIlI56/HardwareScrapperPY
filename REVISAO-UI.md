# Revisão de UI/UX — lista de correções

Revisão feita em 16/12/2026 rodando o app (servidor local + base de exemplo com 42 produtos),
em desktop (1366px) e celular (390px), temas claro e escuro.

Cada item diz **onde** mexer, **o que** fazer e **como saber que ficou pronto**. A ordem das fases é
a ordem sugerida de execução: primeiro o que está quebrado, depois a hierarquia das telas, e só
então a identidade visual nova — para não refazer CSS duas vezes.

---

## Fase 1 — Bugs ✅

> Concluída. Junto com os itens abaixo: os rótulos das métricas da build ("Total", "Performance",
> "Índice de valor") saíram da caixa alta e o total não quebra mais no meio ("US$ / 533,00").

- [x] **1.1 Lista de peças da página Build ilegível no celular**
  - Onde: `css/style.css:1430` (`.pcb-picker-item`) e o bloco `@media (max-width: 560px)` em `css/style.css:2611`.
  - Problema: preço e botão "Selecionar" não encolhem; o nome do produto fica numa coluna de ~80px,
    uma palavra por linha.
  - Fazer: abaixo de 560px, `flex-wrap: wrap` no item; nome ocupa a linha inteira; preço + botão
    descem para uma segunda linha alinhada à direita.
  - Pronto quando: em 390px de largura o nome do produto cabe em no máximo 2 linhas.

- [x] **1.2 Nomes de peças cortados nas builds (celular)**
  - Onde: `css/style.css:2613` — `.part-name, .part-specs { max-width: 20ch; }`.
  - Fazer: remover o `max-width` fixo; deixar o nome quebrar em até 2 linhas
    (`-webkit-line-clamp: 2`) e o preço ficar fixo à direita.
  - Pronto quando: em 390px dá para identificar cada peça da build sem abrir o link.

- [x] **1.3 Contadores dos filtros de status zerados**
  - Onde: `js/catalog.js:453-455` (`renderAll`) e `js/catalog.js:198` (`renderFilters`).
  - Problema: `renderFilters()` desenha `state.counts` antes de `renderList()` → `currentRows()`
    chamar `recompute()`. Aberto fora do app, os chips mostram "Pendentes 0 / Pontuados 0" enquanto o
    resumo mostra os números certos.
  - Fazer: chamar `HWCat.recompute()` no início de `renderAll()` (antes de `renderFilters()`).
  - Pronto quando: abrindo `catalogo.html` direto no navegador, chips e resumo batem.

- [x] **1.4 Botões e mensagens duplicados no painel de revisão**
  - Onde: `js/catalog.js:139` e `:149` (botões do cabeçalho do item) e `js/review.js:249`, `:269`,
    `:278`, `:290` (painel aberto).
  - Problema: com o painel aberto aparecem dois "Fechar", "Ignorar" + "Ignorar item", e
    "Falta preencher: Modelo." duas vezes (motivo no topo + pré-visualização embaixo).
  - Fazer: com o item aberto, esconder os botões do cabeçalho (ficam só os do painel); na
    pré-visualização, mostrar só o resultado do que foi digitado ("Vai pontuar como RTX 4060"), não
    repetir o motivo.
  - Pronto quando: o painel aberto tem um único "Fechar", um único "Ignorar item" e nenhuma frase
    repetida.

- [x] **1.5 Contraste de texto abaixo do mínimo (WCAG AA)**
  - Onde: tokens em `css/style.css` — `--text-faint` (#a1a5aa, contraste 2,48:1 sobre branco) e
    `--text-muted` (#767b81, 4,27:1). `--text-faint` é usado em 25 lugares, incluindo os preços em R$.
  - Fazer: `--text-muted` → ~#646970 (≥ 4,5:1); `--text-faint` só para elementos decorativos —
    trocar por `--text-muted` onde houver texto que a pessoa precisa ler (preço em R$, metadados).
    No escuro, `--text-faint` (#6b7178, 3,74:1) também sobe.
  - Pronto quando: todo texto legível passa 4,5:1 nos dois temas.

- [x] **1.6 Fontes pequenas demais**
  - Onde: `css/style.css:508, 935, 989, 1049, 1125, 1184, 1213, 1815, 1832, 2054`
    (`font-size` entre 0,58rem e 0,68rem ≈ 9–11px).
  - Fazer: piso de 0,75rem (12px) para qualquer texto.
  - Pronto quando: `grep "font-size: 0.[56]" css/style.css` não retorna nada.

- [x] **1.7 Grafia errada dos modelos ("I5-12400F")**
  - Onde: `js/ui.js:162` e `:175` — `s.model_key.toUpperCase()`.
  - Fazer: formatar com uma função própria: prefixos Intel em minúsculo (`i3/i5/i7/i9`), o resto em
    maiúsculas ("Ryzen 5 5600", "RTX 4060", "RX 7600").
  - Pronto quando: aparece "i5-12400F" e "Ryzen 7 5700X".

- [x] **1.8 Textos com erro**
  - "Ignorar os 1 filtrados" → plural correto ("Ignorar 1 item filtrado" / "Ignorar os 12 itens
    filtrados") — `js/catalog.js:312`.
  - "EXTRAIDO DO NOME" → "Extraído do nome", e mostrar `vram_gb: 2` como "VRAM: 2 GB" — `js/review.js`.

---

## Fase 2 — Hierarquia e UX das telas ✅

> Concluída. Além dos itens abaixo: primeira abertura do app (sem dados) mostra só a coleta e um
> aviso, sem as seis caixas vazias; peças da metade de baixo do ranking aparecem como
> "custo-benefício abaixo da média" em vez de "top 100%"; lupa da busca da Build centralizada.

### Análise (`index.html`, `js/render.js`)

- [x] **2.1 Resultado primeiro, coleta depois**
  - Onde: `index.html:72` (painel "Coleta de dados" é o primeiro da página).
  - Fazer: quando já existe base coletada, a coleta vira uma linha discreta no cabeçalho
    ("Preços de 15/12, 21:40 · Atualizar preços"); o painel grande só aparece sem dados ou durante a
    coleta. A melhor build passa a ser o primeiro conteúdo da página.
  - Pronto quando: em 1366×900 a build #1 aparece sem rolar.

- [x] **2.2 "Valor" dos itens TOP com escalas incomparáveis**
  - Onde: `js/render.js:168` (`valor ${fmtScore(top.valueRatio)}`) e `js/pc-builder.js:601`.
  - Problema: lado a lado aparecem "valor 217,7" (CPU), "0,236" (placa-mãe), "13,4" (fonte).
  - Fazer: exibir uma medida relativa dentro da categoria — percentil ("melhor que 92% dos
    processadores") ou índice 0–100 normalizado pelo melhor item da categoria. O número bruto pode
    ir para um `title`/tooltip.

- [x] **2.3 Dar contexto ao "Índice de valor" da build**
  - Onde: métricas do card em `js/render.js` (`.build-metrics`).
  - Fazer: trocar "0,098" por algo que se lê sozinho — p.ex. "Desempenho por US$ 100: 9,8" e
    "+5% sobre a build #2".

- [x] **2.4 Tirar redundâncias do card de build**
  - Onde: `js/render.js:77` (selo "Melhor custo-benefício geral") e `:83` (`#1`).
  - Fazer: na build #1 fica só o selo; o `#N` aparece nas demais.
  - Remover o prefixo de categoria do nome exibido ("Processador AMD Ryzen 5…" → "AMD Ryzen 5…",
    "Placa Mãe ASUS…" → "ASUS…"), já que a categoria aparece no rótulo. Ajuda direto no item 1.2.
    Fazer isso numa função de exibição em `js/format.js`, sem mexer no dado salvo.

- [x] **2.5 Builds alternativas em lista comparável**
  - Onde: `.builds-grid` (3 colunas que cortam nomes no desktop).
  - Fazer: lista de linhas compactas (âncora, total, desempenho, valor) que expandem para mostrar as
    peças; ordenável por preço total e por valor.

- [x] **2.6 Faixa de itens TOP sem item órfão**
  - Onde: `.top-strip` — 6 itens em 5 colunas deixam o 6º sozinho na segunda linha.
  - Fazer: grid de 3×2 (ou 6 colunas em telas largas).

- [x] **2.7 "Pipeline de análise" e "Metodologia" recolhidos**
  - Onde: `index.html:110-130`.
  - Fazer: um `<details>` "Como as builds são calculadas", fechado por padrão.

### Database (`catalogo.html`, `js/catalog.js`)

- [x] **2.8 Aba ativa na URL e navegação por teclado**
  - Onde: `js/catalog.js:432` (`renderTabs`, `activeTab` é só variável local).
  - Fazer: refletir a aba em `location.hash` (`#benchmarks`, `#backup`) e restaurar ao abrir;
    setas ←/→ trocam de aba; `aria-controls` + `role="tabpanel"` nos painéis.

- [x] **2.9 Linguagem do cabeçalho**
  - Onde: subtítulo de `catalogo.html` ("…o regex do scraper não conseguiu extrair").
  - Fazer: falar do ponto de vista de quem usa: "Corrija os dados que a leitura automática dos
    anúncios não conseguiu entender."

### Build (`build.html`, `js/pc-builder.js`)

- [x] **2.10 Resumo da build sempre visível**
  - Onde: painel `#pcb-current-panel` fica abaixo de uma lista com rolagem interna
    (`css/style.css:1426`, `max-height: 560px`).
  - Fazer: no desktop, duas colunas — lista de peças à esquerda, "Build atual" fixa à direita
    (`position: sticky`) com total e avisos. No celular, barra inferior fixa com total e
    "Ver build". Remover a rolagem interna da lista.

- [x] **2.11 Nomes das etapas consistentes**
  - Onde: passos `#pcb-steps` ("CPU", "MB", "RAM", "GPU", "SSD", "PSU").
  - Fazer: usar os mesmos nomes do resto do app (Processador, Placa-mãe, Memória, Placa de vídeo,
    Armazenamento, Fonte). No lugar de "Selecionar", mostrar o item escolhido ou nada.

- [x] **2.12 Menos verde nos botões "Selecionar"**
  - Onde: itens do picker em `js/pc-builder.js:591`.
  - Fazer: linha inteira clicável com botão neutro; verde só no item já selecionado.

- [x] **2.13 Textos de ajuda mais curtos**
  - Onde: `build.html` — subtítulo, dica de compatibilidade e dica de builds salvas falam de
    `dados/decisoes.json` e `dados/exportacoes/`.
  - Fazer: uma frase por bloco, sem caminhos de arquivo; detalhes técnicos vão para o README.

### Geral (as três páginas)

- [x] **2.14 Botão "apagar tudo" fora do cabeçalho**
  - Onde: `#reset-all-btn` em `index.html`, `catalogo.html`, `build.html`; lógica em
    `js/app-chrome.js:41`.
  - Fazer: mover para o rodapé (ou aba "Backup e exportação"), como botão de texto vermelho; não
    deixar ação destrutiva com o mesmo peso visual do botão de tema.

- [x] **2.15 Identidade fixa no cabeçalho**
  - Onde: bloco `.brand` das três páginas — título e ícone mudam por página.
  - Fazer: nome e ícone do app fixos; a página atual é indicada só pela navegação.

- [x] **2.16 Cabeçalho comum num só lugar**
  - Onde: o cabeçalho e o rodapé estão copiados nas três páginas HTML.
  - Fazer: gerar cabeçalho/rodapé por JS (`js/app-chrome.js` já existe) para que as próximas
    mudanças sejam feitas uma vez só.

---

## Fase 3 — Identidade visual nova

Direção: **orçamento de balcão / etiqueta de preço**. A melhor build é desenhada como um orçamento
impresso; o resto da interface fica quieto.

- [x] **3.1 Paleta** ✅ grafite `#1C2230`, mesa `#E9EDF1`, papel branco, amarelo-etiqueta `#F2C230`
  (destaque e "marca-texto" do que foi editado), vermelho `#C8372D` só para o que ficou pior. Ação
  principal em grafite; verde só como estado de sucesso. Tema escuro equivalente (mesa `#10141C`,
  papel `#1A202C`). Cabeçalho vira uma faixa grafite com as abas sublinhadas em amarelo.
- [x] **3.2 Tipografia** ✅ Barlow (texto) + Barlow Semi Condensed (títulos e números), em
  `fonts/*.woff2` com a licença OFL ao lado; entram no `.spec` do Windows e no APK. (Atkinson
  Hyperlegible foi descartada: o zero cortado atrapalhava a leitura de preços.)
- [x] **3.3 Menos "kit SaaS"** ✅ sem caixa alta em rótulos, raios pequenos (papel, não cartão),
  painéis sem contorno sobre a mesa, filtros ativos em grafite sólido.
- [x] **3.4 Melhor build como orçamento** ✅ folha com borda picotada, etiqueta amarela, linhas
  categoria · peça · pontilhado · preço, total grande abaixo de traço duplo, comparação em
  marca-texto. "Outros orçamentos" em linhas com régua lateral e % negativo em vermelho. A "Build
  atual" da página Build usa a mesma folha.
- [x] **3.5 Ícone do app: "$" cortado** ✅ (no lugar da pena) — `assets/icon.svg` é a fonte do
  desenho: "$" amarelo de pontas retas, partido, metade de cima girando enquanto a lâmina passa da esquerda para a
  direita, lâmina de borda a borda afinando com rastros, estilhaços. Usado no cabeçalho;
  `assets/make_icon.py` e `assets/make_android_icons.py` rasterizam as mesmas coordenadas em Python
  puro (`icon.ico` e `mipmap-*`).
- [x] **3.6 Conferência final** ✅ 390px e 1366px, claro e escuro, três páginas e estado vazio;
  contraste AA dos textos (muted 6,3:1 e faint 5,5:1 no papel); varredura sem erros de JS.

---

## Fase 4 — Funcionalidades novas (opcional)

- [x] **4.1 Filtro por orçamento** ✅ barra "Orçamento" acima das builds: "Qualquer valor", três
  atalhos tirados dos próprios dados (quartis dos totais, arredondados a US$ 50) e um campo livre.
  `builder.js` agora também monta builds ancoradas na melhor peça de cada faixa de preço de cada
  categoria, então o filtro tem de onde escolher; sem nada que caiba, diz quanto custa a mais
  barata possível. A escolha fica salva.
- [x] **4.2 Comparar duas builds** ✅ botão "Comparar" no orçamento principal e em cada linha; com
  duas marcadas abre a comparação peça por peça (preço e pontos de desempenho de cada peça, que
  somam a diferença do total) e um resumo em uma frase. Barra no rodapé mostra a seleção.
- [x] **4.3 Histórico de preço** ✅ `appcore/price_history.py` grava `dados/historico.json` a
  cada coleta (últimas 12; a primeira coleta usa o products.json anterior como ponto de partida).
  `js/history.js` mostra "▼ 8%" / "▲ 5%" nas peças, no total das builds, nos destaques por
  categoria, na Database e na lista da página Build. "Apagar todos os dados" apaga o histórico.

---

## Fase 5 — Scraper e base de desempenho

Achados da avaliação de 16/12/2026 (testes com nomes de anúncio reais contra `spec_extractor.py` e
`data/benchmarks.json`).

- [x] **5.1 Coleta não pode apagar dados bons** ✅ `check_complete` recusa gravar (mensagem na tela, dados antigos intactos); `--allow-incomplete` no CLI; gravação atômica. Problema era: se a 1ª página de uma categoria falha (rede ou
  HTML mudado), a categoria vem vazia e o `products.json` é sobrescrito mesmo assim: todas as builds
  somem até a próxima coleta. Recusar gravar com categoria vazia ou muito menor que na coleta
  anterior; gravar o arquivo de forma atômica.
- [x] **5.2 Chipsets AM5 recentes** ✅ regex e base (X870/X870E/B850 AM5 DDR5 6000; B840 5600; Z370/H370/B365). Problema era: X870, X870E, B850 e B840 não eram reconhecidos (nem regex nem
  base): toda placa-mãe dessas ficava pendente. Faltavam também Z370, B365 e H370 na base.
- [x] **5.3 Velocidade de RAM sem "MHz"** ✅ aceita "MT/s" e o número logo após "DDRx"; descarta valores fora de 600–12000. Problema era: "DDR5 6000", "DDR4-3200" e "6000MT/s" ficavam sem
  velocidade (comum em DDR5).
- [x] **5.4 Nomes de CPU** ✅ chaves `core 5 120f` e `ryzen 5 pro 4650g`. Problema era: "Core 5 120F" (linha Core sem "Ultra") e Ryzen "PRO" (4650G) não
  geravam `model_key`.
- [x] **5.5 RTX 3050 6GB** ✅ vira `rtx 3050 6gb` quando o anúncio diz 6GB, com entrada própria na base. Problema era: era contada como a de 8GB (~20% mais fraca na prática).
- [x] **5.6 SSD Gen5** ✅ `nvme_gen5` (multiplicador 4,6), também na lista de interfaces da revisão. Problema era: não era diferenciado do Gen4.
- [x] **5.7 Base: peças de entrada que faltavam** ✅ 25 entradas novas, calibradas pelas vizinhas da própria base. A base do usuário recebe as novas ao abrir o app, sem perder edições (`paths.merge_new_benchmarks`). Problema era: GPUs RX 6500 XT, RX 6400, RX 550, GTX 1630,
  Arc A310, RTX 3050 6GB; CPUs Ryzen 5 5500X3D, 5600XT, 5500GT, 7400F, 9600, PRO 4650G, i5-14500,
  i5-12600, Core 5 120/120F, Ultra 5 225, Ultra 9 285.

