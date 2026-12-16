/**
 * Painel "Coleta de dados" da pagina de builds.
 *
 * A coleta roda numa thread do proprio processo do aplicativo
 * (appcore/scrape_job.py) e este modulo so a comanda e mostra o progresso.
 * Antes ele falava com um segundo servidor Python, em porta fixa, que o
 * usuario tinha que lembrar de iniciar num terminal separado -- dai todo o
 * codigo que existia aqui para detectar "servidor nao encontrado" e ensinar o
 * comando certo. Dentro do app isso nao pode acontecer: se a pagina carregou,
 * o Python que raspa esta rodando.
 *
 * O que sobrou de logica real:
 *
 *   - "Coletar precos agora" na primeira vez, num painel no topo da pagina;
 *     depois que ja existem dados o painel some e a coleta vira so um botao
 *     "Atualizar precos" (com confirmacao) ao lado da data dos precos, no
 *     cabecalho -- a pagina e sobre as builds, nao sobre a coleta. O painel
 *     volta enquanto a coleta roda e quando ela termina com erro;
 *   - "Cancelar", que nao existia. Uma coleta completa sao centenas de
 *     requisicoes e alguns minutos, e desistir no meio exigia fechar o
 *     terminal;
 *   - o baseline de `started_at`, que continua necessario: sem ele o primeiro
 *     /api/status depois do clique pode devolver o resultado da coleta
 *     ANTERIOR, e o polling recarregaria a pagina achando que a nova ja
 *     terminou.
 */
