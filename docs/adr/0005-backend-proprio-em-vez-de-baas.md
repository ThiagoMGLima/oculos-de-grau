# Backend próprio em vez de Supabase/Firebase

A API é própria (Node.js + Fastify + tRPC, com rotas REST para webhooks), com Postgres + Drizzle e autenticação via Better Auth no nosso banco.

Um BaaS como o Supabase aceleraria o início. Mas o produto tem muita regra de negócio com prazo e dinheiro (aceite, correção, refação, repasse) e dados de saúde, e essas regras ficariam espalhadas entre funções e políticas do banco. Better Auth em vez de Clerk ou Auth0 mantém os usuários no nosso Postgres, sem custo por usuário.
