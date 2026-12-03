import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useSuspenseQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getGame, listGames } from "@/lib/games.functions";
import { listRatings, upsertRating, trackDownload } from "@/lib/social.functions";
import { addDownload, getDownloads, type DownloadEntry } from "@/lib/downloads";
import { apkDownloadUrl, getUpdatePreference, isUpdateAvailable, setUpdatePreference, UPDATE_PREFERENCE_EVENT, type UpdatePreference } from "@/lib/updates";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { AppWindow, ArrowLeft, ArrowUpCircle, Download, Gamepad2, Star, MessageSquare, RefreshCw } from "lucide-react";
import { AgeChip, formatSize } from "@/components/store-catalog";

const gameOpts = (slug: string) =>
  queryOptions({ queryKey: ["game", slug], queryFn: () => getGame({ data: { slug } }) });

export const Route = createFileRoute("/game/$slug")({
  loader: async ({ context, params }) => {
    const game = await context.queryClient.ensureQueryData(gameOpts(params.slug));
    if (!game) throw notFound();
    return game;
  },
  head: ({ params, loaderData }) => {
    const kind = loaderData?.item_type === "app" ? "app" : "jogo";
    const fallback = `Baixe o APK de ${loaderData?.title ?? `este ${kind}`} na Carnoblox Store.`;
    const desc = loaderData?.description?.trim() ? loaderData.description.slice(0, 155) : fallback;
    return {
      meta: loaderData ? [
        { title: `${loaderData.title} — Carnoblox Store` },
        { name: "description", content: desc },
        { property: "og:title", content: loaderData.title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "website" },
        { property: "og:url", content: `/game/${params.slug}` },
        { name: "twitter:card", content: loaderData.cover_url ? "summary_large_image" : "summary" },
        ...(loaderData.cover_url ? [
          { property: "og:image", content: loaderData.cover_url },
          { name: "twitter:image", content: loaderData.cover_url },
        ] : []),
      ] : [{ title: "Item indisponível — Carnoblox Store" }, { name: "robots", content: "noindex" }],
      links: [{ rel: "canonical", href: `/game/${params.slug}` }],
    };
  },
  component: GamePage,
  notFoundComponent: () => <div className="p-12 text-center text-muted-foreground">App ou jogo não encontrado.</div>,
  errorComponent: ({ error }) => <div className="p-8 text-destructive">Erro: {error instanceof Error ? error.message : "Erro desconhecido"}</div>,
});

