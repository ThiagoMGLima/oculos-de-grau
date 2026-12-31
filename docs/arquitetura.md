# Arquitetura

Visão técnica do MVP. Os termos seguem o [glossário](../GLOSSARY.md), e o porquê de cada escolha relevante está em [docs/adr](./adr/). As decisões de negócio e o escopo para o cliente estão no documento "Marketplace de óculos de grau: decisões e escopo".

## Componentes

```
                ┌──────────────────────┐        ┌──────────────────────────┐
                │  apps/mobile (Expo)  │        │  apps/web (Next.js)      │
                │  app do cliente      │        │  painel ótica + interno  │
                │  └ módulo nativo de  │        └────────────┬─────────────┘
                │    medição (MediaPipe│                     │ tRPC
                │    + ARKit)          │                     │
                └──────────┬───────────┘                     │
                           │ tRPC                            │
                           ▼                                 ▼
                ┌──────────────────────────────────────────────────────────┐
                │  apps/api (Fastify + tRPC + REST p/ webhooks)            │
                │  └ worker pg-boss (prazos, IA da receita, rastreio,      │
                │    liberação de repasse)                                 │
                └───┬──────────┬───────────┬───────────┬──────────┬────────┘
                    │          │           │           │          │
              Postgres     S3 sa-east-1  Gateway    Melhor     IA com visão
              (Fly gru)    (receitas e   (Asaas,    Envio      (receita)
                           fotos)        ADR 0011)  (frete)

packages/domain → regras ópticas, preço e máquina de estados (usado por mobile, web e api)
packages/db     → esquema Drizzle e migrations
```

## Stack

| Camada | Escolha |
| --- | --- |
| Monorepo | pnpm workspaces + Turborepo, TypeScript em tudo |
| App do cliente | React Native + Expo (development builds), EAS Build/Update, react-native-vision-camera |
| Medição | Expo Module próprio (Swift; Kotlin quando vier o Android): MediaPipe Tasks Vision (Face Landmarker) + ARKit nos iPhones com Face ID. A lógica da medição fica em TypeScript no próprio módulo; o nativo só entrega os dados de cada quadro |
| Painel web | Next.js + Tailwind + shadcn/ui, perfis: dono e atendente da ótica, admin e suporte da plataforma |
| API | Node.js + Fastify + tRPC; REST para webhooks |
| Banco | PostgreSQL + Drizzle ORM |
| Autenticação | Better Auth (e-mail com código, Google, Apple) |
| Tarefas agendadas | pg-boss (no Postgres), em processo worker separado |
| Arquivos | AWS S3 `sa-east-1`: bucket privado (receitas, links temporários) e público (fotos de produtos) |
| Pagamento | Asaas (candidato; ver ADR 0011), atrás de interface do domínio |
| Frete | Melhor Envio (cotação, etiqueta, rastreio por polling) |
| Notificações | Expo Push Notifications + Resend (React Email) |
| Monitoramento | Sentry (app, web, api) + logs pino, sem dados de saúde ou pessoais |
| Analytics | PostHog (funil e feature flags), sem dados de saúde ou pessoais |
| Busca | Postgres full-text + filtros |
| Hospedagem | Fly.io `gru` (API, worker, painel) + Fly Managed Postgres `gru` |
| CI | GitHub (privado) + GitHub Actions: lint, typecheck e testes |
| Idioma | Só pt-BR |
| Aparelhos | MVP só iOS 16+ (ADR 0013); Android 8 (API 26)+ na expansão |

## Domínio (`packages/domain`)

