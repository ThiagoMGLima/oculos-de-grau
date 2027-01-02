# A medição usa o mapa de profundidade do ARKit e a borda da íris

Nos iPhones com Face ID, a escala passa a vir do mapa do TrueDepth que o próprio ARKit entrega (`ARFrame.capturedDepthData`), lido na pele das pálpebras. O centro de cada pupila passa a vir da borda da íris (limbo), ajustada na resolução da câmera. A DNP passa a ser medida a partir do meio do nariz, na altura das plaquetas, também no mapa. As contas ficam em TypeScript; o Swift só recorta os olhos e o mapa.

- O ARKit estima os olhos com um rosto genérico; o mapa mede o rosto da pessoa.
- O MediaPipe reduz o rosto a 256×256 antes de achar a íris: cada pixel dele vale ~1 mm.
- O pupilômetro se apoia nos lados do nariz, não na ponte.

No teste sintético, nas mesmas 244 sessões, a DP a ±1 mm foi de 61% para 98%, e a DNP a ±0,5 mm, de 38% para 81% (`tools/teste-sintetico`). Numa rodada maior, com 1.000 rostos que não serviram para ajustar nada, deu 98% e 77%. É triagem: quem decide é o teste com pessoas.

## Opções consideradas

- **Trocar o ARKit por captura própria com AVFoundation**: daria mais resolução e controle de foco, mas perderia a pose da cabeça pronta e custaria um módulo novo. O ARKit já entrega o mesmo mapa. Só vale se o teste com iPhone mostrar que falta resolução ou que os intrínsecos do ARKit estão errados.
- **Profundidade do osso em volta do olho, da testa ou da bochecha**: a distância desses pontos à pupila varia de 2 a 3,5 mm entre pessoas; a das pálpebras, ~1 mm.
- **Corrigir o centro de rotação do olho pelo grau** (`11,7 − 0,25 × SE`): o estudo de onde vem o valor de 11,7 mm não achou correlação útil com o grau.
- **Elipse em vez de círculo no limbo**: o olho aponta para a câmera, e só os lados da íris aparecem; os parâmetros a mais ficariam soltos.
- **Medir em 2 ou 3 rajadas, a 38 e a 44 cm, e comparar**: não pega o erro que mais preocupa. Um erro de escala de 5% muda a DP igual nas duas distâncias (diferença de 0,01 mm no teste sintético). Só pegaria um erro fixo da distância, e o cliente teria de medir duas vezes. O gabarito, uma vez por modelo, pega os dois.
- **Limitar a guinada a 3° ou 1,5°**: não melhora nada. Em 2.000 sessões, a DNP a ±0,5 mm deu 77% com limite de 5°, 77% com 3° e 78% com 1,5°, e o limite de 3° recusa mais 13% das tentativas. O mesmo vale se o ARKit ler a guinada 30% menor do que é, porque o método do mapa já desconta a pose. Fica em 5°.
- **Limitar a distância a 38–45 cm**: sem diferença entre perto (até 38 cm), meio e longe (acima de 42 cm): DP a ±1 mm em 97%, 98% e 97%. Ficou a faixa de 30 a 50 cm (mudou depois: ver a nota sobre os 30 cm).
- **Parar quando o aparelho esquenta** (`thermalState`): a medição dura poucos segundos, e não achamos dado que ligue temperatura e erro do mapa. Rever se o teste com iPhone mostrar a medida andando em uso contínuo.
- **Cartão no rosto como escala nos aparelhos sem Face ID**: fora do MVP. Sem sensor, a medida sai com confiança baixa e o caminho é a medida informada ou a ótica.
- **Somar um desvio fixo pela diferença entre eixo visual e pupilar** (ângulo kappa): só com dados do piloto. O limbo e a pupila não têm o mesmo centro, então o valor da literatura não se aplica direto.

## Consequências

