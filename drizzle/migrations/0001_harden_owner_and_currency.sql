-- Configuração interna do projeto (dono, contatos). Nunca exposta ao anon.
CREATE TABLE IF NOT EXISTS public.app_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_config FROM anon, authenticated;
GRANT ALL ON public.app_config TO service_role;

-- O UUID do dono vem de app_config (chave 'owner_user_id'), nunca do código.
CREATE OR REPLACE FUNCTION public.grant_owner_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE owner_id UUID;
BEGIN
  SELECT NULLIF(value, '')::uuid INTO owner_id FROM public.app_config WHERE key = 'owner_user_id';
  IF owner_id IS NOT NULL AND NEW.id = owner_id THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE UPDATE, INSERT ON public.profiles FROM authenticated, anon;
GRANT INSERT (user_id, display_name, avatar_url, bio, birth_date, show_birth_date) ON public.profiles TO authenticated;
GRANT UPDATE (display_name, avatar_url, bio, birth_date, show_birth_date, updated_at) ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin_room(_conv uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.conversations WHERE id = _conv AND kind = 'admin_room')
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator')
         OR auth.role() = 'service_role')
$$;

CREATE OR REPLACE FUNCTION public.is_conversation_member(_conv uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (_user = auth.uid() OR auth.role() = 'service_role')
    AND EXISTS (SELECT 1 FROM public.conversation_members WHERE conversation_id = _conv AND user_id = _user)
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin_room(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_conversation_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_room(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_conversation_member(uuid, uuid) TO authenticated;