- **Unidades**: valores de receita em centésimos de dioptria e medidas em décimos de milímetro, sempre inteiros (ADR 0007).
- **Receita**: valores por olho (esférico, cilíndrico, eixo, adição); eixo obrigatório quando há cilíndrico; transposição de cilíndrico positivo para negativo; validade de 12 meses.
- **Medidas**: DNP de OD e OE para longe; DP de perto calculada pela fórmula de convergência com distância de leitura de 40 cm; sem altura pupilar no MVP (ADR 0002).
- **Cardápio e preço**: nível de lente × faixa de grau → oferta de lente da ótica (preço e prazo). Se a receita cai numa faixa que a ótica não atende, a opção não aparece.
- **Catálogo**: armação → variantes (cor, fotos, estoque); medidas da armação ficam na armação. Cada armação é de uma ótica: o cliente escolhe primeiro a ótica e depois a armação, na vitrine dela (decisão do cliente do projeto, 30/12/2026).
- **Pedido**: uma única ótica; cópia fixa de receita, medidas e produto (ADR 0008); refação é um novo pedido vinculado (ADR 0009).

### Máquina de estados do pedido

```
aguardando_pagamento → aguardando_aceite → em_producao → pronto ─┬→ enviado → entregue
                            │    ↑                               └→ aguardando_retirada → retirado
                            ↓    │
                     correcao_solicitada

Qualquer estado antes de em_producao → cancelado (com reembolso integral)
```

Cada transição registra ator (cliente, ótica, sistema, equipe) e momento num histórico de eventos. Prazos disparados por transições:

| Gatilho | Prazo | Se vencer |
| --- | --- | --- |
| Entrou em `aguardando_aceite` | 1 dia útil | Cancela com reembolso integral |
| Entrou em `correcao_solicitada` | 7 dias, com lembretes | Cancela com reembolso integral |
| Chegou a `entregue` ou `retirado` | Lote semanal | Repasse liberado à ótica |

## Medição

1. Instruções: sem óculos, boa luz, celular na altura dos olhos a cerca de 40 cm.
2. Checagens em tempo real: rosto de frente (inclinação < ~5°), olhos abertos, distância na faixa, iluminação. A captura só libera quando tudo passa.
3. Captura de ~30 quadros válidos, descarte de outliers e uso da mediana. Em cada quadro, a guinada e a arfagem da cabeça são corrigidas na conta (sem isso, 1° de guinada desloca ~0,4 mm de uma DNP para a outra). As pupilas são refeitas na resolução da câmera, pela borda da íris; o quadro em que a borda não aparece bem, ou em que a íris sai com tamanho impossível, não conta ("Abra mais os olhos").
4. Resultado com confiança da medição:
   - **alta**: mapa de profundidade, num modelo de iPhone já conferido com gabarito;
   - **média**: há medida do sensor, mas a escala daquele modelo ainda não foi conferida;
   - **baixa**: só a íris, medida instável ou sensor com dados que não batem → repetir ou caminho alternativo (medida informada ou medição numa ótica parceira).
5. Tela de conferência: o cliente pode alterar dentro de limites realistas. Uma diferença grande gera aviso, e o pedido chega marcado como medida alterada pelo cliente.

Métodos de escala, todos calculados sobre os mesmos quadros e comparados no teste de precisão (ADR 0003 e 0014):

| Método | Onde | De onde vem a escala | DNP medida a partir de |
|---|---|---|---|
| `mapa` (preferido) | iPhone com Face ID | mapa do TrueDepth, na pele das pálpebras | meio do nariz, na altura das plaquetas, lido no mapa |
| `profundidade` | iPhone com Face ID | olhos estimados pelo ARKit | ponte do nariz do MediaPipe |
| `iris` | todos | íris de 11,7 mm para todo mundo | ponte do nariz do MediaPipe |

A escala pela íris sai sempre com confiança baixa: o tamanho real da íris varia ~4% entre pessoas (~2,7 mm na DP), e nenhum processamento de imagem corrige isso. Nos métodos com sensor, o diâmetro da íris medido serve de conferência da escala.

### Protocolo do teste de precisão (fase 0)

São quatro etapas, nesta ordem. Uma etapa só começa quando a anterior passa: um erro de escala do aparelho, por exemplo, estragaria a calibração inteira.

