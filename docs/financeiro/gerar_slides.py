"""Gera os slides da parte financeira da apresentação a partir de resultados.json.

Uso:
    python3 docs/financeiro/modelo.py                      # gera resultados.json
    python3 docs/financeiro/gerar_slides.py <pasta-do-deck>

<pasta-do-deck> é a pasta que contém project/ com os arquivos do deck (Slides).
O script reescreve 13 slides em project/slides/: exemplo, custos, premissas,
formulas, equilibrio, cacmax, comissao, projecao, lucro, cenarios, tornado,
precisao e teste. Não mexe em project/deck.json nem em project/deck.css: as classes que os
slides usam (grafico, rot, grande, formula, nota, legenda) já estão no deck.css.
"""
import json
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import modelo as M  # noqa: E402

if len(sys.argv) != 2:
    sys.exit("uso: python3 docs/financeiro/gerar_slides.py <pasta-do-deck>")
RESULTADOS = AQUI / "resultados.json"
if not RESULTADOS.exists():
    sys.exit("falta resultados.json: rode antes  python3 docs/financeiro/modelo.py")
R = json.loads(RESULTADOS.read_text())
ROOT = Path(sys.argv[1])
SL = ROOT / "project/slides"
if not SL.is_dir():
    sys.exit(f"{SL} não existe: a pasta do deck precisa conter project/slides/")

ESCURO, VERDE, ACENTO, SUAVE, TEXTO, BORDA = "#12423c", "#14514a", "#a5561a", "#4f5a57", "#1d2422", "#d6d1c7"
RAMPA = ["#c9874f", "#a5561a", "#6e3611"]  # validada (ordinal, fundo #f6f5f2)


def num(v, dec=0):
    s = f"{v:,.{dec}f}"
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


def brl(v, dec=0):
    return ("−" if v < 0 else "") + "R$ " + num(abs(v), dec)


def mil(v, dec=1):
    if 0 <= v < 1000:
        return "menos de R$ 1 mil"
    return ("−" if v < -0.05e3 else "") + "R$ " + num(abs(v) / 1000, dec) + " mil"


def pct(v, dec=0):
    return num(v * 100, dec) + "%"


def lab(x, y, txt, size=24, anchor="l", cor=None, peso=None, w=None, cls="rot"):
    w = w or int(len(txt) * 0.62 * size + 12)
    left = {"l": x, "r": x - w, "c": x - w / 2}[anchor]
    align = {"l": "left", "r": "right", "c": "center"}[anchor]
    top = y - size * 0.6
    st = f"left:{left:.0f}px;top:{top:.0f}px;width:{w}px;text-align:{align}"
    if size != 24:
        st += f";font-size:{size}px"
    if cor:
        st += f";color:{cor}"
    if peso:
        st += f";font-weight:{peso}"
    return f'<p class="{cls}" style="{st}">{txt}</p>'


def topo(eyebrow, titulo):
    return f'<div class="topo">\n<p class="eyebrow">{eyebrow}</p>\n<h2>{titulo}</h2>\n</div>'


def secao(id_, corpo, notas, cls=""):
    c = f' class="{cls}"' if cls else ""
    return f'<section id="{id_}"{c} lang="pt-BR">\n{corpo}\n<aside>{notas}</aside>\n</section>\n'


def grafico(w, h, svg_corpo, labels, aria, extra_style=""):
    svg = (f'<svg aria-label="{aria}" style="position:absolute;left:0;top:0;width:{w}px;height:{h}px" '
           f'width="{w}" height="{h}" viewBox="0 0 {w} {h}">{svg_corpo}</svg>')
    return (f'<div class="grafico entra" style="width:{w}px;height:{h}px{extra_style}">\n{svg}\n'
            + "\n".join(labels) + "\n</div>")


def escrever(id_, html):
    (SL / f"{id_}.html").write_text(html)


B = R["base"]
partes = B["partes_margem_15"]
MARGEM = B["margem_15"]
CF = B["custo_fixo"]
EQ = CF / MARGEM
S15 = R["simulacoes"]["15"]

# ---------------------------------------------------------------- exemplo (cascata)
def slide_exemplo():
    passos = [
        ("Comissão<br>de 15%", partes["comissao"], "total"),
        ("Imposto", partes["imposto"], "neg"),
        ("Pix", partes["pix"], "neg"),
        ("Leitura da<br>receita", partes["leitura"], "neg"),
        ("Atendimento", partes["atendimento"], "neg"),
        ("Reserva para<br>refação", partes["refacao"], "neg"),
        ("Antes do<br>marketing", None, "sub"),
        ("Marketing", partes["cac"], "neg"),
        ("Margem por<br>pedido", None, "fim"),
    ]
    W, H = 1664, 540
    base_y, topo_y = 430, 50
    esc = (base_y - topo_y) / 100.0
    col = W / len(passos)
    bw = 116
    svg, labs = [], []
    svg.append(f'<line x1="0" y1="{base_y}" x2="{W}" y2="{base_y}" stroke="{SUAVE}" stroke-width="2"/>')
    acum = 0.0
    for i, (nome, v, tipo) in enumerate(passos):
        cx = col * i + col / 2
        x = cx - bw / 2
        if tipo == "total":
            acum = v
            y0, y1, cor, valor = 0, v, VERDE, v
        elif tipo in ("sub", "fim"):
            y0, y1, cor, valor = 0, acum, (ESCURO if tipo == "sub" else ACENTO), acum
        else:
            y0, y1, cor, valor = acum + v, acum, "#c9b8a6", v
            acum += v
        top = base_y - y1 * esc
        alt = max((y1 - y0) * esc, 3)
        svg.append(f'<rect x="{x:.0f}" y="{top:.0f}" width="{bw}" height="{alt:.0f}" rx="4" fill="{cor}"/>')
        if i < len(passos) - 1 and tipo != "fim":
            nivel = base_y - acum * esc
            svg.append(f'<line x1="{x + bw:.0f}" y1="{nivel:.0f}" x2="{x + col:.0f}" y2="{nivel:.0f}" '
                       f'stroke="{SUAVE}" stroke-width="2" stroke-dasharray="4 6"/>')
        txt = (("−" if valor < 0 else "") + num(abs(valor), 2)) if tipo == "neg" else brl(valor, 2)
        peso = 700 if tipo in ("total", "sub", "fim") else None
        labs.append(lab(cx, top - 26, txt, 26, "c", TEXTO, peso, w=180))
        linhas = nome.count("<br>") + 1
        labs.append(f'<p class="rot" style="left:{cx - 90:.0f}px;top:{base_y + 16}px;width:180px;text-align:center">{nome}</p>')
    corpo = topo("Um pedido, na ponta do lápis",
                 f"De um pedido de R$ 650, sobram {brl(MARGEM, 2)} para a plataforma")
    corpo += "\n" + grafico(W, H, "".join(svg), labs,
                            "Cascata da comissão de um pedido de R$ 650: 97,50 de comissão, menos imposto, Pix, leitura da receita, atendimento e reserva para refação, dá 84,85 antes do marketing; menos 60 de marketing, sobra 24,85.")
    corpo += ('\n<p class="texto entra d2">A ótica recebe R$ 552,50 e paga a taxa do cartão quando a compra for no cartão. '
              'Valores do cenário base: comissão de 15% (a decidir) e marketing de R$ 60 por pedido.</p>')
    notas = ("Este é o coração da conta. Dos R$ 650, 85% vão para a ótica. Dos R$ 97,50 da plataforma, os custos de cada pedido somam pouco "
             "(cerca de R$ 12,60); o que pesa é o marketing para trazer o cliente. Por isso o número mais importante para o piloto descobrir é "
             "quanto custa trazer cada pedido. A leitura da receita por IA sai por cerca de R$ 0,12 por receita, o que fecha o espaço que estava em aberto.")
    escrever("exemplo", secao("exemplo", corpo, notas))


