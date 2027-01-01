# Carnoblox Games

Faça uma plataforma de jogos onde eu (só eu) posso importar apk, em vez de link para download

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://carnoblox.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/0b650481-7efc-4b77-b6a5-4f13550fa815).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Variáveis de ambiente

Nenhuma credencial fica no código. O `.env` versionado traz só a chave pública
(publishable/anon) do Supabase, que é feita para ir ao navegador. O resto vive
nas variáveis de ambiente do servidor:

Variavel | Para que serve
--- | ---
`SUPABASE_URL` | URL do projeto Supabase.
`SUPABASE_PUBLISHABLE_KEY` | Chave pública usada no cliente.
`SUPABASE_SERVICE_ROLE_KEY` | Chave de serviço, usada apenas no servidor.
`RESEND_API_KEY` | Envio de e-mail pelo Resend.
`LOVABLE_API_KEY` | Gateway do Resend usado pelo app.
`OWNER_EMAIL` | Caixa que recebe os contatos do formulário. Padrão: `carnoblox@gmail.com`.
`RESEND_FROM` | Remetente verificado no Resend. Padrão: `Carnoblox Store <onboarding@resend.dev>`.
`OWNER_USER_ID` | Opcional. UUID da conta do dono. Sem ela, o dono é a conta mais antiga com papel `admin`.

Todo contato do site chega pelo formulário de suporte, enviado via Resend. Não
existe e-mail direto exposto nas páginas.
