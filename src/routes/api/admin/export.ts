import { createFileRoute } from "@tanstack/react-router";
import { zipSync, strToU8, type Zippable } from "fflate";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const Route = createFileRoute("/api/admin/export")({
  server: {
    handlers: {
      GET: async ({ request }) => {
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

        // Only owner can export
        if (userData.user.email !== "samueldejesussouza524@gmail.com") {
          return new Response("Forbidden: owner only", { status: 403 });
        }

        const { data: games, error: gErr } = await supabaseAdmin
          .from("games").select("*")
          .order("featured", { ascending: false }).order("created_at", { ascending: false });
        if (gErr) return new Response(gErr.message, { status: 500 });

        const { data: allChangelogs } = await supabaseAdmin
          .from("game_changelogs")
          .select("id, game_id, version, notes, released_at")
          .order("released_at", { ascending: false });
        const changelogsByGame = new Map<string, Array<{ version: string; notes: string; released_at: string }>>();
        for (const c of allChangelogs ?? []) {
          const list = changelogsByGame.get(c.game_id) ?? [];
          list.push({ version: c.version, notes: c.notes, released_at: c.released_at });
          changelogsByGame.set(c.game_id, list);
        }

        const files: Zippable = {};
        files["assets/styles.css"] = strToU8(STYLES_CSS);
        files["assets/app.js"] = strToU8(APP_JS);
        files["robots.txt"] = strToU8("User-agent: *\nAllow: /\n");
        files["README.md"] = strToU8(README_MD);
        files["llms.txt"] = strToU8("# Carnoblox Store\n\nLoja de apps e jogos em APK para Android. Livros não fazem parte do catálogo.\n");
        files["manifest.json"] = strToU8(JSON.stringify({
          name: "Carnoblox Store", short_name: "Carnoblox Store",
          description: "Loja de apps e jogos APK", start_url: "/", display: "standalone",
          background_color: "#120f30", theme_color: "#7c5cff",
        }, null, 2));
        files["404.html"] = strToU8(simplePage("Página não encontrada",
          `<h1>404</h1><p>Essa página não existe.</p><a class="btn" href="/index.html">← Voltar</a>`));
        files["about.html"] = strToU8(simplePage("Sobre",
          `<h1>Sobre o Carnoblox Store</h1>
           <p>Loja de apps e jogos em APK para Android. Site exportado estaticamente.</p>
           <p>Contato: <a href="mailto:samueldejesussouza524@gmail.com">samueldejesussouza524@gmail.com</a></p>`));
        files["help.html"] = strToU8(simplePage("Ajuda",
          `<h1>Ajuda</h1>
           <ol>
             <li>Clique em um app ou jogo no catálogo.</li>
             <li>Toque em <strong>Baixar e instalar</strong>.</li>
             <li>No Android, habilite "instalar de fontes desconhecidas".</li>
             <li>Abra o APK baixado e instale.</li>
           </ol>`));
        files["profile.html"] = strToU8(simplePage("Perfil",
          `<h1>Perfil</h1>
           <p class="hint">Esta versão estática não tem login. No site dinâmico, aqui você edita nome, avatar e bio.</p>`));
        files["admin.html"] = strToU8(simplePage("Admin",
          `<h1>Admin</h1>
           <p class="hint">Esta versão estática não tem painel administrativo. Use o site dinâmico para publicar apps e jogos.</p>`));

        const gameEntries: { slug: string; title: string; itemType: "app" | "game"; coverFile?: string; apkFile?: string; description?: string; version?: string; sizeBytes?: number; featured?: boolean }[] = [];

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
            slug: g.slug, title: g.title, itemType: g.item_type === "app" ? "app" : "game", coverFile, apkFile,
            description: g.description ?? undefined,
            version: g.version ?? undefined,
            sizeBytes: g.size_bytes ?? undefined,
            featured: g.featured ?? false,
          });

          files[`game/${g.slug}.html`] = strToU8(gamePageHtml({
            title: g.title, itemType: g.item_type === "app" ? "app" : "game", description: g.description, version: g.version,
            sizeBytes: g.size_bytes ?? undefined,
            coverRel: coverFile ? "../" + coverFile : undefined,
            apkRel: apkFile ? "../" + apkFile : undefined,
            changelog: changelogsByGame.get(g.id) ?? [],
          }));
        }

        // Data dump
        files["assets/data.json"] = strToU8(JSON.stringify({
          games: gameEntries,
          changelogs: Object.fromEntries(
            (games ?? []).map(g => [g.slug, changelogsByGame.get(g.id) ?? []]),
          ),
          exportedAt: new Date().toISOString(),
        }, null, 2));

        files["index.html"] = strToU8(indexHtml(gameEntries));
        files["apps.html"] = strToU8(indexHtml(gameEntries, "app"));
        files["games.html"] = strToU8(indexHtml(gameEntries, "game"));

        const baseUrl = new URL(request.url).origin;
        const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${baseUrl}/index.html</loc></url>
<url><loc>${baseUrl}/apps.html</loc></url>
<url><loc>${baseUrl}/games.html</loc></url>
<url><loc>${baseUrl}/about.html</loc></url>
<url><loc>${baseUrl}/help.html</loc></url>
${gameEntries.map(g => `<url><loc>${baseUrl}/game/${g.slug}.html</loc></url>`).join("\n")}
</urlset>`;
        files["sitemap.xml"] = strToU8(sitemap);

        const zipped = zipSync(files, { level: 6 });
        const blob = new Uint8Array(zipped);
        return new Response(blob, {
          status: 200,
          headers: {
            "Content-Type": "application/zip",
            "Content-Disposition": `attachment; filename="carnoblox-store-${new Date().toISOString().slice(0, 10)}.zip"`,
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
function formatDate(iso: string) {
  try { return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }); }
  catch { return iso; }
}

function topbar() {
  return `<header class="topbar">
  <a class="brand" href="/index.html">🎮 Carnoblox Store</a>
  <nav class="topnav">
    <a href="/index.html">Catálogo</a>
    <a href="/apps.html">Apps</a>
    <a href="/games.html">Jogos</a>
    <a href="/about.html">Sobre</a>
    <a href="/help.html">Ajuda</a>
  </nav>
</header>`;
}

function simplePage(title: string, body: string) {
  return `<!doctype html><html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)} — Carnoblox Store</title>
