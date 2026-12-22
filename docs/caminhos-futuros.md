# Caminhos possíveis para o futuro

Funcionalidades e frentes **fora do escopo inicial**, registradas para não se perderem.
Nada aqui é compromisso: cada item precisa ser validado (demanda, custo, viabilidade técnica e legal) antes de entrar no roadmap.

> Escopo inicial (referência): marketplace de **óculos de grau** de óticas parceiras, com
> receita digitalizada e **medições feitas pelo próprio cliente via visão computacional** no app.

---

## 1. Lentes de contato

**O que é:** vender lentes de contato (descartáveis diárias, quinzenais, mensais, tóricas, multifocais) das óticas parceiras.

**O que muda em relação aos óculos:**
- Receita própria, diferente da de óculos: além de ESF/CIL/EIXO/ADD, exige **curva base (BC)**, **diâmetro (DIA)**, marca/modelo da lente e, às vezes, a "dominância" do olho em multifocais.
- **Não usa DP nem altura**: a visão computacional não é necessária neste fluxo.
- Não há montagem nem laboratório: é revenda de produto pronto, com estoque, validade e lote.
- Modelo de **recompra / assinatura** (reposição automática a cada X dias) é natural aqui.
- Regulação: lente de contato é produto para saúde (ANVISA). A receita de óculos **não** serve para lente de contato.

**Pré-requisitos:** catálogo com variações por grau (SKUs grandes), controle de validade de receita, integração de estoque com as óticas.

---

## 2. Óculos de sol

### 2.1 Óculos de sol sem grau
- O mais simples possível: produto pronto, sem receita e sem medição.
- Pode ser uma porta de entrada para atrair público e testar a operação logística com as óticas.

### 2.2 Óculos de sol com grau
- Reaproveita **todo o fluxo de óculos de grau** (receita + medições por visão computacional).
- Diferenças: opções de lente solar (coloração, polarizado, espelhado) e armações curvas (**ângulo de curvatura / wrap**), que exigem lentes free-form e medições adicionais.

---

## 3. Lentes progressivas / multifocais (se não entrarem no MVP)

- Exigem **altura pupilar** medida com a armação escolhida no rosto, com tolerância de cerca de 1 mm.
- Caminhos possíveis para viabilizar sem ida à ótica:
  1. Estimar a altura pelo modelo 3D da armação no try-on virtual (precisa de validação de precisão).
  2. Enviar a armação primeiro, o cliente mede com ela no rosto pelo app e as lentes são montadas depois.
  3. Medição presencial opcional na ótica parceira mais próxima.
- Medidas avançadas para lentes personalizadas: distância vértice, ângulo pantoscópico, wrap.

---

## 4. Exame de vista / renovação de receita

- **Agendamento** de exame com oftalmologistas parceiros direto pelo app, para clientes sem receita ou com receita vencida.
- **Lembrete de renovação** da receita (por exemplo, anual).
- Atenção legal: testes de acuidade online **não substituem** exame médico; verificar a regulamentação antes de oferecer qualquer "teste de vista" no app.

---

## 5. Troca de lentes em armação própria

- O cliente envia a armação que já tem (ou leva a uma ótica parceira) e compra só as lentes.
- Exige logística reversa e leitura do formato da armação (traçado) pela ótica.

---

## 6. Provador virtual de armações

**Decidido (21/12/2026): fora do MVP.**

- O cliente vê a armação no próprio rosto pela câmera do celular antes de comprar.
- Reaproveita a mesma detecção facial usada nas medições.
- Custo principal: cada armação de cada ótica precisa de um modelo 3D (ou de fotos padronizadas para gerar um), o que pesa no cadastro das óticas parceiras.
- Evolução natural: recomendação de armação por formato de rosto e estimativa da altura pupilar (base para as progressivas, ver a seção 3).

---

## 7. Relacionamento com o cliente (fora do MVP, decidido em 21/12/2026)

- **Avaliações** de óticas e produtos: entram quando houver óticas suficientes para o cliente comparar (no piloto serão 3 a 5).
- **Cupons e promoções completos**: no MVP haverá, no máximo, um cupom simples de lançamento.
- **Avisos por WhatsApp**: no MVP, as atualizações do pedido vão por notificação no app e por e-mail.
- **Entrega no mesmo dia por motoboy** (por exemplo via Lalamove, que tem API em São Paulo): no MVP, o frete é pelo Melhor Envio (Correios, Jadlog, Loggi etc.) e quem tem pressa pode retirar na ótica.

---

## 8. Outras ideias

- **Recomendação automática de lente** (índice/material) com base no grau e na armação escolhida, com simulação visual da espessura.
- **Versão web** completa, caso o lançamento seja só em app.
- **Programa de fidelidade / garantia estendida / seguro** contra quebra.
- **B2B:** fornecer a tecnologia de medição por visão computacional como serviço (SDK/API) para outras óticas.
