# Monorepo TypeScript com o domínio óptico num pacote compartilhado

App (React Native + Expo), painel (Next.js) e API (Fastify) ficam num monorepo pnpm + Turborepo, todos em TypeScript. As regras ópticas ficam em `packages/domain` e rodam no app, para validação imediata, e na API, para validação definitiva: validação de receita, transposição, DP de perto, faixas de grau, preço e máquina de estados do pedido.

O projeto tem um único desenvolvedor, e uma linguagem de ponta a ponta reduz o custo de contexto. Flutter foi considerado para o app, mas quebraria o compartilhamento do domínio.
