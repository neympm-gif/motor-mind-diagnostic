import { useEffect, useRef, useState } from "react";
import { Bluetooth, Check, ChevronDown, ChevronUp, Columns2, Gauge, LayoutGrid, PictureInPicture2, Power, Settings2, Square, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useScreenAwake } from "@/hooks/use-screen-awake";
import { validSessionPin } from "@/lib/sessionProtection";
import BigGauge from "./BigGauge";
import SettingsPanel from "./SettingsPanel";
import AppUpdatePanel from "./AppUpdatePanel";
import {
  ALL_SENSORS, DEFAULT_CALIBRATION, DEFAULT_LIMITS, DEFAULT_ORDER, DEFAULT_VISIBLE, EngineCalibration,
  FUEL_SPECS, SensorKey, TempLimits, calibratedVoltage, effectiveMaf, injectionMs, isCutOff, kmPerLiter,
  litersPerHour, moveVisibleItem, overSpeed, syncSensorOrder, tempZone, toggleVisibleSensor, voltageColor,
} from "@/lib/engine";
import { ElmConnection, ObdDevice, ObdReading } from "@/lib/obd";
import { beep, unlockAudio } from "@/lib/alarm";
import { DEFAULT_BATTERY_ECONOMY, DEFAULT_SIMULATION, ECONOMY_IDLE_MS, canDisconnect, economyEligible, readingsActive } from "@/lib/connectionPolicy";
import { PIP_HEIGHT, PIP_WIDTH, PipSnapshot, closePipWindow, drawPipFrame, openPipWindow, pipSupported } from "@/lib/pip";
import { authenticateNativeBiometric, cancelNativeBiometric, nativeBiometricAvailable, enterNativePip, finishNativeApp, isNativeAndroid, playNativeAlarm, setNativeExitProtection, startNativeMonitor, stopNativeMonitor, updateNativeMonitor, updateNativePipFrame } from "@/lib/nativeGuard";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";

const ZONE_COLOR = {
  cold: "hsl(var(--cold))", normal: "hsl(var(--success))", warn: "hsl(var(--warning))", critical: "hsl(var(--destructive))",
};
const ZONE_TEXT = { cold: "MOTOR FRIO", normal: "TEMPERATURA IDEAL", warn: "ATENÇÃO – OBSERVE SE A TEMPERATURA BAIXA", critical: "SUPERAQUECIMENTO!" };
const EMPTY_DATA: Required<Pick<ObdReading, "rpm" | "speed" | "temp" | "maf" | "closedLoop" | "decelCut">> &
  Pick<ObdReading, "map" | "iat" | "timing" | "load" | "throttle" | "voltage"> = {
  rpm: 0, speed: 0, temp: 0, maf: 0, closedLoop: false, decelCut: false,
  map: undefined, iat: undefined, timing: undefined, load: undefined, throttle: undefined, voltage: undefined,
};

function useStored<T>(key: string, init: T) {
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : init; } catch { return init; } });
  useEffect(() => localStorage.setItem(key, JSON.stringify(v)), [key, v]);
  return [v, setV] as const;
}

