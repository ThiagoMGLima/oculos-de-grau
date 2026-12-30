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

# plano, saída, navegadores em paralelo, quadros por sessão, [pasta para fotos]
node src/rodar.cjs dados/pop.json dados/pop.jsonl 4 18
node dados/analise.cjs dados/pop.jsonl
node dados/analise.cjs dados/gui.jsonl todos     # inclui quadros que as checagens rejeitariam
node dados/varredura.cjs dados/pop.jsonl         # quanto o sensor pode errar
```

Se o `playwright` não estiver instalado globalmente, use `NODE_PATH=dados/npm/node_modules` e rode antes `dados/npm/node_modules/.bin/playwright install chromium`.

Depois de mudar a geometria, rode `preparar.sh` e a análise de novo: os `.jsonl` guardam os quadros brutos, então não é preciso renderizar outra vez. Para usar outros landmarks (por exemplo, na ponte do nariz), é preciso salvá-los em `src/pagina.ts` e renderizar. O plano tem semente fixa; o tremor e o ruído de cada quadro, não.

## O que é simulado

- Rostos: 100 modos de identidade do ICT-FaceKit; DP de 62,3 ± 3,8 mm.
- Íris de 11,7 ± 0,5 mm, seis tons de pele, quatro cores de íris, luz, ruído, desfoque, distância de 32 a 48 cm e campo de visão de 68° a 82°.
- Pupila 10 mm à frente do centro de rotação, o mesmo valor suposto pelo app: erros nesse parâmetro não aparecem aqui.
- Referência do nariz: vértice da ponte na linha média do modelo. O pupilômetro se apoia no nariz e pode dar outra linha.
- Sem cílios, óculos, piscadas nem lente da câmera com distorção.

## Resultados de 30/12/2026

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

## Próximos passos

1. Combinar vários pontos do nariz em vez de só o 168 e repetir o teste.
2. Medir o erro real do ARKit num iPhone e trocar os valores supostos.
3. Testar técnicas da pesquisa sobre precisão antes de levá-las ao app.
