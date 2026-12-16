/**
 * Cabecalho e rodape comuns as tres paginas.
 *
 * Antes cada HTML carregava sua propria copia dos dois -- com titulo, icone e
 * texto diferentes por pagina, o que fazia o app perder a identidade a cada
 * clique na navegacao, e qualquer ajuste precisava ser repetido tres vezes.
 *
 * Carregado logo depois do <header id="site-header"> vazio, de forma
 * sincrona: o cabecalho e montado antes da primeira pintura, entao nao ha
 * salto de layout. O rodape fica abaixo da dobra e e montado depois, por
 * renderFooter() (chamado em app-chrome.js, que e quem liga os botoes dele).
 *
 * Os ids gerados aqui (theme-toggle, data-meta, open-data-folder,
 * check-update, app-version, reset-all-btn) sao os mesmos que os outros
 * modulos ja procuravam no HTML.
 */
(function () {
  const PAGES = [
    { key: "analise", href: "index.html", label: "Análise", title: "Builds recomendadas" },
    { key: "database", href: "catalogo.html", label: "Database", title: "Database" },
    { key: "build", href: "build.html", label: "Build", title: "Montar build" },
  ];

  const SVG = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

  const BRAND_ICON =
    `<svg ${SVG}><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/>` +
    '<path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>';

  const THEME_ICONS =
    `<svg class="icon-moon" ${SVG}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>` +
    `<svg class="icon-sun" ${SVG}><circle cx="12" cy="12" r="4"/>` +
    '<path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';

  function currentPage() {
    const key = document.body.dataset.page;
    return PAGES.find((p) => p.key === key) || PAGES[0];
  }

  function renderHeader(header) {
    const page = currentPage();
    const nav = PAGES.map(
      (p) =>
        `<a href="${p.href}"${p.key === page.key ? ' class="active" aria-current="page"' : ""}>${p.label}</a>`
    ).join("");

    header.innerHTML = `
      <div class="header-inner">
        <div class="brand-row">
          <a class="brand" href="index.html">
            <span class="brand-mark">${BRAND_ICON}</span>
            <span class="brand-text">
              <span class="brand-name">HardwareScrapper</span>
              <span class="brand-sub">Builds de custo-benefício do Comprasparaguai</span>
            </span>
          </a>
          <div class="header-actions">
            <nav class="site-nav" aria-label="Seções">${nav}</nav>
            <button id="theme-toggle" class="theme-toggle" type="button" aria-label="Alternar tema">${THEME_ICONS}</button>
          </div>
        </div>
        <div class="data-meta-row">
          <p class="data-meta" id="data-meta">Carregando dados…</p>
        </div>
      </div>`;

    // um h1 por pagina para leitores de tela; visualmente a pagina atual ja
    // esta marcada na navegacao
    const h1 = document.createElement("h1");
    h1.className = "visually-hidden";
    h1.textContent = page.title;
    header.appendChild(h1);
  }

  function renderFooter() {
    const footer = document.getElementById("site-footer");
    if (!footer || footer.dataset.ready) return;
    footer.dataset.ready = "1";
    footer.innerHTML = `
      <p>
        Tudo o que você coleta e corrige fica na pasta <code>dados/</code>, ao lado do app.
        Copiar a pasta leva tudo junto. O app só usa a internet para coletar preços e procurar
        atualizações.
      </p>
      <p class="footer-actions">
        <button id="open-data-folder" class="btn btn-ghost btn-sm" type="button" hidden>Abrir pasta de dados</button>
        <span id="app-version" class="footer-version"></span>
        <button id="check-update" class="btn btn-ghost btn-sm" type="button" hidden>Buscar atualizações</button>
        <button id="reset-all-btn" class="btn btn-danger-ghost btn-sm" type="button" hidden>Apagar todos os dados</button>
      </p>`;
  }

  const header = document.getElementById("site-header");
  if (header) {
    renderHeader(header);
    // altura real do cabecalho fixo, para o que gruda logo abaixo dele (a
    // build atual na pagina Build) nao ficar escondido atras
    const syncHeight = () =>
      document.documentElement.style.setProperty("--header-h", `${header.offsetHeight}px`);
    syncHeight();
    if (window.ResizeObserver) new ResizeObserver(syncHeight).observe(header);
  }

  window.HWLayout = { renderFooter, PAGES };
})();
