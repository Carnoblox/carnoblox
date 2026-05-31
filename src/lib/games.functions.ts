import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);

export const listGames = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await supabaseAdmin
    .from("games")
    .select("id, title, slug, description, version, size_bytes, cover_url, featured, created_at")
    .order("featured", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
});

export const getGame = createServerFn({ method: "GET" })
  .inputValidator((d: { slug: string }) => z.object({ slug: z.string().min(1).max(80) }).parse(d))
  .handler(async ({ data }) => {
    const { data: row, error } = await supabaseAdmin
      .from("games")
      .select("*")
      .eq("slug", data.slug)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return null;
    const apkUrl = supabaseAdmin.storage.from("apks").getPublicUrl(row.apk_path)
      .data.publicUrl;
    return { ...row, apk_url: apkUrl };
  });

async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin only");
}

export const createUploadUrls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { title: string; apkFileName: string; coverFileName?: string }) =>
    z
      .object({
        title: z.string().min(1).max(120),
        apkFileName: z.string().min(1).max(200).regex(/\.apk$/i, "Arquivo deve ser .apk"),
        coverFileName: z.string().min(1).max(200).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const slug = slugify(data.title) + "-" + Date.now().toString(36);
    const apkPath = `${slug}/${data.apkFileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const apkSigned = await supabaseAdmin.storage
      .from("apks")
      .createSignedUploadUrl(apkPath);
    if (apkSigned.error) throw new Error(apkSigned.error.message);

    let coverSigned: { path: string; signedUrl: string; token: string } | null = null;
    if (data.coverFileName) {
      const coverPath = `${slug}/${data.coverFileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const c = await supabaseAdmin.storage.from("covers").createSignedUploadUrl(coverPath);
      if (c.error) throw new Error(c.error.message);
      coverSigned = c.data;
    }

    return { slug, apk: apkSigned.data, cover: coverSigned };
  });

export const saveGame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      slug: string;
      title: string;
      description?: string;
      version?: string;
      packageName?: string;
      sizeBytes: number;
      apkPath: string;
      coverPath?: string;
    }) =>
      z
        .object({
          slug: z.string().min(1).max(80),
          title: z.string().min(1).max(120),
          description: z.string().max(2000).optional(),
          version: z.string().max(40).optional(),
          packageName: z.string().max(120).optional(),
          sizeBytes: z.number().int().nonnegative(),
          apkPath: z.string().min(1).max(300),
          coverPath: z.string().max(300).optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const coverUrl = data.coverPath
      ? supabaseAdmin.storage.from("covers").getPublicUrl(data.coverPath).data.publicUrl
      : null;
    const { data: row, error } = await supabaseAdmin
      .from("games")
      .insert({
        slug: data.slug,
        title: data.title,
        description: data.description ?? null,
        version: data.version ?? null,
        package_name: data.packageName ?? null,
        size_bytes: data.sizeBytes,
        apk_path: data.apkPath,
        cover_url: coverUrl,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteGame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: game } = await supabaseAdmin
      .from("games")
      .select("apk_path, cover_url")
      .eq("id", data.id)
      .maybeSingle();
    if (game?.apk_path) {
      await supabaseAdmin.storage.from("apks").remove([game.apk_path]);
    }
    const { error } = await supabaseAdmin.from("games").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const checkIsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    return { isAdmin: !!data };
  });

const OWNER_EMAIL = "samueldejesussouza524@gmail.com";

export const updateGame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    id: string;
    title: string;
    description?: string;
    version?: string;
    packageName?: string;
    coverPath?: string;
    apkPath?: string;
    sizeBytes?: number;
  }) =>
    z.object({
      id: z.string().uuid(),
      title: z.string().min(1).max(120),
      description: z.string().max(2000).optional(),
      version: z.string().max(40).optional(),
      packageName: z.string().max(120).optional(),
      coverPath: z.string().max(300).optional(),
      apkPath: z.string().max(300).optional(),
      sizeBytes: z.number().int().nonnegative().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const patch: {
      title: string;
      description: string | null;
      version: string | null;
      package_name: string | null;
      updated_at: string;
      cover_url?: string;
      apk_path?: string;
      size_bytes?: number;
    } = {
      title: data.title,
      description: data.description ?? null,
      version: data.version ?? null,
      package_name: data.packageName ?? null,
      updated_at: new Date().toISOString(),
    };
    if (data.coverPath) {
      patch.cover_url = supabaseAdmin.storage.from("covers").getPublicUrl(data.coverPath).data.publicUrl;
    }
    if (data.apkPath) {
      patch.apk_path = data.apkPath;
      if (typeof data.sizeBytes === "number") patch.size_bytes = data.sizeBytes;
    }
    const { error } = await supabaseAdmin.from("games").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setFeatured = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; featured: boolean }) =>
    z.object({ id: z.string().uuid(), featured: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.from("games").update({ featured: data.featured }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

async function assertOwner(context: { userId: string; claims: { email?: string } }) {
  if (context.claims?.email !== OWNER_EMAIL) {
    throw new Error("Forbidden: somente o owner pode gerenciar admins");
  }
}

export const listAdmins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertOwner(context as { userId: string; claims: { email?: string } });
    const { data: roles, error } = await supabaseAdmin
      .from("user_roles").select("user_id").eq("role", "admin");
    if (error) throw new Error(error.message);
    const out: { user_id: string; email: string | null }[] = [];
    for (const r of roles ?? []) {
      const { data } = await supabaseAdmin.auth.admin.getUserById(r.user_id);
      out.push({ user_id: r.user_id, email: data.user?.email ?? null });
    }
    return out;
  });

export const promoteAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { email: string }) =>
    z.object({ email: z.string().email().max(200) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertOwner(context as { userId: string; claims: { email?: string } });
    let target: { id: string; email?: string } | null = null;
    let page = 1;
    while (page <= 20) {
      const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw new Error(error.message);
      const found = list.users.find((u) => u.email?.toLowerCase() === data.email.toLowerCase());
      if (found) { target = { id: found.id, email: found.email }; break; }
      if (list.users.length < 200) break;
      page++;
    }
    if (!target) throw new Error("Usuário não encontrado. Ele precisa se cadastrar primeiro.");
    const { error } = await supabaseAdmin.from("user_roles").insert({ user_id: target.id, role: "admin" });
    if (error && !error.message.includes("duplicate")) throw new Error(error.message);
    return { ok: true };
  });

export const revokeAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string }) =>
    z.object({ userId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertOwner(context as { userId: string; claims: { email?: string } });
    const { data: user } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    if (user.user?.email === OWNER_EMAIL) throw new Error("Não é possível remover o owner");
    const { error } = await supabaseAdmin.from("user_roles")
      .delete().eq("user_id", data.userId).eq("role", "admin");
    if (error) throw new Error(error.message);
    return { ok: true };
  });
