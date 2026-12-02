import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { listGames } from "@/lib/games.functions";
import { trackDownload } from "@/lib/social.functions";
import { gamesQueryOptions } from "@/lib/catalog-query";
import { addDownload, getDownloads } from "@/lib/downloads";
import { getUpdatePreference, isUpdateAvailable, triggerApkDownload } from "@/lib/updates";

const SESSION_KEY = "carnoblox_auto_updates_attempted";

/** Runs only after the visitor explicitly chooses automatic updates. */
export function UpdateManager() {
  const listFn = useServerFn(listGames);
  const trackFn = useServerFn(trackDownload);
  const running = useRef(false);
  const gamesQ = useQuery({ ...gamesQueryOptions, queryFn: () => listFn() });

  useEffect(() => {
    if (!gamesQ.data || running.current || getUpdatePreference() !== "automatic") return;
    const downloaded = getDownloads();
    const updates = gamesQ.data.filter((item) => {
      const local = downloaded.find((entry) => entry.slug === item.slug);
      return local && isUpdateAvailable(local.version, item.version);
    });
    if (updates.length === 0) return;

    let attempted: string[] = [];
    try {
      const parsed: unknown = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "[]");
      if (Array.isArray(parsed)) attempted = parsed.filter((value): value is string => typeof value === "string");
    } catch {
      attempted = [];
    }
    const pending = updates.filter((item) => !attempted.includes(item.slug));
    if (pending.length === 0) return;

    running.current = true;
    for (const item of pending) {
      triggerApkDownload(item.slug);
      addDownload({
        slug: item.slug,
        title: item.title,
        version: item.version,
        packageName: item.package_name,
        itemType: item.item_type,
      });
      void trackFn({ data: { gameId: item.id } }).catch(() => undefined);
      attempted.push(item.slug);
    }
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(attempted));
    toast.info(`${pending.length === 1 ? "Atualização iniciada" : `${pending.length} atualizações iniciadas`}. Abra cada APK baixado e confirme no Android.`);
  }, [gamesQ.data, trackFn]);

  return null;
}
