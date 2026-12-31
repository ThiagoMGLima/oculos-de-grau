# EyeIA: marketplace de óculos de grau

EyeIA é o marketplace onde óticas parceiras vendem óculos de grau e o cliente compra sem ir à ótica: envia a receita e mede o próprio rosto com a câmera do celular.

## Participantes

**Plataforma**:
O negócio que opera o app e intermedia as vendas entre cliente e ótica, remunerado por comissão.
_Evitar_: loja, e-commerce (para se referir ao negócio)

**Ótica parceira**:
Estabelecimento que vende, produz e entrega os óculos pela plataforma e é a vendedora oficial perante o cliente.
_Evitar_: clínica, loja, lojista, fornecedor

**Cliente**:
Pessoa que compra óculos pelo app.
_Evitar_: usuário (quando se trata de quem compra), paciente, comprador

**Dono da ótica**:
Papel de usuário de uma ótica parceira que gerencia catálogo, preços, prazos, dados bancários e usuários.

**Atendente da ótica**:
Papel de usuário de uma ótica parceira que opera pedidos e estoque.

## Receita

**Receita**:
Prescrição de óculos emitida por um profissional, com os valores de correção de cada olho; vale por até 12 meses a partir da emissão.
_Evitar_: grau (como sinônimo do documento), prescrição, exame

**OD / OE**:
Olho direito e olho esquerdo; cada valor da receita e cada medida monocular pertence a um deles.

**Esférico**:
Valor da receita que corrige miopia (negativo) ou hipermetropia (positivo), em dioptrias.
_Evitar_: ESF como palavra solta, grau

**Cilíndrico**:
Valor da receita que corrige astigmatismo, em dioptrias.
_Evitar_: CIL como palavra solta

**Eixo**:
Ângulo, de 0° a 180°, que orienta o cilíndrico; só existe quando há cilíndrico.

**Adição**:
Acréscimo positivo de dioptrias para visão de perto.
_Evitar_: ADD como palavra solta

**Transposição**:
Reescrita equivalente de uma receita com cilíndrico positivo para a forma com cilíndrico negativo.

**Faixa de grau**:
Intervalo padronizado de valores de receita usado para definir preço e prazo de uma lente.

## Medição

**Medição**:
Sessão em que o cliente mede o próprio rosto com a câmera do celular e obtém as medidas.
_Evitar_: escaneamento, exame, aferição

**DP (distância pupilar)**:
Distância entre os centros das duas pupilas, em milímetros.
_Evitar_: distância interpupilar, PD

**DNP (distância naso-pupilar)**:
Distância do centro do nariz ao centro de uma pupila, medida separadamente para OD e OE.
_Evitar_: DP monocular, meia DP

**DP de perto**:
DP para visão de perto, calculada a partir da DP de longe para uma distância de leitura padrão.

**Altura pupilar**:
Distância vertical da pupila à borda inferior da lente na armação escolhida; não é coletada no MVP.
_Evitar_: altura de montagem

**Método de escala**:
A referência usada para converter a imagem em milímetros: íris, olhos estimados pelo ARKit, mapa de profundidade ou cartão.

**Mapa de profundidade**:
A distância de cada ponto do rosto à câmera, medida pelo sensor TrueDepth do iPhone.
_Evitar_: imagem de profundidade, nuvem de pontos

**Limbo**:
A borda entre a íris e a parte branca do olho. O centro dela é usado como posição da pupila.

**Confiança da medição**:
Indicação de quão confiável é uma medição, usada para aceitar, repetir ou sugerir um caminho alternativo. Medir igual várias vezes não basta: a confiança alta exige um aparelho conferido.

**Aparelho conferido**:
Modelo de iPhone em que a escala da medição foi comparada com um gabarito de tamanho conhecido e o mapa de profundidade está alinhado com a imagem.
_Evitar_: aparelho homologado, aparelho compatível

**Medida alterada pelo cliente**:
Medida que o cliente corrigiu manualmente depois da medição; a responsabilidade por erro nela passa a ser do cliente.

**Medida informada**:
Medida digitada pelo cliente a partir de uma fonte externa, quando a medição pelo celular não é possível.

**Teste de precisão**:
Comparação entre medições do app e medições de referência feitas na ótica, com critério de aprovação definido antes do teste; condição para o lançamento.

## Catálogo

**Armação**:
Modelo de óculos sem lentes oferecido por uma ótica parceira, com suas medidas físicas.
_Evitar_: produto (quando se trata da armação), óculos

**Variante**:
Versão de uma armação numa cor específica, com fotos e estoque próprios.
_Evitar_: SKU, cor (como entidade)

**Medidas da armação**:
Largura da lente, ponte, haste, altura da lente e diagonal efetiva; iguais em todas as variantes.
_Evitar_: tamanho

**Visão simples**:
Lente com uma única correção em toda a superfície, para longe ou para perto; o único tipo vendido no MVP.
_Evitar_: monofocal

**Cardápio de lentes**:
Conjunto padronizado de níveis de lente e tratamentos, igual para todas as óticas parceiras.
_Evitar_: tabela de lentes, catálogo de lentes

**Nível de lente**:
Item do cardápio (por exemplo Básica, Intermediária, Premium) que define material e tratamentos inclusos.
_Evitar_: tipo de lente, plano

**Tratamento**:
Propriedade adicional da lente, como antirreflexo ou filtro de luz azul.

**Oferta de lente**:
Preço e prazo de produção que uma ótica parceira define para um nível de lente numa faixa de grau.

**Vitrine**:
As armações de uma única ótica parceira. O cliente escolhe primeiro a ótica e depois a armação, na vitrine dela.
_Evitar_: catálogo geral, loja

## Pedido

**Pedido**:
Compra de uma armação com lentes de uma única ótica parceira, com cópia fixa da receita, das medidas e do produto no momento da compra.
_Evitar_: compra, venda, ordem de serviço

**Aceite**:
Confirmação da ótica de que vai produzir o pedido, feita em até 1 dia útil.

**Conferência**:
Verificação final, pela ótica, da receita e das medidas de um pedido antes da produção.
_Evitar_: aprovação, validação (para esta etapa)

**Pedido de correção**:
Solicitação da ótica para o cliente corrigir receita ou medidas; o cliente tem até 7 dias para responder.
_Evitar_: pendência

**Retirada**:
Entrega do pedido ao cliente no balcão da ótica parceira.

**Refação**:
Novo pedido, vinculado a um pedido entregue, para refazer os óculos por erro de produção, de medição ou do cliente.
_Evitar_: troca, retrabalho, remontagem

**Responsável pelo custo**:
Quem paga a refação: a ótica (erro de produção), a plataforma (erro da medição pelo app) ou o cliente (erro dele).

## Dinheiro

**Comissão**:
Parte do valor de cada pedido que fica com a plataforma.

**Repasse**:
Transferência à ótica parceira do valor do pedido menos a comissão, liberada após a entrega ou retirada, em lote semanal.
_Evitar_: pagamento à ótica, payout, split (como sinônimo)
