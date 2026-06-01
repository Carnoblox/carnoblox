import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getGame } from "@/lib/games.functions";
import { addDownload } from "@/lib/downloads";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Download, Gamepad2, History } from "lucide-react";
import { ChangelogTimeline } from "@/components/changelog-section";

const gameOpts = (slug: string) =>
  queryOptions({
    queryKey: ["game", slug],
    queryFn: () => getGame({ data: { slug } }),
  });

export const Route = createFileRoute("/game/$slug")({
  loader: async ({ context, params }) => {
    const game = await context.queryClient.ensureQueryData(gameOpts(params.slug));
    if (!game) throw notFound();
    return game;
  },
  head: ({ params, loaderData }) => {
    const fallback = `Baixe o APK de ${loaderData?.title ?? "este jogo"} no ApkArcade — catálogo privado e curado de jogos em APK para Android, com download direto.`;
    const desc = loaderData?.description?.trim()
      ? loaderData.description.slice(0, 155)
      : fallback;
    return {
      meta: loaderData
        ? [
            { title: `${loaderData.title} — ApkArcade` },
            { name: "description", content: desc },
            { property: "og:title", content: loaderData.title },
            { property: "og:description", content: desc },
            { property: "og:type", content: "article" },
            { property: "og:url", content: `/game/${params.slug}` },
            ...(loaderData.cover_url
              ? [
                  { property: "og:image", content: loaderData.cover_url },
                  { name: "twitter:image", content: loaderData.cover_url },
                ]
              : []),
          ]
        : [],
      links: [{ rel: "canonical", href: `/game/${params.slug}` }],
      scripts: loaderData
        ? [
            {
              type: "application/ld+json",
              children: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "SoftwareApplication",
                name: loaderData.title,
                description: desc,
                applicationCategory: "GameApplication",
                operatingSystem: "Android",
                downloadUrl: loaderData.apk_url,
                ...(loaderData.version ? { softwareVersion: loaderData.version } : {}),
                ...(loaderData.cover_url ? { image: loaderData.cover_url } : {}),
              }),
            },
          ]
        : [],
    };
  },
  component: GamePage,
  notFoundComponent: () => (
    <div className="p-12 text-center text-muted-foreground">Jogo não encontrado.</div>
  ),
  errorComponent: ({ error }) => (
    <div className="p-8 text-destructive">Erro: {error.message}</div>
  ),
});

function formatSize(bytes: number | null) {
  if (!bytes) return "—";
  const mb = bytes / (1024 * 1024);
  return mb < 1024 ? `${mb.toFixed(1)} MB` : `${(mb / 1024).toFixed(2)} GB`;
}

function GamePage() {
  const { slug } = Route.useParams();
  const fn = useServerFn(getGame);
  const { data: game } = useSuspenseQuery({
    ...gameOpts(slug),
    queryFn: () => fn({ data: { slug } }),
  });
  if (!game) return null;

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar
      </Link>

      <div className="grid md:grid-cols-[280px_1fr] gap-8">
        <div className="aspect-square rounded-2xl overflow-hidden bg-card-gradient border border-border shadow-card">
          {game.cover_url ? (
            <img src={game.cover_url} alt={`Capa do jogo ${game.title}`} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-primary/40">
              <Gamepad2 className="h-24 w-24" />
            </div>
          )}
        </div>

        <div>
          <h1 className="text-4xl font-bold tracking-tight">{game.title}</h1>
          <div className="mt-2 flex flex-wrap gap-3 text-sm text-muted-foreground">
            {game.version && <span>v{game.version}</span>}
            <span>{formatSize(game.size_bytes)}</span>
            {game.package_name && <span className="font-mono text-xs">{game.package_name}</span>}
          </div>
          {game.description && (
            <p className="mt-6 text-foreground/80 whitespace-pre-line leading-relaxed">
              {game.description}
            </p>
          )}
          <a
            href={game.apk_url}
            download
            onClick={() => addDownload({ slug: game.slug, title: game.title })}
            className="inline-block mt-8"
          >
            <Button size="lg" className="shadow-glow gap-2">
              <Download className="h-5 w-5" /> Baixar APK
            </Button>
          </a>
          <p className="mt-3 text-xs text-muted-foreground">
            Após baixar, habilite "instalar de fontes desconhecidas" no Android.
          </p>
        </div>
      </div>

      <section className="mt-12">
        <h2 className="text-xl font-semibold flex items-center gap-2 mb-5">
          <History className="h-5 w-5 text-primary" /> Histórico de versões
        </h2>
        <ChangelogTimeline gameId={game.id} />
      </section>
    </div>
  );
}
