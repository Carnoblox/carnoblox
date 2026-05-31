import { createFileRoute } from "@tanstack/react-router";
import { zipSync, strToU8, type Zippable } from "fflate";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const Route = createFileRoute("/api/admin/export")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        // Auth: bearer token + admin role
        const auth = request.headers.get("authorization") || "";
        const token = auth.replace(/^Bearer\s+/i, "");
        if (!token) return new Response("Unauthorized", { status: 401 });

        const userClient = createClient(
          process.env.SUPABASE_URL!,
          process.env.SUPABASE_PUBLISHABLE_KEY!,
          { auth: { persistSession: false, autoRefreshToken: false } },
        );
        const { data: userData, error: userErr } = await userClient.auth.getUser(token);
        if (userErr || !userData.user) return new Response("Unauthorized", { status: 401 });

        const { data: roleRow } = await supabaseAdmin
          .from("user_roles")
          .select("role")
          .eq("user_id", userData.user.id)
          .eq("role", "admin")
          .maybeSingle();
        if (!roleRow) return new Response("Forbidden", { status: 403 });

        // Fetch games
        const { data: games, error: gErr } = await supabaseAdmin
          .from("games")
          .select("*")
          .order("featured", { ascending: false })
          .order("created_at", { ascending: false });
        if (gErr) return new Response(gErr.message, { status: 500 });

        const files: Zippable = {};

        // CSS (extracted Midnight Gamer theme — standalone)
        files["assets/styles.css"] = strToU8(STYLES_CSS);
        files["assets/app.js"] = strToU8(APP_JS);
        files["robots.txt"] = strToU8("User-agent: *\nAllow: /\n");
        files["README.md"] = strToU8(README_MD);
        files["llms.txt"] = strToU8("# ApkArcade\n\nCatálogo privado de jogos em APK para Android.\n");

        // Download covers and apks, build per-game pages
        const gameEntries: { slug: string; title: string; coverFile?: string; apkFile?: string; description?: string; version?: string; sizeBytes?: number }[] = [];

        for (const g of games ?? []) {
          let coverFile: string | undefined;
          if (g.cover_url) {
            try {
              const res = await fetch(g.cover_url);
              if (res.ok) {
                const buf = new Uint8Array(await res.arrayBuffer());
                const ext = (g.cover_url.split(".").pop() || "jpg").split("?")[0].slice(0, 5);
                coverFile = `covers/${g.slug}.${ext}`;
                files[coverFile] = buf;
              }
            } catch { /* skip */ }
          }

          let apkFile: string | undefined;
          if (g.apk_path) {
            try {
              const dl = await supabaseAdmin.storage.from("apks").download(g.apk_path);
              if (dl.data) {
                const buf = new Uint8Array(await dl.data.arrayBuffer());
                apkFile = `apks/${g.slug}.apk`;
                files[apkFile] = buf;
              }
            } catch { /* skip */ }
          }

          gameEntries.push({
            slug: g.slug,
            title: g.title,
            coverFile,
            apkFile,
            description: g.description ?? undefined,
            version: g.version ?? undefined,
            sizeBytes: g.size_bytes ?? undefined,
          });

          files[`game/${g.slug}.html`] = strToU8(gamePageHtml({
            title: g.title,
            description: g.description,
            version: g.version,
            sizeBytes: g.size_bytes ?? undefined,
            coverRel: coverFile ? "../" + coverFile : undefined,
            apkRel: apkFile ? "../" + apkFile : undefined,
          }));
        }

        // index.html
        files["index.html"] = strToU8(indexHtml(gameEntries));

        // sitemap
        const baseUrl = new URL(request.url).origin;
        const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>${baseUrl}/index.html</loc></url>\n${gameEntries.map(g => `<url><loc>${baseUrl}/game/${g.slug}.html</loc></url>`).join("\n")}\n</urlset>\n`;
        files["sitemap.xml"] = strToU8(sitemap);

        const zipped = zipSync(files, { level: 6 });
        const blob = new Uint8Array(zipped);

        return new Response(blob, {
          status: 200,
          headers: {
            "Content-Type": "application/zip",
            "Content-Disposition": `attachment; filename="apkarcade-site-${new Date().toISOString().slice(0, 10)}.zip"`,
            "Content-Length": String(blob.byteLength),
          },
        });
      },
    },
  },
});

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

function formatSize(bytes?: number) {
  if (!bytes) return "—";
  const mb = bytes / (1024 * 1024);
  return mb < 1024 ? `${mb.toFixed(1)} MB` : `${(mb / 1024).toFixed(2)} GB`;
}

function indexHtml(games: { slug: string; title: string; coverFile?: string; sizeBytes?: number; version?: string }[]) {
  const cards = games.map(g => `
    <a class="card" href="game/${g.slug}.html">
      <div class="cover">${g.coverFile ? `<img src="${g.coverFile}" alt="Capa do jogo ${escapeHtml(g.title)}" loading="lazy">` : `<div class="placeholder">🎮</div>`}</div>
      <div class="meta">
        <h3>${escapeHtml(g.title)}</h3>
        <p>${formatSize(g.sizeBytes)}${g.version ? ` · v${escapeHtml(g.version)}` : ""}</p>
      </div>
    </a>`).join("");
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ApkArcade — Catálogo de Jogos APK</title>
<meta name="description" content="Catálogo curado de jogos em APK para Android.">
<link rel="stylesheet" href="assets/styles.css">
</head>
<body>
<header class="topbar"><a class="brand" href="index.html">🎮 ApkArcade</a></header>
<main class="container">
  <section class="hero">
    <h1>ApkArcade — Catálogo de Jogos APK</h1>
    <p>Catálogo curado de jogos em APK para Android.</p>
  </section>
  <h2>Biblioteca</h2>
  <div class="grid">${cards || '<p class="empty">Nenhum jogo.</p>'}</div>
</main>
<script src="assets/app.js"></script>
</body>
</html>`;
}