<link rel="stylesheet" href="/assets/styles.css">
</head><body>${topbar()}<main class="container narrow">${body}</main></body></html>`;
}

function indexHtml(allItems: { slug: string; title: string; itemType: "app" | "game"; coverFile?: string; sizeBytes?: number; version?: string; featured?: boolean }[], mode: "all" | "app" | "game" = "all") {
  const items = allItems.filter((item) => mode === "all" || item.itemType === mode);
  const featured = items.filter(g => g.featured);
  const title = mode === "app" ? "Apps Android" : mode === "game" ? "Jogos Android" : "Carnoblox Store";
  const subtitle = mode === "app" ? "Apps em APK para Android." : mode === "game" ? "Jogos em APK para Android." : "Apps e jogos em APK para Android.";
  const card = (g: typeof items[number]) => `
    <a class="card" href="game/${g.slug}.html">
      <div class="cover">${g.coverFile ? `<img src="${g.coverFile}" alt="Capa de ${escapeHtml(g.title)}" loading="lazy">` : `<div class="placeholder">${g.itemType === "app" ? "▦" : "🎮"}</div>`}</div>
      <div class="meta">
        <h3>${escapeHtml(g.title)}</h3>
        <p>${g.itemType === "app" ? "App" : "Jogo"} · ${formatSize(g.sizeBytes)}${g.version ? ` · v${escapeHtml(g.version)}` : ""}</p>
      </div>
    </a>`;
  return `<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} — Carnoblox Store</title>
<meta name="description" content="${subtitle}">
<link rel="stylesheet" href="assets/styles.css">
</head><body>
${topbar()}
<main class="container">
  <section class="hero">
    <h1>${title}</h1>
    <p>${subtitle}</p>
    <input id="q" class="search" placeholder="🔍 Buscar ${mode === "app" ? "apps" : mode === "game" ? "jogos" : "apps e jogos"}...">
  </section>
  ${featured.length ? `<h2>★ Em destaque</h2><div class="grid" data-grid>${featured.map(card).join("")}</div>` : ""}
  <h2>Biblioteca</h2>
  <div class="grid" data-grid>${items.length ? items.map(card).join("") : '<p class="empty">Nenhum item publicado.</p>'}</div>