# ---------------------------------------------------------------- custos fixos
def slide_custos():
    cam = M.PREMISSAS["cambio"][1]
    lo = M.PREMISSAS["infra_usd"][0] * M.PREMISSAS["cambio"][0] + M.PREMISSAS["contador"][0] + M.PREMISSAS["outros_fixos"][0]
    hi = M.PREMISSAS["infra_usd"][2] * M.PREMISSAS["cambio"][2] + M.PREMISSAS["contador"][2] + M.PREMISSAS["outros_fixos"][2]
    linhas = [
        ("Conta de desenvolvedor Apple", "Publicar o app na App Store", f"{brl(99 * cam / 12)} (US$ 99 por ano)"),
        ("Servidores e banco de dados", "Onde o app e o painel funcionam", f"≈ {brl(50 * cam)} (US$ 50)"),
        ("Publicação do app", "Gerar e atualizar o app", f"{brl(19 * cam)} (US$ 19)"),
        ("E-mail, monitoramento e arquivos", "Avisos e acompanhamento de erros", f"até {brl(20 * cam)} (US$ 0 a 20)"),
        ("Contador", "Notas e impostos da comissão", "R$ 1.000 (R$ 600 a 1.500, estimativa)"),
        ("Domínio, ferramentas e outros", "O que aparece no dia a dia", "R$ 300 (R$ 100 a 600, estimativa)"),
    ]
    tr = "\n".join(f"<tr><td>{a}</td><td>{b}</td><td>{c}</td></tr>" for a, b, c in linhas)
    corpo = topo("Quanto custa manter no ar", f"Cerca de {brl(round(CF, -2))} por mês no piloto")
    corpo += f'''
<table class="tabela entra" style="font-size:28px">
<tr><th style="width:33%">Item</th><th style="width:33%">Para quê</th><th>Por mês</th></tr>
{tr}
<tr class="total"><td>Total no cenário base</td><td>Faixa testada: {brl(round(lo, -1))} a {brl(round(hi, -1))}</td><td>{brl(CF)}</td></tr>
</table>
<p class="texto">Por pedido, e não por mês: Pix ({brl(M.TARIFA_PIX, 2)}), cartão (a partir de 2,99%, pago pela ótica) e frete (pago pelo cliente). Fora da conta: salários e a construção do app.</p>
<p class="rodape">Dez/2026, sem impostos, dólar a R$ 5,68 (Focus) · apple.com · fly.io · expo.dev · asaas.com · melhorenvio.com.br</p>'''
    notas = ("Os serviços cobram em dólar; usei a projeção do Focus para o dólar de dezembro, R$ 5,68. Contador e outros são estimativas e entram no modelo como faixa. "
             "Importante: o custo fixo não inclui salário de ninguém nem o custo de construir o app. Cada R$ 1.000 a mais de custo fixo pede cerca de 40 pedidos a mais por mês para empatar.")
    escrever("custos", secao("custos", corpo, notas, "com-rodape"))


# ---------------------------------------------------------------- premissas
def slide_premissas():
    P = M.PREMISSAS
    v_lo = P["fatia_pix"][0] * M.TARIFA_PIX + P["leitura"][0] + P["atendimento"][0]
    v_hi = P["fatia_pix"][2] * M.TARIFA_PIX + P["leitura"][2] + P["atendimento"][2]
    v_b = P["fatia_pix"][1] * M.TARIFA_PIX + P["leitura"][1] + P["atendimento"][1]
    fatia = P["n_max"][1] / R["mercado_sp_mes"]
    linhas = [
        ("Ticket médio do pedido", "R$ 650", "R$ 450 a 900", "Óticas independentes: R$ 450 a 850"),
        ("Comissão da plataforma", "15%", "10% a 20%", "A decidir; Mercado Livre: 10% a 19%"),
        ("Marketing por pedido", "R$ 60", "R$ 30 a 150", "Estimativa; o piloto mede o real"),
        ("Imposto sobre a comissão", "6%", "6% a 15,5%", "Simples Nacional, a confirmar"),
        ("Outros custos por pedido", brl(v_b, 2), f"{brl(v_lo, 2)} a {num(v_hi, 2)}", "Pix R$ 1,99; IA ≈ R$ 0,12; atendimento"),
        ("Refação por erro de medida", "R$ 200", "R$ 120 a 350", "Metade dos casos fora da tolerância"),
        ("Erro da medição do app", "0,6 mm", "0,5 a 1,2 mm", "Critério do teste: 1 mm em 90%"),
        ("Custo fixo mensal", brl(CF), "R$ 1.130 a 2.760", "Slide anterior; dólar a R$ 5,68"),
        ("Pedidos por mês no platô", "500", "150 a 1.500", f"{pct(fatia, 1)} dos óculos vendidos em SP"),
        ("Mês em que chega à metade", "mês 10", "mês 6 a 16", "Estimativa do ritmo do piloto"),
    ]
    tr = "\n".join(f"<tr><td>{a}</td><td><b>{b}</b></td><td>{c}</td><td>{d}</td></tr>" for a, b, c, d in linhas)
    corpo = topo("As premissas", "Cada premissa tem um valor provável e uma faixa")
    corpo += f'''
<table class="tabela entra" style="font-size:26px">
<tr><th style="width:28%">Premissa</th><th style="width:15%">Mais provável</th><th style="width:18%">Faixa testada</th><th>De onde vem</th></tr>
{tr}
</table>'''
    notas = ("Para cada premissa, um valor mais provável e uma faixa. O modelo sorteia 20 mil combinações dentro dessas faixas, o que dá as margens de erro dos próximos slides. "
             "Fontes: ticket médio de óticas independentes (setor, R$ 450 a 850); Mercado Livre cobra de 10% a 19%; tarifa padrão de Pix da Asaas, R$ 1,99; "
             "mercado de 106,5 milhões de óculos por ano no Brasil, metade irregular (Abióptica), proporcional à população da cidade de São Paulo. "
             "Marketing, refação e ritmo de crescimento são estimativas: o piloto existe justamente para medir esses três.")
    escrever("premissas", secao("premissas", corpo, notas))


