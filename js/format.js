/**
 * Formatacao compartilhada entre as paginas de builds e de base de dados.
 * Envolvida numa IIFE de proposito: scripts classicos (sem type="module")
 * compartilham um unico escopo global de pagina, entao qualquer
 * `function nome(...)` aqui declarada global colidiria (SyntaxError) com um
 * `const { nome } = ...` feito em outro arquivo -- ja aconteceu uma vez entre
 * este arquivo e render.js. Mantendo tudo dentro da IIFE, o unico nome exposto
 * globalmente e `window.HWFormat`.
 */
(function () {
  const PT = "pt-BR";

  function fmtUsd(v) {
    return v == null ? "--" : `US$ ${v.toLocaleString(PT, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function fmtBrl(v) {
    return v == null || v === 0 ? "" : `R$ ${v.toLocaleString(PT, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function fmtInt(v) {
    return v == null ? "--" : Math.round(v).toLocaleString(PT);
  }

  /**
   * Numero com casas decimais adaptativas. Os scores desta ferramenta variam
   * de ~0.3 (indice de valor de uma GPU cara) a ~40000 (PassMark de um CPU de
   * ponta) -- uma casa fixa deixaria metade da escala ilegivel, entao a
   * precisao acompanha a magnitude.
   */
  function fmtScore(v) {
    if (v == null || Number.isNaN(v)) return "--";
    const abs = Math.abs(v);
    if (abs >= 1000) return Math.round(v).toLocaleString(PT);
    if (abs >= 10) return v.toLocaleString(PT, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return v.toLocaleString(PT, { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  }

  function fmtDate(iso) {
    if (!iso) return "--";
    try {
      return new Date(iso).toLocaleString(PT, { dateStyle: "short", timeStyle: "short" });
    } catch {
      return String(iso);
    }
  }

  function fmtBytes(n) {
    if (n == null) return "--";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  /**
   * "top 10% em custo-benefício" -- ver annotateValueRank em scoring.js. Da
   * metade para baixo o percentual vira elogio involuntario ("top 100%"), entao
   * ali a frase so diz que esta abaixo da media.
   */
  function fmtValueRank(p) {
    if (!p || p.valueTopPct == null) return "";
    if (p.valueTopPct > 50) return "custo-benefício abaixo da média";
    return `top ${p.valueTopPct}% em custo-benefício`;
  }

  /** Dica com o numero cru, para quem quer conferir a conta. */
  function valueRatioTitle(p) {
    if (!p || p.valueRatio == null) return "";
    return `${fmtScore(p.valueRatio)} de desempenho por US$ — ${p.valueRank}º de sua categoria`;
  }

  // prefixos de categoria que os anuncios repetem no inicio do nome
  // ("Processador AMD Ryzen 5..."): a categoria ja aparece na tela ao lado do
  // nome, entao exibi-los so empurra o modelo para fora da linha. "SSD" e
  // "HD" ficam -- dizem o tipo da peca, nao so a categoria.
  const NAME_PREFIX = /^(processador|placa[\s-]*m[ãa]e|mem[óo]ria(\s+ram)?|placa\s+de\s+v[íi]deo|fonte(\s+de\s+alimenta[çc][ãa]o)?)\s*[:\-–]?\s+/i;

  /** Nome do produto para exibicao, sem o prefixo da categoria. */
  function displayName(name) {
    const s = String(name || "");
    const stripped = s.replace(NAME_PREFIX, "");
    return stripped.length >= 3 ? stripped : s;
  }

  /** Linha de status dos dados no cabecalho, igual nas tres paginas. */
  function fmtDataMeta(productsData) {
    if (!productsData || !productsData.total_products) return "Nenhum preço coletado ainda.";
    return `Preços de ${fmtDate(productsData.scraped_at)} · ${fmtInt(productsData.total_products)} produtos`;
  }

  window.HWFormat = { fmtUsd, fmtBrl, fmtInt, fmtScore, fmtDate, fmtBytes, fmtDataMeta, fmtValueRank, valueRatioTitle, displayName };
})();