</main>
<script src="assets/app.js"></script>
</body></html>`;
}

function gamePageHtml(g: { title: string; itemType: "app" | "game"; description?: string | null; version?: string | null; sizeBytes?: number; coverRel?: string; apkRel?: string; changelog: Array<{ version: string; notes: string; released_at: string }> }) {
  const changelogHtml = g.changelog.length === 0
    ? `<p class="empty">Sem histórico de versões ainda.</p>`
    : `<ol class="timeline">${g.changelog.map(c => `
        <li>
          <span class="dot"></span>
          <div><strong>v${escapeHtml(c.version)}</strong> <span class="date">${formatDate(c.released_at)}</span></div>
          <p>${escapeHtml(c.notes).replace(/\n/g, "<br>")}</p>
        </li>`).join("")}</ol>`;
  return `<!doctype html><html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(g.title)} — Carnoblox Store</title>
<meta name="description" content="${escapeHtml((g.description || "").slice(0, 155))}">
<link rel="stylesheet" href="../assets/styles.css">
</head><body>
${topbar().replace(/href="\//g, 'href="../')}
<main class="container game-page">
  <a class="back" href="../index.html">← Voltar</a>
  <div class="game-grid">
    <div class="cover-large">${g.coverRel ? `<img src="${g.coverRel}" alt="Capa de ${escapeHtml(g.title)}">` : '<div class="placeholder">🎮</div>'}</div>
    <div>
      <h1>${escapeHtml(g.title)}</h1>
      <p class="meta-row">${g.version ? `v${escapeHtml(g.version)} · ` : ""}${formatSize(g.sizeBytes)}</p>
      ${g.description ? `<p class="desc">${escapeHtml(g.description).replace(/\n/g, "<br>")}</p>` : ""}
      ${g.apkRel ? `<a class="btn" href="${g.apkRel}" download>⬇ Baixar e instalar ${g.itemType === "app" ? "app" : "jogo"}</a>` : '<p class="empty">APK indisponível.</p>'}
      <p class="hint">Abra o APK baixado para continuar no instalador do Android. Para atualizar, instale por cima sem desinstalar a versão atual.</p>
    </div>
  </div>
  <section class="changelog">
    <h2>📜 Histórico de versões</h2>
    ${changelogHtml}
  </section>
</main>
</body></html>`;
}

const STYLES_CSS = `
:root {
  --bg:#1a1640; --bg-2:#120f30; --fg:#f1f0fa; --muted:#a8a3c7;
  --primary:#7c5cff; --primary-glow:#a78bfa; --card:#221d4a; --border:#312a64; --radius:12px;
}
[data-theme="light"] { --bg:#f5f3ff; --bg-2:#e9e4ff; --fg:#1a1640; --muted:#5b5482; --card:#ffffff; --border:#d8d2f0; }
* { box-sizing:border-box; }
body { margin:0; font-family:'Space Grotesk',system-ui,-apple-system,sans-serif;
  background:radial-gradient(ellipse at top,#2d2380 0%,var(--bg) 50%,var(--bg-2) 100%);
  background-attachment:fixed; color:var(--fg); min-height:100vh; }
a { color:inherit; text-decoration:none; }
.topbar { position:sticky; top:0; z-index:10; background:rgba(18,15,48,.7); backdrop-filter:blur(12px);
  border-bottom:1px solid var(--border); padding:0 1.5rem; height:56px; display:flex; align-items:center; gap:2rem; }
.brand { font-weight:700; }
.topnav { display:flex; gap:1.25rem; margin-left:auto; font-size:.9rem; color:var(--muted); }
.topnav a:hover { color:var(--fg); }
.container { max-width:1100px; margin:0 auto; padding:2rem 1.5rem; }
.container.narrow { max-width:720px; }
.hero { text-align:center; padding:3rem 1rem; }
.hero h1 { font-size:clamp(2rem,5vw,3.5rem); margin:0 0 1rem; text-shadow:0 0 24px rgba(124,92,255,.5); }
.hero p { color:var(--muted); margin:0 0 1.5rem; }
.search { width:100%; max-width:420px; padding:.75rem 1rem; border-radius:999px; border:1px solid var(--border);
  background:var(--card); color:var(--fg); font-size:1rem; }
h2 { font-size:1.5rem; margin:2rem 0 1rem; }
.grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(180px,1fr)); gap:1.25rem; }
.card { background:linear-gradient(135deg,#2a2456,#1d1842); border:1px solid var(--border); border-radius:var(--radius);
  overflow:hidden; transition:all .2s; display:block; }
.card:hover { border-color:var(--primary); box-shadow:0 10px 40px -10px rgba(124,92,255,.5); transform:translateY(-2px); }
.cover,.cover-large { aspect-ratio:1/1; background:#2a2456; overflow:hidden; }
.cover img,.cover-large img { width:100%; height:100%; object-fit:cover; display:block; }
.placeholder { width:100%; height:100%; display:flex; align-items:center; justify-content:center; font-size:3rem; opacity:.4; }
.meta { padding:.75rem; }
.meta h3 { margin:0; font-size:1rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.meta p { margin:.25rem 0 0; font-size:.75rem; color:var(--muted); }
.game-page { max-width:900px; }
.back { color:var(--muted); display:inline-block; margin-bottom:1.5rem; }
.back:hover { color:var(--fg); }
.game-grid { display:grid; grid-template-columns:1fr; gap:2rem; }
@media(min-width:720px){ .game-grid { grid-template-columns:280px 1fr; } }
.cover-large { border-radius:var(--radius); border:1px solid var(--border); }
.game-grid h1 { font-size:2.5rem; margin:0; }
.meta-row { color:var(--muted); margin:.5rem 0 1.5rem; }
.desc { line-height:1.6; white-space:pre-line; color:rgba(241,240,250,.85); }
.btn { display:inline-flex; align-items:center; gap:.5rem; background:var(--primary); color:white;
  padding:.75rem 1.5rem; border-radius:8px; font-weight:600; box-shadow:0 10px 40px -10px rgba(124,92,255,.6); margin-top:1rem; }
.btn:hover { background:var(--primary-glow); }
.hint { color:var(--muted); font-size:.75rem; margin-top:.75rem; }
.empty { color:var(--muted); text-align:center; padding:2rem 1rem; }
.changelog { margin-top:3rem; }
.timeline { list-style:none; padding:0; margin:0; border-left:2px solid var(--border); margin-left:.5rem; }
.timeline li { position:relative; padding:0 0 1.5rem 1.5rem; }
.timeline .dot { position:absolute; left:-.4rem; top:.4rem; width:.7rem; height:.7rem; border-radius:50%;
  background:var(--primary); box-shadow:0 0 12px var(--primary); }
.timeline .date { color:var(--muted); font-size:.75rem; margin-left:.5rem; }
.timeline p { margin:.25rem 0 0; color:rgba(241,240,250,.8); line-height:1.5; }
`;

const APP_JS = `// Carnoblox Store static — busca e tema
(function(){
  // tema
  const saved = localStorage.getItem('theme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);

  // busca
  const q = document.getElementById('q');
  if (q) {
    q.addEventListener('input', (e) => {
      const term = e.target.value.toLowerCase().trim();
      document.querySelectorAll('[data-grid] .card').forEach(c => {
        const t = (c.querySelector('h3')?.textContent || '').toLowerCase();
        c.style.display = t.includes(term) ? '' : 'none';
      });
    });
  }
})();
`;

const README_MD = `# Carnoblox Store — site estático

Site exportado estaticamente do Carnoblox Store. Conteúdo:

- \`index.html\`, \`apps.html\`, \`games.html\` — catálogos com busca client-side
- \`game/<slug>.html\` — uma página por app ou jogo + changelog
- \`about.html\`, \`help.html\`, \`profile.html\`, \`admin.html\`, \`404.html\`
- \`assets/styles.css\` — tema Midnight Gamer (dark + light)
- \`assets/app.js\` — busca e tema
- \`assets/data.json\` — dump completo (apps, jogos + changelogs)
- \`covers/\`, \`apks/\` — capas e instaladores
- \`manifest.json\`, \`robots.txt\`, \`sitemap.xml\`, \`llms.txt\`

## Servir

\`\`\`
npx serve .
\`\`\`

Ou hospedar em qualquer CDN estática (Netlify, Vercel, GitHub Pages, Cloudflare Pages).
`;
