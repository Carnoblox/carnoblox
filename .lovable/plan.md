## 1. Banco de dados (migração)

```sql
-- Changelog por jogo
CREATE TABLE public.game_changelogs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  version text NOT NULL,
  notes text NOT NULL,
  released_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.game_changelogs TO anon, authenticated;
GRANT ALL ON public.game_changelogs TO service_role;
ALTER TABLE public.game_changelogs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view changelogs" ON public.game_changelogs FOR SELECT USING (true);
CREATE POLICY "Admins manage changelogs" ON public.game_changelogs FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin')) WITH CHECK (has_role(auth.uid(),'admin'));

-- Perfis de usuário (nome, avatar, bio)
CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY,
  display_name text,
  avatar_url text,
  bio text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO anon, authenticated;
GRANT INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Profiles public read" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "User manages own profile" ON public.profiles FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Permissões granulares (além de admin)
ALTER TYPE app_role ADD VALUE IF NOT EXISTS 'moderator';
ALTER TYPE app_role ADD VALUE IF NOT EXISTS 'uploader';

-- Trigger para criar profile vazio no signup
CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email,'@',1)))
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_profile AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_profile();

-- Bucket para avatares
INSERT INTO storage.buckets (id, name, public) VALUES ('avatars','avatars',true) ON CONFLICT DO NOTHING;
CREATE POLICY "Avatars public read" ON storage.objects FOR SELECT USING (bucket_id='avatars');
CREATE POLICY "Users upload own avatar" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id='avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users update own avatar" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id='avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
```

## 2. Gaveta lateral (UX melhorado)

`src/components/app-drawer.tsx` — refatoração:
- Header da gaveta com gradiente Midnight + avatar grande clicável → vai para `/profile`.
- Seções colapsáveis (Accordion) com ícone + contador (downloads: badge com nº).
- Busca rápida no topo (input que filtra link para `/?q=`).
- Atalho "Novo jogo" só para admin/uploader.
- Toggle de tema com Switch animado (não botão chato).
- Item "Limpar histórico" com confirmação inline.
- Footer fixo com versão do app + link GitHub-style "Sobre".
- Largura responsiva (w-full em mobile <480px, 360px desktop).
- Animação stagger nos itens ao abrir (CSS).

## 3. Página de perfil (`src/routes/profile.tsx`)

- Avatar com upload (clique → input file → sobe pro bucket `avatars/<uid>/avatar.<ext>` → atualiza `profiles.avatar_url`).
- Editar `display_name` e `bio`.
- Mostrar email (read-only) e roles atuais do usuário (badges).
- Botão "Sair".

## 4. Changelog por jogo

- Server fns: `listChangelog(gameId)`, `addChangelogEntry`, `deleteChangelogEntry`.
- `src/routes/game.$slug.tsx`: nova seção "Histórico de versões" com timeline (versão + data + notas markdown-light).
- `src/routes/admin.tsx`: dentro do dialog de edição do jogo, aba "Changelog" com lista + form (versão + notas).

## 5. Permissões expandidas

- Server fns admin (owner-only): `setUserRole(email, role, action: 'add'|'remove')` substituindo as antigas.
- UI admin: tabela de usuários com checkboxes por role (admin/moderator/uploader).
- `has_role` continua igual; novas roles só ampliam o vocabulário.
- Frontend: `uploader` pode criar/editar jogos mas não gerenciar usuários nem exportar; `moderator` pode editar changelogs e featured.

## 6. ZIP export — site completo idêntico

Substituir o HTML estático por **build SPA real** com todas as features:

`src/routes/api/admin/export.ts` reescrito:
- Roda `bun run build` não é viável (worker), então embute **bundle pré-renderizado** com React em runtime via CDN, ou serve o app inteiro como dados JSON + um HTML que carrega React/ReactDOM/React Router de CDN (esbuild-wasm seria pesado demais).
- **Abordagem escolhida**: HTML estático **rico** que replica TODAS as telas visíveis:
  - `index.html` — catálogo com busca client-side (JS embutido), seção "Em destaque", gaveta lateral funcional (perfil local, tema, downloads em localStorage, sobre).
  - `game/<slug>.html` — página do jogo + changelog completo + botão download.
  - `profile.html` — placeholder explicando que requer backend.
  - `admin.html` — placeholder idem.
  - `about.html`, `help.html`.
  - `assets/styles.css` — tema Midnight Gamer completo (dark + light vars).
  - `assets/app.js` — drawer toggle, busca, tema, downloads localStorage, filtros.
  - `assets/data.json` — dump completo (games + changelogs + featured) para o JS consumir.
  - `covers/*`, `apks/*`, `avatars/*` (todos os avatares públicos).
  - `manifest.json`, `robots.txt`, `sitemap.xml`, `llms.txt`, `README.md` detalhado.
  - `404.html`.

## 7. Arquivos afetados

**Novos:**
- `src/routes/profile.tsx`
- `src/components/profile-editor.tsx`
- `src/components/changelog-section.tsx`
- `src/components/changelog-admin.tsx`

**Editados:**
- migration nova
- `src/components/app-drawer.tsx` (UX refeito)
- `src/lib/games.functions.ts` (changelog + perfis + roles expandidas)
- `src/routes/admin.tsx` (aba changelog, tabela de usuários com roles múltiplas)
- `src/routes/game.$slug.tsx` (seção changelog)
- `src/routes/api/admin/export.ts` (export completo com todas as páginas + assets)
- `src/routes/__root.tsx` (link de perfil no header se logado)
- `src/styles.css` (tokens novos para drawer)

Sem libs novas (já temos `fflate`, shadcn Accordion/Switch).
