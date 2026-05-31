export type DownloadEntry = { slug: string; title: string; at: number };
const KEY = "apk_downloads";

export function getDownloads(): DownloadEntry[] {
  if (typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

export function addDownload(e: Omit<DownloadEntry, "at">) {
  if (typeof localStorage === "undefined") return;
  const list = getDownloads().filter((d) => d.slug !== e.slug);
  list.unshift({ ...e, at: Date.now() });
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));
}

export function clearDownloads() {
  if (typeof localStorage !== "undefined") localStorage.removeItem(KEY);
}