const Dashboard = () => {
  const [limits, setLimits] = useStored<TempLimits>("limits", DEFAULT_LIMITS);
  const [calibration, setCalibration] = useStored<EngineCalibration>("calibration", DEFAULT_CALIBRATION);
  const [fontSize, setFontSize] = useStored("fontSize", 72);
  const [mode, setMode] = useStored<"ponteiro" | "digital">("mode", "ponteiro");
  const [sound, setSound] = useStored("sound", true);
  const [autoPip, setAutoPip] = useStored("autoPip", false);
  const [keepScreenOn, setKeepScreenOn] = useStored("keepScreenOn", true);
  const [batteryEconomy, setBatteryEconomy] = useStored("batteryEconomy", DEFAULT_BATTERY_ECONOMY);
  const [hadConnection, setHadConnection] = useState(false);
  const [sessionStopped, setSessionStopped] = useState(false);
  const currentLimits = useRef(limits);
  currentLimits.current = limits;
  const [order, setOrder] = useStored<SensorKey[]>("order", DEFAULT_ORDER);
  const [visible, setVisible] = useStored<SensorKey[]>("visibleSensors", DEFAULT_VISIBLE);
  const [columns, setColumns] = useStored<1 | 2>("columns", 1);
  const [speedAlert, setSpeedAlert] = useStored("speedAlert", false);
  const [speedLimit, setSpeedLimit] = useStored("speedLimit", 60);
  const [showSettings, setShowSettings] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [simulation, setSimulation] = useState(DEFAULT_SIMULATION);
  const [protectedAction, setProtectedAction] = useState<"disconnect" | "stop" | "screen" | null>(null);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [ending, setEnding] = useState(false);
  const [biometrics, setBiometrics] = useStored("biometrics", false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [authenticating, setAuthenticating] = useState(false);
  const authRequest = useRef(0);
  const actionBusy = useRef(false);

  useEffect(() => {
    let alive = true;
    void nativeBiometricAvailable().then((available) => { if (alive) setBiometricAvailable(available); });
    return () => { alive = false; authRequest.current++; void cancelNativeBiometric(); };
  }, []);
  const [connecting, setConnecting] = useState(false);
  const [vehicleNames, setVehicleNames] = useStored<Record<string, string>>("vehicleNames", {});
  const [data, setData] = useState(EMPTY_DATA);
  const [lastReadingAt, setLastReadingAt] = useState(0);
  const [lastSpeedAt, setLastSpeedAt] = useState(0);
  const [lastSafeStoppedAt, setLastSafeStoppedAt] = useState(0);
  const [resumeUntil, setResumeUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const retryTimer = useRef<ReturnType<typeof setTimeout>>();
  const connectionBusy = useRef(false);
  const generation = useRef(0);
  const activeConnection = useRef<ElmConnection | null>(null);
  const mounted = useRef(true);
  const injSmooth = useRef(0);
  const [conn, setConn] = useState<ElmConnection | null>(null);
  const [status, setStatus] = useState("Aguardando conexão com o leitor");
  const simTemp = useRef(60);
  const [pipActive, setPipActive] = useState(false);
  const [pipNote, setPipNote] = useState("");
  const pipCanvas = useRef<HTMLCanvasElement | null>(null);
  const pipVideo = useRef<HTMLVideoElement | null>(null);
  const pipStream = useRef<MediaStream | null>(null);
  const pipBlink = useRef(false);
  const pipOpening = useRef(false);

  const active = readingsActive(Boolean(conn), lastReadingAt, simulation, now);
  const economyResting = economyEligible(batteryEconomy, Boolean(conn), simulation,
    lastSafeStoppedAt, lastReadingAt, resumeUntil, now);
  const economyWaiting = batteryEconomy && !hadConnection && !conn && !connecting && !simulation;
  const screenState = useScreenAwake(keepScreenOn && !sessionStopped && !economyResting && !economyWaiting);
  const latestSpeed = useRef({ speed: data.speed, at: lastSpeedAt });
  latestSpeed.current = { speed: data.speed, at: lastSpeedAt };
  const parked = canDisconnect(data.speed, lastSpeedAt, now);
  const vehicleKey = conn?.vin ?? conn?.device?.id ?? "";

  useEffect(() => {
    if (!economyResting) return;
    const resume = () => setResumeUntil(Date.now() + ECONOMY_IDLE_MS);
    window.addEventListener("pointerdown", resume);
    return () => window.removeEventListener("pointerdown", resume);
  }, [economyResting]);

  const requestProtectedAction = (action: "disconnect" | "stop" | "screen") => {
    authRequest.current++;
    setPin("");
    setPinError("");
    setProtectedAction(action);
  };

  useEffect(() => {
    void setNativeExitProtection(!sessionStopped);
    const requestExit = () => requestProtectedAction("stop");
    window.addEventListener("motorExitRequested", requestExit);
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (sessionStopped) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      void setNativeExitProtection(false);
      window.removeEventListener("motorExitRequested", requestExit);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [sessionStopped]);

  useEffect(() => {
    mounted.current = true;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      mounted.current = false;
      generation.current++;
      clearInterval(timer);
      clearTimeout(retryTimer.current);
      void activeConnection.current?.disconnect();
      void closePipWindow(pipVideo.current, pipStream.current);
      void stopNativeMonitor();
      pipStream.current = null;
    };
  }, []);

  // Simulação só por escolha explícita, nunca após uma perda de sinal
  useEffect(() => {
    if (conn || !simulation) return;
    const id = setInterval(() => {
      simTemp.current = simTemp.current >= 106 ? 60 : simTemp.current + 0.8;
      const phase = Math.sin(Date.now() / 6000);
      const speed = Math.max(0, Math.round(40 + 30 * phase));
      const rpm = speed < 5 ? 850 : 1500 + speed * 25;
      const throttle = phase < -0.6 ? 11 : Math.min(80, Math.round(14 + speed * 0.5));
      const map = Math.round(32 + throttle * 0.7);
      const load = Math.min(100, Math.round(20 + throttle * 0.8));
      const timing = Number((10 + (rpm / 7000) * 26).toFixed(1));
      setData({ rpm, speed, temp: simTemp.current, maf: 0, map, iat: 34, timing, load, throttle, voltage: 14.2, closedLoop: simTemp.current > 75, decelCut: false });
    }, 700);
    return () => clearInterval(id);
  }, [conn, simulation]);

  // Leitura real
  useEffect(() => {
    if (!conn) return;
    let alive = true;
    (async () => {
      while (alive) {
        try {
          const r = await conn.read();
          if (!alive) break;
          setData((d) => ({ ...d, ...r }));
          if (r.temp !== undefined) {
            const at = Date.now();
            setLastReadingAt(at);
            setLastSafeStoppedAt(r.speed === 0 && r.temp < currentLimits.current.warnFrom && r.temp < currentLimits.current.alarmFrom ? at : 0);
          } else if (r.speed !== undefined || r.rpm !== undefined) {
            // Any continuing telemetry means this is not an idle reader.
            setLastSafeStoppedAt(0);
          }
          if (r.speed !== undefined) setLastSpeedAt(Date.now());
        } catch { /* aguarda próxima leitura */ }
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    })();
    return () => { alive = false; };
  }, [conn]);

  // Reconexão automática ao último leitor (Chrome com permissão salva)
  useEffect(() => {
    (async () => {
      try { const d = await ElmConnection.lastDevice(); if (d && mounted.current) await openConn(d); } catch { /* usuário toca em Conectar */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const over = overSpeed(data.speed, speedLimit, speedAlert);
  useEffect(() => {
    if (!sound || !active || !over) return;
    const ring = () => { beep(1200, 150); void playNativeAlarm("speed"); };
    ring(); const id = setInterval(ring, 1500);
    return () => clearInterval(id);
  }, [over, sound, active]);

  const zone = tempZone(data.temp, limits);

  useEffect(() => {
    if (!sound || !active || zone !== "critical") return;
    const ring = () => { beep(); void playNativeAlarm("critical"); };
    ring(); const id = setInterval(ring, 600);
    return () => clearInterval(id);
  }, [zone, sound, active]);

  // Mantém a notificação de vigilância atualizada em segundo plano no APK Android
  const roundedTemp = Math.round(data.temp);
  const roundedSpeed = Math.round(data.speed);
  useEffect(() => {
    if (!conn || !isNativeAndroid()) return;
    const text = active
      ? `${roundedTemp}°C – ${ZONE_TEXT[zone]} • ${roundedSpeed} km/h`
      : "Conectado – aguardando leitura da central";
    void updateNativeMonitor("Motor Protegido", text);
  }, [conn, active, roundedTemp, roundedSpeed, zone]);

  const openConn = async (known?: ObdDevice) => {
    if (connectionBusy.current || activeConnection.current || !mounted.current) return;
    clearTimeout(retryTimer.current);
    connectionBusy.current = true;
    setConnecting(true);
    setSessionStopped(false);
    setSimulation(false);
    setLastReadingAt(0);
    setLastSpeedAt(0);
    setLastSafeStoppedAt(0);
    setResumeUntil(0);
    const attempt = generation.current;
    setStatus(known ? "Reconectando ao último leitor..." : "Conectando...");
    const c = new ElmConnection();
    const retry = (device: ObdDevice) => {
      retryTimer.current = setTimeout(() => {
        if (mounted.current && generation.current === attempt) void openConn(device);
      }, 5000);
    };
    c.onDisconnect = () => {
      if (!mounted.current || activeConnection.current !== c) return;
      activeConnection.current = null;
      setConn(null);
      setLastReadingAt(0);
      setLastSpeedAt(0);
      injSmooth.current = 0;
      setStatus("Sinal perdido – aguardando o leitor para reconectar");
      void c.disconnect();
      if (c.device) retry(c.device);
    };
    try {
      await c.connect(known);
      if (!mounted.current || attempt !== generation.current) { await c.disconnect(); return; }
      activeConnection.current = c;
      setHadConnection(true);
      setData(EMPTY_DATA);
      setConn(c);
      setStatus("Conectado: " + (c.device?.name ?? "ELM327"));
      void startNativeMonitor("Motor Protegido", "Conectado – vigiando temperatura");
    } catch (error) {
      await c.disconnect();
      if (!mounted.current || attempt !== generation.current) return;
      setStatus(known ? "Aguardando o leitor e a chave ligada – nova tentativa em 5 segundos" : "Não conectado: " + (error as Error).message);
      if (known) retry(known);
    } finally {
      connectionBusy.current = false;
      if (mounted.current) setConnecting(false);
    }
  };

  const connect = async () => {
    unlockAudio();
    if (conn || connecting) return;
    if (!ElmConnection.supported()) { setStatus("Este navegador não tem Bluetooth – use o Chrome no Android"); return; }
    // Start within the user's tap: pairing can outlast browser user activation.
    if (autoPip) void startPip();
    await openConn();
  };

  const disconnect = async () => {
    const current = activeConnection.current;
    if (!current || !canDisconnect(latestSpeed.current.speed, latestSpeed.current.at)) return;
    generation.current++;
    clearTimeout(retryTimer.current);
    activeConnection.current = null;
    setConn(null);
    setLastReadingAt(0);
    setLastSpeedAt(0);
    setSimulation(false);
    injSmooth.current = 0;
    await current.disconnect();
    await stopNativeMonitor();
    setStatus("Desconectado com segurança");
  };

  const executeProtectedAction = async (action: "disconnect" | "stop" | "screen") => {
    if (actionBusy.current) return;
    if (action === "disconnect" && !canDisconnect(latestSpeed.current.speed, latestSpeed.current.at)) {
      setPinError("Aguarde uma leitura recente de velocidade zero.");
      return;
    }
    actionBusy.current = true;
    try {
    if (action === "disconnect") {
      await disconnect();
    } else if (action === "screen") {
      setKeepScreenOn(false);
    } else if (action === "stop") {
      setEnding(true);
      generation.current++;
      clearTimeout(retryTimer.current);
      const current = activeConnection.current;
      activeConnection.current = null;
      setConn(null);
      setSimulation(false);
      setSessionStopped(true);
      setLastReadingAt(0);
      setLastSpeedAt(0);
      injSmooth.current = 0;
      try {
        await current?.disconnect();
      } catch { /* reader may already be offline; deliberate stop must still finish */
      } finally {
        await stopNativeMonitor();
        try { await closePipWindow(pipVideo.current, pipStream.current); } catch { /* window already closed */ }
        pipStream.current = null;
        setPipActive(false);
        setStatus("Monitoramento encerrado por você");
        await setNativeExitProtection(false);
        await finishNativeApp();
        setEnding(false);
      }
    }
    authRequest.current++;
    setProtectedAction(null);
    setPin("");
    } finally { actionBusy.current = false; }
  };

  const confirmProtectedAction = async () => {
    if (ending || authenticating || !protectedAction) return;
    if (!validSessionPin(pin)) { setPinError("Senha incorreta."); return; }
    await executeProtectedAction(protectedAction);
  };

  const usePinInstead = () => {
    authRequest.current++;
    void cancelNativeBiometric();
    setAuthenticating(false);
  };

  const confirmWithBiometric = async () => {
    if (!protectedAction || authenticating || ending) return;
    const action = protectedAction;
    const request = ++authRequest.current;
    setAuthenticating(true);
    setPinError("");
    const approved = await authenticateNativeBiometric();
    if (!mounted.current || request !== authRequest.current) return;
    setAuthenticating(false);
    if (approved) await executeProtectedAction(action);
    else setPinError("Biometria não confirmada. Tente novamente ou digite o PIN.");
  };

  useEffect(() => {
    if (protectedAction && biometrics && biometricAvailable) void confirmWithBiometric();
    // A new protected action starts exactly one prompt; retries require a tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [protectedAction]);

  const spec = FUEL_SPECS[calibration.fuel];
  const airGs = effectiveMaf(data.maf, data.rpm, data.map, data.iat, calibration.cylinders);
  const volts = calibratedVoltage(data.voltage, calibration.voltageOffset ?? 0);
  const cut = isCutOff(data.speed, data.rpm, airGs, data.decelCut, data.throttle);
  const lph = cut ? 0 : litersPerHour(airGs, spec.afr, spec.density, calibration.consumptionFactor);
  const kml = kmPerLiter(data.speed, lph);
  const rawInj = cut ? 0 : injectionMs(airGs, data.rpm, calibration.cylinders, 150, spec.afr) * calibration.consumptionFactor;
  injSmooth.current = cut ? 0 : injSmooth.current * 0.6 + rawInj * 0.4; // amortece trocas bruscas de giro
  const inj = injSmooth.current;
  const color = ZONE_COLOR[zone];
  const pipSnapshot: PipSnapshot = {
    active, temp: data.temp, zone, zoneText: ZONE_TEXT[zone],
    speed: data.speed, rpm: data.rpm, overSpeed: over, speedLimit,
    voltage: volts, cutOff: cut, blinkOn: pipBlink.current,
  };
  const latestPip = useRef(pipSnapshot);
  latestPip.current = pipSnapshot;

  useEffect(() => {
    if (!pipActive) return;
    const renderFrame = () => {
      const ctx = pipCanvas.current?.getContext("2d");
      if (ctx) {
        drawPipFrame(ctx, { ...latestPip.current, blinkOn: pipBlink.current });
        if (isNativeAndroid() && pipCanvas.current) void updateNativePipFrame(pipCanvas.current.toDataURL("image/png"));
      }
    };
    renderFrame();
    const id = setInterval(() => {
      pipBlink.current = !pipBlink.current;
      renderFrame();
    }, 450);
    return () => clearInterval(id);
  }, [pipActive, active, data.temp, data.speed, data.rpm, volts, zone, over, speedLimit, cut]);

  useEffect(() => {
    const onNativeChange = (event: Event) => {
      const detail = (event as CustomEvent<{ active: boolean }>).detail;
      if (detail) setPipActive(detail.active);
    };
    window.addEventListener("motorPipChanged", onNativeChange);
    return () => window.removeEventListener("motorPipChanged", onNativeChange);
  }, []);

  useEffect(() => {
    const video = pipVideo.current;
    if (!video) return;
    const onLeave = () => {
      setPipActive(false);
      pipStream.current?.getTracks().forEach((t) => t.stop());
      pipStream.current = null;
      video.pause();
      video.srcObject = null;
    };
    video.addEventListener("leavepictureinpicture", onLeave);
    return () => video.removeEventListener("leavepictureinpicture", onLeave);
  }, []);

  const startPip = async () => {
    if (pipActive || pipOpening.current) return;
    setPipNote("");
    if (isNativeAndroid()) {
      const canvas = pipCanvas.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      pipOpening.current = true;
      try {
        drawPipFrame(ctx, { ...latestPip.current, active: false });
        const placeholder = canvas.toDataURL("image/png");
        drawPipFrame(ctx, latestPip.current);
        const ok = await enterNativePip(canvas.toDataURL("image/png"), placeholder);
        setPipActive(ok);
        if (!ok) setPipNote("Ative Picture-in-Picture nas configurações do celular para o Motor Protegido.");
      } finally {
        pipOpening.current = false;
      }
      return;
    }
    if (!pipSupported()) {
      setPipNote("Este navegador não aceita janela flutuante (PiP). Use o Chrome atualizado no Android.");
      return;
    }
    const canvas = pipCanvas.current;
    const video = pipVideo.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !video || !ctx) return;
    pipOpening.current = true;
    try {
      drawPipFrame(ctx, { ...latestPip.current, blinkOn: false });
      pipStream.current = await openPipWindow(canvas, video);
      setPipActive(true);
    } catch {
      await closePipWindow(video, pipStream.current);
      pipStream.current = null;
      setPipNote("O navegador não permitiu abrir a janela. Toque em Janela flutuante para tentar novamente; a conexão com o leitor continua independente.");
    } finally {
      pipOpening.current = false;
    }
  };

  const togglePip = async () => {
    unlockAudio();
    if (pipActive) {
      setPipNote("");
      setPipActive(false);
      await closePipWindow(pipVideo.current, pipStream.current);
      pipStream.current = null;
      return;
    }
    await startPip();
  };

  const syncedOrder = syncSensorOrder(order);
  const shownOrder = syncedOrder.filter((k) => visible.includes(k));
  const compact = columns === 2 && shownOrder.length > 1;
  const gaugeFor = (key: SensorKey) => {
    switch (key) {
      case "temp":
        return <BigGauge compact={compact} label="Temperatura" unit="°C" value={data.temp} min={40} max={120} majorStep={10} minorStep={2} color={color} fontSize={fontSize} mode={mode} available={active} blink={active && zone === "critical"} />;
      case "inj":
        return <BigGauge compact={compact} available={active} label={cut ? "Injeção – CUT-OFF (corte)" : "Tempo de injeção (estimado)"} unit="ms" value={inj} min={0} max={10} majorStep={1} minorStep={0.5} decimals={1} color={cut ? "hsl(var(--success))" : "hsl(var(--primary))"} fontSize={fontSize} mode={mode} />;
      case "speed":
        return <BigGauge compact={compact} label="Velocidade" unit="km/h" value={data.speed} min={0} max={200} majorStep={20} minorStep={5} color={over ? "hsl(var(--warning))" : "hsl(var(--primary))"} fontSize={fontSize} mode={mode} available={active} blink={active && over} />;
      case "rpm":
        return <BigGauge compact={compact} available={active} label="Rotação" unit="RPM" value={data.rpm} min={0} max={7000} majorStep={1000} minorStep={250} color="hsl(var(--primary))" fontSize={fontSize} mode={mode} />;
      case "voltage":
        return <BigGauge compact={compact} available={active && volts !== undefined} label="Bateria" unit="V" value={volts ?? 0} min={10} max={16} majorStep={1} minorStep={0.2} decimals={1} color={voltageColor(volts ?? 12.6)} fontSize={fontSize} mode={mode} />;
      case "throttle":
        return <BigGauge compact={compact} available={active && data.throttle !== undefined} label="Borboleta (TPS)" unit="%" value={data.throttle ?? 0} min={0} max={100} majorStep={20} minorStep={5} color="hsl(var(--primary))" fontSize={fontSize} mode={mode} />;
      case "map":
        return <BigGauge compact={compact} available={active && data.map !== undefined} label="Pressão MAP" unit="kPa" value={data.map ?? 0} min={0} max={120} majorStep={20} minorStep={5} color="hsl(var(--primary))" fontSize={fontSize} mode={mode} />;
      case "iat":
        return <BigGauge compact={compact} available={active && data.iat !== undefined} label="Ar de admissão" unit="°C" value={data.iat ?? 0} min={0} max={80} majorStep={10} minorStep={2} color="hsl(var(--primary))" fontSize={fontSize} mode={mode} />;
      case "timing":
        return <BigGauge compact={compact} available={active && data.timing !== undefined} label="Avanço ignição" unit="°" value={data.timing ?? 0} min={-10} max={50} majorStep={10} minorStep={2} decimals={1} color="hsl(var(--primary))" fontSize={fontSize} mode={mode} />;
      case "load":
        return <BigGauge compact={compact} available={active && data.load !== undefined} label="Carga do motor" unit="%" value={data.load ?? 0} min={0} max={100} majorStep={20} minorStep={5} color="hsl(var(--primary))" fontSize={fontSize} mode={mode} />;
      case "consumption":
        if (cut) return <BigGauge compact={compact} available={active} label="Consumo – CUT-OFF" unit="L/h" value={0} min={0} max={10} majorStep={2} minorStep={0.5} decimals={1} color="hsl(var(--success))" fontSize={fontSize} mode={mode} />;
        if (kml !== null) return <BigGauge compact={compact} available={active} label="Consumo instantâneo" unit="km/L" value={kml} min={0} max={30} majorStep={5} minorStep={1} decimals={1} color="hsl(var(--primary))" fontSize={fontSize} mode={mode} />;
        return <BigGauge compact={compact} available={active} label="Consumo parado" unit="L/h" value={lph} min={0} max={10} majorStep={2} minorStep={0.5} decimals={2} color="hsl(var(--primary))" fontSize={fontSize} mode={mode} />;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container px-3 py-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={connect} disabled={Boolean(conn) || connecting} size="lg" variant={conn ? "secondary" : "default"}>
            <Bluetooth className="mr-2" />
            {conn ? "Conectado" : connecting ? "Conectando..." : "Conectar OBD2"}
          </Button>
          <Button size="lg" variant={showPicker ? "default" : "outline"} onClick={() => setShowPicker((p) => !p)}>
            <LayoutGrid className="mr-2" />Itens ({shownOrder.length})
          </Button>
          <Button size="lg" variant={columns === 2 ? "default" : "outline"} onClick={() => setColumns(columns === 2 ? 1 : 2)}>
            {columns === 2 ? <Columns2 className="mr-2" /> : <Square className="mr-2" />}
            {columns === 2 ? "2 colunas" : "1 coluna"}
          </Button>
          <Button size="lg" variant={pipActive ? "default" : "outline"} onClick={() => void togglePip()}>
            <PictureInPicture2 className="mr-2" />
            {pipActive ? "Fechar flutuante" : "Janela flutuante"}
          </Button>
          <Button size="lg" variant="outline" onClick={() => setShowSettings((s) => !s)}><Settings2 className="mr-2" />Ajustes</Button>
          <Button size="lg" variant="outline" disabled={sessionStopped || ending} onClick={() => requestProtectedAction("stop")}><Power className="mr-2" />Encerrar</Button>
          <Button size="lg" variant="outline" onClick={() => { unlockAudio(); setSound(!sound); }} aria-label="Som">
            {sound ? <Volume2 /> : <VolumeX />}
          </Button>
          <span className="text-sm text-muted-foreground">{simulation && !conn ? "Simulação ativa – dados fictícios" : status}</span>
        </div>
        {pipNote && <p className="text-sm text-warning">{pipNote}</p>}
        <AppUpdatePanel compact={!showSettings} />
        <p className="text-sm text-muted-foreground" role="status">
          {sessionStopped ? "Monitoramento encerrado" : economyResting ? "Economia em repouso · sem leituras atuais · conexão mantida. Toque para manter a tela acesa." : economyWaiting ? "Economia ativa · aguardando conexão · tela pode apagar" : screenState === "active" ? "Tela acesa · encerramento protegido" : screenState === "unavailable" ? "Tela acesa indisponível — verifique as permissões ou atualize o APK" : "Tela com suspensão automática · encerramento protegido"}
        </p>
        <div className="fixed -left-[9999px] top-0 h-px w-px overflow-hidden opacity-0 pointer-events-none" aria-hidden="true">
          <canvas ref={pipCanvas} width={PIP_WIDTH} height={PIP_HEIGHT} />
          <video ref={pipVideo} muted playsInline />
        </div>

        {showPicker && (
          <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
            <p className="font-semibold">Escolha quais itens ver ao mesmo tempo</p>
            <div className="flex flex-wrap gap-2">
              {ALL_SENSORS.map((sensor) => {
                const selected = visible.includes(sensor.key);
                return (
                  <Button key={sensor.key} variant={selected ? "default" : "outline"} aria-pressed={selected} onClick={() => setVisible(toggleVisibleSensor(visible, sensor.key))}>
                    {selected && <Check className="mr-1.5 h-4 w-4" />}
                    {sensor.label}
                  </Button>
                );
              })}
            </div>
          </div>
        )}

        {conn && (
          <div className="text-sm text-muted-foreground space-y-1">
            <p className="text-foreground">Veículo: {vehicleNames[vehicleKey] || "modelo não informado pela central"}</p>
            <p className="break-all">{conn.vin ? `Chassi (VIN): ${conn.vin}` : "Chassi não disponibilizado pela central"}</p>
          </div>
        )}

        {showSettings && (
          <SettingsPanel
            biometrics={biometrics} biometricAvailable={biometricAvailable} onBiometricsChange={setBiometrics}
            connected={Boolean(conn)} connecting={connecting} parked={parked} simulation={simulation}
            autoPip={autoPip} onAutoPipChange={setAutoPip}
            keepScreenOn={keepScreenOn} onKeepScreenOnChange={(enabled) => { if (enabled) setKeepScreenOn(true); else requestProtectedAction("screen"); }}
            batteryEconomy={batteryEconomy} onBatteryEconomyChange={setBatteryEconomy}
            onSimulationChange={(enabled) => { setSimulation(enabled); if (enabled) setSessionStopped(false); injSmooth.current = 0; }}
            vehicleName={vehicleNames[vehicleKey] ?? ""} onVehicleNameChange={(name) => setVehicleNames({ ...vehicleNames, [vehicleKey]: name })}
            onRequestDisconnect={() => requestProtectedAction("disconnect")} fontSize={fontSize} onFontSizeChange={setFontSize}
            mode={mode} onModeChange={setMode} limits={limits} onLimitsChange={setLimits}
            calibration={calibration} onCalibrationChange={setCalibration}
            speedAlert={speedAlert} onSpeedAlertToggle={() => { unlockAudio(); setSpeedAlert(!speedAlert); }}
            speedLimit={speedLimit} onSpeedLimitChange={setSpeedLimit}
          />
        )}

        <div className="text-center space-y-1">
          <div className="font-display text-xl font-bold tracking-wider" style={{ color }}>{active ? ZONE_TEXT[zone] : conn ? "AGUARDANDO LEITURA DO CARRO" : "AGUARDANDO CONEXÃO"}</div>
          {active && (
            <p className="text-sm font-semibold" style={{ color: data.closedLoop ? "hsl(var(--success))" : "hsl(var(--cold))" }}>
              {data.closedLoop ? "MALHA FECHADA – econômico" : "MALHA ABERTA – fase fria (rica)"}
            </p>
          )}
        </div>

        {speedAlert && active && (
          <div className="flex items-center justify-center gap-2 text-sm" style={{ color: over ? "hsl(var(--warning))" : "hsl(var(--muted-foreground))" }}>
            <Gauge className="h-4 w-4" /> {over ? `ACIMA DE ${speedLimit} KM/H – ALIVIE O PÉ` : `Alerta de velocidade em ${speedLimit} km/h`}
          </div>
        )}

        <div className={compact ? "grid gap-2.5 grid-cols-2" : "grid gap-4 max-w-xl mx-auto"}>
          {shownOrder.map((key, i) => (
            <div key={key} className="relative">
              {gaugeFor(key)}
              <div className={`absolute ${compact ? "top-1.5 right-1.5" : "top-2 right-2"} flex gap-1`}>
                <Button size="icon" variant="outline" className={compact ? "h-7 w-7" : undefined} disabled={i === 0} onClick={() => setOrder(moveVisibleItem(syncedOrder, visible, key, -1))} aria-label="Subir"><ChevronUp className={compact ? "h-3.5 w-3.5" : undefined} /></Button>
                <Button size="icon" variant="outline" className={compact ? "h-7 w-7" : undefined} disabled={i === shownOrder.length - 1} onClick={() => setOrder(moveVisibleItem(syncedOrder, visible, key, 1))} aria-label="Descer"><ChevronDown className={compact ? "h-3.5 w-3.5" : undefined} /></Button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <AlertDialog open={protectedAction !== null} onOpenChange={(open) => { if (!open && !ending) { usePinInstead(); setProtectedAction(null); setPin(""); } }}>
        <AlertDialogContent>
          <form onSubmit={(event) => { event.preventDefault(); void confirmProtectedAction(); }} className="space-y-4">
          <AlertDialogHeader>
            <AlertDialogTitle>{protectedAction === "screen" ? "Permitir que a tela apague?" : protectedAction === "stop" ? "Encerrar o Motor Protegido?" : "Desconectar do leitor OBD2?"}</AlertDialogTitle>
            <AlertDialogDescription>{protectedAction === "screen" ? "A suspensão automática da tela será liberada; o monitoramento não será encerrado." : "A leitura e os avisos de temperatura serão interrompidos. Confirme somente após estacionar em segurança."}</AlertDialogDescription>
          </AlertDialogHeader>
          {biometrics && biometricAvailable && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={authenticating || ending || (protectedAction === "disconnect" && !parked)} onClick={() => void confirmWithBiometric()}>{authenticating ? "Aguardando biometria..." : "Confirmar com biometria"}</Button>
              <Button type="button" variant="outline" disabled={ending} onClick={usePinInstead}>Digitar PIN</Button>
            </div>
          )}
          <label htmlFor="session-pin" className="block font-semibold">Senha de confirmação</label>
          <Input id="session-pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} disabled={ending || authenticating} aria-invalid={Boolean(pinError)} aria-describedby={pinError ? "pin-error" : undefined} onChange={(event) => { setPin(event.target.value.replace(/\D/g, "")); setPinError(""); }} />
          {pinError && <p id="pin-error" className="text-sm text-destructive" role="alert">{pinError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={ending}>{protectedAction === "disconnect" ? "Manter conectado" : "Cancelar"}</AlertDialogCancel>
            <Button type="submit" disabled={ending || authenticating || (protectedAction === "disconnect" && !parked)}>{ending ? "Encerrando..." : protectedAction === "screen" ? "Liberar suspensão" : protectedAction === "stop" ? "Confirmar encerramento" : "Confirmar desconexão"}</Button>
          </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
export default Dashboard;
