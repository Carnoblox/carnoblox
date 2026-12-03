import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery } from "@tanstack/react-query";
import { listGames } from "@/lib/games.functions";
import { gamesQueryOptions } from "@/lib/catalog-query";
import { StoreCatalog } from "@/components/store-catalog";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Carnoblox Store — Apps e jogos APK para Android" },
      { name: "description", content: "Baixe e atualize apps e jogos Android na Carnoblox Store, com instalação pelo pacote APK." },
      { property: "og:title", content: "Carnoblox Store — Apps e jogos para Android" },
      { property: "og:description", content: "Apps e jogos em um só lugar, com downloads e atualizações sem desinstalar a versão anterior." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "/" }],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(gamesQueryOptions),
  component: Home,
  errorComponent: ({ error }) => <div className="p-8 text-destructive">Erro: {error instanceof Error ? error.message : "Erro desconhecido"}</div>,
});

function Home() {
  const listFn = useServerFn(listGames);
  const { data } = useSuspenseQuery({ ...gamesQueryOptions, queryFn: () => listFn() });
  return <StoreCatalog items={data} mode="all" />;
}