function GamePage() {
  const { slug } = Route.useParams();
  const fn = useServerFn(getGame);
  const listFn = useServerFn(listGames);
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
  const catalogQ = useQuery({ queryKey: ["games"], queryFn: () => listFn() });
  const [localEntry, setLocalEntry] = useState<DownloadEntry | null>(null);
  const [preference, setPreference] = useState<UpdatePreference>("manual");
  const [myStars, setMyStars] = useState(0);
  const [myComment, setMyComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const refresh = () => setPreference(getUpdatePreference());
    setLocalEntry(getDownloads().find((entry) => entry.slug === slug) ?? null);
    refresh();
    window.addEventListener(UPDATE_PREFERENCE_EVENT, refresh);
    return () => window.removeEventListener(UPDATE_PREFERENCE_EVENT, refresh);
  }, [slug]);

  if (!game) return null;
  const updateAvailable = isUpdateAvailable(localEntry?.version, game.version);
  const related = (catalogQ.data ?? [])
    .filter((item) => item.slug !== game.slug && item.item_type === game.item_type)
    .sort((a, b) => Number(b.genre === game.genre) - Number(a.genre === game.genre))
    .slice(0, 4);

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
    const entry = { slug: game.slug, title: game.title, version: game.version, packageName: game.package_name, itemType: game.item_type };
    addDownload(entry);
    setLocalEntry({ ...entry, at: Date.now() });
    trackFn({ data: { gameId: game.id } }).catch(() => undefined);
    toast.info(updateAvailable ? "Atualização baixando. Abra o APK e instale por cima, sem desinstalar a versão atual." : "Download iniciado. Abra o APK baixado para continuar no instalador do Android.");
  };

  const chooseAutomatic = (automatic: boolean) => {
    const value = automatic ? "automatic" : "manual";
    setUpdatePreference(value);
    setPreference(value);
    toast.success(automatic ? "Atualizações automáticas ativadas para seus downloads" : "Atualizações manuais ativadas");
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <Link to={game.item_type === "app" ? "/apps" : "/games"} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
        <ArrowLeft className="h-4 w-4" /> Voltar para {game.item_type === "app" ? "Apps" : "Jogos"}
      </Link>

      <div className="grid md:grid-cols-[280px_1fr] gap-8">
        <div className="aspect-square rounded-2xl overflow-hidden bg-card-gradient border border-border shadow-card">
          {game.cover_url ? (
            <img src={game.cover_url} alt={`Capa de ${game.title}`} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-primary/40">
              {game.item_type === "app" ? <AppWindow className="h-24 w-24" /> : <Gamepad2 className="h-24 w-24" />}
            </div>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{game.item_type === "app" ? "App" : "Jogo"}</Badge>
            {game.genre && <Badge variant="secondary">{game.genre}</Badge>}
            <AgeChip rating={game.age_rating} />
          </div>
          <h1 className="mt-3 text-4xl font-bold tracking-tight">{game.title}</h1>
          <div className="mt-3 flex flex-wrap gap-3 items-center text-sm text-muted-foreground">
            {ratingsQ.data && ratingsQ.data.count > 0 && (
              <span className="font-semibold flex items-center gap-1 text-foreground">
                <Star className="h-4 w-4 fill-yellow-500 text-yellow-500" /> {ratingsQ.data.average} <span className="text-muted-foreground font-normal">({ratingsQ.data.count})</span>
              </span>
            )}
            {game.version && <span>v{game.version}</span>}
            <span>{formatSize(game.size_bytes)}</span>
            <span className="flex items-center gap-1"><Download className="h-3 w-3" /> {game.downloads_count ?? 0} downloads</span>
          </div>
          {game.package_name && <p className="mt-2 font-mono text-xs text-muted-foreground">{game.package_name}</p>}

          {updateAvailable && (
            <div className="mt-5 rounded-xl border border-primary/40 bg-primary/10 p-4">
              <p className="font-semibold flex items-center gap-2"><ArrowUpCircle className="h-4 w-4 text-primary" /> Atualização disponível</p>
              <p className="mt-1 text-sm text-muted-foreground">Você baixou v{localEntry?.version}; a loja tem v{game.version}. Instale a nova por cima, sem apagar a atual.</p>
            </div>
          )}

          {game.description && <p className="mt-6 text-foreground/80 whitespace-pre-line leading-relaxed">{game.description}</p>}

          <Button asChild size="lg" className="mt-8 shadow-glow gap-2">
            <a href={apkDownloadUrl(game.slug)} download onClick={onDownload}>
              {updateAvailable ? <ArrowUpCircle className="h-5 w-5" /> : <Download className="h-5 w-5" />}
              {updateAvailable ? "Atualizar e instalar" : localEntry ? "Baixar e instalar novamente" : "Baixar e instalar"}
            </a>
          </Button>
          <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
            O navegador baixa o APK e o Android mostra a confirmação de instalação. Para atualizar sem perder dados, não desinstale a versão atual; pacote e assinatura precisam ser os mesmos.
          </p>

          <div className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-border bg-card/40 p-4">
            <div>
              <p className="text-sm font-medium flex items-center gap-2"><RefreshCw className="h-4 w-4 text-primary" /> Atualizações automáticas</p>
              <p className="mt-1 text-xs text-muted-foreground">Inicia downloads de novas versões ao abrir a loja. Vale para todos os seus downloads.</p>
            </div>
            <Switch checked={preference === "automatic"} onCheckedChange={chooseAutomatic} aria-label="Atualizações automáticas" />
          </div>
        </div>
      </div>

      <section className="mt-12">
        <h2 className="text-xl font-semibold flex items-center gap-2 mb-5"><MessageSquare className="h-5 w-5 text-primary" /> Avaliações</h2>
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
            <Button onClick={onRate} disabled={submitting || myStars < 1} className="mt-2" size="sm">{submitting ? "Enviando…" : "Enviar avaliação"}</Button>
          </div>
        )}
        <div className="space-y-3">
          {ratingsQ.data?.ratings.map((rating) => (
            <div key={rating.id} className="rounded-xl border border-border bg-card/30 p-4">
              <div className="flex items-center gap-3">
                <Avatar className="h-8 w-8">
                  {rating.profile?.avatar_url && <AvatarImage src={rating.profile.avatar_url} />}
                  <AvatarFallback className="text-xs">{(rating.profile?.display_name ?? "?").slice(0,2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  {rating.profile?.handle ? (
                    <Link to="/u/$handle" params={{ handle: rating.profile.handle }} className="text-sm font-medium hover:text-primary truncate">@{rating.profile.handle}</Link>
                  ) : <p className="text-sm font-medium truncate">{rating.profile?.display_name ?? "Anônimo"}</p>}
                </div>
                <div className="flex gap-0.5">
                  {[1,2,3,4,5].map((n) => <Star key={n} className={`h-3.5 w-3.5 ${n <= rating.stars ? "fill-yellow-500 text-yellow-500" : "text-muted-foreground/30"}`} />)}
                </div>
              </div>
              {rating.comment && <p className="mt-2 text-sm text-foreground/80 whitespace-pre-line">{rating.comment}</p>}
            </div>
          ))}
          {ratingsQ.data?.ratings.length === 0 && <p className="text-sm text-muted-foreground">Sem avaliações ainda. Seja o primeiro!</p>}
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-semibold mb-5">Você também pode gostar</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {related.map((item) => (
              <Link key={item.id} to="/game/$slug" params={{ slug: item.slug }} className="rounded-xl border border-border bg-card/30 p-3 hover:border-primary/50 transition">
                <div className="aspect-square overflow-hidden rounded-lg bg-secondary/40">
                  {item.cover_url ? <img src={item.cover_url} alt="" className="h-full w-full object-cover" loading="lazy" /> : <div className="flex h-full items-center justify-center text-primary/40">{item.item_type === "app" ? <AppWindow /> : <Gamepad2 />}</div>}
                </div>
                <p className="mt-2 truncate text-sm font-medium">{item.title}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.genre ?? (item.item_type === "app" ? "App" : "Jogo")}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