# ---------------------------------------------------------------- fórmulas
def slide_formulas():
    cards = [
        ("1 · Margem por pedido", "M = c · T · (1 − i) − v − CAC",
         "Comissão c sobre o ticket T, menos imposto i, custos do pedido v e marketing CAC."),
        ("2 · Ponto de equilíbrio", "N* = CF ÷ M",
         f"Pedidos por mês que pagam o custo fixo CF. Hoje: {num(CF)} ÷ {num(MARGEM, 2)} = {num(EQ)}."),
        ("3 · Demanda em curva S", "N(t) = Nmax ÷ (1 + e<sup>−k(t − t₀)</sup>)",
         "Começa devagar, acelera e estabiliza no platô Nmax; t₀ é o mês em que chega à metade."),
        ("4 · Resultado do mês", "R(t) = N(t) · M − CF",
         "Se no mês 6 a margem estiver negativa, a mídia paga para e ficam só os pedidos orgânicos."),
    ]
    html = []
    for i, (rot, f, t) in enumerate(cards):
        html.append(f'<div class="card compacto entra d{i + 1}"><p class="rotulo">{rot}</p>'
                    f'<p class="formula">{f}</p><p class="texto">{t}</p></div>')
    corpo = topo("O modelo", "Quatro contas explicam o negócio")
    corpo += '\n<div class="grade g2">\n' + "\n".join(html) + "\n</div>"
    corpo += ('\n<p class="texto entra d5">Cada premissa varia dentro da sua faixa: 20 mil combinações sorteadas dão o resultado como faixa. '
              '<b>P50</b> é o meio; só 10% dos casos ficam abaixo do <b>P10</b> e só 10% acima do <b>P90</b>.</p>')
    notas = ("O modelo inteiro cabe nessas quatro contas, e está no repositório do projeto para qualquer um refazer (docs/financeiro/modelo.py). "
             "A simulação de Monte Carlo sorteia cada premissa dentro da sua faixa, 20 mil vezes, e olha a distribuição dos resultados. "
             "Assim, em vez de prometer um número, mostramos a faixa provável e onde está o risco.")
    escrever("formulas", secao("formulas", corpo, notas))


# ---------------------------------------------------------------- equilíbrio × comissão
def slide_equilibrio():
    W, H = 1080, 600
    x0, x1, y0, y1 = 96, 1050, 560, 30  # área do gráfico
    cmin, cmax, ymax = 0.08, 0.24, 300

    def X(c):
        return x0 + (c - cmin) / (cmax - cmin) * (x1 - x0)

    def Y(n):
        return y0 - n / ymax * (y0 - y1)

    svg = [f'<defs><clipPath id="area"><rect x="{x0}" y="{y1}" width="{x1 - x0}" height="{y0 - y1}"/></clipPath></defs>']
    labs = []
    for n in range(0, ymax + 1, 50):
        svg.append(f'<line x1="{x0}" y1="{Y(n):.0f}" x2="{x1}" y2="{Y(n):.0f}" stroke="{BORDA}" stroke-width="1"/>')
        labs.append(lab(x0 - 14, Y(n), num(n), 24, "r", w=70))
    for c in (0.08, 0.10, 0.12, 0.15, 0.18, 0.20, 0.24):
        labs.append(lab(X(c), y0 + 26, pct(c), 24, "c", w=80))
    svg.append(f'<line x1="{x0}" y1="{y0}" x2="{x1}" y2="{y0}" stroke="{SUAVE}" stroke-width="2"/>')
    nomes = {"30": "marketing R$ 30", "60": "marketing R$ 60", "100": "marketing R$ 100"}
    pos_label = {"30": 0.092, "60": 0.124, "100": 0.20}
    for (cac, pontos), cor in zip(R["curva_equilibrio"]["curvas"].items(), RAMPA):
        pts = []
        for p in pontos:
            if p["equilibrio"] is None:
                continue
            pts.append((X(p["c"]), Y(min(p["equilibrio"], ymax * 3))))
        # ponto exato para suavizar a entrada
        d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts)
        svg.append(f'<path d="{d}" fill="none" stroke="{cor}" stroke-width="5" stroke-linejoin="round" clip-path="url(#area)"/>')
        c_l = pos_label[cac]
        b = M.base()
        m = M.margem(dict(b, cac=float(cac)), c_l)
        n_l = CF / m
        labs.append(lab(X(c_l) + 14, Y(n_l) - 4, nomes[cac], 24, "l", TEXTO, 600))
    xe, ye = X(0.15), Y(EQ)
    svg.append(f'<circle cx="{xe:.0f}" cy="{ye:.0f}" r="11" fill="{RAMPA[1]}" stroke="#f6f5f2" stroke-width="3"/>')
    labs.append(lab(xe + 22, ye - 40, f"{num(EQ)} pedidos", 26, "l", TEXTO, 700, w=200))
    labs.append(lab(x0, 8, "Pedidos por mês para empatar", 24, "l", SUAVE, w=420))
    labs.append(lab(x1, y0 + 62, "Comissão da plataforma", 24, "r", SUAVE, w=360))
    graf = grafico(W, H, "".join(svg), labs,
                   "Pedidos por mês para empatar, em função da comissão, para marketing de R$ 30, 60 e 100 por pedido. Com 15% e R$ 60, são 73 pedidos.")
    fatia = EQ / R["mercado_sp_mes"]
    lado = f'''<div style="flex:1;display:flex;flex-direction:column;gap:40px">
<div class="entra d1"><p class="grande">{num(EQ)}</p><p class="texto">pedidos por mês: {pct(fatia, 2)} dos óculos vendidos na cidade de São Paulo.</p></div>
<div class="entra d2"><p class="grande">+{num(1000 / MARGEM)}</p><p class="texto">pedidos por mês para cada R$ 1.000 a mais de custo fixo.</p></div>
<div class="entra d3"><p class="grande">~20%</p><p class="texto">de comissão se o marketing custar R$ 100 por pedido.</p></div>
</div>'''
    corpo = topo("Ponto de equilíbrio", f"Com 15%, {num(EQ)} pedidos por mês pagam a operação")
    corpo += f'\n<div style="display:flex;gap:64px;align-items:flex-start">\n{graf}\n{lado}\n</div>'
    notas = ("Cada curva é a conta N* = custo fixo ÷ margem por pedido, para um custo de marketing. Quando a margem chega perto de zero, o número de pedidos dispara: "
             "é a parede que aparece à esquerda de cada curva. Com marketing de R$ 60, abaixo de uns 11% de comissão a conta não fecha com nenhum volume. "
             "Com R$ 100, só perto de 20%. O volume de equilíbrio é pequeno perto do mercado; o risco está na margem, não no tamanho do mercado.")
    escrever("equilibrio", secao("equilibrio", corpo, notas))


