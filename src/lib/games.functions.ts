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
