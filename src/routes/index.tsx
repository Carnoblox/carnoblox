import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { listGames } from "@/lib/games.functions";
import { Gamepad2, Download } from "lucide-react";

const gamesQueryOptions = queryOptions({
  queryKey: ["games"],
  queryFn: () => listGames(),
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ApkArcade — Catálogo privado de jogos em APK para Android" },
      { name: "description", content: "Catálogo privado e curado de jogos em APK para Android. Baixe direto, sem links externos, sem redirecionamentos e sem rodeios." },
      { property: "og:title", content: "ApkArcade — Catálogo privado de jogos em APK para Android" },
      { property: "og:description", content: "Catálogo privado e curado de jogos em APK para Android. Baixe direto, sem links externos, sem redirecionamentos e sem rodeios." },
      { property: "og:url", content: "/" },
    ],
    links: [{ rel: "canonical", href: "/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "ApkArcade",
          description: "Catálogo privado e curado de jogos em APK para Android.",
        }),
      },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(gamesQueryOptions),
  component: Home,
  errorComponent: ({ error }) => (
    <div className="p-8 text-destructive">Erro: {error.message}</div>
  ),
});

function formatSize(bytes: number | null) {
  if (!bytes) return "—";
  const mb = bytes / (1024 * 1024);
  return mb < 1024 ? `${mb.toFixed(1)} MB` : `${(mb / 1024).toFixed(2)} GB`;
}

function Home() {
  const fn = useServerFn(listGames);
  const { data: games } = useSuspenseQuery({ ...gamesQueryOptions, queryFn: () => fn() });

  return (
    <div className="min-h-screen">
      <section className="bg-hero border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/50 px-4 py-1.5 text-xs uppercase tracking-widest text-muted-foreground">
            <Gamepad2 className="h-3.5 w-3.5" /> Arcade privado
          </div>
          <h1 className="mt-6 text-5xl md:text-7xl font-bold tracking-tight text-glow">
            ApkArcade — Catálogo de Jogos APK
          </h1>
          <p className="mt-4 text-lg text-muted-foreground max-w-xl mx-auto">
            Catálogo curado de jogos em APK. Toque, baixe e jogue — sem links externos, sem rodeios.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-12">
        {(() => {
          const featured = games.filter((g) => g.featured);
          const rest = games.filter((g) => !g.featured);
          const renderGrid = (list: typeof games) => (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              {list.map((g) => (
                <Link
                  key={g.id}
                  to="/game/$slug"
                  params={{ slug: g.slug }}
                  className="group rounded-xl overflow-hidden border border-border bg-card-gradient shadow-card hover:shadow-glow hover:border-primary/60 transition-all"
                >
                  <div className="aspect-square bg-secondary/50 overflow-hidden">
                    {g.cover_url ? (
                      <img
                        src={g.cover_url}
                        alt={`Capa do jogo ${g.title}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-primary/40">
                        <Gamepad2 className="h-16 w-16" />
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <h3 className="font-semibold truncate">{g.title}</h3>
                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                      <Download className="h-3 w-3" /> {formatSize(g.size_bytes)}
                      {g.version && <span className="ml-1">· v{g.version}</span>}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          );

          if (games.length === 0) {
            return (
              <div className="rounded-xl border border-dashed border-border bg-card/30 p-16 text-center text-muted-foreground">
                Nenhum jogo ainda. O admin precisa fazer upload do primeiro APK.
              </div>
            );
          }

          return (
            <>
              {featured.length > 0 && (
                <>
                  <h2 className="text-2xl font-semibold mb-6 flex items-center gap-2">
                    <span className="text-glow">★</span> Em destaque
                  </h2>
                  {renderGrid(featured)}
                  <h2 className="text-2xl font-semibold mt-12 mb-6">Biblioteca</h2>
                </>
              )}
              {featured.length === 0 && <h2 className="text-2xl font-semibold mb-6">Biblioteca</h2>}
              {renderGrid(rest.length ? rest : games)}
            </>
          );
        })()}
      </section>
    </div>
  );
}
