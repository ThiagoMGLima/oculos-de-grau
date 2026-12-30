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
- **Catálogo**: armação → variantes (cor, fotos, estoque); medidas da armação ficam na armação.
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
4. Resultado com confiança da medição. Confiança baixa → repetir ou caminho alternativo (medida informada ou medição numa ótica parceira).
5. Tela de conferência: o cliente pode alterar dentro de limites realistas. Uma diferença grande gera aviso, e o pedido chega marcado como medida alterada pelo cliente.

Métodos de escala, todos calculados sobre os mesmos quadros e comparados no teste de precisão (ADR 0003 e 0014):

| Método | Onde | De onde vem a escala | DNP medida a partir de |
|---|---|---|---|
| `mapa` (preferido) | iPhone com Face ID | mapa do TrueDepth, na pele das pálpebras | meio do nariz, na altura das plaquetas, lido no mapa |
| `profundidade` | iPhone com Face ID | olhos estimados pelo ARKit | ponte do nariz do MediaPipe |
| `iris` | todos | íris de 11,7 mm para todo mundo | ponte do nariz do MediaPipe |

A escala pela íris nunca passa de confiança média: o tamanho real da íris varia ~4% entre pessoas (~2,7 mm na DP), e nenhum processamento de imagem corrige isso. Nos métodos com sensor, o diâmetro da íris medido serve de conferência da escala.

### Protocolo do teste de precisão (fase 0)

- Pelo menos 30 pessoas, variando idade, formato de rosto e tom de pele.
- Referência: pupilômetro da ótica ou medida do cliente do projeto.
- Pelo menos 2 iPhones por pessoa, com todos os métodos de escala disponíveis em cada (os iPhones com Face ID também rodam a escala pela íris, que é a dos iPhones sem Face ID). Se possível, incluir um iPhone SE.
- 3 medições por pessoa em cada aparelho (repetibilidade) e, se possível, 2 leituras do pupilômetro (a referência é a média). Os valores medidos não aparecem para quem conduz o teste.
- Antes do teste oficial, um piloto com 8–10 pessoas pelo navegador (`/teste` na versão web, só escala pela íris) para ensaiar o procedimento. O piloto não aprova nem reprova.
- Métricas: erro médio absoluto, % dentro de ±1 mm na DP e ±0,5 mm por DNP, gráfico de Bland-Altman; resultados por método e por aparelho.
- Critério de aprovação definido pelo cliente do projeto **antes** do teste.
- Fotos guardadas só durante o teste, com consentimento.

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
| 3 | App do cliente: vitrine, receita com IA, medição, checkout | Fluxo de compra completo |
| 4 | Pagamento com divisão, frete, notificações, repasse | Operação ponta a ponta |
| 5 | Staging com as óticas, ajustes, piloto em São Paulo | Piloto no ar |

O Android (app e lado Kotlin do módulo de medição) vem depois do piloto (ADR 0013).

## Fora do sistema no MVP

- Nota fiscal do produto: emitida pela ótica no sistema dela; o número ou arquivo é informado no painel.
- Nota fiscal da comissão: emitida pela contabilidade da plataforma.
