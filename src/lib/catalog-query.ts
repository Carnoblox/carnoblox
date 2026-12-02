import { queryOptions } from "@tanstack/react-query";
import { listGames } from "@/lib/games.functions";

export const gamesQueryOptions = queryOptions({
  queryKey: ["games"],
  queryFn: () => listGames(),
});
