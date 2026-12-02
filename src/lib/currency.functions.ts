import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const OWNER_EMAIL = "samueldejesussouza524@gmail.com";
const OWNER_USER_ID = "eb06a9af-0928-4fab-914c-6d922ed6b986";
const HANDLE_CHANGE_COST = 5;

export const PACKAGES = [
  { id: "starter", blocktals: 10, priceBRL: 4.9 },
  { id: "basic", blocktals: 25, priceBRL: 9.9 },
  { id: "plus", blocktals: 60, priceBRL: 19.9 },
  { id: "mega", blocktals: 150, priceBRL: 39.9 },
] as const;

async function ensureProfile(userId: string) {
  await supabaseAdmin.from("profiles")
    .upsert({ user_id: userId }, { onConflict: "user_id" });
}

export const getMyBalance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureProfile(context.userId);
    const { data } = await supabaseAdmin
      .from("profiles").select("blocktals").eq("user_id", context.userId).maybeSingle();
    return { blocktals: data?.blocktals ?? 0 };
  });

export const listMyBlocktalHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await supabaseAdmin
      .from("blocktal_transactions")
      .select("id, amount, reason, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(30);
    return data ?? [];
  });

/**
 * Mock purchase. In production this should be triggered by a verified
 * payment webhook (Stripe/Paddle). For now any authenticated user can
 * "purchase" a package — useful for testing the economy end-to-end.
 */
export const purchaseBlocktals = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { packageId: string }) =>
    z.object({ packageId: z.enum(["starter","basic","plus","mega"]) }).parse(d))
  .handler(async ({ data, context }) => {
    // Disabled until a verified payment provider webhook credits balances.
    if (Date.now() > 0) throw new Error("Compras ainda não estão disponíveis.");
    const pkg = PACKAGES.find((p) => p.id === data.packageId)!;
    await ensureProfile(context.userId);
    const { data: prof } = await supabaseAdmin
      .from("profiles").select("blocktals").eq("user_id", context.userId).maybeSingle();
    const next = (prof?.blocktals ?? 0) + pkg.blocktals;
    await supabaseAdmin.from("profiles").update({ blocktals: next }).eq("user_id", context.userId);
    await supabaseAdmin.from("blocktal_transactions").insert({
      user_id: context.userId,
      amount: pkg.blocktals,
      reason: `Compra do pacote ${pkg.id} (R$ ${pkg.priceBRL.toFixed(2)})`,
    });
    return { blocktals: next };
  });

/** Owner can grant blocktals manually (gifts, fixes). */
export const grantBlocktals = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { email: string; amount: number; reason?: string }) =>
    z.object({
      email: z.string().email(),
      amount: z.number().int(),
      reason: z.string().max(200).optional(),
    }).parse(d))
  .handler(async ({ data, context }) => {
    if (context.userId !== OWNER_USER_ID) throw new Error("Forbidden");
    let target: { id: string } | null = null;
    let page = 1;
    while (page <= 20) {
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
      const f = list.users.find((u) => u.email?.toLowerCase() === data.email.toLowerCase());
      if (f) { target = { id: f.id }; break; }
      if (list.users.length < 200) break;
      page++;
    }
    if (!target) throw new Error("Usuário não encontrado");
    await ensureProfile(target.id);
    const { data: prof } = await supabaseAdmin
      .from("profiles").select("blocktals").eq("user_id", target.id).maybeSingle();
    const next = Math.max(0, (prof?.blocktals ?? 0) + data.amount);
    await supabaseAdmin.from("profiles").update({ blocktals: next }).eq("user_id", target.id);
    await supabaseAdmin.from("blocktal_transactions").insert({
      user_id: target.id, amount: data.amount,
      reason: data.reason ?? "Ajuste manual do owner",
    });
    return { ok: true, blocktals: next };
  });

/** Change @ handle (costs 5 Blocktals; first time is free if no handle yet). */
export const changeMyHandle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { handle: string }) =>
    z.object({ handle: z.string().min(3).max(20).regex(/^[a-zA-Z0-9_.]+$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const wanted = data.handle.toLowerCase();
    await ensureProfile(context.userId);
    const { data: me } = await supabaseAdmin
      .from("profiles").select("handle, blocktals").eq("user_id", context.userId).maybeSingle();
    if (me?.handle === wanted) return { ok: true, handle: wanted, charged: 0 };

    // Uniqueness check
    const { data: taken } = await supabaseAdmin
      .from("profiles").select("user_id").ilike("handle", wanted).maybeSingle();
    if (taken && taken.user_id !== context.userId) {
      throw new Error("Esse @ já está em uso.");
    }

    const firstTime = !me?.handle;
    const cost = firstTime ? 0 : HANDLE_CHANGE_COST;
    if (cost > 0 && (me?.blocktals ?? 0) < cost) {
      throw new Error(`Saldo insuficiente. Custa ${cost} Blocktals.`);
    }

    const patch: { handle: string; blocktals?: number } = { handle: wanted };
    if (cost > 0) patch.blocktals = (me!.blocktals ?? 0) - cost;
    const { error } = await supabaseAdmin
      .from("profiles").update(patch).eq("user_id", context.userId);
    if (error) throw new Error(error.message);

    if (cost > 0) {
      await supabaseAdmin.from("blocktal_transactions").insert({
        user_id: context.userId, amount: -cost,
        reason: `Troca de @ para ${wanted}`,
      });
    }
    return { ok: true, handle: wanted, charged: cost };
  });

/* ====================== GENRES (owner manages) ====================== */

export const listGenres = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await supabaseAdmin
    .from("genres").select("id, name, slug, item_type").order("name", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
});

export const createGenre = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { name: string; itemType: "app" | "game" }) =>
    z.object({ name: z.string().min(1).max(40), itemType: z.enum(["app", "game"]) }).parse(d))
  .handler(async ({ data, context }) => {
    if (context.userId !== OWNER_USER_ID) throw new Error("Forbidden");
    const slug = `${data.itemType}-${data.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 55)}`;
    const { error } = await supabaseAdmin.from("genres").insert({ name: data.name, slug, item_type: data.itemType });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteGenre = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    if (context.userId !== OWNER_USER_ID) throw new Error("Forbidden");
    const { error } = await supabaseAdmin.from("genres").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
