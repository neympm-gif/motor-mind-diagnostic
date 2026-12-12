import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AppUpdatePanel from "./AppUpdatePanel";

const native = vi.hoisted(() => ({ enabled: false, open: vi.fn(), version: vi.fn() }));
vi.mock("@/lib/nativeGuard", () => ({ isNativeAndroid: () => native.enabled, getNativeAppVersion: native.version, openNativeApk: native.open }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); native.enabled = false; vi.clearAllMocks(); });
const downloadUrl = "https://github.com/neympm-gif/motor-mind-diagnostic/releases/download/android-5/motor-protegido-5.apk";

describe("consulta de atualização", () => {
  it("consulta automaticamente a versão instalada e abre somente o APK no toque", async () => {
    native.enabled = true;
    native.version.mockResolvedValue({ versionName: "1.3", versionCode: 4 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ tag_name: "android-5", name: "Motor Protegido 1.4", assets: [{ name: "motor-protegido-5.apk", browser_download_url: downloadUrl }] }) }));
    render(<AppUpdatePanel compact />);
    await screen.findByText("Nova versão disponível: Motor Protegido 1.4");
    expect(native.open).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Baixar atualização" }));
    expect(native.open).toHaveBeenCalledWith(downloadUrl);
  });
  it("permite tentar novamente após falha de rede, sem declarar atualizado", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ status: 404 }));
    render(<AppUpdatePanel />);
    fireEvent.click(screen.getByRole("button", { name: "Verificar atualização" }));
    await screen.findByText(/Não foi possível verificar/);
    expect(screen.queryByText("Esta edição está atualizada.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Verificar atualização" }));
    await screen.findByText("Ainda não há APK publicado para atualização direta.");
  });
});