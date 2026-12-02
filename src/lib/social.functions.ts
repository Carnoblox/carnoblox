import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createHash, randomInt } from "crypto";

const OWNER_EMAIL = "samueldejesussouza524@gmail.com";
const OWNER_USER_ID = "eb06a9af-0928-4fab-914c-6d922ed6b986";
const ADMIN_ROOM_ID = "00000000-0000-0000-0000-000000000001";

/* ============ PROFILE: handle + birth date ============ */

export const getMyFullProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("user_id, display_name, avatar_url, bio, handle, birth_date, show_birth_date")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  });

export const setMyHandle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { handle: string }) =>
    z.object({ handle: z.string().min(3).max(20).regex(/^[a-zA-Z0-9_.]+$/) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    // Check existing handle (locked once set)
    const { data: existing } = await supabaseAdmin
      .from("profiles").select("handle").eq("user_id", context.userId).maybeSingle();
    if (existing?.handle) throw new Error("Seu @ já foi definido e não pode ser alterado.");

    // Check uniqueness
    const { data: taken } = await supabaseAdmin
      .from("profiles").select("user_id").ilike("handle", data.handle).maybeSingle();
    if (taken) throw new Error("Esse @ já está em uso.");

    const { error } = await supabaseAdmin
      .from("profiles")
      .upsert({ user_id: context.userId, handle: data.handle.toLowerCase() }, { onConflict: "user_id" });
    if (error) throw new Error(error.message);
    return { ok: true, handle: data.handle.toLowerCase() };
  });

