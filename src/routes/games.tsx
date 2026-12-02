import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery } from "@tanstack/react-query";
import { listGames } from "@/lib/games.functions";
import { gamesQueryOptions } from "@/lib/catalog-query";
import { StoreCatalog } from "@/components/store-catalog";

export const Route = createFileRoute("/games")({
  head: () => ({
    meta: [
      { title: "Jogos Android — Carnoblox Store" },
      { name: "description", content: "Explore e baixe jogos Android por gênero, classificação etária e popularidade." },
      { property: "og:title", content: "Jogos Android — Carnoblox Store" },
      { property: "og:description", content: "Jogos em APK com downloads e atualizações sem desinstalar a versão anterior." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "/games" }],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(gamesQueryOptions),
  component: GamesPage,
});

function GamesPage() {
  const listFn = useServerFn(listGames);
  const { data } = useSuspenseQuery({ ...gamesQueryOptions, queryFn: () => listFn() });
  return <StoreCatalog items={data} mode="game" />;
}
