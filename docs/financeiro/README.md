# Modelo financeiro

Modelo da apresentação de valores ao cliente (31/12/2026). Roda só com a biblioteca padrão do Python:

```bash
python3 docs/financeiro/modelo.py
```

O comando imprime um resumo e grava `resultados.json`, que não vai para o git: a semente é fixa, então o mesmo código sempre dá os mesmos números.

## Atualizar os slides

Depois de mudar uma premissa em `modelo.py`:

```bash
python3 docs/financeiro/modelo.py
python3 docs/financeiro/gerar_slides.py <pasta-do-deck>
```

`<pasta-do-deck>` é a pasta com `project/` baixada do deck "Marketplace de óculos de grau: produto e valores". O gerador reescreve 13 slides em `project/slides/`: exemplo, custos, premissas, formulas, equilibrio, cacmax, comissao, projecao, lucro, cenarios, tornado, precisao e teste. Os gráficos são SVG desenhados a partir dos números, com os rótulos em texto por cima. O gerador não mexe em `deck.json` nem em `deck.css`; as classes que ele usa (`grafico`, `rot`, `grande`, `formula`, `nota`, `legenda`) já estão no `deck.css`. Depois é só enviar os slides de volta ao deck.

Textos fixos dos slides (títulos e notas do apresentador) ficam no próprio `gerar_slides.py`. Alguns citam números, então vale reler os títulos quando os resultados mudarem muito.

## As contas

| Conta | Fórmula |
|---|---|
| Margem por pedido | `M = c·T·(1 − i) − v − CAC` |
| Ponto de equilíbrio | `N* = CF ÷ M` |
| CAC máximo | `CAC* = c·T·(1 − i) − v` |
| Demanda (curva S) | `N(t) = Nmax ÷ (1 + e^(−k(t − t0)))` |
| Resultado do mês | `R(t) = N(t)·M − CF` |
| Refação por pedido | `q · P_fora(σ) · K` |
| Fora da tolerância | `P_fora(σ) = Σ peso_g · 2·(1 − Φ(tol(g)/σ))` |
| Tolerância da DP | `2,5 mm` até 2,75 D; acima, `6,7/|g| mm` (ANSI Z80.1 + regra de Prentice) |

`c` comissão, `T` ticket médio, `i` imposto sobre a comissão, `v` custos do pedido (Pix, leitura da receita, atendimento, reserva de refação), `CAC` marketing por pedido, `CF` custo fixo mensal, `σ` erro da medição da DP.

Regra de revisão: no mês 6 o piloto já mostra a margem real. Se ela for negativa, a mídia paga para a partir do mês 7 e ficam só os pedidos orgânicos.

## Incerteza

Cada premissa em `PREMISSAS` tem (mínimo, mais provável, máximo) e vira uma distribuição triangular. A simulação de Monte Carlo sorteia 20 mil combinações e reporta P10, P25, P50, P75 e P90.

O que o modelo calcula:

- quantos pedidos pagam o mês, primeiro mês com lucro e mês em que o prejuízo inicial é recuperado (36 meses);
- simulação para comissões de 10%, 12%, 15%, 18% e 20%: chance de margem positiva, resultado mês a mês, acumulado em 24 meses e caixa para os meses no vermelho;
- sensibilidade (tornado) no resultado do mês 24;
- três cenários fixos: pessimista, base e otimista;
- tabela de CAC máximo por comissão × ticket;
- intervalo de 95% do erro real em função do tamanho do teste de precisão (qui-quadrado).

## O que ainda é estimativa

Marketing por pedido, ritmo de crescimento (`n_max`, `t0`, `k`), fração orgânica, custo de refação e a distribuição de graus dos clientes (`GRAUS`) não têm fonte: são o que o piloto precisa medir. O custo fixo não inclui salários nem a construção do app.

Fontes das demais premissas: ticket de óticas independentes (setor), comissão do Mercado Livre (10% a 19%), tarifas da Asaas (Pix R$ 1,99), preço da API da Anthropic (leitura da receita), dólar do Boletim Focus de 21/12/2026 (R$ 5,68) e volume de óculos da Abióptica (106,5 milhões por ano, ~53 milhões irregulares).