- O método antigo (`profundidade`) e o da íris continuam sendo calculados, para o teste de precisão comparar os três nos mesmos quadros.
- `palpebraAFrenteDaPupilaMm` (3 mm) saiu de rostos sintéticos e precisa ser calibrado no piloto. Um erro de 1 mm nele muda a DP em ~0,2 mm a 30 cm.
- **Confiança alta só em aparelho conferido.** Um erro de escala é igual em todos os quadros e não aparece na dispersão: no teste sintético, com a escala 5% errada, nenhuma DP ficou a ±1 mm e, mesmo assim, 73% a 80% das medições passavam em todas as checagens. Enquanto `aparelhos-conferidos.ts` estiver vazio, nada passa de média.
- **As distâncias focais não provam o alinhamento.** No iPhone XR e em alguns iPads, há relatos de o ARKit informar a mesma focal para o mapa e a imagem com o mapa 5% mais aberto. "Conferir aparelho", no protótipo, compara o meio do nariz no mapa e na imagem com o rosto indo de um lado ao outro. No teste sintético, acusou o defeito nas 60 pessoas, sem nenhum alarme falso.
- A calibração de fábrica da câmera varia: em medições publicadas, a focal informada errava de 0,8% a 2,8% conforme o modelo, com uma ou duas unidades de cada. Por isso o gabarito.
- O cliente precisa olhar para a lente, e não para a própria imagem: olhar 15 mm para o lado passa ~0,6 mm de uma DNP para a outra, a 30 cm. A DP não muda.
- Cada quadro com sensor também mede o diâmetro da íris. Se a média de um aparelho fugir de ~11,8 mm, a escala dele está errada; o relatório do teste de precisão avisa. É uma conferência grossa: só acusa a partir de ~3%, o que já são ~2 mm de DP.
- Quem tem a pálpebra caída ou olhos claros tem mais quadros recusados e pode precisar repetir.
- iPhones sem Face ID continuam só com a íris, sempre com confiança baixa.

## Nota de 31/12/2026: três rodadas, por outro motivo

> Substituída pela nota "uma captura só", no fim deste documento.

No primeiro teste num iPhone, cada medição deu um valor. A compra passou a medir em 3 rodadas, com a pessoa mudando o celular de posição entre elas, e a recusar quando elas discordam (`nucleo/rodadas.ts`). A opção "medir em 2 ou 3 rajadas", acima, continua rejeitada para o que ela propunha: **as rodadas não pegam erro de escala**, que é igual em todas. Elas reduzem só a variação de uma medição para outra. A escala continua dependendo do gabarito, e a confiança alta, do aparelho conferido.

- **Média, e não mediana:** com 3 valores, a média varia 0,58 σ e a mediana, 0,67 σ. O valor absurdo, que justificaria a mediana, já fica de fora pelo limite entre rodadas.
- **Limite de 1,5 mm:** é a diferença que 3 rodadas normais só passam em 5% das vezes, com o σ de 0,46 mm do teste sintético. Precisa ser revisto com a variação medida no iPhone.
- **Só uma rodada pode ser descartada por discordar.** Aceitar 3 de 5 faria a recusa de quem mede com σ de 1 mm cair pela metade: seria repetir até três baterem.

## Nota de 31/12/2026: medir a 30 cm

> A faixa estreita foi substituída pela nota "uma captura só", no fim deste documento. O alvo de 30 cm continua.

O app passa a pedir 30 cm, com folga de 2,5 cm para o balanço da mão, em vez de aceitar de 30 a 50 cm. O oval da tela passa a ter o tamanho de um rosto médio a essa distância; antes ele tinha tamanho fixo, e a 30 cm cortava o rosto na boca.

- **O ganho esperado é na repetição.** Com a faixa larga, cada medição saía de uma distância, e o que erra conforme a distância errava diferente em cada uma.
- **No erro médio, o teste sintético não mostra ganho.** As mesmas 240 pessoas, medidas duas vezes em cada distância: DP a ±1 mm em 96% a 30 cm e 97% a 40 cm; DNP a ±0,5 mm em 73% e 77%; repetir na mesma pessoa varia a DP em 0,43 e 0,45 mm. São diferenças menores que a margem do teste.
- **Há razões para os dois lados.** De perto, a íris aparece com ~40 px em vez de ~30, e o ruído do sensor é menor. Mas o que é fixo em milímetros (pálpebra, centro de rotação do olho, olhar fora da lente) pesa um terço a mais. O teste sintético supõe que a escala do sensor erra a mesma fração nas duas distâncias, o que só o iPhone pode dizer.
- **O gabarito tem de ser conferido a 30 cm**, a distância em que se mede.
- Para mudar, basta `distanciaAlvoMm` e a faixa em `parametros.ts`: o oval e os textos da câmera acompanham.

## Nota de 31/12/2026: uma captura só, com margem de distância, e o nariz conferido

No teste seguinte, num iPhone 13, a medição ficou cansativa: afastar e trazer o celular três vezes, e acertar 30 ± 2,5 cm. O EyeMeasure não pede nada disso. As rodadas saíram, e a faixa passou a ser de 28 a 45 cm.