# ---------------------------------------------------------------- CAC máximo
def slide_cacmax():
    g = R["cac_maximo"]
    cab = "".join(f'<th style="text-align:right">{brl(t)}</th>' for t in g["tickets"])
    linhas = []
    for l in g["linhas"]:
        cel = []
        for t, v in zip(g["tickets"], l["cac_max"]):
            base = abs(l["comissao"] - 0.15) < 1e-9 and t == 650.0
            fundo = "#e7efec" if v >= 60 else "#f6e3d3"
            txt = f"<b>{brl(v)}</b>" if base else brl(v)
            cel.append(f'<td style="text-align:right;background:{fundo}">{txt}</td>')
        linhas.append(f"<tr><td>{pct(l['comissao'])}</td>{''.join(cel)}</tr>")
    corpo = topo("O limite do marketing", "Com 15% e ticket de R$ 650, dá para gastar até R$ 85 por pedido")
    corpo += f'''
<div style="display:flex;gap:64px;align-items:flex-start">
<table class="tabela entra" style="width:1060px;font-size:34px">
<tr><th style="width:22%">Comissão</th>{cab}</tr>
{"".join(linhas)}
</table>
<div class="entra d1" style="flex:1;display:flex;flex-direction:column;gap:32px">
<p class="formula">CAC* = c · T · (1 − i) − v</p>
<p class="texto">Acima desse valor, cada pedido dá prejuízo. Colunas: ticket médio.</p>
<div style="display:flex;flex-direction:column;gap:16px">
<p class="legenda"><span style="color:#14514a">■</span> Cabe o marketing provável (R$ 60)</p>
<p class="legenda"><span style="color:#c9874f">■</span> Não cabe</p>
</div>
</div>
</div>
<p class="lead entra d2">A meta do piloto: trazer cada pedido por menos de R$ 85. Óticas que trazem os próprios clientes baixam esse custo.</p>'''
    notas = ("Esta tabela é a outra face do ponto de equilíbrio: quanto o marketing pode custar antes de cada venda dar prejuízo. "
             "Com comissão de 10%, só com ticket alto cabe o marketing provável. Uma forma de baixar o custo: a ótica parceira divulga o app para a própria clientela, que chega sem custo de anúncio.")
    escrever("cacmax", secao("cacmax", corpo, notas))


# ---------------------------------------------------------------- comissão: risco
def slide_comissao():
    sims = R["simulacoes"]
    W, H = 860, 560
    base_y, topo_y = 470, 60
    col = W / len(sims)
    bw = 120
    svg, labs = [], []
    svg.append(f'<line x1="0" y1="{base_y}" x2="{W}" y2="{base_y}" stroke="{SUAVE}" stroke-width="2"/>')
    for i, (c, s) in enumerate(sims.items()):
        p = s["prob_margem_positiva"]
        cx = col * i + col / 2
        h = p * (base_y - topo_y)
        cor = VERDE if c in ("15", "18") else "#7fa39c"
        svg.append(f'<rect x="{cx - bw / 2:.0f}" y="{base_y - h:.0f}" width="{bw}" height="{h:.0f}" rx="4" fill="{cor}"/>')
        labs.append(lab(cx, base_y - h - 28, pct(p), 30, "c", TEXTO, 700, w=140))
        labs.append(lab(cx, base_y + 30, f"{c}%", 26, "c", TEXTO, 600, w=120))
    labs.append(lab(0, 12, "Chance de a margem por pedido ser positiva", 24, "l", SUAVE, w=700))
    labs.append(lab(W / 2, base_y + 72, "Comissão da plataforma", 24, "c", SUAVE, w=400))
    graf = grafico(W, H, "".join(svg), labs,
                   "Chance de margem positiva por comissão: 10% 14%, 12% 29%, 15% 54%, 18% 73%, 20% 83%.")
    linhas = "".join(
        f"<tr><td>{c}%</td><td style=\"text-align:right\">{mil(s['acumulado_24']['p10'])}</td>"
        f"<td style=\"text-align:right\"><b>{mil(s['acumulado_24']['p50'])}</b></td>"
        f"<td style=\"text-align:right\">{mil(s['acumulado_24']['p90'])}</td></tr>"
        for c, s in sims.items())
    tabela = f'''<div class="entra d1" style="flex:1;display:flex;flex-direction:column;gap:20px">
<p class="rotulo">Resultado acumulado em 24 meses</p>
<table class="tabela" style="font-size:28px">
<tr><th>Comissão</th><th style="text-align:right">P10</th><th style="text-align:right">P50</th><th style="text-align:right">P90</th></tr>
{linhas}
</table>
<p class="nota">Antes de salários e do custo de construção. Já com a regra de cortar a mídia paga no mês 6 se a margem for negativa.</p>
</div>'''
    corpo = topo("Qual comissão?", "Entre 15% e 18%, a chance de dar certo passa da metade")
    corpo += f'\n<div style="display:flex;gap:64px;align-items:flex-start">\n{graf}\n{tabela}\n</div>'
    notas = ("Com as mesmas 20 mil combinações de premissas, mudando só a comissão. Com 10%, a margem por pedido fica positiva em só 14% dos casos; com 15%, em 54%; com 18%, em 73%. "
             "O risco vem quase todo do custo de marketing, que ainda não conhecemos. Referência de mercado: o Mercado Livre cobra de 10% a 19%. "
             "Uma comissão alta demais pode afastar óticas, então a sugestão é começar entre 15% e 18% e rever com os números do piloto.")
    escrever("comissao", secao("comissao", corpo, notas))