**Etapa 1: conferir cada modelo de iPhone (sem participantes, ~15 min por modelo)**

Um erro de escala ou de alinhamento se repete igual em todos os quadros. A medição parece ótima e sai errada, e nenhuma checagem do app percebe. Por isso cada modelo é conferido uma vez, e de novo depois de uma atualização grande do iOS.

Usa a versão de teste do app ("EyeIA teste", `br.com.oculos.app.teste`), que sai dos perfis `preview` e `testflight` do EAS ou de `pnpm ios` num Mac. Só nela a tela inicial tem o botão "Protótipo de medição".

1. *Mapa alinhado com a imagem.* No protótipo, "Conferir aparelho": olhar para a lente e levar o celular de um lado ao outro. Fazer 3 vezes ("Recomeçar" entre elas). Passa se as 3 derem "Mapa alinhado" (desvio até 2%).
2. *Escala com gabarito.* Imprimir `tools/teste-precisao/gabarito.pdf` (duas cruzes a 80 mm, com a ficha para anotar) em papel fosco e tamanho real, colar num cartão rígido e medir a distância com paquímetro. Encostar o cartão na testa, logo acima das sobrancelhas. Na mesma tela, tocar em "Foto do gabarito", ampliar a foto e tocar nas duas cruzes. Fazer 5 fotos a 35, 5 a 40 e 5 a 45 cm.
   - Passa se o erro médio ficar até 0,5% (0,4 mm em 80 mm) em cada distância. Na DP, 0,5% são ~0,3 mm.
   - Se o erro for parecido nas três distâncias, é de escala (distância focal). Se mudar com a distância, é do sensor.
3. Se possível, repetir em outro aparelho do mesmo modelo: se os dois discordarem, conferir só por modelo não basta.
4. Quem passa entra em `aparelhos-conferidos.ts`. Só nesses modelos a medição pode sair com confiança alta.

**Etapa 2: ensaio (8–10 pessoas)**

Pelo navegador (`/teste` na versão web), para ensaiar o procedimento e a ficha. Ele usa só a escala pela íris: não calibra, não aprova e não reprova nada do método do iPhone.

**Etapa 3: calibração (~30 pessoas, no iPhone)**

Acerta o que só pessoas podem dizer:

- `palpebraAFrenteDaPupilaMm`, que hoje vem de rostos sintéticos;
- o desvio médio da DP e de cada DNP contra o pupilômetro. É esperado que exista: o pupilômetro usa o reflexo na córnea, e a DP dele sai ~0,5 mm menor que entre os centros das pupilas (Wesemann, 2010); e a borda da íris não tem o mesmo centro que a pupila.

Depois disso, os parâmetros ficam congelados.

**Etapa 4: validação (~90 pessoas novas, para ter 80 válidas)**

- Ninguém da calibração participa: medir nas mesmas pessoas em que se ajustou faz o resultado parecer melhor do que é.
- Variar idade, formato de rosto, tom de pele, cor dos olhos e grau. Com 80 pessoas, a margem de um percentual perto de 90% é de ~7 pontos.
- Pelo menos 2 modelos de iPhone por pessoa, todos aprovados na etapa 1. Todos os métodos de escala rodam em cada um. Se possível, incluir um iPhone SE.

**Nas etapas 3 e 4**

- Referência: pupilômetro da ótica, sempre o mesmo e aferido antes, com 3 leituras, tirando e recolocando o aparelho; a referência é a média. Com só uma, o erro do próprio pupilômetro conta contra o app.
- 3 medições por pessoa em cada aparelho (repetibilidade), olhando para a lente, e não para a tela: olhar 15 mm para o lado passa ~0,4 mm de uma DNP para a outra.
- Os valores medidos não aparecem para quem conduz o teste.
- Anotar as tentativas recusadas e o motivo, e não só as aceitas.
- Fotos guardadas só durante o teste, com consentimento.
- Métricas: erro médio absoluto, % dentro da tolerância na DP e em cada DNP, gráfico de Bland-Altman; resultados por método e por aparelho.

