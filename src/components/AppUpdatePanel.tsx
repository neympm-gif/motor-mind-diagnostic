import { useCallback, useEffect, useRef, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_VERSION, AppRelease, fetchRelease, hasUpdate } from "@/lib/appUpdates";
import { getNativeAppVersion, isNativeAndroid, openNativeApk } from "@/lib/nativeGuard";

export default function AppUpdatePanel({ compact = false }: { compact?: boolean }) {
  const [version, setVersion] = useState(APP_VERSION);
  const [release, setRelease] = useState<AppRelease | null>(null);
  const [state, setState] = useState<"idle" | "checking" | "available" | "current" | "unpublished" | "error">("idle");
  const [downloadError, setDownloadError] = useState(false);
  const controller = useRef<AbortController | null>(null);

  const check = useCallback(async () => {
    if (controller.current) return;
    const request = new AbortController();
    controller.current = request;
    const timeout = setTimeout(() => request.abort(), 10000);
    setState("checking");
    setDownloadError(false);
    try {
      const installed = isNativeAndroid() ? await getNativeAppVersion() : APP_VERSION;
      if (request.signal.aborted) return;
      setVersion(installed);
      const latest = await fetchRelease(request.signal);
      if (request.signal.aborted) return;
      setRelease(latest);
      setState(!latest ? "unpublished" : hasUpdate(installed.versionCode, latest) ? "available" : "current");
    } catch {
      if (controller.current === request) setState("error");
    } finally {
      clearTimeout(timeout);
      if (controller.current === request) controller.current = null;
    }
  }, []);

  useEffect(() => {
    if (isNativeAndroid()) void check();
    return () => { const request = controller.current; controller.current = null; request?.abort(); };
  }, [check]);

  const download = async () => {
    if (!release) return;
    try {
      if (isNativeAndroid()) await openNativeApk(release.downloadUrl);
      else window.open(release.downloadUrl, "_blank", "noopener,noreferrer");
    } catch { setDownloadError(true); }
  };

  if (compact && state !== "available") return null;

  return (
    <section className="border-y border-border py-3 space-y-2" aria-label="Atualizações do aplicativo">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{isNativeAndroid() ? "Versão instalada" : "Versão desta edição"}: {version.versionName}</h2>
        <Button variant="outline" disabled={state === "checking"} onClick={() => void check()}>
          <RefreshCw className={`mr-2 h-4 w-4 ${state === "checking" ? "motion-safe:animate-spin" : ""}`} />
          {state === "checking" ? "Verificando…" : "Verificar atualização"}
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {state === "available" ? `Nova versão disponível: ${release?.versionName}` :
          state === "current" ? "Esta edição está atualizada." :
          state === "unpublished" ? "Ainda não há APK publicado para atualização direta." :
          state === "error" ? "Não foi possível verificar. Confira a internet e tente novamente; o monitoramento continua." :
          state === "checking" ? "Consultando versões…" : "Atualizações do APK"}
      </p>
      {state === "available" && <>
        <Button onClick={() => void download()}><Download className="mr-2 h-4 w-4" />Baixar atualização</Button>
        <p className="text-sm text-muted-foreground">Instale somente com o veículo estacionado. O Android pedirá confirmação.</p>
      </>}
      {downloadError && <p role="alert" className="text-sm text-destructive">Não foi possível abrir o download. Tente novamente.</p>}
    </section>
  );
}