import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useScreenAwake } from "./use-screen-awake";

vi.mock("@/lib/nativeGuard", () => ({ isNativeAndroid: () => false, setNativeScreenAwake: vi.fn() }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); Reflect.deleteProperty(navigator, "wakeLock"); });

function mockWakeLock(request: ReturnType<typeof vi.fn>) {
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
}

describe("tela acesa no navegador", () => {
  it("solicita screen e libera o bloqueio ao encerrar", async () => {
    const release = vi.fn().mockResolvedValue(undefined);
    const request = vi.fn().mockResolvedValue({ released: false, release, addEventListener: vi.fn() });
    mockWakeLock(request);
    const hook = renderHook(({ enabled }) => useScreenAwake(enabled), { initialProps: { enabled: true } });
    await waitFor(() => expect(hook.result.current).toBe("active"));
    expect(request).toHaveBeenCalledWith("screen");
    hook.rerender({ enabled: false });
    expect(release).toHaveBeenCalledTimes(1);
    expect(hook.result.current).toBe("off");
  });
  it("readquire depois de voltar à tela, sem duplicar bloqueios ativos", async () => {
    const lock = { released: false, release: vi.fn().mockResolvedValue(undefined), addEventListener: vi.fn() };
    const request = vi.fn().mockResolvedValue(lock);
    mockWakeLock(request);
    renderHook(() => useScreenAwake(true));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(request).toHaveBeenCalledTimes(1);
    lock.released = true;
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  });
  it("libera um bloqueio que termina de ser adquirido após desmontagem", async () => {
    let resolve: ((value: WakeLockSentinel) => void) | undefined;
    const request = vi.fn(() => new Promise<WakeLockSentinel>((done) => { resolve = done; }));
    mockWakeLock(request);
    const hook = renderHook(() => useScreenAwake(true));
    hook.unmount();
    const release = vi.fn().mockResolvedValue(undefined);
    await act(async () => { resolve?.({ release } as unknown as WakeLockSentinel); });
    expect(release).toHaveBeenCalledTimes(1);
  });
  it("falha de permissão não encerra o painel e permite nova tentativa", async () => {
    const request = vi.fn().mockRejectedValueOnce(new Error("NotAllowedError")).mockResolvedValue({ released: false, release: vi.fn().mockResolvedValue(undefined), addEventListener: vi.fn() });
    mockWakeLock(request);
    const hook = renderHook(() => useScreenAwake(true));
    await waitFor(() => expect(hook.result.current).toBe("unavailable"));
    act(() => window.dispatchEvent(new Event("pointerdown")));
    await waitFor(() => expect(hook.result.current).toBe("active"));
  });
});