# ---------------------------------------------------------------- projeção (leque)
def slide_projecao():
    res = S15["resultado_mes"]
    W, H = 1080, 600
    x0, x1, y0, y1 = 110, 1050, 540, 40
    vmin, vmax = -6000, 26000

    def X(t):
        return x0 + (t - 1) / 23 * (x1 - x0)

    def Y(v):
        return y0 - (v - vmin) / (vmax - vmin) * (y0 - y1)

    svg, labs = [], []
    for v in range(-5000, 26000, 5000):
        cor = SUAVE if v == 0 else BORDA
        sw = 2 if v == 0 else 1
        svg.append(f'<line x1="{x0}" y1="{Y(v):.0f}" x2="{x1}" y2="{Y(v):.0f}" stroke="{cor}" stroke-width="{sw}"/>')
        labs.append(lab(x0 - 14, Y(v), (("−" if v < 0 else "") + num(abs(v) / 1000) + " mil") if v else "0", 24, "r", w=110))
    for t in (1, 6, 12, 18, 24):
        labs.append(lab(X(t), y0 + 26, f"mês {t}", 24, "c", w=100))

    def faixa_path(lo, hi):
        ida = [f"{X(t):.1f} {Y(res[t - 1][hi]):.1f}" for t in range(1, 25)]
        volta = [f"{X(t):.1f} {Y(res[t - 1][lo]):.1f}" for t in range(24, 0, -1)]
        return "M" + " L".join(ida + volta) + " Z"

    svg.append(f'<path d="{faixa_path("p10", "p90")}" fill="#d3e3df"/>')
    svg.append(f'<path d="{faixa_path("p25", "p75")}" fill="#9fc4bc"/>')
    med = "M" + " L".join(f"{X(t):.1f} {Y(res[t - 1]['p50']):.1f}" for t in range(1, 25))
    svg.append(f'<path d="{med}" fill="none" stroke="{ESCURO}" stroke-width="5" stroke-linejoin="round"/>')
    svg.append(f'<line x1="{X(6.5):.0f}" y1="{y1}" x2="{X(6.5):.0f}" y2="{y0}" stroke="{SUAVE}" stroke-width="2" stroke-dasharray="6 8"/>')
    labs.append(lab(X(6.5) + 12, y1 + 18, "revisão do piloto", 24, "l", SUAVE, w=260))
    r24 = res[23]
    labs.append(lab(X(24) - 8, Y(r24["p90"]) - 26, f"P90 {mil(r24['p90'])}", 24, "r", TEXTO, w=260))
    labs.append(lab(X(24) - 8, Y(r24["p50"]) - 26, f"P50 {mil(r24['p50'])}", 24, "r", TEXTO, 700, w=260))
    labs.append(lab(X(24) - 8, Y(0) + 30, f"P10 {mil(r24['p10'])}", 24, "r", TEXTO, w=260))
    labs.append(lab(x0, 10, "Resultado do mês (R$)", 24, "l", SUAVE, w=360))
    graf = grafico(W, H, "".join(svg), labs,
                   "Leque do resultado mensal em 24 meses, com comissão de 15%: faixa de P10 a P90 e linha da mediana; mediana positiva a partir do mês 8 e cerca de R$ 9 mil por mês no mês 24.")
    a = S15["acumulado_24"]
    gq = S15["capital_de_giro"]
    lado = f'''<div style="flex:1;display:flex;flex-direction:column;gap:36px">
<div class="entra d1"><p class="grande">mês {num(S15['mes_equilibrio_p50'])}</p><p class="texto">primeiro mês no azul, pela mediana.</p></div>
<div class="entra d2"><p class="grande">{mil(a['p50'], 0)}</p><p class="texto">acumulado em 24 meses (P50); de {mil(a['p10'], 0)} (P10) a {mil(a['p90'], 0)} (P90).</p></div>
<div class="entra d3"><p class="grande">{mil(gq['p50'], 0)}</p><p class="texto">de caixa para os meses no vermelho (P50); até {mil(gq['p90'], 0)} (P90).</p></div>
</div>'''
    corpo = topo("Projeção de 24 meses", "Os próximos dois anos, com margem de erro")
    corpo += f'\n<div style="display:flex;gap:64px;align-items:flex-start">\n{graf}\n{lado}\n</div>'
    notas = ("Faixa clara: 80% dos cenários ficam dentro dela (P10 a P90). Faixa escura: metade dos cenários (P25 a P75). Linha: a mediana. "
             "Comissão de 15%. No mês 6 o piloto já mostra a margem real: se for negativa, a mídia paga para, e por isso a faixa de baixo sobe no mês 7. "
             "Os valores são antes de salários e do custo de construção do app; o investimento de construção se soma ao caixa para os meses no vermelho.")
    escrever("projecao", secao("projecao", corpo, notas))


