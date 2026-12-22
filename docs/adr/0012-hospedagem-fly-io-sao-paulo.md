# Hospedagem no Fly.io (São Paulo) com arquivos no S3 sa-east-1

API, worker do pg-boss e painel rodam no Fly.io, região `gru`, com Fly Managed Postgres na mesma região. Os arquivos ficam no AWS S3 `sa-east-1`: um bucket privado para receitas, acessado por links temporários, e um bucket público para fotos de produtos.

Render, Railway, Koyeb e DigitalOcean não têm região na América do Sul, e o Cloudflare R2 não tem localização na América do Sul. Um stack 100% AWS (ECS + RDS) funciona, mas custa mais e dá mais trabalho de operar para um dev solo. O App Runner não existe em `sa-east-1`. A alternativa mais barata é um Lightsail com Docker Compose e Neon/Supabase `sa-east-1`, à custa de operar o servidor.
