export type StoreItemType = "app" | "game";

export type DownloadEntry = {
  slug: string;
  title: string;
  at: number;
  version?: string | null;
  packageName?: string | null;
  itemType?: StoreItemType;
};

const KEY = "apk_downloads";
export const DOWNLOADS_CHANGED_EVENT = "carnoblox:downloads-changed";

export function getDownloads(): DownloadEntry[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is DownloadEntry =>
        typeof entry === "object" && entry !== null &&
        typeof (entry as DownloadEntry).slug === "string" &&
        typeof (entry as DownloadEntry).title === "string" &&
        typeof (entry as DownloadEntry).at === "number",
    );
  } catch {
    return [];
  }
}

export function addDownload(entry: Omit<DownloadEntry, "at">) {
  if (typeof localStorage === "undefined") return;
  const list = getDownloads().filter((download) => download.slug !== entry.slug);
  list.unshift({ ...entry, at: Date.now() });
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));
  window.dispatchEvent(new Event(DOWNLOADS_CHANGED_EVENT));
}

export function clearDownloads() {
  if (typeof localStorage === "undefined") return;
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(DOWNLOADS_CHANGED_EVENT));
}