# ---------------------------------------------------------------- cenários
def slide_cenarios():
    cs = {c["nome"]: c for c in R["cenarios"]}

    def linha(nome, f):
        cel = []
        for k in ("pessimista", "base", "otimista"):
            st = ' style="text-align:right;background:#e7efec"' if k == "base" else ' style="text-align:right"'
            cel.append(f"<td{st}>{f(cs[k])}</td>")
        return f"<tr><td>{nome}</td>{''.join(cel)}</tr>"

    linhas = [
        linha("Ticket médio", lambda c: brl(c["premissas"]["ticket"])),
        linha("Marketing por pedido", lambda c: brl(c["premissas"]["cac"])),
        linha("Margem por pedido", lambda c: brl(c["margem"], 2)),
        linha("Pedidos por mês no mês 24", lambda c: num(c["pedidos_mes24"])),
        linha("Primeiro mês no azul", lambda c: f"mês {c['mes_equilibrio']}" if c["mes_equilibrio"] else "não chega"),
        linha("Resultado no ano 1", lambda c: mil(c["resultado_ano1"])),
        linha("Resultado no ano 2", lambda c: mil(c["resultado_ano2"])),
        linha("Caixa para os meses no vermelho", lambda c: mil(c["capital_de_giro"])),
    ]
    corpo = topo("Três histórias possíveis", "Pessimista, base e otimista, com 15% de comissão")
    corpo += f'''
<table class="tabela entra" style="font-size:30px">
<tr><th style="width:40%"></th><th style="text-align:right">Pessimista</th><th style="text-align:right">Base</th><th style="text-align:right">Otimista</th></tr>
{"".join(linhas)}
</table>
<p class="texto entra d1">No pessimista, a margem é negativa e a mídia paga para no mês 7: sobra uma operação pequena, só com pedidos que chegam sozinhos. Valores antes de salários e da construção do app.</p>'''
    notas = ("Três combinações coerentes de premissas, para contar a história de cada caminho. "
             "Pessimista: ticket de R$ 500, marketing a R$ 100, platô de 250 pedidos, crescimento lento e imposto maior. "
             "Otimista: ticket de R$ 800, marketing a R$ 40 e platô de 1.200 pedidos. "
             "A simulação do slide anterior mistura todas as combinações; aqui são só três pontos dela.")
    escrever("cenarios", secao("cenarios", corpo, notas))


# ---------------------------------------------------------------- tornado
NOMES = {
    "n_max": "Pedidos por mês no platô", "ticket": "Ticket médio", "cac": "Marketing por pedido",
    "sigma_app": "Erro da medição do app", "imposto": "Imposto sobre a comissão", "atendimento": "Atendimento por pedido",
    "contador": "Contador", "outros_fixos": "Outros custos fixos", "custo_refacao": "Custo de uma refação",
}


def faixa_txt(nome, lo, hi):
    if nome in ("ticket", "cac", "atendimento", "contador", "outros_fixos", "custo_refacao"):
        return f"{brl(lo)} a {num(hi)}"
    if nome == "imposto":
        return f"{pct(lo, 0)} a {pct(hi, 1)}"
    if nome == "sigma_app":
        return f"{num(lo, 1)} a {num(hi, 1)} mm"
    return f"{num(lo)} a {num(hi)}"


def slide_tornado():
    t = R["tornado_15"]
    ref = t[0]["referencia"]
    linhas = t[1:7]
    W, H = 1664, 560
    xl, xr = 640, 1560
    vmin, vmax = 0, 40000

    def X(v):
        return xl + (v - vmin) / (vmax - vmin) * (xr - xl)

    svg, labs = [], []
    alto = 64
    passo = 78
    y_ini = 70
    for i, l in enumerate(linhas):
        y = y_ini + i * passo
        a, b = sorted([l["resultado_no_min"], l["resultado_no_max"]])
        pior, melhor = a, b
        svg.append(f'<rect x="{X(pior):.0f}" y="{y:.0f}" width="{X(ref) - X(pior):.0f}" height="{alto}" rx="4" fill="{RAMPA[0]}"/>')
        svg.append(f'<rect x="{X(ref):.0f}" y="{y:.0f}" width="{X(melhor) - X(ref):.0f}" height="{alto}" rx="4" fill="{VERDE}"/>')
        nome = NOMES[l["premissa"]]
        labs.append(f'<p class="rot" style="left:0;top:{y - 2:.0f}px;width:600px;color:{TEXTO};font-weight:600">{nome}</p>')
        labs.append(f'<p class="rot" style="left:0;top:{y + 30:.0f}px;width:600px">{faixa_txt(l["premissa"], l["min"], l["max"])}</p>')
        labs.append(lab(X(pior) - 12, y + alto / 2, mil(pior), 24, "r", TEXTO, w=170))
        labs.append(lab(X(melhor) + 12, y + alto / 2, mil(melhor), 24, "l", TEXTO, w=170))
    y_fim = y_ini + len(linhas) * passo
    svg.append(f'<line x1="{X(ref):.0f}" y1="{y_ini - 20}" x2="{X(ref):.0f}" y2="{y_fim}" stroke="{ESCURO}" stroke-width="3"/>')
    labs.append(lab(X(ref), y_ini - 44, f"base: {mil(ref)} no mês 24", 24, "c", TEXTO, 700, w=360))
    labs.append(f'<p class="legenda" style="position:absolute;left:{xl}px;top:{y_fim + 24}px;width:900px;margin:0">'
                f'<span style="color:{RAMPA[0]}">■</span> pior ponta da faixa   <span style="color:{VERDE}">■</span> melhor ponta da faixa</p>')
    graf = grafico(W, H, "".join(svg), labs,
                   "Efeito de cada premissa no resultado do mês 24: os pedidos no platô, o ticket médio e o marketing por pedido são os que mais mexem.")
    corpo = topo("Sensibilidade", "Volume, ticket e marketing decidem o resultado")
    corpo += "\n" + graf
    notas = ("Cada barra mostra o resultado do mês 24 quando só aquela premissa vai do mínimo ao máximo da faixa, com as outras no valor mais provável. "
             "As três primeiras dominam: quantos pedidos o app consegue, o valor de cada pedido e quanto custa trazer o cliente. "
             "No marketing a R$ 150, a margem fica negativa e a mídia paga para no mês 7; por isso a ponta de baixo não é pior. "
             "As demais (imposto, atendimento, contador, erro da medição) mexem pouco: não são elas que vão decidir o negócio.")
    escrever("tornado", secao("tornado", corpo, notas))


