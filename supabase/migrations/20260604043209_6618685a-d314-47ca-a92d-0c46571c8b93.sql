
-- Genres table (owner-managed list)
CREATE TABLE public.genres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.genres TO anon, authenticated;
GRANT ALL ON public.genres TO service_role;
ALTER TABLE public.genres ENABLE ROW LEVEL SECURITY;
CREATE POLICY "genres readable by all" ON public.genres FOR SELECT USING (true);

-- Blocktals balance on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS blocktals integer NOT NULL DEFAULT 0;

-- Blocktal transactions ledger
CREATE TABLE public.blocktal_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount integer NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.blocktal_transactions TO authenticated;
GRANT ALL ON public.blocktal_transactions TO service_role;
ALTER TABLE public.blocktal_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users see own blocktal transactions" ON public.blocktal_transactions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Seed default genres so the dropdown isn't empty
INSERT INTO public.genres (name, slug) VALUES
  ('Ação', 'acao'),
  ('Aventura', 'aventura'),
  ('RPG', 'rpg'),
  ('Casual', 'casual'),
  ('Estratégia', 'estrategia'),
  ('Esportes', 'esportes'),
  ('Corrida', 'corrida'),
  ('Puzzle', 'puzzle'),
  ('Simulação', 'simulacao'),
  ('Sandbox', 'sandbox')
ON CONFLICT DO NOTHING;