function gamePageHtml(g: { title: string; description?: string | null; version?: string | null; sizeBytes?: number; coverRel?: string; apkRel?: string }) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(g.title)} — ApkArcade</title>
<meta name="description" content="${escapeHtml((g.description || "").slice(0, 155))}">
<link rel="stylesheet" href="../assets/styles.css">
</head>
<body>
<header class="topbar"><a class="brand" href="../index.html">🎮 ApkArcade</a></header>
<main class="container game-page">
  <a class="back" href="../index.html">← Voltar</a>
  <div class="game-grid">
    <div class="cover-large">${g.coverRel ? `<img src="${g.coverRel}" alt="Capa do jogo ${escapeHtml(g.title)}">` : '<div class="placeholder">🎮</div>'}</div>
    <div>
      <h1>${escapeHtml(g.title)}</h1>
      <p class="meta-row">${g.version ? `v${escapeHtml(g.version)} · ` : ""}${formatSize(g.sizeBytes)}</p>
      ${g.description ? `<p class="desc">${escapeHtml(g.description).replace(/\n/g, "<br>")}</p>` : ""}
      ${g.apkRel ? `<a class="btn" href="${g.apkRel}" download>⬇ Baixar APK</a>` : '<p class="empty">APK indisponível.</p>'}
      <p class="hint">Após baixar, habilite "instalar de fontes desconhecidas" no Android.</p>
    </div>
  </div>
