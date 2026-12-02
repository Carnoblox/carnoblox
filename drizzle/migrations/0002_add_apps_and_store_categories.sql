ALTER TABLE public.games ADD COLUMN item_type text NOT NULL DEFAULT 'game';
ALTER TABLE public.games ADD CONSTRAINT games_item_type_check CHECK (item_type IN ('game', 'app'));
ALTER TABLE public.genres ADD COLUMN item_type text NOT NULL DEFAULT 'game';
ALTER TABLE public.genres ADD CONSTRAINT genres_item_type_check CHECK (item_type IN ('game', 'app'));
CREATE INDEX games_item_type_featured_created_idx ON public.games (item_type, featured, created_at DESC);
CREATE INDEX genres_item_type_name_idx ON public.genres (item_type, name);
COMMENT ON COLUMN public.games.item_type IS 'Store item type: game or app. Books are intentionally unsupported.';
INSERT INTO public.genres (name, slug, item_type) VALUES
  ('Ferramentas', 'app-ferramentas', 'app'),
  ('Comunicação', 'app-comunicacao', 'app'),
  ('Produtividade', 'app-produtividade', 'app'),
  ('Entretenimento', 'app-entretenimento', 'app'),
  ('Fotografia', 'app-fotografia', 'app'),
  ('Personalização', 'app-personalizacao', 'app'),
  ('Educação', 'app-educacao', 'app'),
  ('Finanças', 'app-financas', 'app'),
  ('Saúde e fitness', 'app-saude-fitness', 'app'),
  ('Música e áudio', 'app-musica-audio', 'app')
ON CONFLICT DO NOTHING;