
-- ============ EXTENSIONS ============
CREATE EXTENSION IF NOT EXISTS citext;

-- ============ PROFILES ============
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS handle citext UNIQUE,
  ADD COLUMN IF NOT EXISTS birth_date date,
  ADD COLUMN IF NOT EXISTS show_birth_date boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_profiles_handle ON public.profiles(handle);

-- Validate handle format (a-z, 0-9, _ ., 3-20 chars)
CREATE OR REPLACE FUNCTION public.validate_handle()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.handle IS NOT NULL AND NEW.handle::text !~ '^[a-zA-Z0-9_.]{3,20}$' THEN
    RAISE EXCEPTION 'Handle inválido. Use 3-20 caracteres: letras, números, _ ou .';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_validate_handle ON public.profiles;
CREATE TRIGGER trg_validate_handle BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.validate_handle();

-- ============ GAMES ============
ALTER TABLE public.games
  ADD COLUMN IF NOT EXISTS genre text,
  ADD COLUMN IF NOT EXISTS age_rating text CHECK (age_rating IN ('L','10','12','14','16','18')),
  ADD COLUMN IF NOT EXISTS downloads_count integer NOT NULL DEFAULT 0;

-- ============ GAME RATINGS ============
CREATE TABLE IF NOT EXISTS public.game_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL,
  user_id uuid NOT NULL,
  stars int NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, user_id)
);
GRANT SELECT ON public.game_ratings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.game_ratings TO authenticated;
GRANT ALL ON public.game_ratings TO service_role;
ALTER TABLE public.game_ratings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Ratings public read" ON public.game_ratings FOR SELECT USING (true);
CREATE POLICY "Users insert own rating" ON public.game_ratings FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users update own rating" ON public.game_ratings FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users delete own rating" ON public.game_ratings FOR DELETE TO authenticated USING (user_id = auth.uid());

-- ============ SUPPORT TICKETS ============
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  email text NOT NULL,
  device text NOT NULL,
  message text NOT NULL,
  user_id uuid,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.support_tickets TO anon, authenticated;
GRANT SELECT, UPDATE ON public.support_tickets TO authenticated;
GRANT ALL ON public.support_tickets TO service_role;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone create ticket" ON public.support_tickets FOR INSERT WITH CHECK (true);
CREATE POLICY "Admins view tickets" ON public.support_tickets FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update tickets" ON public.support_tickets FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));

-- ============ CONVERSATIONS / MESSAGES ============
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('admin_room','dm')),
  title text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.conversation_members (
  conversation_id uuid NOT NULL,
  user_id uuid NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.conversation_members TO authenticated;
GRANT ALL ON public.conversation_members TO service_role;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON public.messages(conversation_id, created_at);
GRANT SELECT, INSERT ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Helper: is user a member of conversation
CREATE OR REPLACE FUNCTION public.is_conversation_member(_conv uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members
    WHERE conversation_id = _conv AND user_id = _user
  )
$$;

-- Helper: is admin room conversation
CREATE OR REPLACE FUNCTION public.is_admin_room(_conv uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.conversations WHERE id = _conv AND kind = 'admin_room')
$$;

CREATE POLICY "View own conversations" ON public.conversations FOR SELECT TO authenticated
  USING (public.is_conversation_member(id, auth.uid()) OR (kind = 'admin_room' AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator'))));

CREATE POLICY "View memberships" ON public.conversation_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_conversation_member(conversation_id, auth.uid()));

CREATE POLICY "View conversation messages" ON public.messages FOR SELECT TO authenticated
  USING (public.is_conversation_member(conversation_id, auth.uid())
    OR (public.is_admin_room(conversation_id) AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator'))));

CREATE POLICY "Send messages in own conversations" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND (public.is_conversation_member(conversation_id, auth.uid())
    OR (public.is_admin_room(conversation_id) AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator')))));

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER TABLE public.messages REPLICA IDENTITY FULL;

-- Create the global admin room (idempotent)
INSERT INTO public.conversations (id, kind, title)
SELECT '00000000-0000-0000-0000-000000000001'::uuid, 'admin_room', 'Sala dos Administradores'
WHERE NOT EXISTS (SELECT 1 FROM public.conversations WHERE kind = 'admin_room');

-- ============ ACCOUNT DELETION REQUESTS ============
CREATE TABLE IF NOT EXISTS public.account_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.account_deletion_requests TO service_role;
ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;
-- No client policies - service role only

-- ============ INCREMENT DOWNLOAD COUNTER ============
CREATE OR REPLACE FUNCTION public.increment_game_downloads(_game_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.games SET downloads_count = downloads_count + 1 WHERE id = _game_id;
$$;
GRANT EXECUTE ON FUNCTION public.increment_game_downloads(uuid) TO anon, authenticated;
