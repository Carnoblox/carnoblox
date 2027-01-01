# Hospedagem gratuita — Carnoblox Store

Guia para tirar a loja do Lovable sem pagar nada.

## O combo recomendado (R$ 0 / mês)

| Peça | O que faz | Limite grátis |
| --- | --- | --- |
| Cloudflare Workers | roda o site e a lógica de servidor | 100.000 requisições/dia; arquivos estáticos grátis e ilimitados |
| Supabase (projeto grátis seu) | contas, catálogo, chat, avaliações | 500 MB de banco, 1 GB de arquivos, 50.000 usuários ativos/mês, 2 projetos |
| Cloudflare R2 | guardar os APKs | 10 GB/mês, sem cobrança de tráfego de saída |
| Resend | código de exclusão de conta e mensagens de suporte | 100 e-mails/dia, 3.000/mês |

## Por que esse combo

- O projeto já compila para Cloudflare por padrão (o build usa nitro com alvo `cloudflare`), então o Workers é o encaixe natural — não precisa reescrever nada do site.
- Os APKs vão para o R2 em vez do storage do Supabase: 10 GB grátis contra 1 GB, e o download pelo usuário não cobra nada.
- Nenhum dos quatro exige cartão de crédito para começar no plano grátis.

## Avisos honestos

- Um projeto Supabase grátis **pausa depois de 1 semana sem atividade**. Alguns acessos por dia já evitam isso; pausado, ele volta do mesmo estado ao clicar em Resume.
- Migrar não é só apontar o GitHub: dá trabalho criar o projeto novo, rodar as migrações, copiar os dados e reenviar os APKs.
- O ZIP exportado pelo painel continua sendo uma cópia estática. Ele não substitui nenhuma dessas peças.
- A compra de Blocktals continua desativada até existir um webhook de pagamento verificado.

## Passos

1. Criar conta no Cloudflare e no Supabase (ambas sem cartão).
2. No Supabase, criar um projeto grátis e rodar os arquivos de `supabase/migrations` na ordem.
3. Copiar os dados do catálogo, dos perfis e das avaliações para o projeto novo.
4. No Cloudflare, criar um bucket R2 e subir os APKs para ele.
5. Criar as variáveis de ambiente do Worker:
   - `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `RESEND_API_KEY`, `RESEND_FROM`, `OWNER_EMAIL`, `OWNER_USER_ID`
   - `R2_BUCKET_NAME` e as chaves de acesso do R2
6. Rodar `bun run build` e depois `wrangler deploy`.

## Arquivo de configuração

`wrangler.jsonc` na raiz do projeto já aponta para a saída do build
(`.output/server/index.mjs` e `.output/public`). Ajuste o campo `name`
para o nome do seu Worker antes do primeiro deploy.
