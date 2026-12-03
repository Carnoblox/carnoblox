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

const OWNER_EMAIL = "samueldejesussouza524@gmail.com";
const OWNER_USER_ID = "eb06a9af-0928-4fab-914c-6d922ed6b986";
const ROLES = ["admin", "moderator", "uploader"] as const;
type Role = (typeof ROLES)[number];

export const listGames = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await supabaseAdmin
    .from("games")
    .select("id, title, slug, description, version, package_name, size_bytes, cover_url, featured, created_at, genre, age_rating, downloads_count, item_type")
    .order("featured", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((item) => ({
    ...item,
    item_type: item.item_type === "app" ? "app" as const : "game" as const,
  }));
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
    const apkUrl = supabaseAdmin.storage.from("apks").getPublicUrl(row.apk_path).data.publicUrl;
    return { ...row, item_type: row.item_type === "app" ? "app" as const : "game" as const, apk_url: apkUrl };
  });

async function userHasAnyRole(userId: string, roles: Role[]) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", roles);
  return (data?.length ?? 0) > 0;
}

async function assertAdmin(userId: string) {
  if (!(await userHasAnyRole(userId, ["admin"]))) throw new Error("Forbidden: admin only");
}
async function assertUploader(userId: string) {
  if (!(await userHasAnyRole(userId, ["admin", "uploader"])))
    throw new Error("Forbidden: precisa ser admin ou uploader");
}
async function assertModerator(userId: string) {
  if (!(await userHasAnyRole(userId, ["admin", "moderator"])))
    throw new Error("Forbidden: precisa ser admin ou moderator");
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
    await assertUploader(context.userId);
    const slug = slugify(data.title) + "-" + Date.now().toString(36);
    const apkPath = `${slug}/${data.apkFileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const apkSigned = await supabaseAdmin.storage.from("apks").createSignedUploadUrl(apkPath);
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
      genre?: string;
      ageRating?: string;
      itemType: "app" | "game";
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
          genre: z.string().max(40).optional(),
          ageRating: z.enum(["L","10","12","14","16","18"]).optional(),
          itemType: z.enum(["app", "game"]),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertUploader(context.userId);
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
        genre: data.genre ?? null,
        age_rating: data.ageRating ?? null,
        item_type: data.itemType,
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
      .select("apk_path")
      .eq("id", data.id)
      .maybeSingle();
    if (game?.apk_path) await supabaseAdmin.storage.from("apks").remove([game.apk_path]);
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
      .eq("user_id", context.userId);
    const roles = (data ?? []).map((r) => r.role as Role);
    return {
      isAdmin: roles.includes("admin"),
      isModerator: roles.includes("moderator"),
      isUploader: roles.includes("uploader"),
      roles,
    };
  });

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
    genre?: string;
    ageRating?: string;
    itemType?: "app" | "game";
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
      genre: z.string().max(40).optional(),
      ageRating: z.enum(["L","10","12","14","16","18"]).optional(),
      itemType: z.enum(["app", "game"]).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertUploader(context.userId);
    const patch: {
      title: string;
      description: string | null;
      version: string | null;
      package_name: string | null;
      genre: string | null;
      age_rating: string | null;
      item_type?: "app" | "game";
      updated_at: string;
      cover_url?: string;
      apk_path?: string;
      size_bytes?: number;
    } = {
      title: data.title,
      description: data.description ?? null,
      version: data.version ?? null,
      package_name: data.packageName ?? null,
      genre: data.genre ?? null,
      age_rating: data.ageRating ?? null,
      updated_at: new Date().toISOString(),
    };
    if (data.itemType) patch.item_type = data.itemType;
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
    await assertModerator(context.userId);
    const { error } = await supabaseAdmin.from("games").update({ featured: data.featured }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* ----------------------------- Changelogs ----------------------------- */

export const listChangelog = createServerFn({ method: "GET" })
  .inputValidator((d: { gameId: string }) => z.object({ gameId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { data: rows, error } = await supabaseAdmin
      .from("game_changelogs")
      .select("id, version, notes, released_at")
      .eq("game_id", data.gameId)
      .order("released_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const addChangelogEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { gameId: string; version: string; notes: string; releasedAt?: string }) =>
    z.object({
      gameId: z.string().uuid(),
      version: z.string().min(1).max(40),
      notes: z.string().min(1).max(4000),
      releasedAt: z.string().datetime().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertModerator(context.userId);
    const { error } = await supabaseAdmin.from("game_changelogs").insert({
      game_id: data.gameId,
      version: data.version,
      notes: data.notes,
      released_at: data.releasedAt ?? new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteChangelogEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertModerator(context.userId);
    const { error } = await supabaseAdmin.from("game_changelogs").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* ----------------------------- Profile ----------------------------- */

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("user_id, display_name, avatar_url, bio")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) {
      // ensure it exists
      const { data: created } = await supabaseAdmin
        .from("profiles")
        .insert({ user_id: context.userId })
        .select("user_id, display_name, avatar_url, bio")
        .single();
      return created;
    }
    return data;
  });

export const updateMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { displayName?: string; bio?: string; avatarPath?: string }) =>
    z.object({
      displayName: z.string().max(80).optional(),
      bio: z.string().max(500).optional(),
      avatarPath: z.string().max(300).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (data.displayName !== undefined) patch.display_name = data.displayName;
    if (data.bio !== undefined) patch.bio = data.bio;
    if (data.avatarPath) {
      patch.avatar_url = supabaseAdmin.storage.from("avatars").getPublicUrl(data.avatarPath).data.publicUrl;
    }
    const { error } = await supabaseAdmin
      .from("profiles")
      .upsert({ user_id: context.userId, ...patch })
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const createAvatarUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { fileName: string }) =>
    z.object({ fileName: z.string().min(1).max(120) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const safe = data.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${context.userId}/${Date.now().toString(36)}-${safe}`;
    const { data: signed, error } = await supabaseAdmin.storage
      .from("avatars")
      .createSignedUploadUrl(path);
    if (error) throw new Error(error.message);
    return signed;
  });

