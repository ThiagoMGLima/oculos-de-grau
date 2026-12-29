"""Modelo financeiro do marketplace de óculos de grau (piloto em São Paulo).

Roda só com a biblioteca padrão:  python3 docs/financeiro/modelo.py
Gera docs/financeiro/resultados.json, que alimenta os slides de valores.

Todas as premissas estão em PREMISSAS, cada uma com (mínimo, mais provável, máximo).
As incertezas viram distribuições triangulares e a simulação de Monte Carlo
sorteia 20 mil combinações para dar faixas (P10, P50, P90) em vez de um número só.

Funções do modelo
-----------------
margem por pedido   M(c) = (1 - imposto)·c·T - pix·tarifa_pix - leitura - atendimento - refacao - CAC
refação por pedido  refacao = q · P_fora(σ) · K
fora da tolerância  P_fora(σ) = Σ_g peso_g · 2·(1 - Φ(tol(g)/σ))
tolerância da DP    tol(g) = 2,5 mm se |g| ≤ 2,75 D, senão 6,7/|g| mm   (ANSI Z80.1 + regra de Prentice)
ponto de equilíbrio N* = CF / M
demanda (curva S)   N(t) = Nmax / (1 + e^(-k·(t - t0)))
resultado do mês    R(t) = N(t)·M - CF
CAC máximo          CAC* = (1 - imposto)·c·T - pix·tarifa_pix - leitura - atendimento - refacao

Regra de revisão: no mês 6 o piloto já mostra a margem real. Se ela for negativa,
a mídia paga para a partir do mês 7 e ficam só os pedidos orgânicos (sem CAC).
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path
from statistics import NormalDist

PHI = NormalDist().cdf
Z = NormalDist().inv_cdf

MESES = 24
SIMULACOES = 20_000
SEMENTE = 20261231

# (mínimo, mais provável, máximo)
PREMISSAS = {
    "ticket": (450.0, 650.0, 900.0),          # R$ por pedido (armação + lentes)
    "cac": (30.0, 60.0, 150.0),               # R$ de marketing por pedido
    "imposto": (0.06, 0.06, 0.155),           # sobre a comissão (Simples Nacional)
    "fatia_pix": (0.30, 0.40, 0.60),          # pedidos pagos por Pix
    "atendimento": (3.0, 5.0, 10.0),          # R$ por pedido
    "leitura": (0.05, 0.12, 0.30),            # R$ por receita lida pela IA
    "custo_refacao": (120.0, 200.0, 350.0),   # R$ para refazer lentes + frete
    "q_refacao": (0.25, 0.50, 1.00),          # dos pedidos fora da tolerância, quantos viram refação
    "sigma_app": (0.5, 0.6, 1.2),             # mm, erro (desvio-padrão) da DP medida pelo app
    "infra_usd": (80.0, 90.0, 110.0),         # US$ por mês
    "cambio": (5.40, 5.68, 6.00),             # R$ por US$
    "contador": (600.0, 1000.0, 1500.0),      # R$ por mês
    "outros_fixos": (100.0, 300.0, 600.0),    # R$ por mês
    "n_max": (150.0, 500.0, 1500.0),          # pedidos por mês no platô
    "t0": (6.0, 10.0, 16.0),                  # mês em que chega à metade do platô
    "k": (0.30, 0.45, 0.70),                  # velocidade da curva S
    "organico": (0.10, 0.20, 0.30),           # fração dos pedidos que vem sem mídia paga
}

MES_REVISAO = 6

TARIFA_PIX = 1.99  # R$ por Pix recebido (tabela padrão Asaas, out/2026)

# Distribuição do grau dos clientes de visão simples (premissa, a trocar pelos dados das óticas)
GRAUS = [  # (grau representativo em dioptrias, peso)
    (2.0, 0.65),   # até 2,75 D
    (3.5, 0.18),   # 3 a 4 D
    (5.0, 0.12),   # 4 a 6 D
    (7.0, 0.05),   # acima de 6 D
]

SIGMA_NAVEGADOR = 2.5  # mm: variação natural do tamanho da íris (~4%) aplicada a uma DP de 63 mm

# Mercado: 106,5 mi de óculos/ano no Brasil, ~53 mi irregulares (Abióptica/FNCP via Sebrae PR)
OCULOS_FORMAIS_BRASIL_ANO = 106.5e6 - 53e6
FATIA_POP_SAO_PAULO = 11.9 / 213.0  # cidade de SP / Brasil (IBGE, aproximado)
MERCADO_SP_MES = OCULOS_FORMAIS_BRASIL_ANO * FATIA_POP_SAO_PAULO / 12

COMISSOES = [0.10, 0.12, 0.15, 0.18, 0.20]
COMISSAO_BASE = 0.15


def tolerancia_mm(grau: float) -> float:
    return 2.5 if abs(grau) <= 2.75 else 6.7 / abs(grau)


def p_fora(sigma: float) -> float:
    """Fração dos pedidos com DP fora da tolerância, para um erro de medição σ (mm)."""
    return sum(peso * 2 * (1 - PHI(tolerancia_mm(g) / sigma)) for g, peso in GRAUS)


def custo_fixo(p: dict) -> float:
    return p["infra_usd"] * p["cambio"] + p["contador"] + p["outros_fixos"]


def partes_da_margem(p: dict, c: float, sigma: float | None = None) -> dict:
    s = p["sigma_app"] if sigma is None else sigma
    comissao = c * p["ticket"]
    return {
        "comissao": comissao,
        "imposto": -p["imposto"] * comissao,
        "pix": -p["fatia_pix"] * TARIFA_PIX,
        "leitura": -p["leitura"],
        "atendimento": -p["atendimento"],
        "refacao": -p["q_refacao"] * p_fora(s) * p["custo_refacao"],
        "cac": -p["cac"],
    }


def margem(p: dict, c: float, sigma: float | None = None) -> float:
    return sum(partes_da_margem(p, c, sigma).values())


def pedidos(p: dict, t: float) -> float:
    return p["n_max"] / (1 + math.exp(-p["k"] * (t - p["t0"])))


def resultado_mes(p: dict, c: float, t: int) -> float:
    m = margem(p, c)
    if t > MES_REVISAO and m < 0:  # mídia paga cortada: só pedidos orgânicos, sem CAC
        return p["organico"] * pedidos(p, t) * (m + p["cac"]) - custo_fixo(p)
    return pedidos(p, t) * m - custo_fixo(p)


def pedidos_efetivos(p: dict, c: float, t: int) -> float:
    if t > MES_REVISAO and margem(p, c) < 0:
        return p["organico"] * pedidos(p, t)
    return pedidos(p, t)


def cac_maximo(p: dict, c: float) -> float:
    return margem(p, c) + p["cac"]


def base() -> dict:
    return {nome: v[1] for nome, v in PREMISSAS.items()}


def sortear(rng: random.Random) -> dict:
    return {nome: rng.triangular(lo, hi, moda) for nome, (lo, moda, hi) in PREMISSAS.items()}


def percentil(valores: list[float], q: float) -> float:
    v = sorted(valores)
    i = (len(v) - 1) * q
    a, b = math.floor(i), math.ceil(i)
    return v[a] + (v[b] - v[a]) * (i - a)


def faixa(valores: list[float]) -> dict:
    return {f"p{int(q * 100)}": percentil(valores, q) for q in (0.10, 0.25, 0.50, 0.75, 0.90)}


def simular(c: float, amostras: list[dict]) -> dict:
    margens, equilibrios, acum24, vales = [], [], [], []
    por_mes_res = [[] for _ in range(MESES)]
    por_mes_ped = [[] for _ in range(MESES)]
    por_mes_acum = [[] for _ in range(MESES)]
    positivo_ate = {12: 0, 18: 0, 24: 0}
    mes_equilibrio = []
    for p in amostras:
        m = margem(p, c)
        cf = custo_fixo(p)
        margens.append(m)
        equilibrios.append(cf / m if m > 0 else math.inf)
        acum, vale, primeiro = 0.0, 0.0, None
        for t in range(1, MESES + 1):
            n = pedidos_efetivos(p, c, t)
            r = resultado_mes(p, c, t)
            acum += r
            vale = min(vale, acum)
            if r > 0 and primeiro is None:
                primeiro = t
            por_mes_res[t - 1].append(r)
            por_mes_ped[t - 1].append(n)
            por_mes_acum[t - 1].append(acum)
        acum24.append(acum)
        vales.append(-vale)
        mes_equilibrio.append(primeiro if primeiro is not None else math.inf)
        for limite in positivo_ate:
            if primeiro is not None and primeiro <= limite:
                positivo_ate[limite] += 1
    total = len(amostras)
    finitos = [e for e in equilibrios if math.isfinite(e)]
    return {
        "comissao": c,
        "prob_margem_positiva": sum(m > 0 for m in margens) / total,
        "margem": faixa(margens),
        "equilibrio_pedidos_p50_entre_viaveis": percentil(finitos, 0.5) if finitos else None,
        "prob_lucro_mensal_ate": {str(k): v / total for k, v in positivo_ate.items()},
        "mes_equilibrio_p50": percentil(mes_equilibrio, 0.5),
        "acumulado_24": faixa(acum24),
        "capital_de_giro": faixa(vales),
        "resultado_mes": [faixa(x) for x in por_mes_res],
        "pedidos_mes": [faixa(x) for x in por_mes_ped],
        "acumulado_mes": [faixa(x) for x in por_mes_acum],
    }


def tornado(c: float) -> list[dict]:
    """Efeito de cada premissa (do mínimo ao máximo, o resto no mais provável) no resultado do mês 24."""
    b = base()
    ref = resultado_mes(b, c, MESES)
    linhas = []
    for nome, (lo, _, hi) in PREMISSAS.items():
        baixo, alto = dict(b, **{nome: lo}), dict(b, **{nome: hi})
        r_lo, r_hi = resultado_mes(baixo, c, MESES), resultado_mes(alto, c, MESES)
        linhas.append({"premissa": nome, "min": lo, "max": hi,
                       "resultado_no_min": r_lo, "resultado_no_max": r_hi,
                       "amplitude": abs(r_hi - r_lo)})
    linhas.sort(key=lambda x: -x["amplitude"])
    return [{"referencia": ref}] + linhas


def curva_equilibrio(cacs=(30.0, 60.0, 100.0)) -> dict:
    b = base()
    cf = custo_fixo(b)
    curvas = {}
    for cac in cacs:
        pontos = []
        for i in range(0, 41):
            c = 0.08 + i * 0.004  # 8% a 24%
            m = margem(dict(b, cac=cac), c)
            pontos.append({"c": round(c, 3), "margem": m, "equilibrio": cf / m if m > 0 else None})
        curvas[str(int(cac))] = pontos
    return {"custo_fixo": cf, "curvas": curvas}


def curva_refacao() -> list[dict]:
    b = base()
    pontos = []
    for i in range(2, 31):
        s = i / 10
        pf = p_fora(s)
        pontos.append({"sigma": s, "fora": pf, "custo_por_pedido": b["q_refacao"] * pf * b["custo_refacao"]})
    return pontos


def margem_erro_teste(ns=(20, 30, 45, 60, 100)) -> list[dict]:
    """Intervalo de 95% para o erro real (σ) a partir do σ medido em n pessoas (qui-quadrado)."""
    linhas = []
    for n in ns:
        gl = n - 1

        def qui2(q):  # aproximação de Wilson-Hilferty
            return gl * (1 - 2 / (9 * gl) + Z(q) * math.sqrt(2 / (9 * gl))) ** 3

        baixo = math.sqrt(gl / qui2(0.975))
        alto = math.sqrt(gl / qui2(0.025))
        linhas.append({"n": n, "fator_baixo": baixo, "fator_alto": alto})
    return linhas


def grade_cac_maximo() -> dict:
    b = base()
    tickets = [450.0, 550.0, 650.0, 750.0, 900.0]
    return {"tickets": tickets, "linhas": [
        {"comissao": c, "cac_max": [cac_maximo(dict(b, ticket=t), c) for t in tickets]} for c in COMISSOES]}


HORIZONTE_LUCRO = 36  # meses; olha além dos 24 para achar o mês em que o acumulado vira


def meses_de_lucro(p: dict, c: float) -> tuple[int | None, int | None]:
    """(primeiro mês com resultado positivo, mês em que o acumulado fica positivo)."""
    acum, primeiro, recupera = 0.0, None, None
    for t in range(1, HORIZONTE_LUCRO + 1):
        r = resultado_mes(p, c, t)
        acum += r
        if r > 0 and primeiro is None:
            primeiro = t
        if acum > 0 and recupera is None:
            recupera = t
    return primeiro, recupera


def quando_lucra(amostras: list[dict]) -> dict:
    """Quantos pedidos pagam o mês e quando vem o lucro: tabela do cenário base e faixa simulada a 15%."""
    b = base()
    cf = custo_fixo(b)
    tabela = []
    for c in (0.12, 0.15, 0.18, 0.20):
        m = margem(b, c)
        primeiro, recupera = meses_de_lucro(b, c)
        tabela.append({"comissao": c, "margem": m, "equilibrio_pedidos": cf / m if m > 0 else None,
                       "primeiro_mes_lucro": primeiro, "acumulado_positivo": recupera})
    nunca = HORIZONTE_LUCRO + 1
    primeiros, recuperas = [], []
    for p in amostras:
        a, r = meses_de_lucro(p, COMISSAO_BASE)
        primeiros.append(a or nunca)
        recuperas.append(r or nunca)
    total = len(amostras)
    return {
        "custo_fixo": cf,
        "horizonte": HORIZONTE_LUCRO,
        "tabela": tabela,
        "primeiro_mes_lucro_15": faixa(primeiros),
        "acumulado_positivo_15": faixa(recuperas),
        "sem_lucro_no_horizonte_15": sum(x == nunca for x in primeiros) / total,
        "pedidos_por_mil_de_custo_fixo": 1000 / margem(b, COMISSAO_BASE),
    }


def cenarios() -> list[dict]:
    b = base()
    defs = {
        "pessimista": dict(b, ticket=500.0, cac=100.0, n_max=250.0, t0=14.0, k=0.35, sigma_app=1.0, imposto=0.112),
        "base": dict(b),
        "otimista": dict(b, ticket=800.0, cac=40.0, n_max=1200.0, t0=8.0, k=0.55, sigma_app=0.5),
    }
    saida = []
    for nome, p in defs.items():
        m = margem(p, COMISSAO_BASE)
        cf = custo_fixo(p)
        res = [resultado_mes(p, COMISSAO_BASE, t) for t in range(1, MESES + 1)]
        acum, vale = 0.0, 0.0
        for r in res:
            acum += r
            vale = min(vale, acum)
        primeiro = next((t for t, r in enumerate(res, 1) if r > 0), None)
        saida.append({
            "nome": nome, "premissas": p, "margem": m, "custo_fixo": cf,
            "equilibrio_pedidos": cf / m if m > 0 else None,
            "pedidos_mes24": pedidos_efetivos(p, COMISSAO_BASE, MESES),
            "resultado_ano1": sum(res[:12]), "resultado_ano2": sum(res[12:]),
            "mes_equilibrio": primeiro, "capital_de_giro": -vale,
        })
    return saida


def main() -> None:
    rng = random.Random(SEMENTE)
    amostras = [sortear(rng) for _ in range(SIMULACOES)]
    b = base()
    resultados = {
        "premissas": PREMISSAS,
        "graus": GRAUS,
        "tarifa_pix": TARIFA_PIX,
        "mercado_sp_mes": MERCADO_SP_MES,
        "base": {
            "custo_fixo": custo_fixo(b),
            "partes_margem_15": partes_da_margem(b, COMISSAO_BASE),
            "margem_15": margem(b, COMISSAO_BASE),
            "partes_margem_15_navegador": partes_da_margem(b, COMISSAO_BASE, SIGMA_NAVEGADOR),
            "p_fora_app": p_fora(b["sigma_app"]),
            "p_fora_navegador": p_fora(SIGMA_NAVEGADOR),
        },
        "simulacoes": {f"{int(c * 100)}": simular(c, amostras) for c in COMISSOES},
        "tornado_15": tornado(COMISSAO_BASE),
        "curva_equilibrio": curva_equilibrio(),
        "curva_refacao": curva_refacao(),
        "margem_erro_teste": margem_erro_teste(),
        "cenarios": cenarios(),
        "cac_maximo": grade_cac_maximo(),
        "lucro": quando_lucra(amostras),
    }
    destino = Path(__file__).with_name("resultados.json")
    destino.write_text(json.dumps(resultados, ensure_ascii=False, indent=1, default=str))

    print(f"custo fixo base: R$ {custo_fixo(b):,.0f}/mês")
    for k, v in partes_da_margem(b, COMISSAO_BASE).items():
        print(f"  {k:12s} {v:8.2f}")
    print(f"margem base 15%: R$ {margem(b, COMISSAO_BASE):.2f}  -> equilíbrio {custo_fixo(b) / margem(b, COMISSAO_BASE):.0f} pedidos/mês")
    print(f"fora da tolerância: app σ={b['sigma_app']} -> {p_fora(b['sigma_app']):.1%}; navegador σ={SIGMA_NAVEGADOR} -> {p_fora(SIGMA_NAVEGADOR):.1%}")
    for c, s in resultados["simulacoes"].items():
        print(f"c={c}%: P(M>0)={s['prob_margem_positiva']:.0%} M p10/50/90={s['margem']['p10']:.0f}/{s['margem']['p50']:.0f}/{s['margem']['p90']:.0f} "
              f"lucro até 12/24m={s['prob_lucro_mensal_ate']['12']:.0%}/{s['prob_lucro_mensal_ate']['24']:.0%} "
              f"acum24 p10/50/90={s['acumulado_24']['p10']:,.0f}/{s['acumulado_24']['p50']:,.0f}/{s['acumulado_24']['p90']:,.0f} "
              f"giro p50/p90={s['capital_de_giro']['p50']:,.0f}/{s['capital_de_giro']['p90']:,.0f} N*p50={s['equilibrio_pedidos_p50_entre_viaveis']}")
    t = resultados["tornado_15"]
    print(f"tornado ref mês 24: {t[0]['referencia']:,.0f}")
    for l in t[1:8]:
        print(f"  {l['premissa']:14s} {l['resultado_no_min']:10,.0f} {l['resultado_no_max']:10,.0f}")
    for c in resultados["cenarios"]:
        print(c["nome"], {k: (round(v) if isinstance(v, float) else v) for k, v in c.items() if k != "premissas"})
    for l in resultados["margem_erro_teste"]:
        print(l)
    for l in resultados["cac_maximo"]["linhas"]:
        print(l["comissao"], [round(x) for x in l["cac_max"]])
    q = resultados["lucro"]
    for l in q["tabela"]:
        print(f"lucro c={l['comissao']:.0%}: {l['equilibrio_pedidos']:.0f} pedidos/mês, 1º mês {l['primeiro_mes_lucro']}, acumulado positivo no mês {l['acumulado_positivo']}")
    print("1º mês com lucro p10/50/90:", [q["primeiro_mes_lucro_15"][k] for k in ("p10", "p50", "p90")],
          "acumulado positivo:", [q["acumulado_positivo_15"][k] for k in ("p10", "p50", "p90")],
          f"sem lucro em {q['horizonte']} meses: {q['sem_lucro_no_horizonte_15']:.1%}")
    print(f"mercado SP: {MERCADO_SP_MES:,.0f} óculos/mês")


if __name__ == "__main__":
    main()
