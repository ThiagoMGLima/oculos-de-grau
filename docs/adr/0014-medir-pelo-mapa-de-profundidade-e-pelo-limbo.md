# A medição usa o mapa de profundidade do ARKit e a borda da íris

Nos iPhones com Face ID, a escala passa a vir do mapa do TrueDepth que o próprio ARKit entrega (`ARFrame.capturedDepthData`), lido na pele das pálpebras. O centro de cada pupila passa a vir da borda da íris (limbo), ajustada na resolução da câmera. A DNP passa a ser medida a partir do meio do nariz, na altura das plaquetas, também no mapa. As contas ficam em TypeScript; o Swift só recorta os olhos e o mapa.

- O ARKit estima os olhos com um rosto genérico; o mapa mede o rosto da pessoa.
- O MediaPipe reduz o rosto a 256×256 antes de achar a íris: cada pixel dele vale ~1 mm.
- O pupilômetro se apoia nos lados do nariz, não na ponte.

No teste sintético, nas mesmas 244 sessões, a DP a ±1 mm foi de 61% para 98%, e a DNP a ±0,5 mm, de 38% para 81% (`tools/teste-sintetico`). É triagem: quem decide é o teste com pessoas.

## Opções consideradas

- **Trocar o ARKit por captura própria com AVFoundation**: daria mais resolução e controle de foco, mas perderia a pose da cabeça pronta e custaria um módulo novo. O ARKit já entrega o mesmo mapa. Só vale se o teste com iPhone mostrar que falta resolução ou que os intrínsecos do ARKit estão errados.
- **Profundidade do osso em volta do olho, da testa ou da bochecha**: a distância desses pontos à pupila varia de 2 a 3,5 mm entre pessoas; a das pálpebras, ~1 mm.
- **Corrigir o centro de rotação do olho pelo grau** (`11,7 − 0,25 × SE`): o estudo de onde vem o valor de 11,7 mm não achou correlação útil com o grau.
- **Elipse em vez de círculo no limbo**: o olho aponta para a câmera, e só os lados da íris aparecem; os parâmetros a mais ficariam soltos.
- **Somar um desvio fixo pela diferença entre eixo visual e pupilar** (ângulo kappa): só com dados do piloto. O limbo e a pupila não têm o mesmo centro, então o valor da literatura não se aplica direto.

## Consequências

- O método antigo (`profundidade`) e o da íris continuam sendo calculados, para o teste de precisão comparar os três nos mesmos quadros.
- `palpebraAFrenteDaPupilaMm` (3 mm) saiu de rostos sintéticos e precisa ser calibrado no piloto. Um erro de 1 mm nele muda a DP em ~0,15 mm.
- Cada quadro com sensor também mede o diâmetro da íris. Se a média de um aparelho fugir de ~11,8 mm, a escala dele está errada; o relatório do teste de precisão avisa.
- Quem tem a pálpebra caída ou olhos claros tem mais quadros recusados e pode precisar repetir.
- iPhones sem Face ID continuam só com a íris, com confiança no máximo média.