</main>
</body>
</html>`;
}

const STYLES_CSS = `
:root {
  --bg: #1a1640;
  --bg-2: #120f30;
  --fg: #f1f0fa;
  --muted: #a8a3c7;
  --primary: #7c5cff;
  --primary-glow: #a78bfa;
  --card: #221d4a;
  --border: #312a64;
  --radius: 12px;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: 'Space Grotesk', system-ui, -apple-system, sans-serif;
  background: radial-gradient(ellipse at top, #2d2380 0%, var(--bg) 50%, var(--bg-2) 100%);
  background-attachment: fixed;
  color: var(--fg);
  min-height: 100vh;
}
a { color: inherit; text-decoration: none; }
.topbar {
  position: sticky; top: 0; z-index: 10;
  background: rgba(18, 15, 48, 0.7);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
  padding: 0 1.5rem; height: 56px;
  display: flex; align-items: center;
}
.brand { font-weight: 700; }
.container { max-width: 1100px; margin: 0 auto; padding: 2rem 1.5rem; }
.hero { text-align: center; padding: 3rem 1rem; }
.hero h1 { font-size: clamp(2rem, 5vw, 3.5rem); margin: 0 0 1rem; text-shadow: 0 0 24px rgba(124, 92, 255, 0.5); }
.hero p { color: var(--muted); margin: 0; }
h2 { font-size: 1.5rem; margin: 2rem 0 1rem; }
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 1.25rem;
}
.card {
  background: linear-gradient(135deg, #2a2456, #1d1842);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  transition: all 0.2s;
  display: block;
}
.card:hover { border-color: var(--primary); box-shadow: 0 10px 40px -10px rgba(124, 92, 255, 0.5); }
.cover, .cover-large { aspect-ratio: 1/1; background: #2a2456; overflow: hidden; }
.cover img, .cover-large img { width: 100%; height: 100%; object-fit: cover; display: block; }
.placeholder { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; font-size: 3rem; opacity: 0.4; }
.meta { padding: 0.75rem; }
.meta h3 { margin: 0; font-size: 1rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta p { margin: 0.25rem 0 0; font-size: 0.75rem; color: var(--muted); }
.game-page { max-width: 900px; }
.back { color: var(--muted); display: inline-block; margin-bottom: 1.5rem; }
.back:hover { color: var(--fg); }
.game-grid { display: grid; grid-template-columns: 1fr; gap: 2rem; }
@media (min-width: 720px) { .game-grid { grid-template-columns: 280px 1fr; } }
.cover-large { border-radius: var(--radius); border: 1px solid var(--border); }
.game-grid h1 { font-size: 2.5rem; margin: 0; }
.meta-row { color: var(--muted); margin: 0.5rem 0 1.5rem; }
.desc { line-height: 1.6; white-space: pre-line; color: rgba(241, 240, 250, 0.85); }
.btn {
  display: inline-flex; align-items: center; gap: 0.5rem;
  background: var(--primary); color: white;
  padding: 0.75rem 1.5rem; border-radius: 8px; font-weight: 600;
  box-shadow: 0 10px 40px -10px rgba(124, 92, 255, 0.6);
  margin-top: 1rem;
}
.btn:hover { background: var(--primary-glow); }
.hint { color: var(--muted); font-size: 0.75rem; margin-top: 0.75rem; }
.empty { color: var(--muted); text-align: center; padding: 3rem; }
`;

const APP_JS = `// ApkArcade static — placeholder for future client-side scripts
console.log('ApkArcade static site loaded');
`;

const README_MD = `# ApkArcade — site estático

Site exportado do ApkArcade. Para servir:

\`\`\`
# Localmente
npx serve .

# Ou hospedar em qualquer CDN/host estático
# (Netlify, Vercel, GitHub Pages, Cloudflare Pages, etc.)
\`\`\`

## Estrutura

- \`index.html\` — catálogo principal
- \`game/<slug>.html\` — uma página por jogo
- \`covers/\` — capas dos jogos
- \`apks/\` — arquivos APK para download
- \`assets/styles.css\` — folha de estilo (Midnight Gamer)
- \`assets/app.js\` — script
- \`sitemap.xml\` / \`robots.txt\` / \`llms.txt\` — SEO
`;
