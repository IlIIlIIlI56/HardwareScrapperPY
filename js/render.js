/**
 * Renderizacao em DOM das builds calculadas. Nao ha nenhum passo manual aqui:
 * este modulo apenas exibe o que builder.js decidiu.
 */

/*
 * Todo o arquivo vive dentro de uma IIFE: os scripts sao classicos (sem
 * type="module") e dividem um unico escopo global de pagina, entao um
 * `const el = ...` aqui colidiria com o mesmo nome em outro arquivo carregado
 * na mesma pagina. So `window.HWRender` sai daqui.
 */
(function () {
  const CATEGORY_META = {
    cpu: { label: "Processador", short: "CPU" },
    motherboard: { label: "Placa-Mãe", short: "MB" },
    ram: { label: "Memória RAM", short: "RAM" },
    gpu: { label: "Placa de Vídeo", short: "GPU" },
    psu: { label: "Fonte", short: "PSU" },
    storage: { label: "Armazenamento", short: "SSD" },
  };

  const { el, elHtml, clear, icon, thumb, describeSpecs } = window.HWUi;

  function renderStatus(container, lines) {
    clear(container);
    const list = el("ul", "status-log");
    lines.forEach((line) => {
      list.appendChild(el("li", `status-line status-${line.level || "info"}`, line.text));
    });
    container.appendChild(list);
  }

  /**
   * Linha de orcamento: categoria | peca (com o pontilhado ate o preco) | preco.
   * O pontilhado e o da nota de balcao: liga o nome ao valor quando a linha e
   * larga, e e o que faz a lista se ler como orcamento e nao como tabela.
   */
  function renderPartRow(category, item) {
    const meta = CATEGORY_META[category];
    const row = el("a", "part-row");
    row.href = item.url;
    row.target = "_blank";
    row.rel = "noopener noreferrer";
    row.title = item.name;

    const categoryLine = el("div", "part-category", meta.label);
    if (item.manuallyAdded) categoryLine.appendChild(el("span", "part-manual-tag", "revisado"));
    row.appendChild(categoryLine);

    const main = el("div", "part-left");
    main.appendChild(thumb(item, "thumb--sm"));
    const info = el("div", "part-info");
    // a categoria ja esta na coluna ao lado: o nome sai sem o prefixo repetido
    info.appendChild(el("div", "part-name", HWFormat.displayName(item.name)));
    // as specs relevantes ficam visiveis na linha da peca: sem elas, comparar
    // duas builds exigia abrir os seis anuncios de cada uma numa aba nova.
    const specs = describeSpecs(category, item.specs);
    if (specs) info.appendChild(el("div", "part-specs", specs));
    main.appendChild(info);
    main.appendChild(el("span", "part-leader"));
    row.appendChild(main);

    const right = el("div", "part-right");
    right.appendChild(el("div", "part-price-usd", HWFormat.fmtUsd(item.price_usd)));
    if (item.price_brl) right.appendChild(el("div", "part-price-brl", HWFormat.fmtBrl(item.price_brl)));
    row.appendChild(right);
    return row;
  }

  function metric(label, value, extra) {
    const box = el("div", "metric");
    box.appendChild(el("div", "metric-label", label));
    box.appendChild(el("div", "metric-value", value));
    if (extra) box.appendChild(el("div", "metric-extra", extra));
    return box;
  }

  /**
   * "Indice de valor 0,098" nao dizia nada a quem le. Desempenho por US$ 100
   * e o mesmo numero numa escala que da para imaginar, e a comparacao com a
   * melhor build diz se a diferenca importa.
   */
  function perHundred(build) {
    return (build.valueIndex * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }

  function pctDiff(a, b) {
    return Math.round((a / b - 1) * 100);
  }

  function buildTitle(build) {
    const anchorLabels = build.anchorCategories.map((c) => CATEGORY_META[c].label).join(" + ");
    return `Ancorada em ${anchorLabels}`;
  }

  function buildSubtitle(build) {
    return [build.ramType ? `Plataforma ${build.ramType}` : null, `fonte de ${build.minWattage}W ou mais`]
      .filter(Boolean)
      .join(" · ");
  }

  function partsList(build) {
    const list = el("div", "parts-list");
    HWBuilder.CATEGORY_ORDER.forEach((cat) => list.appendChild(renderPartRow(cat, build.items[cat])));
    return list;
  }

  function notesBox(build) {
    if (!build.notes || !build.notes.length) return null;
    const box = el("div", "build-notes");
    build.notes.forEach((n) => {
      const note = elHtml("div", "build-note", icon("alert"));
      note.appendChild(el("span", null, n));
      box.appendChild(note);
    });
    return box;
  }

  function fmtShortDate(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const date = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    return `${date}, ${time}`;
  }

  /**
   * A melhor build e apresentada como um orcamento de balcao: folha com a
   * borda picotada, etiqueta amarela, as seis linhas com pontilhado, e o
   * total grande embaixo de um traco duplo.
   */
  function renderBestCard(best, runnerUp, options) {
    const card = el("article", "build-card build-card--best receipt");

    const tag = el("div", "price-tag", "Melhor custo-benefício");
    card.appendChild(tag);

    const when = fmtShortDate(options.pricesAt);
    card.appendChild(el("div", "receipt-kicker", when ? `Orçamento nº 1 · preços de ${when}` : "Orçamento nº 1"));
    card.appendChild(el("h3", "receipt-title", buildTitle(best)));
    card.appendChild(el("div", "build-subtitle", buildSubtitle(best)));

    card.appendChild(partsList(best));

    const total = el("div", "receipt-total");
    const left = el("div", "receipt-total-left");
    left.appendChild(el("div", "receipt-total-label", "Total"));
    const stats = el("div", "receipt-stats");
    const stat = (value, label) => {
      const s = el("span", "receipt-stat");
      s.appendChild(el("b", null, value));
      s.appendChild(document.createTextNode(` ${label}`));
      return s;
    };
    stats.appendChild(stat(HWFormat.fmtScore(best.performanceIndex), "de desempenho"));
    stats.appendChild(stat(perHundred(best), "por US$ 100"));
    left.appendChild(stats);
    total.appendChild(left);
    const right = el("div", "receipt-total-right");
    right.appendChild(el("div", "receipt-total-usd", HWFormat.fmtUsd(best.totalUsd)));
    if (best.totalBrl) right.appendChild(el("div", "receipt-total-brl", HWFormat.fmtBrl(best.totalBrl)));
    total.appendChild(right);
    card.appendChild(total);

    if (runnerUp) {
      const diff = pctDiff(best.valueIndex, runnerUp.valueIndex);
      card.appendChild(
        el(
          "p",
          "build-compare",
          diff > 0
            ? `Entrega ${diff}% mais desempenho por dólar que a segunda colocada.`
            : "Empatada em desempenho por dólar com a segunda colocada."
        )
      );
    }

    const notes = notesBox(best);
    if (notes) card.appendChild(notes);
    return card;
  }

  /**
   * As outras builds viram linhas comparaveis (total, desempenho, desempenho
   * por US$ 100, distancia para a melhor) que abrem para mostrar as pecas.
   * Antes eram cards iguais em tres colunas estreitas, que cortavam os nomes
   * e obrigavam a ler seis pecas para comparar dois numeros.
   */
  function renderAltRow(build, best) {
    const row = el("details", "alt-build");
    const summary = el("summary", "alt-build-summary");

    const head = el("div", "alt-build-head");
    head.appendChild(el("span", "build-rank", `#${build.rank}`));
    const titleWrap = el("div", "build-title-wrap");
    titleWrap.appendChild(el("div", "build-title", buildTitle(build)));
    titleWrap.appendChild(el("div", "build-subtitle", buildSubtitle(build)));
    head.appendChild(titleWrap);
    summary.appendChild(head);

    const nums = el("div", "alt-build-nums");
    nums.appendChild(metric("Total", HWFormat.fmtUsd(build.totalUsd)));
    nums.appendChild(metric("Desempenho", HWFormat.fmtScore(build.performanceIndex)));
    nums.appendChild(metric("Por US$ 100", perHundred(build)));
    const diff = pctDiff(build.valueIndex, best.valueIndex);
    const vs = metric("Contra a melhor", diff === 0 ? "igual" : `${diff}%`);
    if (diff < 0) vs.classList.add("metric--worse");
    nums.appendChild(vs);
    summary.appendChild(nums);
    row.appendChild(summary);

    const body = el("div", "alt-build-body");
    body.appendChild(partsList(build));
    const notes = notesBox(build);
    if (notes) body.appendChild(notes);
    row.appendChild(body);
    return row;
  }

  const ALT_SORTS = [
    { key: "value", label: "Melhor custo-benefício", fn: (a, b) => b.valueIndex - a.valueIndex },
    { key: "price", label: "Menor preço", fn: (a, b) => a.totalUsd - b.totalUsd },
    { key: "perf", label: "Maior desempenho", fn: (a, b) => b.performanceIndex - a.performanceIndex },
  ];

  function renderBuilds(container, builds, options = {}) {
    clear(container);
    if (options.noData) {
      const empty = el("div", "empty-state");
      empty.appendChild(el("strong", null, "Ainda não há preços coletados"));
      empty.appendChild(el("div", null, 'Use "Coletar preços agora", acima, para montar as primeiras builds.'));
      container.appendChild(empty);
      return;
    }
    if (builds.length === 0) {
      const empty = el("div", "empty-state");
      empty.appendChild(el("strong", null, "Nenhuma build completa com os dados atuais"));
      empty.appendChild(el("div", null, "Atualize os preços para trazer mais produtos, ou corrija itens pendentes na Database."));
      container.appendChild(empty);
      return;
    }

    const [best, ...rest] = builds;
    container.appendChild(renderBestCard(best, rest[0], options));
    if (!rest.length) return;

    const altHead = el("div", "alt-builds-head");
    altHead.appendChild(el("h3", null, "Outros orçamentos"));
    const sortLabel = el("label", "alt-sort");
    sortLabel.appendChild(document.createTextNode("Ordenar por "));
    const select = el("select", "select-inline");
    ALT_SORTS.forEach((o) => {
      const opt = el("option", null, o.label);
      opt.value = o.key;
      select.appendChild(opt);
    });
    sortLabel.appendChild(select);
    altHead.appendChild(sortLabel);
    container.appendChild(altHead);

    const list = el("div", "alt-builds");
    const draw = () => {
      clear(list);
      const sort = ALT_SORTS.find((o) => o.key === select.value) || ALT_SORTS[0];
      [...rest].sort(sort.fn).forEach((b) => list.appendChild(renderAltRow(b, best)));
    };
    select.addEventListener("change", draw);
    draw();
    container.appendChild(list);
  }

  function renderTopStrip(container, tops) {
    clear(container);
    HWBuilder.CATEGORY_ORDER.forEach((cat) => {
      const top = tops[cat];
      const meta = CATEGORY_META[cat];

      // o card so vira link quando ha um produto de verdade por tras
      const box = top ? el("a", "top-chip") : el("div", "top-chip");
      if (top) {
        box.href = top.url;
        box.target = "_blank";
        box.rel = "noopener noreferrer";
        box.title = top.name;
        box.appendChild(thumb(top, "thumb--sm"));
      }

      const body = el("div", "top-chip-body");
      body.appendChild(el("div", "top-chip-label", meta.label));
      if (top) {
        body.appendChild(el("div", "top-chip-name", HWFormat.displayName(top.name)));
        const price = el("div", "top-chip-price", `${HWFormat.fmtUsd(top.price_usd)} · ${HWFormat.fmtValueRank(top)}`);
        price.title = HWFormat.valueRatioTitle(top);
        body.appendChild(price);
      } else {
        body.appendChild(el("div", "top-chip-name muted", "sem dados suficientes"));
      }
      box.appendChild(body);
      container.appendChild(box);
    });
  }

  window.HWRender = { renderStatus, renderBuilds, renderTopStrip, CATEGORY_META };
})();