export const setMyBirthInfo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { birthDate: string | null; showBirthDate?: boolean }) =>
    z.object({
      birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
      showBirthDate: z.boolean().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const patch: Record<string, unknown> = { birth_date: data.birthDate, updated_at: new Date().toISOString() };
    if (data.showBirthDate !== undefined) patch.show_birth_date = data.showBirthDate;
    const { error } = await supabaseAdmin
      .from("profiles")
      .upsert({ user_id: context.userId, ...patch }, { onConflict: "user_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getPublicProfile = createServerFn({ method: "GET" })
  .inputValidator((d: { handle: string }) =>
    z.object({ handle: z.string().min(1).max(20) }).parse(d))
  .handler(async ({ data }) => {
    const { data: p } = await supabaseAdmin
      .from("profiles")
      .select("user_id, display_name, avatar_url, bio, handle, birth_date, show_birth_date")
      .ilike("handle", data.handle)
      .maybeSingle();
    if (!p) return null;
    return {
      user_id: p.user_id,
      display_name: p.display_name,
      avatar_url: p.avatar_url,
      bio: p.bio,
      handle: p.handle,
      age: p.show_birth_date && p.birth_date ? computeAge(p.birth_date) : null,
      has_birth_date: !!p.birth_date,
    };
  });

export const searchProfiles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { q: string }) => z.object({ q: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    const term = `%${data.q.replace(/[%_]/g, "")}%`;
    const { data: rows, error } = await supabaseAdmin
      .from("profiles")
      .select("user_id, display_name, avatar_url, handle")
      .or(`handle.ilike.${term},display_name.ilike.${term}`)
      .neq("user_id", context.userId)
      .not("handle", "is", null)
      .limit(20);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

function computeAge(birthIso: string): number {
  const b = new Date(birthIso);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

/* ============ GAME RATINGS ============ */

export const listRatings = createServerFn({ method: "GET" })
  .inputValidator((d: { gameId: string }) => z.object({ gameId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { data: rows, error } = await supabaseAdmin
      .from("game_ratings")
      .select("id, user_id, stars, comment, created_at")
      .eq("game_id", data.gameId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    const userIds = [...new Set((rows ?? []).map((r) => r.user_id))];
    let profMap = new Map<string, { display_name: string | null; avatar_url: string | null; handle: string | null }>();
    if (userIds.length) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("user_id, display_name, avatar_url, handle")
        .in("user_id", userIds);
      for (const p of profs ?? []) profMap.set(p.user_id, p);
    }
    const enriched = (rows ?? []).map((r) => ({ ...r, profile: profMap.get(r.user_id) ?? null }));
    const avg = enriched.length
      ? enriched.reduce((s, r) => s + r.stars, 0) / enriched.length
      : 0;
    return { ratings: enriched, average: Math.round(avg * 10) / 10, count: enriched.length };
  });

export const upsertRating = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { gameId: string; stars: number; comment?: string }) =>
    z.object({
      gameId: z.string().uuid(),
      stars: z.number().int().min(1).max(5),
      comment: z.string().max(500).optional(),
    }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await supabaseAdmin
      .from("game_ratings")
      .upsert({
        game_id: data.gameId,
        user_id: context.userId,
        stars: data.stars,
        comment: data.comment ?? null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "game_id,user_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const trackDownload = createServerFn({ method: "POST" })
  .inputValidator((d: { gameId: string }) => z.object({ gameId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    await supabaseAdmin.rpc("increment_game_downloads", { _game_id: data.gameId });
    return { ok: true };
  });

/* ============ SUPPORT ============ */

const supportSchema = z.object({
  name: z.string().max(80).optional(),
  email: z.string().email().max(200),
  device: z.string().min(1).max(120),
  message: z.string().min(5).max(4000),
});

export const submitSupport = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof supportSchema>) => supportSchema.parse(d))
  .handler(async ({ data }) => {
    // Get current user if logged in
    const { data: ticket, error } = await supabaseAdmin
      .from("support_tickets")
      .insert({
        name: data.name ?? null,
        email: data.email,
        device: data.device,
        message: data.message,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    // Send email via Resend
    const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
    const RESEND_API_KEY = process.env.RESEND_API_KEY;
    if (LOVABLE_API_KEY && RESEND_API_KEY) {
      try {
        await fetch("https://connector-gateway.lovable.dev/resend/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "X-Connection-Api-Key": RESEND_API_KEY,
          },
          body: JSON.stringify({
            from: "Carnoblox Store <onboarding@resend.dev>",
            to: [OWNER_EMAIL],
            reply_to: data.email,
            subject: `[Suporte] ${data.device} — ${data.name ?? data.email}`,
            html: `<h2>Novo ticket de suporte</h2>
              <p><strong>De:</strong> ${escapeHtml(data.name ?? "—")} &lt;${escapeHtml(data.email)}&gt;</p>
              <p><strong>Dispositivo:</strong> ${escapeHtml(data.device)}</p>
              <pre style="white-space:pre-wrap;background:#f3f3f3;padding:1rem;border-radius:8px">${escapeHtml(data.message)}</pre>
              <p style="font-size:11px;color:#777">Ticket #${ticket.id}</p>`,
          }),
        });
      } catch (e) {
        console.error("[support] email send failed:", e);
      }
    }
    return { ok: true, id: ticket.id };
  });

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

/* ============ ACCOUNT DELETION via OTP ============ */

export const requestAccountDeletion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = (context.claims.email as string) ?? null;
    if (!email) throw new Error("Email não disponível");
    if (context.userId === OWNER_USER_ID) throw new Error("A conta do owner não pode ser excluída.");

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const codeHash = createHash("sha256").update(code).digest("hex");
    const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    const { error } = await supabaseAdmin
      .from("account_deletion_requests")
      .upsert({ user_id: context.userId, code_hash: codeHash, expires_at: expires }, { onConflict: "user_id" });
    if (error) throw new Error(error.message);

    const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
    const RESEND_API_KEY = process.env.RESEND_API_KEY;
    if (!LOVABLE_API_KEY || !RESEND_API_KEY) {
      throw new Error("Serviço de email indisponível. Tente mais tarde.");
    }

    const res = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": RESEND_API_KEY,
      },
      body: JSON.stringify({
        from: "Carnoblox Store <onboarding@resend.dev>",
        to: [email],
        subject: "Código para excluir sua conta — Carnoblox Store",
        html: `<h2>Confirmação de exclusão</h2>
          <p>Você solicitou a exclusão da sua conta no Carnoblox Store.</p>
          <p>Use este código para confirmar (válido por 15 minutos):</p>
          <p style="font-size:32px;letter-spacing:8px;font-weight:700;text-align:center;background:#f3f3f3;padding:1rem;border-radius:8px">${code}</p>
          <p style="color:#888;font-size:12px">Se não foi você, ignore este email.</p>`,
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      console.error("[delete] resend failed", res.status, txt);
      throw new Error("Falha ao enviar email. Tente mais tarde.");
    }
    return { ok: true };
  });

export const confirmAccountDeletion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { code: string }) =>
    z.object({ code: z.string().regex(/^\d{6}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: req } = await supabaseAdmin
      .from("account_deletion_requests")
      .select("code_hash, expires_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!req) throw new Error("Nenhum pedido de exclusão. Solicite primeiro.");
    if (new Date(req.expires_at).getTime() < Date.now()) {
      throw new Error("Código expirado. Solicite outro.");
    }
    const hash = createHash("sha256").update(data.code).digest("hex");
    if (hash !== req.code_hash) throw new Error("Código inválido.");

    // Delete user data
    await supabaseAdmin.from("game_ratings").delete().eq("user_id", context.userId);
    await supabaseAdmin.from("messages").delete().eq("sender_id", context.userId);
    await supabaseAdmin.from("conversation_members").delete().eq("user_id", context.userId);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", context.userId);
    await supabaseAdmin.from("profiles").delete().eq("user_id", context.userId);
    await supabaseAdmin.from("account_deletion_requests").delete().eq("user_id", context.userId);
    await supabaseAdmin.auth.admin.deleteUser(context.userId);
    return { ok: true };
  });

/* ============ CHAT ============ */

export const listMyConversations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Get role to know if user has access to admin room
    const { data: roleRows } = await supabaseAdmin
      .from("user_roles").select("role").eq("user_id", context.userId);
    const roles = (roleRows ?? []).map((r) => r.role as string);
    const hasAdminRoom = roles.includes("admin") || roles.includes("moderator");

    // DMs the user is a member of
    const { data: memberships } = await supabaseAdmin
      .from("conversation_members")
      .select("conversation_id")
      .eq("user_id", context.userId);
    const ids = (memberships ?? []).map((m) => m.conversation_id);

    const { data: convs } = await supabaseAdmin
      .from("conversations")
      .select("id, kind, title, created_at")
      .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);

    const result: Array<{ id: string; kind: string; title: string | null; peer?: { user_id: string; display_name: string | null; handle: string | null; avatar_url: string | null } }> = [];

    if (hasAdminRoom) {
      result.push({ id: ADMIN_ROOM_ID, kind: "admin_room", title: "Sala dos Administradores" });
    }

    // Enrich DMs with peer info
    for (const c of convs ?? []) {
      if (c.kind === "dm") {
        const { data: members } = await supabaseAdmin
          .from("conversation_members")
          .select("user_id")
          .eq("conversation_id", c.id)
          .neq("user_id", context.userId);
        const peerId = members?.[0]?.user_id;
        let peer: typeof result[number]["peer"] = undefined;
        if (peerId) {
          const { data: p } = await supabaseAdmin
            .from("profiles")
            .select("user_id, display_name, handle, avatar_url")
            .eq("user_id", peerId).maybeSingle();
          peer = p ?? { user_id: peerId, display_name: null, handle: null, avatar_url: null };
        }
        result.push({ id: c.id, kind: c.kind, title: c.title, peer });
      }
    }
    return result;
  });

export const listMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { conversationId: string }) =>
    z.object({ conversationId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    // Authorize
    await assertCanAccessConversation(context.userId, data.conversationId);
    const { data: rows, error } = await supabaseAdmin
      .from("messages")
      .select("id, sender_id, content, created_at")
      .eq("conversation_id", data.conversationId)
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) throw new Error(error.message);
    const senderIds = [...new Set((rows ?? []).map((r) => r.sender_id))];
    const profMap = new Map<string, { display_name: string | null; avatar_url: string | null; handle: string | null }>();
    if (senderIds.length) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("user_id, display_name, avatar_url, handle")
        .in("user_id", senderIds);
      for (const p of profs ?? []) profMap.set(p.user_id, p);
    }
    return (rows ?? []).map((m) => ({ ...m, sender: profMap.get(m.sender_id) ?? null }));
  });