**Critério de aprovação**

Definido pelo cliente do projeto **antes** da etapa 4. Sugestão para a conversa:

| Medida | Exemplo atual | Sugestão |
|---|---|---|
| DP | ±1 mm em 90% | ±1 mm em 90% |
| DNP | ±0,5 mm em 80% | ±0,75 mm em 80% e ±1 mm em 90% |

O critério deve sair do erro aceitável nas lentes, e não do que o app alcança. Mas convém saber o que é alcançável: a tabela mostra a chance de aprovar com 80 pessoas e 3 leituras do pupilômetro, se o app for tão bom com pessoas quanto no teste sintético. O pupilômetro e o encaixe no nariz também erram, e isso entra na conta.

| Critério | Resultado esperado | Chance de aprovar |
|---|---|---|
| DP ±1 mm em 90% | 94% | 93% |
| DNP ±0,5 mm em 80% (exemplo atual) | 65% | ~0% |
| DNP ±0,75 mm em 85% (pesquisa) | 83% | 39% |
| DNP ±1 mm em 95% (pesquisa) | 93% | 31% |
| DNP ±0,75 mm em 80% | 83% | 90% |
| DNP ±1 mm em 90% | 93% | 96% |

## Segurança e LGPD

- Receita e medidas são dados de saúde (sensíveis): consentimento específico registrado com data e versão do termo.
- Fotos de receita só no bucket privado, acessadas por links temporários.
- Criptografia em repouso pelos provedores.
- Registro de auditoria de cada acesso a receita (ótica, equipe interna).
- Exclusão dos dados a pedido do cliente.
- Nenhuma foto do rosto guardada fora do teste de precisão.
- Nenhum dado de saúde ou pessoal em logs, Sentry ou PostHog.

## Compatibilidade app ↔ API

- A API só recebe mudanças retrocompatíveis: adicionar sim, remover ou renomear não.
- Versão mínima do app checada ao abrir; abaixo dela, atualização obrigatória.
- Correções só de JavaScript via EAS Update.

## Ambientes

| Ambiente | Onde | Integrações |
| --- | --- | --- |
| Local | Docker Compose (Postgres, MinIO) | Sandboxes |
| Staging | Fly.io `gru`; canal EAS `preview` | Sandbox do gateway e do Melhor Envio |
| Produção | Fly.io `gru`; canal EAS `production` | Reais |

## Testes

- `packages/domain`: TDD com Vitest (receita, transposição, DP de perto, faixas e preço, máquina de estados).
- API: integração com Postgres real (Testcontainers) e webhooks simulados.
- App: poucos testes ponta a ponta com Maestro nos fluxos críticos (comprar, medir).
- Painel: sem testes ponta a ponta no MVP.

## Fases de construção

| Fase | Entrega | Saída |
| --- | --- | --- |
| 0 | Protótipo de medição com o módulo nativo definitivo + teste de precisão | Aprovado no critério → segue; reprovado → repensar |
| 1 | Monorepo, `packages/domain` com TDD, banco, API base com login | Domínio testado |
| 2 | Painel web: cadastro de ótica e catálogo, pedidos | Óticas cadastrando o catálogo |
| 3 | App do cliente: lista de óticas, vitrine da ótica, receita com IA, medição, checkout | Fluxo de compra completo |
| 4 | Pagamento com divisão, frete, notificações, repasse | Operação ponta a ponta |
| 5 | Staging com as óticas, ajustes, piloto em São Paulo | Piloto no ar |

O Android (app e lado Kotlin do módulo de medição) vem depois do piloto (ADR 0013).

## Fora do sistema no MVP

- Nota fiscal do produto: emitida pela ótica no sistema dela; o número ou arquivo é informado no painel.
- Nota fiscal da comissão: emitida pela contabilidade da plataforma.
