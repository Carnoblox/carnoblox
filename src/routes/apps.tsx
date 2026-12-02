import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery } from "@tanstack/react-query";
import { listGames } from "@/lib/games.functions";
import { gamesQueryOptions } from "@/lib/catalog-query";
import { StoreCatalog } from "@/components/store-catalog";

export const Route = createFileRoute("/apps")({
  head: () => ({
    meta: [
      { title: "Apps Android — Carnoblox Store" },
      { name: "description", content: "Explore e baixe apps Android por categoria, classificação etária e popularidade." },
      { property: "og:title", content: "Apps Android — Carnoblox Store" },
      { property: "og:description", content: "Ferramentas, comunicação, produtividade e outros apps em APK." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "/apps" }],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(gamesQueryOptions),
  component: AppsPage,
});

function AppsPage() {
  const listFn = useServerFn(listGames);
  const { data } = useSuspenseQuery({ ...gamesQueryOptions, queryFn: () => listFn() });
  return <StoreCatalog items={data} mode="app" />;
}