(function () {
  const POLL_INTERVAL_MS = 1200;
  // Caminho de URL, nao de disco: o servidor do app mapeia /data/ para a
  // pasta dados/ do usuario (ver appcore/server.py).
  const DATA_PRODUCTS_PATH = "/data/products.json";
  const LOG_LINES = 14;

  let pollHandle = null;

  /**
   * Ja existem dados coletados? Checado no arquivo, e nao no estado em memoria
   * do processo -- este ultimo zera quando o app e reaberto, e o rotulo do
   * botao ficaria dizendo "Coletar dados agora" sobre uma base cheia.
   */
  async function hasExistingData() {
    try {
      const res = await fetch(DATA_PRODUCTS_PATH, { cache: "no-store" });
      if (!res.ok) return false;
      const data = await res.json();
      return (data.total_products || 0) > 0;
    } catch {
      return false;
    }
  }

  const idleLabel = (hasData) => (hasData ? "Atualizar preços" : "Coletar preços agora");

  async function fetchStatus() {
    const state = await HWApp.api("/api/status");
    return state && state.ok ? state : null;
  }

  function setIndicator(refs, text, modifier) {
    refs.indicator.textContent = text;
    refs.indicator.className = modifier ? `scrape-indicator scrape-indicator--${modifier}` : "scrape-indicator";
  }

  function showLog(refs, state) {
    const lines = state.log || [];
    refs.log.hidden = lines.length === 0;
    refs.log.textContent = lines.slice(-LOG_LINES).join("\n");
    refs.log.scrollTop = refs.log.scrollHeight;
  }

  function renderIdle(refs, hasData) {
    refs.panel.hidden = hasData;
    refs.quick.hidden = !hasData;
    refs.btn.disabled = false;
    refs.btn.textContent = idleLabel(hasData);
    refs.cancel.hidden = true;
    setIndicator(refs, "", null);
    refs.log.hidden = true;
  }

  function renderRunning(refs, state) {
    refs.panel.hidden = false;
    refs.quick.hidden = true;
    refs.btn.disabled = true;
    refs.btn.textContent = "Coletando...";
    refs.cancel.hidden = false;
    refs.cancel.disabled = Boolean(state.cancelling);
    refs.cancel.textContent = state.cancelling ? "Cancelando..." : "Cancelar";
    setIndicator(refs, state.cancelling ? "cancelando" : "rodando", "running");
    showLog(refs, state);
  }

  async function renderFinished(refs, state) {
    refs.panel.hidden = false;
    refs.quick.hidden = true;
    refs.btn.disabled = false;
    refs.btn.textContent = idleLabel(await hasExistingData());
    refs.cancel.hidden = true;
    showLog(refs, state);

    if (state.error) {
      setIndicator(refs, "erro na coleta", "error");
    } else if (state.cancelled) {
      // Cancelar nao grava nada, entao a base anterior segue valida -- dizer
      // isso aqui evita a duvida de "perdi os dados?".
      setIndicator(refs, "cancelado — dados anteriores mantidos", null);
    } else if (state.result) {
      setIndicator(refs, `concluído — ${state.result.total_products} produtos`, "ok");
    }
  }

  function stopPolling() {
    if (pollHandle) {
      clearInterval(pollHandle);
      pollHandle = null;
    }
  }

  /**
   * Tenta capturar o `started_at` da execucao que acabamos de disparar,
   * repetindo /api/status ate ve-la "running" (o worker grava isso sob lock
   * antes de qualquer outra coisa, entao normalmente aparece ja na primeira
   * tentativa). Ver o comentario do cabecalho para o porque.
   */
  async function captureRunBaseline() {
    for (let i = 0; i < 5; i++) {
      const state = await fetchStatus();
      if (state && state.running) return state.started_at;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    return null; // nao deu para confirmar -- segue sem a garantia extra
  }

  function startPolling(refs, baselineStartedAt, onFinishedOnce) {
    stopPolling();
    let notified = false;
    pollHandle = setInterval(async () => {
      const state = await fetchStatus();
      if (!state) return;
      if (state.running) {
        renderRunning(refs, state);
        return;
      }
      if (baselineStartedAt != null && state.started_at !== baselineStartedAt) return;
      renderFinished(refs, state);
      stopPolling();
      if (!notified && (state.result || state.error || state.cancelled)) {
        notified = true;
        onFinishedOnce(state);
      }
    }, POLL_INTERVAL_MS);
  }

  /** Recarrega so quando a coleta gravou dados novos de verdade. */
  function reloadIfChanged(state) {
    if (state.result) setTimeout(() => window.location.reload(), 1000);
  }

  async function runScrape(refs, isReset) {
    // iniciada pelo botao compacto do cabecalho, o painel estava escondido
    refs.panel.hidden = false;
    refs.quick.hidden = true;
    refs.btn.disabled = true;
    refs.btn.textContent = "Iniciando...";
    const res = await HWApp.api(`/api/scrape${isReset ? "?reset=1" : ""}`, { method: "POST" });
    if (!res || !res.ok) {
      refs.btn.disabled = false;
      refs.btn.textContent = idleLabel(isReset);
      refs.log.hidden = false;
      refs.log.textContent = `[erro] não foi possível iniciar a coleta${res ? ` (HTTP ${res.status})` : ""}.`;
      return;
    }

    startPolling(refs, await captureRunBaseline(), reloadIfChanged);
  }

  /**
   * Modal customizado em vez de `window.confirm()`: a WebView do Android so
   * mostra dialogos nativos de JS (confirm/alert/prompt) se o app anfitriao
   * registrar um WebChromeClient para eles, o que o MainActivity.kt nao faz --
   * sem isso `confirm()` e descartado na hora, sempre devolvendo `false`, e o
   * botao parece simplesmente nao fazer nada. `HWUi.openModal` e HTML/CSS
   * comum, entao funciona identico em qualquer WebView (e e o mesmo padrao ja
   * usado pelos outros dialogos de confirmacao do app -- ver app-chrome.js e
   * pc-builder.js).
   */
  async function handleStart(refs) {
    const isReset = await hasExistingData();
    if (!isReset) {
      await runScrape(refs, false);
      return;
    }

    HWUi.openModal({
      title: "Atualizar os preços?",
      subtitle: "A coleta busca todos os preços de novo e leva alguns minutos.",
      render: (body) => {
        body.appendChild(
          HWUi.el(
            "p",
            null,
            "Os preços atuais só são substituídos quando a coleta nova terminar com sucesso. Suas correções e builds salvas não são afetadas."
          )
        );
      },
      actions: [
        { label: "Cancelar", className: "btn-ghost", onClick: (close) => close() },
        {
          label: "Atualizar preços",
          className: "btn-primary",
          onClick: (close) => {
            close();
            runScrape(refs, true);
          },
        },
      ],
    });
  }

  async function handleCancel(refs) {
    refs.cancel.disabled = true;
    refs.cancel.textContent = "Cancelando...";
    await HWApp.api("/api/cancel", { method: "POST" });
  }

  async function initScrapeControl() {
    const refs = {
      panel: document.getElementById("scrape-panel"),
      btn: document.getElementById("scrape-btn"),
      cancel: document.getElementById("scrape-cancel"),
      indicator: document.getElementById("scrape-indicator"),
      log: document.getElementById("scrape-log"),
      outside: document.getElementById("scrape-outside-app"),
    };
    if (!refs.btn) return;

    if (!HWApp.isApp()) {
      // Pagina aberta fora do aplicativo (depuracao de CSS num servidor
      // estatico, por exemplo): sem processo Python, nao ha coleta possivel.
      // Sem dados, o painel explica isso -- escondido, o usuario procuraria o
      // botao. Com dados, nao ha nada a explicar.
      refs.panel.hidden = await hasExistingData();
      refs.btn.hidden = true;
      refs.cancel.hidden = true;
      refs.outside.hidden = false;
      return;
    }

    // atalho compacto ao lado da data dos precos, no cabecalho
    refs.quick = HWUi.el("button", "btn btn-ghost btn-sm", "Atualizar preços");
    refs.quick.type = "button";
    refs.quick.hidden = true;
    const metaRow = document.querySelector(".data-meta-row");
    if (metaRow) metaRow.appendChild(refs.quick);

    refs.btn.addEventListener("click", () => handleStart(refs));
    refs.quick.addEventListener("click", () => handleStart(refs));
    refs.cancel.addEventListener("click", () => handleCancel(refs));

    const initial = await fetchStatus();
    if (!initial) {
      renderIdle(refs, await hasExistingData());
      return;
    }
    if (initial.running) {
      // Ja estava rodando quando a pagina abriu (um F5 no meio da coleta):
      // nao ha baseline desta sessao para comparar, so observa ate terminar.
      renderRunning(refs, initial);
      startPolling(refs, null, reloadIfChanged);
    } else if (initial.error) {
      // um erro da ultima coleta ainda vale mostrar; um "concluido" ou
      // "cancelado" antigo nao -- reapareceria a cada visita a pagina
      await renderFinished(refs, initial);
    } else {
      renderIdle(refs, await hasExistingData());
    }
  }

  initScrapeControl();
})();