# ---------------------------------------------------------------- precisão vale dinheiro
def slide_precisao():
    pts = R["curva_refacao"]
    W, H = 1000, 600
    x0, x1, y0, y1 = 96, 970, 540, 40
    smin, smax, ymax = 0.2, 3.0, 0.5

    def X(s):
        return x0 + (s - smin) / (smax - smin) * (x1 - x0)

    def Y(p):
        return y0 - p / ymax * (y0 - y1)

    svg, labs = [], []
    for p in (0, 0.1, 0.2, 0.3, 0.4, 0.5):
        svg.append(f'<line x1="{x0}" y1="{Y(p):.0f}" x2="{x1}" y2="{Y(p):.0f}" stroke="{BORDA if p else SUAVE}" stroke-width="{1 if p else 2}"/>')
        labs.append(lab(x0 - 14, Y(p), pct(p), 24, "r", w=80))
    for s in (0.5, 1.0, 1.5, 2.0, 2.5, 3.0):
        labs.append(lab(X(s), y0 + 26, f"{num(s, 1)} mm", 24, "c", w=110))
    d = "M" + " L".join(f"{X(p['sigma']):.1f} {Y(p['fora']):.1f}" for p in pts)
    svg.append(f'<path d="{d}" fill="none" stroke="{ESCURO}" stroke-width="5" stroke-linejoin="round"/>')
    pa, pn = B["p_fora_app"], B["p_fora_navegador"]
    for s, p, cor in ((0.6, pa, VERDE), (2.5, pn, RAMPA[1])):
        svg.append(f'<circle cx="{X(s):.0f}" cy="{Y(p):.0f}" r="12" fill="{cor}" stroke="#f6f5f2" stroke-width="3"/>')
    labs.append(lab(X(0.6) - 16, Y(pa) - 40, f"app: {pct(pa, 1)}", 26, "r", TEXTO, 700, w=200))
    labs.append(lab(X(2.5) - 20, Y(pn) - 34, f"navegador: {pct(pn)}", 26, "r", TEXTO, 700, w=300))
    labs.append(lab(x0, 10, "Pedidos com a distância entre as pupilas fora da tolerância", 24, "l", SUAVE, w=860))
    labs.append(lab(x1, y0 + 64, "Erro típico da medição", 24, "r", SUAVE, w=340))
    graf = grafico(W, H, "".join(svg), labs,
                   "Pedidos fora da tolerância conforme o erro da medição: 0,9% com o app no critério do teste (0,6 mm) e 39% com a prévia pelo navegador (2,5 mm).")
    ref_app = B["partes_margem_15"]["refacao"]
    ref_nav = B["partes_margem_15_navegador"]["refacao"]
    lado = f'''<div style="flex:1;display:flex;flex-direction:column;gap:36px">
<div class="entra d1"><p class="grande">{brl(-ref_app, 2)}</p><p class="texto">de refação por pedido com o app no critério do teste.</p></div>
<div class="entra d2"><p class="grande" style="color:#a5561a">{brl(-ref_nav, 0)}</p><p class="texto">por pedido com a prévia do navegador: mais que a margem inteira.</p></div>
<p class="nota entra d3">Tolerância: 2,5 mm até 2,75 graus; acima disso, menor, porque lente forte desvia mais a visão (norma ANSI Z80.1).</p>
</div>'''
    corpo = topo("Precisão é dinheiro", "Cada milímetro de erro na medição vira refação")
    corpo += f'\n<div style="display:flex;gap:64px;align-items:flex-start">\n{graf}\n{lado}\n</div>'
    notas = ("Quando a distância entre as pupilas sai errada, o centro da lente fica fora do lugar e a lente desvia a visão; quanto mais forte o grau, menor o erro aceitável. "
             "Pela norma americana de lentes (ANSI Z80.1), até 2,75 graus aceita-se 2,5 mm de diferença; acima disso, o limite é de 0,67 dioptria prismática (regra de Prentice). "
             "Com a distribuição de graus que supus (65% até 2,75 graus), o app no critério do teste deixa menos de 1% dos pedidos fora da tolerância. "
             "A prévia pelo navegador, que usa o tamanho médio da íris como régua, erra cerca de 2,5 mm e deixaria 39% fora: serve para demonstrar, não para vender. "
             "A distribuição de graus é premissa; vale trocar pelos números reais das óticas parceiras.")
    escrever("precisao", secao("precisao", corpo, notas))


# ---------------------------------------------------------------- margem de erro do teste
def slide_teste():
    b = M.base()
    linhas = []
    for l in R["margem_erro_teste"]:
        s_alto = 0.6 * l["fator_alto"]
        pf = M.p_fora(s_alto)
        custo = b["q_refacao"] * pf * b["custo_refacao"]
        destaque = ' style="background:#e7efec"' if l["n"] == 30 else ""
        linhas.append(f'<tr{destaque}><td>{l["n"]} pessoas</td><td style="text-align:right">−{num((1 - l["fator_baixo"]) * 100)}% a +{num((l["fator_alto"] - 1) * 100)}%</td>'
                      f'<td style="text-align:right">{num(s_alto, 2)} mm</td><td style="text-align:right">{pct(pf, 1)}</td><td style="text-align:right">{brl(custo, 2)}</td></tr>')
    corpo = topo("A margem de erro do próprio teste", "Com 30 pessoas, o teste já basta para a conta fechar")
    corpo += f'''
<p class="texto entra">Se o teste medir 0,6 mm de erro, até onde o erro real pode ir, com 95% de confiança:</p>
<table class="tabela entra" style="font-size:30px">
<tr><th style="width:18%">Tamanho do teste</th><th style="text-align:right">Margem de erro</th><th style="text-align:right">Erro real no pior caso</th><th style="text-align:right">Fora da tolerância</th><th style="text-align:right">Refação por pedido</th></tr>
{"".join(linhas)}
</table>
<div class="grade g2 entra d2">
<p class="fato">Mesmo no pior caso com 30 pessoas, a refação custa {brl(b["q_refacao"] * M.p_fora(0.6 * R["margem_erro_teste"][1]["fator_alto"]) * b["custo_refacao"], 2)} por pedido, contra uma margem de {brl(MARGEM, 2)}.</p>
<p class="fato">Mais pessoas servem para provar a precisão para as óticas e para a parte clínica, não para fechar a conta.</p>
</div>'''
    notas = ("Um teste com poucas pessoas também tem margem de erro: o erro que medimos é uma estimativa do erro real. "
             "Com 95% de confiança, o erro real fica entre os limites da segunda coluna (intervalo pela distribuição qui-quadrado). "
             "Se o teste medir 0,6 mm com 30 pessoas, o erro real pode chegar a 0,81 mm. Mesmo assim, a refação fica em R$ 2,78 por pedido. "
             "Conclusão: 30 pessoas são suficientes para a decisão financeira; 45 a 60 dão mais segurança para convencer as óticas.")
    escrever("teste", secao("teste", corpo, notas))


