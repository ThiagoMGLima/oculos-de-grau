# Teste sintético da medição

Mede o erro da DP e da DNP em rostos 3D com medidas conhecidas. Cada rosto é renderizado como a câmera o veria, passa pelo MediaPipe real e pelo código de medição do app.

**É triagem, não validação.** Os rostos são sintéticos e o erro do ARKit é suposto. Quem decide é o teste de precisão com pessoas e pupilômetro (`docs/arquitetura.md`).

## Como rodar

Precisa de Node 22, Python 3 com `numpy` e `matplotlib`, dependências do repositório (`pnpm install`) e um clone do [ICT-FaceKit](https://github.com/ICT-VGL/ICT-FaceKit) (licença MIT, ~450 MB, fora do git).

```bash
cd tools/teste-sintetico
ICT_FACEKIT=/caminho/ict-facekit ./preparar.sh

node src/plano.cjs demo dados/demo.json          # 8 sessões, ~10 s
node src/plano.cjs pop dados/pop.json            # 240 pessoas × 2, ~8 min
node src/plano.cjs gui dados/gui.json 9          # 24 pessoas × 9 guinadas, ~3 min
node src/plano.cjs iphone dados/iphone.json      # 240 pessoas × 2 como o iPhone vê, com mapa de profundidade, ~5 min

# plano, saída, navegadores em paralelo, quadros por sessão, [pasta para fotos]
node src/rodar.cjs dados/pop.json dados/pop.jsonl 4 18
node dados/analise.cjs dados/pop.jsonl
node dados/analise.cjs dados/gui.jsonl todos     # inclui quadros que as checagens rejeitariam
node dados/varredura.cjs dados/pop.jsonl         # quanto o sensor pode errar

node src/rodar.cjs dados/iphone.json dados/iphone.jsonl 3 16
node dados/limbo.cjs dados/iphone.jsonl          # ajuste da borda da íris contra o MediaPipe
node dados/tecnicas.cjs dados/iphone.jsonl 480 2 # métodos comparados; o último número é o σ da escala do mapa, em mm a 40 cm
```

Se o `playwright` não estiver instalado globalmente, use `NODE_PATH=dados/npm/node_modules` e rode antes `dados/npm/node_modules/.bin/playwright install chromium`.

Depois de mudar a geometria, rode `preparar.sh` e a análise de novo: os `.jsonl` guardam os quadros brutos, então não é preciso renderizar outra vez. Para usar outros landmarks (por exemplo, na ponte do nariz), é preciso salvá-los em `src/pagina.ts` e renderizar. O plano tem semente fixa; o tremor e o ruído de cada quadro, não.

## O que é simulado

- Rostos: 100 modos de identidade do ICT-FaceKit; DP de 62,3 ± 3,8 mm.
- Íris de 11,7 ± 0,5 mm, seis tons de pele, quatro cores de íris, luz, ruído, desfoque, distância de 32 a 48 cm e campo de visão de 68° a 82°.
- Planos `demo`, `pop` e `gui`: pupila 10 mm à frente do centro de rotação, e a análise usa os mesmos 10 mm (o app usa 11,7): erros nesse parâmetro não aparecem.
- Plano `iphone`: imagem de 1080×1440, cílios, pálpebra até 35% fechada, centro de rotação a 11,7 ± 1,5 mm e mapa de 480×640. O mapa recebe ruído de ~0,6 mm por ponto correlacionado em ~3 px, 3% de furos, leve torção, erro de escala por sessão e nenhum valor sobre o olho.
- Referência do nariz: vértice da ponte na linha média do modelo. O pupilômetro se apoia no nariz e pode dar outra linha.
- Sem óculos, piscadas nem lente da câmera com distorção; cílios só no plano `iphone`.
- Pupila no centro da íris e olhar exato na câmera: a diferença entre eixo visual e pupilar (ângulo kappa) não existe aqui.

## Resultados de 30/12/2026

### Plano `pop`: MediaPipe sozinho

População: 480 medições, 468 aproveitadas.

| Método | Viés DP | σ DP | Erro médio DP | DP a ±1 mm | Erro médio DNP | DNP a ±0,5 mm | DNP a ±1 mm |
|---|---|---|---|---|---|---|---|
| Íris (navegador) | −3,15 | 3,09 | 3,69 | 16% | 1,93 | 14% | 29% |
| Profundidade e pose perfeitas | 0,31 | 0,61 | 0,55 | 87% | 0,65 | 47% | 79% |
| Profundidade σ 5 mm, pose σ 1° | 0,41 | 0,97 | 0,84 | 64% | 0,80 | 39% | 69% |
| Profundidade σ 10 mm, pose σ 2° | 0,54 | 1,65 | 1,39 | 44% | 1,13 | 29% | 53% |

Valores em mm. Critério de exemplo: DP a ±1 mm em 90%, DNP a ±0,5 mm em 80%, erro médio da DP até 0,7 mm.

- **Prova do banco:** com pontos perfeitos, a DP tem viés de 0,01 mm e σ de 0,05 mm.
- **Íris:** o MediaPipe quase não percebe o tamanho real (inclinação 0,10; correlação 0,08) e mede 6% a mais (σ 6,7%). Informar a íris exata da pessoa não melhora.
- **Confiança:** 408 das 468 medições pela íris saíram com confiança alta, com erro médio de 3,76 mm. Ela mede repetibilidade, não exatidão.
- **Correção da pose:** com 8° de guinada, o desvio entre OD e OE cai de ~3 mm para ~0,1 mm.
- **Gargalo da DNP:** a posição horizontal da ponte (ponto 168) tem σ de 0,65 mm. A distância entre as pupilas na imagem tem σ de 0,63 mm.
- **Tom de pele:** pela íris, viés da DP de −4,75 mm no tom mais escuro e de −1,7 a −2,6 mm nos três mais claros. Com o sensor, sem tendência.
- **Sensor:** σ de 2 mm na profundidade dá 81% a ±1 mm na DP; 5 mm dá 67%; 10 mm dá 45%.

- **Limbo na web:** com a borda da íris ajustada nos pixels da câmera, o viés da DP vai de −3,1 para 0,3 mm e a repetibilidade de 1,2 para 0,2 mm, mas o σ só cai de 3,1 para 2,8 mm: sobra a variação real do tamanho da íris entre pessoas (29% a ±1 mm).

### Plano `iphone`: técnicas da pesquisa sobre precisão

480 sessões, escala do mapa com σ de 2 mm, olhos do ARKit com σ de 5 mm e pose com σ de 1°. A DNP é comparada com o meio do nariz na altura das plaquetas.

| Método | n | Viés DP | σ DP | Erro médio DP | DP a ±1 mm | DNP a ±0,5 mm | DNP a ±0,75 mm | DNP a ±1 mm |
|---|---|---|---|---|---|---|---|---|
| Íris (MediaPipe) | 480 | −5,20 | 3,23 | 5,45 | 6% | 6% | 10% | 14% |
| Íris (limbo) | 424 | 0,41 | 3,05 | 2,26 | 27% | 27% | 37% | 49% |
| ARKit + MediaPipe (como era) | 480 | 0,38 | 1,44 | 1,12 | 58% | 32% | 44% | 58% |
| ARKit + limbo | 424 | 0,05 | 0,85 | 0,66 | 75% | 44% | 64% | 78% |
| Mapa + limbo | 424 | 0,10 | 0,55 | 0,37 | 98% | 80% | 93% | 98% |
| **Sessão completa do app** | 244 | 0,09 | 0,43 | 0,35 | 98% | 81% | 94% | 98% |
| Como era, nas mesmas 244 | 244 | 0,22 | 1,29 | 1,00 | 61% | 38% | 50% | 64% |

A sessão completa inclui as checagens de pose e só conta confiança alta ou média. Das 480, 164 têm a cabeça inclinada demais (o app pediria para endireitar) e 72 saem com confiança baixa (o app pediria para repetir).

- **Limbo:** o erro da distância entre as pupilas na imagem vai de 0,67 ± 1,14 mm para 0,04 ± 0,05 mm, sem tendência por tom de pele. A borda é aceita em 86% das sessões: 94% com íris escura, 74% com íris clara, 77% com a pálpebra mais fechada.
- **Erros grosseiros:** em 3 das 480 sessões o ajuste agarrou a pálpebra ou os cílios e a DP errou de 3 a 7 mm. Recusar o quadro em que a íris sai com tamanho impossível e exigir a borda na maioria dos quadros eliminou as três; o pior caso da sessão completa ficou em 1,6 mm.
- **Escala do mapa:** é o que mais pesa. Com σ de 0, 2 e 4 mm, a DP a ±1 mm fica em 99%, 98% e 88%.
- **Guinada:** o método do mapa não muda entre −9° e 9° (diferença média até 0,13 mm).

**O que pode estar otimista:** os 3 mm da pálpebra foram tirados destes mesmos rostos, o erro da pose e dos olhos do ARKit é suposto, e cílios e pálpebras são simplificados.

## Próximos passos

1. Rodar o app num iPhone com Face ID e comparar os intrínsecos do mapa com os da imagem (tela "Conferir quadro" do protótipo).
2. Medir o erro real do ARKit e do mapa e trocar os valores supostos.
3. No piloto com pupilômetro, calibrar a distância da pálpebra à pupila e o desvio médio da DP e da DNP.
