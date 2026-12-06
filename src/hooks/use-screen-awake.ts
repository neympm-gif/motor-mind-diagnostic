import { useEffect, useState } from "react";
import { isNativeAndroid, setNativeScreenAwake } from "@/lib/nativeGuard";

// A visible screen lock is separate from the background service's CPU wake lock.
export function useScreenAwake(enabled: boolean) {
  const [state, setState] = useState<"off" | "active" | "unavailable">("off");
  useEffect(() => {
    let disposed = false;
    let requesting = false;
    let lock: WakeLockSentinel | undefined;
    const acquire = async () => {
      if (disposed || requesting || document.visibilityState !== "visible") return;
      if (lock && !lock.released) return;
      requesting = true;
      try {
        if (isNativeAndroid()) {
          const ok = await setNativeScreenAwake(true);
          if (!disposed) setState(ok ? "active" : "unavailable");
          return;
        }
        if (!navigator.wakeLock) {
          setState("unavailable");
          return;
        }
        const acquired = await navigator.wakeLock.request("screen");
        if (disposed) { await acquired.release(); return; }
        lock = acquired;
        setState("active");
        acquired.addEventListener("release", () => {
          if (!disposed) setState("unavailable");
        });
      } catch { if (!disposed) setState("unavailable"); }
      finally { requesting = false; }
    };
    if (enabled) void acquire();
    else {
      setState("off");
      void setNativeScreenAwake(false);
    }
    const resume = () => { if (enabled) void acquire(); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pointerdown", resume);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pointerdown", resume);
      if (lock && !lock.released) void lock.release().catch(() => {});
      void setNativeScreenAwake(false);
    };
  }, [enabled]);
  return state;
}