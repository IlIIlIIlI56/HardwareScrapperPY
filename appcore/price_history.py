"""
Historico de precos: o preco em dolar de cada produto nas ultimas coletas.

products.json e sobrescrito inteiro a cada coleta, entao sem este arquivo o
app nao tinha como dizer "esta placa caiu 8% desde a ultima vez". Aqui fica
so o minimo para isso, em `dados/historico.json`:

    {
      "version": 1,
      "scrapes": ["2026-12-01T20:00:00Z", "2026-12-15T21:40:00Z"],
      "prices": {"https://...": [112.0, 105.0], "https://...": [null, 79.0]}
    }

`prices[url][i]` e o preco daquele anuncio na coleta `scrapes[i]`, ou null se
ele nao apareceu nela. Guardar alinhado por coleta (e nao so quando o preco
muda) e o que permite distinguir "nao mudou" de "nao estava a venda".

So as ultimas MAX_SCRAPES coletas ficam: o suficiente para comparar e mostrar
uma tendencia curta, sem o arquivo crescer para sempre.
"""

import json
import os
from pathlib import Path

HISTORY_FILENAME = "historico.json"
MAX_SCRAPES = 12


def _empty():
    return {"version": 1, "scrapes": [], "prices": {}}


def load(path):
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return _empty()
    if not isinstance(data, dict) or not isinstance(data.get("scrapes"), list) or not isinstance(data.get("prices"), dict):
        return _empty()
    return data


def _add_snapshot(history, scraped_at, products):
    """Acrescenta uma coleta. Ignora uma coleta que ja esta registrada."""
    if not scraped_at or scraped_at in history["scrapes"]:
        return False
    current = {}
    for product in products or ():
        url = product.get("url")
        price = product.get("price_usd")
        if url and isinstance(price, (int, float)):
            current[url] = round(float(price), 2)

    count = len(history["scrapes"])
    history["scrapes"].append(scraped_at)
    for url, series in history["prices"].items():
        series.append(current.pop(url, None))
    for url, price in current.items():
        history["prices"][url] = [None] * count + [price]
    return True


def _trim(history):
    extra = len(history["scrapes"]) - MAX_SCRAPES
    if extra > 0:
        history["scrapes"] = history["scrapes"][extra:]
        for url in list(history["prices"]):
            history["prices"][url] = history["prices"][url][extra:]
    # anuncio que nao aparece em nenhuma das coletas guardadas: so ocupa espaco
    for url in [u for u, s in history["prices"].items() if all(p is None for p in s)]:
        del history["prices"][url]


def record(path, new_data, previous_data=None):
    """
    Registra a coleta `new_data` (o conteudo de products.json recem-gravado).

    `previous_data` e o products.json de ANTES desta coleta. Ele so e usado
    quando o historico ainda nao existe -- na primeira coleta depois de
    atualizar para a versao que tem historico, isso ja permite comparar com
    a coleta anterior em vez de esperar mais uma.
    """
    path = Path(path)
    history = load(path)
    if not history["scrapes"] and previous_data:
        _add_snapshot(history, previous_data.get("scraped_at"), previous_data.get("products"))
    _add_snapshot(history, new_data.get("scraped_at"), new_data.get("products"))
    _trim(history)

    # grava num temporario e troca: uma queda no meio nao corrompe o arquivo
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(history, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    os.replace(tmp, path)
    return history