- **O que as rodadas compravam não era o que faltava.** Entre a medição de três rodadas e a de uma, a DP mudou 0,3 mm, o mesmo que o EyeMeasure variou entre duas leituras. O que sobrou é um desvio de ~1,6 mm, igual de uma vez para a outra, que repetir não corrige. São só duas medições: a série de 10 precisa confirmar.
- **O que se perde:** a captura única não compara posições diferentes do celular. Na simulação, tirar a média de três rodadas baixava a variação da DP de 0,46 para 0,28 mm. Se a série no iPhone mostrar variação alta de uma medição para outra, a média volta a valer a pena, de um jeito que não canse.
- **No lugar delas**, o app compara o começo, o meio e o fim da própria captura e continua sozinho enquanto não baterem.
- **A faixa larga não custa precisão no teste sintético:** de 28 a 45 cm, a DP ficou a ±1 mm em 98% e a DNP a ±0,5 mm em 76%, como antes. O limite da cabeça para cima ou para baixo passou de 5° para 10° pelo mesmo motivo: a precisão é igual, e as recusas caem de 182 para 82 em 480.
- **O oval contradizia o texto.** A 35 cm, o rosto de quem testou já o preenchia, porque é mais largo que o rosto médio do desenho, e a tela mandava aproximar.

**O meio do nariz lido no mapa saiu errado.** Nos mesmos quadros, ele ficou 2,2 a 2,5 mm para o lado do que se vê na imagem; em outra medição, mais ainda. Nas fotos da tela, o nariz está 1 a 2 mm fora do meio, para o lado contrário do que o mapa diz. A DP não muda com isso, e por isso o defeito não aparecia na comparação com o EyeMeasure. A causa ainda não é conhecida. O teste sintético, em que o mapa e a imagem têm o mesmo centro por construção, não tinha como mostrar.

- Enquanto a causa não aparece, a DNP sai pela imagem quando os dois discordam em mais de 1,5 mm, com confiança no máximo média e um aviso na tela. No teste sintético, com o mapa 3 mm para o lado, isso leva a DNP a ±1 mm de 0% para 82%, contra 96% com o mapa certo.
- "Conferir aparelho" não pega este caso: ele procura uma diferença que muda com a posição do rosto, e um deslocamento fixo passa como alinhado.
- Para achar a causa, "Conferir aparelho", no protótipo, exporta a **leitura bruta**: o mapa dos olhos e do nariz em até 13 posições do rosto, sem foto. É dado biométrico: fica na memória e só vira arquivo quando a pessoa toca em exportar. A jornada de compra não muda (ADR 0003).
- **Não descontar 1,6 mm da DP para igualar o EyeMeasure.** Acertaria uma pessoa, sem saber se o erro é da escala do aparelho, da correção para longe ou do próprio EyeMeasure. A foto do gabarito separa a primeira causa das outras.

## Nota de 31/12/2026: a divisão entre os olhos ficou menos sensível

No teste seguinte no iPhone 13, a DP se repetiu bem, mas a DNP variou muito mais entre medições seguidas, sempre com o nariz do mapa recusado. Ou seja, a instabilidade estava na reserva, que dependia de um ponto só (a ponte do nariz) e da distância lida nas pálpebras de cada olho.

- **Linha dos olhos pela média de duas leituras**, pálpebras e pose do ARKit. O nariz fica ~25 mm à frente dessa linha, e cada grau de erro nela passa ~0,4 mm de uma DNP para a outra. Vale também quando o nariz vem do mapa.
- **Reserva pela ponte e pelos cantos internos dos olhos**, metade cada. Os cantos ficam quase no plano das pupilas e andam menos quando a cabeça vira.

No teste sintético (300 sessões de 150 pessoas novas), repetir a medida na mesma pessoa varia a DNP do OD em:

| Situação | Antes | Depois |
|---|---|---|
| Sem defeito | 0,40 mm | 0,33 mm |
| Pálpebra variando 1 mm a mais (σ) | 0,90 mm | 0,56 mm |
| Mapa 3 mm para o lado | 0,59 mm | 0,51 mm |
| Os dois juntos | 0,98 mm | 0,60 mm |

- **Não é a correção da causa.** O nariz do mapa, alinhado, continua sendo a melhor referência: por isso a leitura bruta do aparelho ainda é necessária.
- A DP não muda com nada disto.
- **Rejeitado: mais pontos do dorso do nariz.** A média de seis pares de pontos do MediaPipe repete pior que a ponte sozinha (0,69 contra 0,53 mm).
- **O meio dos cantos dos olhos pode não ser o meio do nariz.** Nos rostos sintéticos a diferença é de 0,4 mm (σ); em pessoas pode ser maior. Conferir na calibração.

## Nota de 01/01/2027: sem mandar confirmar numa ótica

O aviso na tela, que pedia para confirmar a DNP numa ótica quando o nariz do mapa não batia com o da imagem, saiu. Dispensar essa etapa é o objetivo do produto.

- Nesse caso a confiança continua no máximo média, e a exportação do protótipo continua marcando que a DNP veio da imagem.
- **Consequência:** ninguém mais confere a DNP depois do app. Ela precisa passar no teste de precisão antes da primeira venda.
