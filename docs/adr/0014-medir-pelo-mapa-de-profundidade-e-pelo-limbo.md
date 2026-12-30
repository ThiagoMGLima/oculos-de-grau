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
- **Limitar a distância a 38–45 cm**: sem diferença entre perto (até 38 cm), meio e longe (acima de 42 cm): DP a ±1 mm em 97%, 98% e 97%. Fica a faixa de 30 a 50 cm.
- **Parar quando o aparelho esquenta** (`thermalState`): a medição dura poucos segundos, e não achamos dado que ligue temperatura e erro do mapa. Rever se o teste com iPhone mostrar a medida andando em uso contínuo.
- **Cartão no rosto como escala nos aparelhos sem Face ID**: fora do MVP. Sem sensor, a medida sai com confiança baixa e o caminho é a medida informada ou a ótica.
- **Somar um desvio fixo pela diferença entre eixo visual e pupilar** (ângulo kappa): só com dados do piloto. O limbo e a pupila não têm o mesmo centro, então o valor da literatura não se aplica direto.

## Consequências

- O método antigo (`profundidade`) e o da íris continuam sendo calculados, para o teste de precisão comparar os três nos mesmos quadros.
- `palpebraAFrenteDaPupilaMm` (3 mm) saiu de rostos sintéticos e precisa ser calibrado no piloto. Um erro de 1 mm nele muda a DP em ~0,15 mm.
- **Confiança alta só em aparelho conferido.** Um erro de escala é igual em todos os quadros e não aparece na dispersão: no teste sintético, com a escala 5% errada, nenhuma DP ficou a ±1 mm e, mesmo assim, 73% a 80% das medições passavam em todas as checagens. Enquanto `aparelhos-conferidos.ts` estiver vazio, nada passa de média.
- **As distâncias focais não provam o alinhamento.** No iPhone XR e em alguns iPads, há relatos de o ARKit informar a mesma focal para o mapa e a imagem com o mapa 5% mais aberto. "Conferir aparelho", no protótipo, compara o meio do nariz no mapa e na imagem com o rosto indo de um lado ao outro. No teste sintético, acusou o defeito nas 60 pessoas, sem nenhum alarme falso.
- A calibração de fábrica da câmera varia: em medições publicadas, a focal informada errava de 0,8% a 2,8% conforme o modelo, com uma ou duas unidades de cada. Por isso o gabarito.
- O cliente precisa olhar para a lente, e não para a própria imagem: olhar 15 mm para o lado passa ~0,4 mm de uma DNP para a outra. A DP não muda.
- Cada quadro com sensor também mede o diâmetro da íris. Se a média de um aparelho fugir de ~11,8 mm, a escala dele está errada; o relatório do teste de precisão avisa. É uma conferência grossa: só acusa a partir de ~3%, o que já são ~2 mm de DP.
- Quem tem a pálpebra caída ou olhos claros tem mais quadros recusados e pode precisar repetir.
- iPhones sem Face ID continuam só com a íris, sempre com confiança baixa.
