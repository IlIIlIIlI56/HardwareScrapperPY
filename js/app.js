/**
 * Orquestracao da pagina de builds: carrega os JSONs locais (produtos raspados
 * + base de benchmarks), aplica as decisoes salvas na Database, roda o
 * pipeline de pontuacao e montagem, e manda tudo para render.js exibir.
 * Nenhuma etapa aqui e manual -- e o codigo que escolhe as pecas TOP de cada
 * categoria e monta as builds.
 */
(function () {
  const DATA_DIR = "./data";

  async function loadJson(path) {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) throw new Error(`Falha ao carregar ${path}: HTTP ${res.status}`);
    return res.json();
  }

  function groupByCategory(products) {
    const groups = {};
    for (const cat of HWBuilder.CATEGORY_ORDER) groups[cat] = [];
    for (const p of products) {
      if (groups[p.category]) groups[p.category].push(p);
    }
    return groups;
  }

  async function main() {
    HWUi.initThemeToggleAndNav();

    const statusEl = document.getElementById("status-panel");
    const topStripEl = document.getElementById("top-strip");
    const buildsEl = document.getElementById("builds-container");
    const metaEl = document.getElementById("data-meta");

    const statusLines = [{ text: "Carregando dados/products.json e dados/benchmarks.json...", level: "info" }];
    HWRender.renderStatus(statusEl, statusLines);

    let productsData, benchmarks;
    try {
      [productsData, benchmarks] = await Promise.all([
        loadJson(`${DATA_DIR}/products.json`),
        loadJson(`${DATA_DIR}/benchmarks.json`),
      ]);
    } catch (err) {
      statusLines.push({ text: `Erro: ${err.message}`, level: "error" });
      statusLines.push({
        text: 'Rode a coleta primeiro — use o botão "Coletar preços agora" no topo desta página.',
        level: "warn",
      });
      HWRender.renderStatus(statusEl, statusLines);
      metaEl.textContent = HWFormat.fmtDataMeta(null);
      return;
    }

    statusLines.push({
      text: `${productsData.total_products} produtos carregados (coleta de ${HWFormat.fmtDate(productsData.scraped_at)}).`,
      level: "ok",
    });

    metaEl.textContent = HWFormat.fmtDataMeta(productsData);

    const changed = await HWHistory.annotate(productsData, DATA_DIR);
    if (HWHistory.previousAt()) {
      statusLines.push({
        text: `Histórico de preços: ${changed} produtos mudaram de preço desde a coleta de ${HWFormat.fmtDate(HWHistory.previousAt())}.`,
        level: "info",
      });
    }

    const { added, ignored } = HWOverrides.overrideCounts();
    if (added || ignored) {
      statusLines.push({
        text: `Decisões manuais aplicadas: ${added} revisados, ${ignored} ignorados.`,
        level: "info",
      });
    }

    const bench = HWOverrides.benchmarkCounts();
    if (bench.total) {
      const bits = [];
      if (bench.cpu + bench.gpu + bench.chipsets) bits.push(`${bench.cpu + bench.gpu + bench.chipsets} entradas`);
      if (bench.aliases) bits.push(`${bench.aliases} apelidos`);
      if (bench.tuning) bits.push(`${bench.tuning} ajustes de parâmetro`);
      statusLines.push({ text: `Base de performance estendida pelo usuário: ${bits.join(", ")}.`, level: "info" });
    }
    const effectiveBenchmarks = HWOverrides.applyBenchmarkOverrides(benchmarks);

    const workingProducts = HWOverrides.applyOverridesToProducts(productsData.products);
    const rawByCategory = groupByCategory(workingProducts);
    const scoredByCategory = {};
    for (const cat of HWBuilder.CATEGORY_ORDER) {
      const scored = HWScoring.scoreProducts(cat, rawByCategory[cat], effectiveBenchmarks);
      scoredByCategory[cat] = scored.filter((p) => p.scored);
      const label = HWRender.CATEGORY_META[cat].label;
      const pct = scored.length ? Math.round((scoredByCategory[cat].length / scored.length) * 100) : 0;
      statusLines.push({
        text: `${label}: ${scoredByCategory[cat].length}/${scored.length} produtos pontuados (${pct}%).`,
        level: scoredByCategory[cat].length === 0 ? "warn" : "info",
      });
    }
    HWRender.renderStatus(statusEl, statusLines);

    // primeira abertura: nada coletado ainda. Seis caixas "sem dados" e um
    // aviso de "nenhuma build completa" so repetiriam o que o painel de
    // coleta, no topo, ja diz.
    if (!productsData.total_products) {
      const topPanel = document.getElementById("top-strip-panel");
      if (topPanel) topPanel.hidden = true;
      HWRender.renderBuilds(buildsEl, [], { noData: true });
      return;
    }

    const emptyCats = HWBuilder.CATEGORY_ORDER.filter((cat) => scoredByCategory[cat].length === 0);
    if (emptyCats.length) {
      statusLines.push({
        text: `Sem produtos pontuáveis em: ${emptyCats.map((c) => HWRender.CATEGORY_META[c].label).join(", ")}. Uma build precisa das seis categorias — verifique se a coleta cobriu todas.`,
        level: "error",
      });
      HWRender.renderStatus(statusEl, statusLines);
      HWRender.renderTopStrip(topStripEl, {});
      HWRender.renderBuilds(buildsEl, []);
      return;
    }

    const { tops, builds, candidates } = HWBuilder.buildAllOptions(scoredByCategory, effectiveBenchmarks);
    HWRender.renderTopStrip(topStripEl, tops);

    statusLines.push({
      text: `${builds.length} builds montadas e ranqueadas por índice de custo-benefício.`,
      level: "ok",
    });
    HWRender.renderStatus(statusEl, statusLines);
    initBudget(builds, candidates, (list, budget) =>
      HWRender.renderBuilds(buildsEl, list, { pricesAt: productsData.scraped_at, budget, candidates })
    );
  }

  /* ---------------------------------------------- filtro por orcamento ---- */

  const BUDGET_KEY = "hw-budget-v1";

  function roundTo(value, step) {
    return Math.max(step, Math.round(value / step) * step);
  }

  /**
   * Atalhos de orcamento tirados dos proprios dados (quartis dos totais das
   * builds possiveis), arredondados a US$ 50: valores fixos como "US$ 500"
   * podiam nao ter build nenhuma, ou ter todas.
   */
  function budgetPresets(candidates) {
    const totals = candidates.map((b) => b.totalUsd).sort((a, b) => a - b);
    if (totals.length < 4) return [];
    const at = (q) => totals[Math.min(totals.length - 1, Math.floor(q * totals.length))];
    return [...new Set([0.25, 0.5, 0.75].map((q) => roundTo(at(q), 50)))];
  }

  function initBudget(builds, candidates, draw) {
    const bar = document.getElementById("budget-bar");
    const { el, clear } = HWUi;
    let budget = HWStore.get(BUDGET_KEY, null);
    if (!(budget > 0)) budget = null;

    const presets = budgetPresets(candidates);
    const cheapest = candidates.reduce((min, b) => Math.min(min, b.totalUsd), Infinity);

    function apply(value, { fromInput = false } = {}) {
      budget = value > 0 ? value : null;
      try {
        HWStore.set(BUDGET_KEY, budget);
      } catch (_err) {
        // sem onde gravar: o filtro vale so ate fechar a pagina
      }
      render(fromInput);
      draw(budget ? HWBuilder.buildsWithinBudget(candidates, budget) : builds, budget);
    }

    let input;
    function render(keepInput) {
      if (keepInput && input) {
        bar.querySelectorAll(".chip-btn").forEach((b) => {
          const v = Number(b.dataset.value) || null;
          b.classList.toggle("active", v === budget);
          b.setAttribute("aria-pressed", String(v === budget));
        });
        return;
      }
      clear(bar);
      bar.appendChild(el("span", "budget-label", "Orçamento"));
      const chips = el("div", "chip-group");
      const chip = (label, value) => {
        const b = el("button", `chip-btn${value === budget ? " active" : ""}`, label);
        b.type = "button";
        b.dataset.value = value || "";
        b.setAttribute("aria-pressed", String(value === budget));
        b.addEventListener("click", () => apply(value));
        chips.appendChild(b);
      };
      chip("Qualquer valor", null);
      presets.forEach((v) => chip(`até ${HWFormat.fmtUsd(v).replace(",00", "")}`, v));
      bar.appendChild(chips);

      const custom = el("label", "budget-custom");
      custom.appendChild(el("span", null, "até US$"));
      input = el("input", "budget-input");
      input.type = "number";
      input.min = "0";
      input.step = "50";
      input.inputMode = "numeric";
      input.placeholder = "valor";
      input.setAttribute("aria-label", "Orçamento máximo em dólares");
      if (budget && !presets.includes(budget)) input.value = budget;
      input.addEventListener(
        "input",
        HWUi.debounce(() => apply(Number(input.value), { fromInput: true }), 350)
      );
      custom.appendChild(input);
      bar.appendChild(custom);

      if (Number.isFinite(cheapest)) {
        bar.appendChild(el("span", "budget-range", `a build mais barata possível custa ${HWFormat.fmtUsd(cheapest)}`));
      }
    }

    bar.hidden = false;
    apply(budget);
  }

  main().catch((err) => {
    console.error(err);
    const statusEl = document.getElementById("status-panel");
    if (statusEl) HWRender.renderStatus(statusEl, [{ text: `Erro inesperado: ${err.message}`, level: "error" }]);
  });
})();
