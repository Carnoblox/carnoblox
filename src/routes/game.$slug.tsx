import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useSuspenseQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getGame } from "@/lib/games.functions";
import { listRatings, upsertRating, trackDownload } from "@/lib/social.functions";
import { addDownload } from "@/lib/downloads";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import { ArrowLeft, Download, Gamepad2, History, Star, MessageSquare } from "lucide-react";
import { ChangelogTimeline } from "@/components/changelog-section";

const gameOpts = (slug: string) =>
  queryOptions({ queryKey: ["game", slug], queryFn: () => getGame({ data: { slug } }) });

export const Route = createFileRoute("/game/$slug")({
  loader: async ({ context, params }) => {
    const game = await context.queryClient.ensureQueryData(gameOpts(params.slug));
    if (!game) throw notFound();
    return game;
  },
  head: ({ params, loaderData }) => {
    const fallback = `Baixe o APK de ${loaderData?.title ?? "este jogo"} no Carnoblox Games.`;
    const desc = loaderData?.description?.trim() ? loaderData.description.slice(0, 155) : fallback;
    return {
      meta: loaderData ? [
        { title: `${loaderData.title} — Carnoblox Games` },
        { name: "description", content: desc },
        { property: "og:title", content: loaderData.title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "article" },
        { property: "og:url", content: `/game/${params.slug}` },
        ...(loaderData.cover_url ? [
          { property: "og:image", content: loaderData.cover_url },
          { name: "twitter:image", content: loaderData.cover_url },
        ] : []),
      ] : [],
      links: [{ rel: "canonical", href: `/game/${params.slug}` }],
    };
  },
  component: GamePage,
  notFoundComponent: () => <div className="p-12 text-center text-muted-foreground">Jogo não encontrado.</div>,
  errorComponent: ({ error }) => <div className="p-8 text-destructive">Erro: {error.message}</div>,
});

function formatSize(bytes: number | null) {
  if (!bytes) return "—";
  const mb = bytes / (1024 * 1024);
  return mb < 1024 ? `${mb.toFixed(1)} MB` : `${(mb / 1024).toFixed(2)} GB`;
}

function AgeBadge({ rating }: { rating: string | null }) {
  if (!rating) return null;
  const color = rating === "L" ? "bg-green-600" : rating === "18" ? "bg-red-600"
    : Number(rating) >= 14 ? "bg-orange-600" : "bg-yellow-600";
  return <span className={`${color} text-white text-xs font-bold px-2 py-0.5 rounded`}>{rating === "L" ? "L" : rating + "+"}</span>;
}

