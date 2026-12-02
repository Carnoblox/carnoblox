import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

export const Route = createFileRoute("/api/public/apk/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const parsed = z.string().min(1).max(80).regex(/^[a-z0-9-]+$/).safeParse(params.slug);
        if (!parsed.success) return new Response("APK não encontrado", { status: 404 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: item, error } = await supabaseAdmin
          .from("games")
          .select("title, apk_path")
          .eq("slug", parsed.data)
          .maybeSingle();
        if (error || !item) return new Response("APK não encontrado", { status: 404 });

        const publicUrl = supabaseAdmin.storage.from("apks").getPublicUrl(item.apk_path).data.publicUrl;
        const upstream = await fetch(publicUrl);
        if (!upstream.ok || !upstream.body) return new Response("Não foi possível baixar o APK", { status: 502 });

        const filename = `${parsed.data}.apk`;
        const headers = new Headers({
          "Content-Type": "application/vnd.android.package-archive",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "public, max-age=3600",
          "X-Content-Type-Options": "nosniff",
        });
        const length = upstream.headers.get("content-length");
        if (length) headers.set("Content-Length", length);
        return new Response(upstream.body, { status: 200, headers });
      },
    },
  },
});
