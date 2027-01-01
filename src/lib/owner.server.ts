import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Identidade do dono — nunca fica escrita no código.
 *
 * Ordem de resolução:
 * 1. OWNER_USER_ID, quando configurado no ambiente do servidor (dono único, exato).
 * 2. Sem ele, o dono é a conta com papel `admin` em user_roles. Se houver mais
 *    de uma, vale a mais antiga, para que promover alguém a admin não dê a essa
 *    pessoa os poderes de dono.
 */

const CACHE_MS = 30_000;
let cache: { at: number; id: string | null } | null = null;

/** UUID do dono configurado no ambiente, ou null quando não configurado. */
export function getOwnerUserId(): string | null {
  const configured = (process.env.OWNER_USER_ID ?? "").trim();
  return configured || null;
}

async function resolveOwnerIdFromDb(): Promise<string | null> {
  const { data: roles } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin");

  const ids = [...new Set((roles ?? []).map((r) => r.user_id))];
  if (ids.length === 0) return null;
  if (ids.length === 1) return ids[0];

  let oldest: { id: string; created_at: string } | null = null;
  let page = 1;
  while (page <= 10) {
    const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) break;
    for (const user of list.users) {
      if (!ids.includes(user.id)) continue;
      if (!oldest || new Date(user.created_at) < new Date(oldest.created_at)) {
        oldest = { id: user.id, created_at: user.created_at };
      }
    }
    if (list.users.length < 200) break;
    page++;
  }

  return oldest?.id ?? ids[0];
}

export async function isOwnerUserId(userId: string): Promise<boolean> {
  const configured = getOwnerUserId();
  if (configured) return configured === userId;

  if (!cache || Date.now() - cache.at > CACHE_MS) {
    cache = { at: Date.now(), id: await resolveOwnerIdFromDb() };
  }

  return cache.id !== null && cache.id === userId;
}
