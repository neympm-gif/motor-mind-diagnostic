import { describe, expect, it, vi, afterEach } from "vitest";
import { fetchRelease, hasUpdate, parseRelease, trustedApkUrl } from "./appUpdates";

const url = "https://github.com/neympm-gif/motor-mind-diagnostic/releases/download/android-4/motor-protegido-4.apk";
const payload = { tag_name: "android-4", name: "Motor Protegido 1.3", assets: [{ name: "motor-protegido-4.apk", browser_download_url: url }] };
afterEach(() => vi.unstubAllGlobals());
describe("atualizações Android", () => {
  it("oferece 1.3 ao APK 1.2, mas não atualiza a mesma versão nem retrocede", () => {
    const release = parseRelease(payload);
    expect(release).toEqual({ versionCode: 4, versionName: "Motor Protegido 1.3", downloadUrl: url });
    if (!release) throw new Error("Release ausente");
    expect(hasUpdate(3, release)).toBe(true);
    expect(hasUpdate(4, release)).toBe(false);
    expect(hasUpdate(5, release)).toBe(false);
  });
  it("recusa versões sem APK válido, preliminares ou rascunhos", () => {
    expect(parseRelease({ ...payload, assets: [] })).toBeNull();
    expect(parseRelease({ ...payload, prerelease: true })).toBeNull();
    expect(parseRelease({ ...payload, draft: true })).toBeNull();
    expect(parseRelease({ ...payload, tag_name: "android-5" })).toBeNull();
  });
  it("recusa downloads fora do repositório e links com credenciais", () => {
    expect(trustedApkUrl(url)).toBe(true);
    expect(trustedApkUrl(url.replace("github.com", "github.com.evil.test"))).toBe(false);
    expect(trustedApkUrl(url.replace("https://", "http://"))).toBe(false);
    expect(trustedApkUrl(url.replace("neympm-gif", "outra-conta"))).toBe(false);
    expect(trustedApkUrl(url.replace("https://", "https://user:pass@"))).toBe(false);
  });
  it("distingue ausência de release de falha de consulta", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ status: 404 }).mockResolvedValueOnce({ status: 403, ok: false }));
    expect(await fetchRelease(new AbortController().signal)).toBeNull();
    await expect(fetchRelease(new AbortController().signal)).rejects.toThrow();
  });
});