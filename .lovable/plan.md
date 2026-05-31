## Gaveta lateral (Sheet)

Novo componente `src/components/app-drawer.tsx` usando `Sheet` do shadcn, acionado por um botão de menu fixo no header global (em `__root.tsx`).

Conteúdo da gaveta:
- **Perfil**: avatar (iniciais), nome (de `user_metadata.full_name` ou email), email. Se não logado, botão "Entrar". Se logado, botão "Sair".
- **Configurações**: toggle de tema claro/escuro (persistido em `localStorage`, aplicado via classe `dark` no `<html>`).
- **Meus downloads**: lista de jogos baixados, armazenada em `localStorage` (registrada quando o usuário clica em "Baixar APK" na página do jogo).
- **Sobre / Ajuda**: descrição curta do ApkArcade + email de contato do admin.
- Link extra **"Painel admin"** visível apenas se `has_role(admin)`.

## Painel admin — novas seções

### 1. Editar jogo existente
- Cada item em "Jogos publicados" ganha botão de editar que abre um `Dialog` com os mesmos campos do formulário de novo jogo.
- Nova server fn `updateGame` (atualiza título/descrição/versão/package; troca opcional de capa/APK reutilizando `createUploadUrls`).

### 2. Marcar jogo como destaque
- Nova coluna `featured boolean default false` em `games`.
- Botão de estrela em cada jogo (toggle via nova server fn `setFeatured`).
- Home (`/`) exibe seção "Em destaque" no topo quando houver jogos com `featured=true`.

### 3. Gerenciar admins (somente owner)
- Constante `OWNER_EMAIL = "samueldejesussouza524@gmail.com"`.
- Nova server fn `listAdmins` / `promoteAdmin` / `revokeAdmin` — cada uma verifica `claims.email === OWNER_EMAIL` antes de qualquer escrita em `user_roles`. Promoção busca o `user_id` por email via `supabaseAdmin.auth.admin.listUsers`.
- UI: lista de admins com botão "Remover" + input de email para promover. Só renderiza para o owner.

### 4. Exportar site completo (.zip)
- Nova server fn `exportSite` que monta um zip com **tudo necessário para servir um site idêntico estaticamente**:
  - `index.html` — catálogo renderizado com todos os jogos (cards, links).
  - `game/<slug>.html` — uma página por jogo (título, descrição, capa, botão de download apontando para `apks/<slug>.apk`).
  - `assets/styles.css` — CSS embutido com o tema Midnight Gamer (extraído do design tokens atual, standalone, sem Tailwind runtime).
  - `assets/app.js` — JS mínimo (busca, navegação).
  - `covers/<slug>.<ext>` — todas as capas baixadas do bucket `covers`.
  - `apks/<slug>.apk` — todos os APKs baixados do bucket `apks`.
  - `robots.txt`, `sitemap.xml`, `llms.txt`, `README.md` (instruções de hospedagem).
- Implementação: usa `fflate` (pure-JS, compatível com Cloudflare Workers — `jszip` também serve mas é mais pesado) para gerar o zip em memória e retornar como `Response` com `Content-Disposition: attachment`.
- Como server fn retorna DTO, o endpoint precisa ser uma **rota de servidor** (`src/routes/api/admin/export.ts`) protegida verificando o bearer token via `supabaseAdmin.auth.getUser` + `has_role(admin)`. UI no admin chama `window.location.href = '/api/admin/export'` com header `Authorization` via `fetch` + blob download.
- Aviso na UI: pode ser grande/demorado (download de todos APKs).

## Migração de banco

```sql
ALTER TABLE public.games ADD COLUMN featured boolean NOT NULL DEFAULT false;

-- permitir que admins gerenciem roles
CREATE POLICY "Admins can manage roles"
  ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
```
(A verificação de "apenas o owner pode promover/remover" fica na server fn, não na RLS, para manter simplicidade.)

## Arquivos afetados

- **migração** — coluna `featured` + policy em `user_roles`.
- `src/components/app-drawer.tsx` — novo.
- `src/components/theme-provider.tsx` — novo (toggle dark/light).
- `src/routes/__root.tsx` — montar header com botão de gaveta + ThemeProvider.
- `src/lib/games.functions.ts` — adicionar `updateGame`, `setFeatured`, `listAdmins`, `promoteAdmin`, `revokeAdmin`.
- `src/routes/admin.tsx` — seções de edição, destaque, gerenciamento de admins, botão de exportar.
- `src/routes/api/admin/export.ts` — nova rota servidor para gerar o zip.
- `src/routes/index.tsx` — seção "Em destaque".
- `src/routes/game.$slug.tsx` — registrar download em localStorage no clique.
- `package.json` — adicionar `fflate`.
