-- Identidade do dono sai do código e passa a viver em public.app_config.
-- Nada de e-mail ou UUID escritos em arquivo do repositório.

CREATE TABLE IF NOT EXISTS public.app_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_config FROM anon, authenticated;
GRANT ALL ON public.app_config TO service_role;

-- Caixa que recebe os contatos do formulário (o envio é sempre via Resend).
INSERT INTO public.app_config (key, value)
VALUES ('owner_email', 'carnoblox@gmail.com')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

-- Versão única do trigger: aceita o UUID do dono (owner_user_id) ou o e-mail
-- do dono (owner_email), o que estiver configurado.
CREATE OR REPLACE FUNCTION public.grant_owner_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  owner_id UUID;
  owner_email TEXT;
BEGIN
  SELECT NULLIF(value, '')::uuid INTO owner_id
    FROM public.app_config WHERE key = 'owner_user_id';
  SELECT value INTO owner_email
    FROM public.app_config WHERE key = 'owner_email';

  IF (owner_id IS NOT NULL AND NEW.id = owner_id)
     OR (owner_email IS NOT NULL AND NEW.email IS NOT NULL
         AND lower(NEW.email) = lower(owner_email)) THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin')
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

-- Para amarrar o dono ao UUID da conta, rode uma vez no SQL editor:
--   INSERT INTO public.app_config (key, value)
--   VALUES ('owner_user_id', '<uuid-da-conta-do-dono>')
--   ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