# ---------------------------------------------------------------- quando começa o lucro
def slide_lucro():
    q = R["lucro"]
    a, r = q["primeiro_mes_lucro_15"], q["acumulado_positivo_15"]
    base15 = next(l for l in q["tabela"] if abs(l["comissao"] - 0.15) < 1e-9)
    W, H = 1664, 240
    xl, xr = 470, 1500  # meses 1 a 24
    y_lin = [56, 150]

    def X(t):
        return xl + (min(t, 24) - 1) / 23 * (xr - xl)

    svg, labs = [], []
    for t in (1, 6, 12, 18, 24):
        svg.append(f'<line x1="{X(t):.0f}" y1="20" x2="{X(t):.0f}" y2="196" stroke="{BORDA}" stroke-width="1"/>')
        labs.append(lab(X(t), 226, f"mês {t}", 24, "c", w=110))
    linhas = [("Primeiro mês com lucro", a), ("Prejuízo inicial recuperado", r)]
    for (nome, f), y in zip(linhas, y_lin):
        x0, x1, xm = X(f["p10"]), X(f["p90"]), X(f["p50"])
        svg.append(f'<rect x="{x0:.0f}" y="{y - 18}" width="{x1 - x0:.0f}" height="36" rx="18" fill="#9fc4bc"/>')
        svg.append(f'<circle cx="{xm:.0f}" cy="{y}" r="16" fill="{ESCURO}" stroke="#f6f5f2" stroke-width="3"/>')
        labs.append(f'<p class="rot" style="left:0;top:{y - 16}px;width:440px;color:{TEXTO};font-weight:600">{nome}</p>')
        labs.append(lab(x0 - 14, y, f"mês {num(f['p10'])}", 24, "r", w=110))
        labs.append(lab(x1 + 14, y, f"mês {num(f['p90'])}", 24, "l", w=110))
        labs.append(lab(xm, y - 40, f"mês {num(f['p50'])}", 26, "c", TEXTO, 700, w=120))
    graf = grafico(W, H, "".join(svg), labs,
                   f"Com 15% de comissão, o primeiro mês com lucro fica entre o mês {num(a['p10'])} e o {num(a['p90'])}, mediana mês {num(a['p50'])}; "
                   f"o prejuízo inicial é recuperado entre o mês {num(r['p10'])} e o {num(r['p90'])}, mediana mês {num(r['p50'])}.")
    tr = []
    for l in q["tabela"]:
        st = ' style="background:#e7efec"' if abs(l["comissao"] - 0.15) < 1e-9 else ""
        tr.append(f'<tr{st}><td>{pct(l["comissao"])}</td><td style="text-align:right">{num(l["equilibrio_pedidos"])}</td>'
                  f'<td style="text-align:right">mês {l["primeiro_mes_lucro"]}</td><td style="text-align:right">mês {l["acumulado_positivo"]}</td></tr>')
    corpo = topo("Quando começa o lucro · comissão de 15%",
                 f"{num(base15['equilibrio_pedidos'])} pedidos pagam o mês e o lucro vem no mês {base15['primeiro_mes_lucro']}")
    corpo += "\n" + graf
    corpo += (
        '\n<div style="display:flex;gap:64px;align-items:flex-start">\n'
        '<table class="tabela entra d1" style="width:1100px;font-size:26px">\n'
        '<tr><th style="width:19%">Comissão</th><th style="text-align:right">Pedidos por mês para empatar</th>'
        '<th style="text-align:right">1º mês com lucro</th><th style="text-align:right">Prejuízo recuperado</th></tr>\n'
        + "".join(tr) + "\n</table>\n"
        '<div class="entra d2" style="flex:1;display:flex;flex-direction:column;gap:16px">\n'
        '<p class="nota">Barra: 80% dos cenários (P10 a P90). Ponto: mediana. Tabela: cenário base.</p>\n'
        f'<p class="nota">Antes de salários e da construção do app: cada R$ 1.000 de salário por mês pede +{num(q["pedidos_por_mil_de_custo_fixo"])} pedidos.</p>\n'
        "</div>\n</div>"
    )
    notas = (f"O produto custa cerca de {brl(q['custo_fixo'])} por mês para ficar no ar. Com 15% de comissão, cada pedido deixa {brl(base15['margem'], 2)}, "
             f"então {num(base15['equilibrio_pedidos'])} pedidos por mês pagam o mês. No ritmo base de crescimento, isso acontece no mês {base15['primeiro_mes_lucro']} do piloto, "
             f"e no mês {base15['acumulado_positivo']} o lucro já cobriu o prejuízo dos primeiros meses. "
             f"Na simulação, o primeiro mês com lucro fica entre o mês {num(a['p10'])} e o {num(a['p90'])} em 80% dos casos; "
             f"em {pct(q['sem_lucro_no_horizonte_15'])} dos cenários não há lucro em {q['horizonte']} meses, quase sempre por marketing caro demais. "
             "Isso é antes de salários e do investimento de construção: um salário de R$ 5.000 por mês, por exemplo, leva o equilíbrio para cerca de 275 pedidos por mês.")
    escrever("lucro", secao("lucro", corpo, notas))


for f in (slide_exemplo, slide_custos, slide_premissas, slide_formulas, slide_equilibrio, slide_cacmax,
          slide_comissao, slide_projecao, slide_lucro, slide_cenarios, slide_tornado, slide_precisao, slide_teste):
    f()
print(f"13 slides gravados em {SL}")
