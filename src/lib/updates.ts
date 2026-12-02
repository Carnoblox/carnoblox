export type UpdatePreference = "manual" | "automatic";

const PREFERENCE_KEY = "carnoblox_update_preference";
export const UPDATE_PREFERENCE_EVENT = "carnoblox:update-preference-changed";

export function getUpdatePreference(): UpdatePreference {
  if (typeof localStorage === "undefined") return "manual";
  return localStorage.getItem(PREFERENCE_KEY) === "automatic" ? "automatic" : "manual";
}

export function setUpdatePreference(preference: UpdatePreference) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(PREFERENCE_KEY, preference);
  window.dispatchEvent(new Event(UPDATE_PREFERENCE_EVENT));
}

/** Compares the numeric parts of Android-style versions (1.10.2 > 1.9.9). */
export function compareVersions(left: string, right: string): number {
  const a = left.match(/\d+/g)?.map(Number) ?? [];
  const b = right.match(/\d+/g)?.map(Number) ?? [];
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

export function isUpdateAvailable(installedVersion?: string | null, latestVersion?: string | null): boolean {
  if (!installedVersion || !latestVersion) return false;
  if (!/\d/.test(installedVersion) || !/\d/.test(latestVersion)) return false;
  return compareVersions(latestVersion, installedVersion) > 0;
}

export function apkDownloadUrl(slug: string): string {
  return `/api/public/apk/${encodeURIComponent(slug)}`;
}

/** Must be called in the browser. Android still shows its installation confirmation. */
export function triggerApkDownload(slug: string) {
  const anchor = document.createElement("a");
  anchor.href = apkDownloadUrl(slug);
  anchor.download = "";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}
