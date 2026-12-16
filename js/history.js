/**
 * Historico de precos (dados/historico.json, gravado a cada coleta por
 * appcore/price_history.py): quanto cada peca, e cada build, subiu ou caiu
 * desde a coleta anterior.
 *
 * annotate() marca os produtos carregados de products.json com
 * `priceChange = { prev, pct, prevAt }` -- prev e o preco na coleta anterior.
 * Como overrides.js e scoring.js copiam os produtos com spread, a marca segue
 * junto ate as builds sem precisar passar por eles.
 *
 * Sem historico (primeira coleta, fora do app, arquivo apagado) nada e
 * marcado e nenhum selo aparece: a tela fica exatamente como era.
 */
(function () {
  const { el } = window.HWUi;

  // variacao menor que isto e arredondamento de cambio, nao mudanca de preco
  const MIN_PCT = 1;

  let previousAt = null;

  async function load(dataDir) {
    try {
      const res = await fetch(`${dataDir}/historico.json`, { cache: "no-store" });
      if (!res.ok) return null;
      return await res.json();
    } catch (_err) {
      return null;
    }
  }

  /** Marca cada produto com a variacao desde a coleta anterior. Devolve quantos mudaram. */
  async function annotate(productsData, dataDir = "./data") {
    previousAt = null;
    if (!productsData || !productsData.products || !productsData.scraped_at) return 0;
    const history = await load(dataDir);
    if (!history || !Array.isArray(history.scrapes) || !history.prices) return 0;

    const idx = history.scrapes.indexOf(productsData.scraped_at);
    if (idx < 1) return 0;
    previousAt = history.scrapes[idx - 1];

    let changed = 0;
    for (const p of productsData.products) {
      const series = history.prices[p.url];
      const prev = series ? series[idx - 1] : null;
      if (prev == null || !p.price_usd) continue;
      const pct = (p.price_usd / prev - 1) * 100;
      p.priceChange = { prev, pct, prevAt: previousAt };
      if (Math.abs(pct) >= MIN_PCT) changed++;
    }
    return changed;
  }

  function shortDate(iso) {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  }

  /**
   * Selo "▼ 8%" (caiu, verde) ou "▲ 5%" (subiu, vermelho). null quando nao ha
   * coleta anterior para comparar ou a variacao e desprezivel.
   */
  function badge(change, subject = "o preço") {
    if (!change || Math.abs(change.pct) < MIN_PCT) return null;
    const down = change.pct < 0;
    const pct = Math.round(Math.abs(change.pct));
    const node = el("span", `price-change price-change--${down ? "down" : "up"}`, `${down ? "▼" : "▲"} ${pct || "<1"}%`);
    const verb = down ? "caiu" : "subiu";
    node.title = `${subject[0].toUpperCase()}${subject.slice(1)} ${verb} ${pct}% desde a coleta de ${shortDate(change.prevAt)} (era ${HWFormat.fmtUsd(change.prev)}).`;
    return node;
  }

  /**
   * Variacao do total de um conjunto de pecas. So existe se TODAS tinham
   * preco na coleta anterior: somar so parte delas daria uma comparacao falsa.
   */
  function totalChange(items) {
    if (!items.length || items.some((p) => !p.priceChange)) return null;
    const prev = items.reduce((sum, p) => sum + p.priceChange.prev, 0);
    const now = items.reduce((sum, p) => sum + p.price_usd, 0);
    return { prev, pct: (now / prev - 1) * 100, prevAt: items[0].priceChange.prevAt };
  }

  window.HWHistory = { annotate, badge, totalChange, previousAt: () => previousAt };
})();
