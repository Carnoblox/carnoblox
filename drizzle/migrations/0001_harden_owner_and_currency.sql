CREATE OR REPLACE FUNCTION public.grant_owner_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.id = 'eb06a9af-0928-4fab-914c-6d922ed6b986'::uuid THEN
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