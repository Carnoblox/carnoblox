import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AppWindow, ArrowUpCircle, Download, Gamepad2, Library, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { listGames } from "@/lib/games.functions";
import { trackDownload } from "@/lib/social.functions";
import { gamesQueryOptions } from "@/lib/catalog-query";
import { addDownload, DOWNLOADS_CHANGED_EVENT, getDownloads, type DownloadEntry } from "@/lib/downloads";
import { apkDownloadUrl, getUpdatePreference, isUpdateAvailable, setUpdatePreference, UPDATE_PREFERENCE_EVENT, type UpdatePreference } from "@/lib/updates";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/library")({
  head: () => ({
    meta: [
      { title: "Meus apps e atualizações — Carnoblox Store" },
      { name: "description", content: "Veja versões baixadas, encontre atualizações e escolha entre atualização manual ou automática." },
      { property: "og:title", content: "Meus apps — Carnoblox Store" },
      { property: "og:description", content: "Gerencie os downloads e atualizações dos seus apps e jogos Android." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "/library" }],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(gamesQueryOptions),
  component: LibraryPage,
});

function LibraryPage() {
  const listFn = useServerFn(listGames);
  const trackFn = useServerFn(trackDownload);
  const { data: items } = useSuspenseQuery({ ...gamesQueryOptions, queryFn: () => listFn() });
  const [downloads, setDownloads] = useState<DownloadEntry[]>([]);
  const [preference, setPreference] = useState<UpdatePreference>("manual");

  useEffect(() => {
    const refreshDownloads = () => setDownloads(getDownloads());
    const refreshPreference = () => setPreference(getUpdatePreference());
    refreshDownloads();
    refreshPreference();
    window.addEventListener(DOWNLOADS_CHANGED_EVENT, refreshDownloads);
    window.addEventListener(UPDATE_PREFERENCE_EVENT, refreshPreference);
    return () => {
      window.removeEventListener(DOWNLOADS_CHANGED_EVENT, refreshDownloads);
      window.removeEventListener(UPDATE_PREFERENCE_EVENT, refreshPreference);
    };
  }, []);

  const rows = downloads.map((download) => ({
    download,
    item: items.find((candidate) => candidate.slug === download.slug),
  }));
  const updateCount = rows.filter(({ download, item }) => item && isUpdateAvailable(download.version, item.version)).length;

  const choosePreference = (value: UpdatePreference) => {
    setUpdatePreference(value);
    setPreference(value);
    toast.success(value === "automatic" ? "Atualizações automáticas ativadas" : "Atualizações manuais ativadas");
  };

  const onDownload = (item: NonNullable<(typeof rows)[number]["item"]>) => {
    addDownload({ slug: item.slug, title: item.title, version: item.version, packageName: item.package_name, itemType: item.item_type });
    void trackFn({ data: { gameId: item.id } }).catch(() => undefined);
    toast.info("Download iniciado. Abra o APK e confirme a atualização no Android; não desinstale a versão atual.");
  };

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="flex items-start gap-4">
        <div className="rounded-2xl border border-primary/30 bg-primary/10 p-3"><Library className="h-7 w-7 text-primary" /></div>
        <div>
          <h1 className="text-3xl font-bold">Meus apps</h1>
          <p className="mt-1 text-muted-foreground">Apps e jogos baixados pela loja neste navegador.</p>
        </div>
      </div>

      <section className="mt-8 rounded-2xl border border-border bg-card/50 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <h2 className="font-semibold flex items-center gap-2"><RefreshCw className="h-4 w-4 text-primary" /> Como atualizar</h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              No modo automático, a loja inicia o download da nova versão ao abrir o site. No manual, você decide quando baixar. Nos dois casos, instale por cima da versão atual: o Android mantém seus dados quando o pacote e a assinatura são os mesmos.
            </p>
          </div>
          <div className="flex rounded-lg border border-border bg-background p-1" aria-label="Preferência de atualização">
            <button onClick={() => choosePreference("manual")} aria-pressed={preference === "manual"} className={`rounded-md px-4 py-2 text-sm transition ${preference === "manual" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>Manual</button>
            <button onClick={() => choosePreference("automatic")} aria-pressed={preference === "automatic"} className={`rounded-md px-4 py-2 text-sm transition ${preference === "automatic" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>Automática</button>
          </div>
        </div>
        <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">Por segurança, o navegador e o Android ainda podem pedir sua confirmação para baixar e instalar.</p>
      </section>

      <div className="mt-8 mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Baixados neste dispositivo</h2>
        {updateCount > 0 && <Badge>{updateCount} {updateCount === 1 ? "atualização" : "atualizações"}</Badge>}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/30 p-12 text-center">
          <Download className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 text-muted-foreground">Nenhum download registrado ainda.</p>
          <Button asChild className="mt-5"><Link to="/">Explorar a loja</Link></Button>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map(({ download, item }) => {
            if (!item) return null;
            const update = isUpdateAvailable(download.version, item.version);
            return (
              <article key={download.slug} className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card/40 p-4">
                <Link to="/game/$slug" params={{ slug: item.slug }} className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-secondary/50">
                  {item.cover_url ? <img src={item.cover_url} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-primary/50">{item.item_type === "app" ? <AppWindow /> : <Gamepad2 />}</div>}
                </Link>
                <div className="min-w-0 flex-1">
                  <Link to="/game/$slug" params={{ slug: item.slug }} className="font-semibold hover:text-primary">{item.title}</Link>
                  <p className="mt-1 text-xs text-muted-foreground">Baixada: v{download.version ?? "não informada"} · Na loja: v{item.version ?? "não informada"}</p>
                  {update && <p className="mt-1 text-xs font-medium text-primary">Nova versão disponível — instale sem desinstalar a atual.</p>}
                </div>
                {update ? (
                  <a href={apkDownloadUrl(item.slug)} download onClick={() => onDownload(item)}>
                    <Button className="gap-2"><ArrowUpCircle className="h-4 w-4" /> Atualizar</Button>
                  </a>
                ) : (
                  <Button asChild variant="outline"><Link to="/game/$slug" params={{ slug: item.slug }}>Ver na loja</Link></Button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
