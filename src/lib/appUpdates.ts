export const APP_VERSION = { versionName: "1.4", versionCode: 5 };
export const RELEASES_PAGE = "https://github.com/neympm-gif/motor-mind-diagnostic/releases";
export const RELEASE_API = "https://api.github.com/repos/neympm-gif/motor-mind-diagnostic/releases/latest";

export interface AppRelease { versionCode: number; versionName: string; downloadUrl: string }

export function trustedApkUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "github.com" && !url.username && !url.password &&
      /^\/neympm-gif\/motor-mind-diagnostic\/releases\/download\/android-\d+\/motor-protegido-\d+\.apk$/.test(url.pathname) && !url.search && !url.hash;
  } catch { return false; }
}

export function parseRelease(value: unknown): AppRelease | null {
  if (!value || typeof value !== "object") return null;
  const release = value as Record<string, unknown>;
  if (release.draft || release.prerelease || typeof release.tag_name !== "string" || !Array.isArray(release.assets)) return null;
  const match = /^android-(\d+)$/.exec(release.tag_name);
  const code = match ? Number(match[1]) : 0;
  if (!Number.isSafeInteger(code) || code < 1) return null;
  const asset = release.assets.find((item: unknown) => {
    if (!item || typeof item !== "object") return false;
    const entry = item as Record<string, unknown>;
    return entry.name === `motor-protegido-${code}.apk` && typeof entry.browser_download_url === "string" &&
      trustedApkUrl(entry.browser_download_url) && new URL(entry.browser_download_url).pathname.includes(`/android-${code}/`);
  }) as Record<string, unknown> | undefined;
  if (!asset || typeof asset.browser_download_url !== "string") return null;
  return { versionCode: code, versionName: typeof release.name === "string" ? release.name : `Edição ${code}`, downloadUrl: asset.browser_download_url };
}

export async function fetchRelease(signal: AbortSignal): Promise<AppRelease | null> {
  const response = await fetch(RELEASE_API, { signal, cache: "no-store", headers: { Accept: "application/vnd.github+json" } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Não foi possível consultar as atualizações.");
  return parseRelease(await response.json());
}

export function hasUpdate(currentCode: number, release: AppRelease): boolean {
  return release.versionCode > currentCode;
}