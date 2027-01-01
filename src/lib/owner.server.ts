import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Identidade do dono — nunca fica escrita no código.
 *
 * OWNER_USER_ID: UUID da conta do dono (variável de ambiente do servidor).
 * OWNER_EMAIL: caixa que recebe os contatos do formulário. Todo contato chega
 *             por aqui via Resend; não existe e-mail direto exposto no site.
 */
const CONTACT_FALLBACK = "carnoblox@gmail.com";

/** Caixa que recebe os contatos do formulário (sempre via Resend). */
export function getContactEmail(): string {
  const configured = (process.env.OWNER_EMAIL ?? process.env.CONTACT_EMAIL ?? "").trim();
  return (configured || CONTACT_FALLBACK).toLowerCase();
}

/** UUID do dono configurado no ambiente, ou null quando não configurado. */
export function getOwnerUserId(): string | null {
  const configured = (process.env.OWNER_USER_ID ?? "").trim();
  return configured || null;
}

/**
 * O dono é o UUID configurado em OWNER_USER_ID. Sem essa variável, vale a
 * conta que já tem o papel `admin` em user_roles, que é como o dono é
 * registrado no banco desde o primeiro cadastro.
 */
export async function isOwnerUserId(userId: string): Promise<boolean> {
  const configured = getOwnerUserId();
  if (configured) return configured === userId;

  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();

  return Boolean(data);
}
