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

  const { el, elHtml, clear, icon, thumb, describeSpecs, openModal } = window.HWUi;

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
    const usd = el("div", "part-price-usd", HWFormat.fmtUsd(item.price_usd));
    const change = HWHistory.badge(item.priceChange);
    if (change) usd.prepend(change);
    right.appendChild(usd);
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
    const labels = build.anchorCategories.map((c) => CATEGORY_META[c].label);
    // com o filtro por orcamento, varias ancoras podem chegar as mesmas pecas:
    // listar as seis categorias nao diz nada e quebra o titulo em tres linhas
    if (labels.length > 2) return `Ancorada em ${labels[0]} e mais ${labels.length - 1} categorias`;
    return `Ancorada em ${labels.join(" + ")}`;
  }

  function buildSubtitle(build) {
    return [build.ramType ? `Plataforma ${build.ramType}` : null, `fonte de ${build.minWattage}W ou mais`]
      .filter(Boolean)
      .join(" · ");
  }

  function buildChange(build) {
    return HWHistory.totalChange(HWBuilder.CATEGORY_ORDER.map((c) => build.items[c]));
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

    const tag = el(
      "div",
      "price-tag",
      options.budget ? `Melhor até ${HWFormat.fmtUsd(options.budget).replace(",00", "")}` : "Melhor custo-benefício"
    );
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
    const totalBadge = HWHistory.badge(buildChange(best), "o total");
    if (totalBadge) {
      const line = el("div", "receipt-total-change");
      line.appendChild(totalBadge);
      line.appendChild(document.createTextNode(` desde a coleta anterior (era ${HWFormat.fmtUsd(buildChange(best).prev)})`));
      right.appendChild(line);
    }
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

    const actions = el("div", "receipt-actions");
    actions.appendChild(compareButton(best));
    card.appendChild(actions);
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
    const totalBox = metric("Total", HWFormat.fmtUsd(build.totalUsd));
    const totalBadge = HWHistory.badge(buildChange(build), "o total");
    if (totalBadge) {
      const extra = el("div", "metric-extra");
      extra.appendChild(totalBadge);
      totalBox.appendChild(extra);
    }
    nums.appendChild(totalBox);
    nums.appendChild(metric("Desempenho", HWFormat.fmtScore(build.performanceIndex)));
    nums.appendChild(metric("Por US$ 100", perHundred(build)));
    const diff = pctDiff(build.valueIndex, best.valueIndex);
    const vs = metric("Contra a melhor", diff === 0 ? "igual" : `${diff}%`);
    if (diff < 0) vs.classList.add("metric--worse");
    nums.appendChild(vs);
    summary.appendChild(nums);
    summary.appendChild(compareButton(build));
    row.appendChild(summary);

    const body = el("div", "alt-build-body");
    body.appendChild(partsList(build));
    const notes = notesBox(build);
    if (notes) body.appendChild(notes);
    row.appendChild(body);
    return row;
  }

  /* ------------------------------------------------- comparar builds ---- */

  /*
   * Ate duas builds marcadas com "Comparar". A chave e o conjunto de pecas
   * (e nao o numero da build), porque o numero muda com o filtro por
   * orcamento e com a ordenacao -- a selecao sobrevive a ambos.
   */
  const compare = { keys: [], builds: new Map(), buttons: new Map(), bar: null };

  function buildKey(build) {
    return HWBuilder.CATEGORY_ORDER.map((c) => build.items[c].url).join("|");
  }

  function compareButton(build) {
    const key = buildKey(build);
    compare.builds.set(key, build);
    const btn = el("button", "btn btn-sm compare-btn");
    btn.type = "button";
    btn.addEventListener("click", (e) => {
      // dentro do <summary> o clique tambem abriria/fecharia a linha
      e.preventDefault();
      e.stopPropagation();
      toggleCompare(key);
    });
    if (!compare.buttons.has(key)) compare.buttons.set(key, new Set());
    compare.buttons.get(key).add(btn);
    paintButton(btn, key);
    return btn;
  }

  function paintButton(btn, key) {
    const on = compare.keys.includes(key);
    btn.textContent = on ? "✓ Comparando" : "Comparar";
    btn.classList.toggle("btn-chosen", on);
    btn.setAttribute("aria-pressed", String(on));
  }

  function toggleCompare(key) {
    if (compare.keys.includes(key)) {
      compare.keys = compare.keys.filter((k) => k !== key);
    } else {
      compare.keys.push(key);
      // uma terceira marcada substitui a mais antiga
      if (compare.keys.length > 2) compare.keys.shift();
    }
    refreshCompare();
    if (compare.keys.length === 2) openComparison();
  }

  function refreshCompare() {
    compare.buttons.forEach((set, key) => {
      set.forEach((btn) => (btn.isConnected ? paintButton(btn, key) : set.delete(btn)));
    });
    renderCompareBar();
  }

  function label(build) {
    return `#${build.rank} · ${buildTitle(build)}`;
  }

  function renderCompareBar() {
    if (!compare.bar) {
      compare.bar = el("div", "compare-bar");
      compare.bar.setAttribute("role", "region");
      compare.bar.setAttribute("aria-label", "Comparação de builds");
      document.body.appendChild(compare.bar);
    }
    const bar = compare.bar;
    clear(bar);
    const chosen = compare.keys.map((k) => compare.builds.get(k)).filter(Boolean);
    bar.hidden = chosen.length === 0;
    if (!chosen.length) return;
    const text = el("span", "compare-bar-text");
    if (chosen.length === 1) {
      text.appendChild(el("b", null, `#${chosen[0].rank}`));
      text.appendChild(document.createTextNode(" marcada. Escolha outra build para comparar."));
    } else {
      text.appendChild(document.createTextNode("Comparando "));
      text.appendChild(el("b", null, `#${chosen[0].rank}`));
      text.appendChild(document.createTextNode(" e "));
      text.appendChild(el("b", null, `#${chosen[1].rank}`));
    }
    bar.appendChild(text);
    if (chosen.length === 2) {
      const open = el("button", "btn btn-sm btn-primary", "Ver comparação");
      open.type = "button";
      open.addEventListener("click", openComparison);
      bar.appendChild(open);
    }
    const reset = el("button", "btn btn-sm", "Limpar");
    reset.type = "button";
    reset.addEventListener("click", () => {
      compare.keys = [];
      refreshCompare();
    });
    bar.appendChild(reset);
  }

  function signed(value, fmt) {
    if (Math.abs(value) < 0.005) return "igual";
    return `${value > 0 ? "+" : "−"}${fmt(Math.abs(value))}`;
  }

  const fmtPts = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  /**
   * Lado a lado, peca por peca: o que muda de uma build para a outra, quanto
   * custa a mais ou a menos e quantos pontos de desempenho isso traz. Os
   * pontos de cada peca sao a contribuicao dela ao indice de desempenho da
   * build (builder.js/scoreBuild), entao a coluna soma exatamente a diferenca
   * de desempenho do total.
   */
  function openComparison() {
    const [a, b] = compare.keys.map((k) => compare.builds.get(k));
    if (!a || !b) return;
    openModal({
      title: "Comparar builds",
      subtitle: "Diferenças da segunda em relação à primeira.",
      render(body) {
        body.closest(".modal").classList.add("modal--wide");
        const table = el("div", "cmp-table");
        const head = el("div", "cmp-row cmp-row--head");
        head.appendChild(el("span", "cmp-cat", ""));
        head.appendChild(el("span", "cmp-col", label(a)));
        head.appendChild(el("span", "cmp-col", label(b)));
        head.appendChild(el("span", "cmp-diff", "Diferença"));
        table.appendChild(head);

        HWBuilder.CATEGORY_ORDER.forEach((cat) => {
          const pa = a.items[cat];
          const pb = b.items[cat];
          const same = pa.url === pb.url;
          const row = el("div", `cmp-row${same ? " cmp-row--same" : ""}`);
          row.appendChild(el("span", "cmp-cat", CATEGORY_META[cat].label));
          [pa, pb].forEach((p) => {
            const cell = el("span", "cmp-col");
            cell.appendChild(el("span", "cmp-name", HWFormat.displayName(p.name)));
            cell.appendChild(el("span", "cmp-price", HWFormat.fmtUsd(p.price_usd)));
            cell.title = p.name;
            row.appendChild(cell);
          });
          const diff = el("span", "cmp-diff");
          if (same) {
            diff.appendChild(el("span", "cmp-same", "mesma peça"));
          } else {
            const dPrice = pb.price_usd - pa.price_usd;
            const dPerf = b.perCategory[cat].contribution - a.perCategory[cat].contribution;
            diff.appendChild(el("span", `cmp-d ${dPrice > 0 ? "is-worse" : dPrice < 0 ? "is-better" : ""}`, signed(dPrice, HWFormat.fmtUsd)));
            diff.appendChild(el("span", `cmp-d ${dPerf > 0 ? "is-better" : dPerf < 0 ? "is-worse" : ""}`, `${signed(dPerf, fmtPts)} desemp.`));
          }
          row.appendChild(diff);
          table.appendChild(row);
        });

        const sums = [
          ["Total", (x) => x.totalUsd, HWFormat.fmtUsd, -1],
          ["Desempenho", (x) => x.performanceIndex, fmtPts, 1],
          ["Por US$ 100", (x) => x.valueIndex * 100, fmtPts, 1],
        ];
        sums.forEach(([name, get, fmt, better], i) => {
          const row = el("div", `cmp-row cmp-row--sum${i === 0 ? " cmp-row--first-sum" : ""}`);
          row.appendChild(el("span", "cmp-cat", name));
          row.appendChild(el("span", "cmp-col cmp-num", fmt(get(a))));
          row.appendChild(el("span", "cmp-col cmp-num", fmt(get(b))));
          const d = get(b) - get(a);
          const cls = Math.abs(d) < 0.005 ? "" : d * better > 0 ? "is-better" : "is-worse";
          row.appendChild(el("span", `cmp-diff cmp-d ${cls}`, signed(d, fmt)));
          table.appendChild(row);
        });
        body.appendChild(table);

        const pctValue = Math.round((b.valueIndex / a.valueIndex - 1) * 100);
        const pctPerf = Math.round((b.performanceIndex / a.performanceIndex - 1) * 100);
        const pctPrice = Math.round((b.totalUsd / a.totalUsd - 1) * 100);
        const summary =
          `A #${b.rank} custa ${Math.abs(pctPrice)}% ${pctPrice >= 0 ? "a mais" : "a menos"}, ` +
          `entrega ${Math.abs(pctPerf)}% ${pctPerf >= 0 ? "mais" : "menos"} desempenho e ` +
          (pctValue === 0 ? "tem o mesmo desempenho por dólar." : `${Math.abs(pctValue)}% ${pctValue > 0 ? "mais" : "menos"} desempenho por dólar.`);
        body.appendChild(el("p", "build-compare", summary));
      },
    });
  }

  const ALT_SORTS = [
    { key: "value", label: "Melhor custo-benefício", fn: (a, b) => b.valueIndex - a.valueIndex },
    { key: "price", label: "Menor preço", fn: (a, b) => a.totalUsd - b.totalUsd },
    { key: "perf", label: "Maior desempenho", fn: (a, b) => b.performanceIndex - a.performanceIndex },
  ];

  function renderBuilds(container, builds, options = {}) {
    clear(container);
    // botoes da renderizacao anterior saem do mapa; a selecao (por chave) fica
    compare.buttons.clear();
    queueMicrotask(refreshCompare);
    if (options.noData) {
      const empty = el("div", "empty-state");
      empty.appendChild(el("strong", null, "Ainda não há preços coletados"));
      empty.appendChild(el("div", null, 'Use "Coletar preços agora", acima, para montar as primeiras builds.'));
      container.appendChild(empty);
      return;
    }
    if (builds.length === 0 && options.budget) {
      const cheapest = (options.candidates || []).reduce((min, b) => Math.min(min, b.totalUsd), Infinity);
      const empty = el("div", "empty-state");
      empty.appendChild(el("strong", null, `Nenhuma build completa cabe em ${HWFormat.fmtUsd(options.budget)}`));
      if (Number.isFinite(cheapest)) {
        empty.appendChild(el("div", null, `A mais barata que dá para montar com os preços atuais custa ${HWFormat.fmtUsd(cheapest)}.`));
      }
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
        const change = HWHistory.badge(top.priceChange);
        if (change) price.prepend(change, " ");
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