/* ----------------------------- Role management ----------------------------- */

async function assertOwner(context: { userId: string; claims: { email?: string } }) {
  if (context.userId !== OWNER_USER_ID) {
    throw new Error("Forbidden: somente o owner pode gerenciar permissões");
  }
}

export const listManagedUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertOwner(context as { userId: string; claims: { email?: string } });
    const { data: roles, error } = await supabaseAdmin
      .from("user_roles")
      .select("user_id, role");
    if (error) throw new Error(error.message);
    const byUser = new Map<string, Role[]>();
    for (const r of roles ?? []) {
      const list = byUser.get(r.user_id) ?? [];
      list.push(r.role as Role);
      byUser.set(r.user_id, list);
    }
    const out: { user_id: string; email: string | null; roles: Role[] }[] = [];
    for (const [userId, userRoles] of byUser) {
      const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
      out.push({ user_id: userId, email: data.user?.email ?? null, roles: userRoles });
    }
    return out.sort((a, b) => (a.email ?? "").localeCompare(b.email ?? ""));
  });

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { email: string; role: Role; action: "add" | "remove" }) =>
    z.object({
      email: z.string().email().max(200),
      role: z.enum(ROLES),
      action: z.enum(["add", "remove"]),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertOwner(context as { userId: string; claims: { email?: string } });
    // find user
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
    if (target.email === OWNER_EMAIL && data.role === "admin" && data.action === "remove") {
      throw new Error("Não é possível remover o admin do owner");
    }
    if (data.action === "add") {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .insert({ user_id: target.id, role: data.role });
      if (error && !error.message.includes("duplicate")) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", target.id)
        .eq("role", data.role);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

// Backwards-compat exports (kept so other code keeps compiling)
export const listAdmins = listManagedUsers;
export const promoteAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { email: string }) => z.object({ email: z.string().email() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context as { userId: string; claims: { email?: string } });
    return await setUserRole({ data: { email: data.email, role: "admin", action: "add" } });
  });
export const revokeAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string }) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context as { userId: string; claims: { email?: string } });
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    if (u.user?.email === OWNER_EMAIL) throw new Error("Não é possível remover o owner");
    const { error } = await supabaseAdmin.from("user_roles")
      .delete().eq("user_id", data.userId).eq("role", "admin");
    if (error) throw new Error(error.message);
    return { ok: true };
  });