export const sendMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { conversationId: string; content: string }) =>
    z.object({
      conversationId: z.string().uuid(),
      content: z.string().min(1).max(4000),
    }).parse(d))
  .handler(async ({ data, context }) => {
    await assertCanAccessConversation(context.userId, data.conversationId);
    const { error } = await supabaseAdmin.from("messages").insert({
      conversation_id: data.conversationId,
      sender_id: context.userId,
      content: data.content,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const startDM = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { handle: string }) =>
    z.object({ handle: z.string().min(1).max(20) }).parse(d))
  .handler(async ({ data, context }) => {
    // Get my profile
    const { data: me } = await supabaseAdmin
      .from("profiles").select("birth_date").eq("user_id", context.userId).maybeSingle();
    if (!me?.birth_date) {
      throw new Error("Adicione sua data de nascimento no perfil antes de iniciar conversas.");
    }
    const { data: peer } = await supabaseAdmin
      .from("profiles")
      .select("user_id, birth_date, display_name, handle")
      .ilike("handle", data.handle)
      .maybeSingle();
    if (!peer) throw new Error("Usuário não encontrado.");
    if (peer.user_id === context.userId) throw new Error("Você não pode conversar consigo mesmo.");
    if (!peer.birth_date) {
      throw new Error(`${peer.display_name ?? "@" + peer.handle} não informou a idade. Não é possível iniciar conversa.`);
    }
    const myAge = computeAge(me.birth_date);
    const peerAge = computeAge(peer.birth_date);
    if (Math.abs(myAge - peerAge) > 3) {
      throw new Error("Diferença de idade maior que 3 anos. Conversa não permitida.");
    }

    // Find existing DM between these two
    const { data: myConvs } = await supabaseAdmin
      .from("conversation_members").select("conversation_id").eq("user_id", context.userId);
    const myConvIds = (myConvs ?? []).map((c) => c.conversation_id);
    if (myConvIds.length) {
      const { data: peerConvs } = await supabaseAdmin
        .from("conversation_members")
        .select("conversation_id")
        .eq("user_id", peer.user_id)
        .in("conversation_id", myConvIds);
      for (const pc of peerConvs ?? []) {
        const { data: c } = await supabaseAdmin
          .from("conversations").select("id, kind").eq("id", pc.conversation_id).maybeSingle();
        if (c?.kind === "dm") return { conversationId: c.id };
      }
    }

    // Create new DM
    const { data: conv, error: cErr } = await supabaseAdmin
      .from("conversations").insert({ kind: "dm" }).select("id").single();
    if (cErr) throw new Error(cErr.message);
    const { error: mErr } = await supabaseAdmin.from("conversation_members").insert([
      { conversation_id: conv.id, user_id: context.userId },
      { conversation_id: conv.id, user_id: peer.user_id },
    ]);
    if (mErr) throw new Error(mErr.message);
    return { conversationId: conv.id };
  });

async function assertCanAccessConversation(userId: string, convId: string) {
  if (convId === ADMIN_ROOM_ID) {
    const { data } = await supabaseAdmin
      .from("user_roles").select("role").eq("user_id", userId).in("role", ["admin", "moderator"]);
    if (!data?.length) throw new Error("Sem acesso à sala de administradores.");
    return;
  }
  const { data: m } = await supabaseAdmin
    .from("conversation_members").select("user_id")
    .eq("conversation_id", convId).eq("user_id", userId).maybeSingle();
  if (!m) throw new Error("Sem acesso a esta conversa.");
}

/* ============ OWNER CHECK ============ */

export const checkIsOwner = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return { isOwner: context.userId === OWNER_USER_ID };
  });