function GamePage() {
  const { slug } = Route.useParams();
  const fn = useServerFn(getGame);
  const ratingsFn = useServerFn(listRatings);
  const upsertFn = useServerFn(upsertRating);
  const trackFn = useServerFn(trackDownload);
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: game } = useSuspenseQuery({ ...gameOpts(slug), queryFn: () => fn({ data: { slug } }) });
  const ratingsQ = useQuery({
    queryKey: ["ratings", game?.id],
    queryFn: () => ratingsFn({ data: { gameId: game!.id } }),
    enabled: !!game,
  });

  const [myStars, setMyStars] = useState(0);
  const [myComment, setMyComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!game) return null;

  const onRate = async () => {
    if (!user) { toast.error("Entre para avaliar"); return; }
    if (myStars < 1) { toast.error("Escolha uma nota"); return; }
    try {
      setSubmitting(true);
      await upsertFn({ data: { gameId: game.id, stars: myStars, comment: myComment || undefined } });
      qc.invalidateQueries({ queryKey: ["ratings", game.id] });
      toast.success("Avaliação enviada");
      setMyComment("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    } finally {
      setSubmitting(false);
    }
  };

  const onDownload = () => {
    addDownload({ slug: game.slug, title: game.title });
    trackFn({ data: { gameId: game.id } }).catch(() => {});
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
        <ArrowLeft className="h-4 w-4" /> Voltar
      </Link>

      <div className="grid md:grid-cols-[280px_1fr] gap-8">
        <div className="aspect-square rounded-2xl overflow-hidden bg-card-gradient border border-border shadow-card">
          {game.cover_url ? (
            <img src={game.cover_url} alt={`Capa do jogo ${game.title}`} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-primary/40"><Gamepad2 className="h-24 w-24" /></div>
          )}
        </div>

        <div>
          <h1 className="text-4xl font-bold tracking-tight">{game.title}</h1>
          <div className="mt-3 flex flex-wrap gap-2 items-center">
            {game.genre && <Badge variant="secondary">{game.genre}</Badge>}
            <AgeBadge rating={game.age_rating} />
            {ratingsQ.data && ratingsQ.data.count > 0 && (
              <span className="text-sm font-semibold flex items-center gap-1">
                <Star className="h-4 w-4 fill-yellow-500 text-yellow-500" /> {ratingsQ.data.average} <span className="text-muted-foreground font-normal">({ratingsQ.data.count})</span>
              </span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-sm text-muted-foreground">
            {game.version && <span>v{game.version}</span>}
            <span>{formatSize(game.size_bytes)}</span>
            <span className="flex items-center gap-1"><Download className="h-3 w-3" /> {game.downloads_count ?? 0} downloads</span>
            {game.package_name && <span className="font-mono text-xs">{game.package_name}</span>}
          </div>
          {game.description && (
            <p className="mt-6 text-foreground/80 whitespace-pre-line leading-relaxed">{game.description}</p>
          )}
          <a href={game.apk_url} download onClick={onDownload} className="inline-block mt-8">
            <Button size="lg" className="shadow-glow gap-2"><Download className="h-5 w-5" /> Baixar APK</Button>
          </a>
          <p className="mt-3 text-xs text-muted-foreground">Após baixar, habilite "instalar de fontes desconhecidas" no Android.</p>
        </div>
      </div>

      <section className="mt-12">
        <h2 className="text-xl font-semibold flex items-center gap-2 mb-5">
          <History className="h-5 w-5 text-primary" /> Histórico de versões
        </h2>
        <ChangelogTimeline gameId={game.id} />
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-semibold flex items-center gap-2 mb-5">
          <MessageSquare className="h-5 w-5 text-primary" /> Avaliações
        </h2>

        {user && (
          <div className="rounded-xl border border-border bg-card/40 p-4 mb-6">
            <p className="text-sm font-medium mb-2">Sua nota</p>
            <div className="flex gap-1 mb-3">
              {[1,2,3,4,5].map((n) => (
                <button key={n} onClick={() => setMyStars(n)} aria-label={`${n} estrelas`}>
                  <Star className={`h-7 w-7 ${n <= myStars ? "fill-yellow-500 text-yellow-500" : "text-muted-foreground"}`} />
                </button>
              ))}
            </div>
            <Textarea value={myComment} onChange={(e) => setMyComment(e.target.value)} placeholder="Comentário (opcional)" rows={2} maxLength={500} />
            <Button onClick={onRate} disabled={submitting || myStars < 1} className="mt-2" size="sm">
              {submitting ? "Enviando…" : "Enviar avaliação"}
            </Button>
          </div>
        )}

        <div className="space-y-3">
          {ratingsQ.data?.ratings.map((r) => (
            <div key={r.id} className="rounded-xl border border-border bg-card/30 p-4">
              <div className="flex items-center gap-3">
                <Avatar className="h-8 w-8">
                  {r.profile?.avatar_url && <AvatarImage src={r.profile.avatar_url} />}
                  <AvatarFallback className="text-xs">{(r.profile?.display_name ?? "?").slice(0,2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  {r.profile?.handle ? (
                    <Link to="/u/$handle" params={{ handle: r.profile.handle }} className="text-sm font-medium hover:text-primary truncate">
                      @{r.profile.handle}
                    </Link>
                  ) : (
                    <p className="text-sm font-medium truncate">{r.profile?.display_name ?? "Anônimo"}</p>
                  )}
                </div>
                <div className="flex gap-0.5">
                  {[1,2,3,4,5].map((n) => (
                    <Star key={n} className={`h-3.5 w-3.5 ${n <= r.stars ? "fill-yellow-500 text-yellow-500" : "text-muted-foreground/30"}`} />
                  ))}
                </div>
              </div>
              {r.comment && <p className="mt-2 text-sm text-foreground/80 whitespace-pre-line">{r.comment}</p>}
            </div>
          ))}
          {ratingsQ.data?.ratings.length === 0 && (
            <p className="text-sm text-muted-foreground">Sem avaliações ainda. Seja o primeiro!</p>
          )}
        </div>
      </section>
    </div>
  );
}
