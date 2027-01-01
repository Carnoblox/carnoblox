Você pediu ~30 features de uma vez. Vou entregar em fases pra não quebrar o site e pra você revisar cada bloco. Confirme/ajuste antes de eu começar.

## Fase 1 — Rebrand e limpeza (rápido)
- Renomear "ApkArcade" → **Carnoblox Games** em todo o site, `<title>`, OG tags, `llms.txt`, `manifest`, README, footer, drawer.
- Remover palavras "privado" e "curado" e reescrever frases (hero, meta description, llms.txt).
- Remover botões "Admin" e "Sair" do canto superior direito (ficam só no drawer).
- Mover "Buscar jogos" do drawer para o catálogo (input no topo da lista em `/`).
- Adicionar confirmação ao sair (AlertDialog).

## Fase 2 — Perfis, @ único e data de nascimento
- Migração: colunas `handle` (citext único), `birth_date`, `show_birth_date` em `profiles`. Trigger pra impedir alterar `handle` mais de 1x/30 dias (opcional — me diga se quer).
- Página de perfil: campo "@usuario" (validação `^[a-z0-9_]{3,20}$`, único), data de nascimento, toggle "Mostrar idade pra todos / ninguém".
- Função `searchUsersByHandle` server-fn para busca por "@".

## Fase 3 — Conta e suporte
- "Excluir minha conta" no perfil: envia email com código OTP (Supabase `signInWithOtp` reaproveitado) e só apaga após confirmação. Requer server-fn admin que delete `auth.users` via `supabaseAdmin.auth.admin.deleteUser`.
- Página `/support`: form (nome opcional, email\*, dispositivo\*, mensagem\*). Envia email pra você via **Resend** (precisa do secret `RESEND_API_KEY` — vou pedir quando chegarmos aqui). Destinatário: `carnoblox@gmail.com` (definido em `OWNER_EMAIL`, sempre via Resend).

## Fase 4 — Catálogo Play Store-like + filtros + ratings
- Migração: `games.genre` (enum), `games.age_rating` (L/10/12/14/16/18), `games.downloads_count` (int), tabela `game_ratings` (user_id, game_id, stars 1-5, unique).
- Form admin: dropdowns gênero e faixa etária ao criar/editar jogo.
- Página do jogo: layout estilo Play Store — capa grande, métricas (★ média, downloads, tamanho, faixa etária), descrição, changelog (já existe), **"Jogos parecidos"** abaixo (mesmo gênero, exclui o atual).
- Contador de downloads incrementa via server-fn ao clicar baixar.
- Componente de estrelas (★1-5) que só logado pode votar.
- Catálogo: barra de busca + filtros (gênero, faixa etária, avaliação mínima, ordenar por mais/menos downloads).

## Fase 5 — Permissões e área do owner
- Mover pra nova rota `/owner` (só o dono, ou seja a conta com papel `admin`):
  - Promover/revogar admin, moderador, uploader
  - **Exportar ZIP do site** (remover de `/admin`)
  - Lista de **usuários online agora** (via Supabase Realtime Presence)
- Em `/admin` ficam só: criar/editar/destacar jogos + changelog (admin, moderator, uploader conforme já implementado).

## Fase 6 — Chat (admins entre si + DMs entre usuários)
- Tabelas: `conversations`, `conversation_members`, `messages` com RLS estrita.
- Página `/admin/chat` — sala compartilhada entre admins/moderators.
- Drawer "Mensagens" → busca usuário por "@" → abre DM.
- Regra de idade: server-fn `canMessage(targetUserId)` valida `abs(idade_a - idade_b) <= 3`. Se eu (remetente) não tenho `birth_date` → toast "Adicione sua data de nascimento". Se destinatário não tem → aviso "Esse usuário não informou a idade" e bloqueia. Idade calculada server-side; nunca expõe email do outro.
- Realtime via `postgres_changes` na tabela `messages`.

## Fase 7 — IA de imagens no drawer (NSFW)
- Aviso honesto: **não posso garantir NSFW** via Lovable AI Gateway nem provedores comuns (OpenAI/Google bloqueiam por política de conteúdo). Posso entregar o chat de imagens via gateway com modelos suportados (gemini image / gpt-image-2) mas eles **vão recusar conteúdo explícito**. Se você quiser NSFW de verdade vai precisar de um provedor terceiro (ex.: API própria, modelos self-hosted como SDXL+LoRA) — você fornece a chave/URL e eu integro. **Por favor escolha**: (a) integrar com Lovable AI (sem NSFW), (b) você me dá endpoint de terceiro, (c) pular essa feature.

## Fase 8 — ZIP export completo
- Adicionar ao ZIP: drawer, página admin/owner, login funcional (form que aponta pro Supabase via JS embarcado com `VITE_SUPABASE_URL`/anon key), perfil, suporte, chat (somente leitura/placeholder — chat real exige backend rodando), filtros, ratings.
- Validar ZIP: rodar script que descompacta em `/tmp`, serve com `python -m http.server`, navega com browser tool e confere render das páginas principais. Anexar relatório.

---

## Perguntas antes de começar
1. Posso rodar a **Fase 1** agora (rebrand + limpeza + UX rápido)?
2. Email de suporte → **Resend** ok? Você adiciona `RESEND_API_KEY` quando eu pedir?
3. NSFW: opção (a), (b) ou (c)?
4. "@" handle: bloqueio troca após escolher, ou permite trocar livremente?
5. Excluir conta: OTP por email basta, ou quer também senha?

Responda essas 5 e eu começo pela Fase 1 imediatamente. Se quiser reordenar fases, é só falar.