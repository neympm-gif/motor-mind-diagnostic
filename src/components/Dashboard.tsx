import { useEffect, useRef, useState } from "react";
import { Bluetooth, BluetoothOff, Settings2, Volume2, VolumeX, ChevronUp, ChevronDown, Gauge } from "lucide-react";
import { Button } from "@/components/ui/button";
import BigGauge from "./BigGauge";
import { DEFAULT_LIMITS, FONT_MAX, FONT_MIN, FONT_PRESETS, TempLimits, injectionMs, isCutOff, overSpeed, moveItem, kmPerLiter, litersPerHour, tempZone } from "@/lib/engine";
import { ElmConnection } from "@/lib/obd";
import { beep, unlockAudio } from "@/lib/alarm";
import { DEFAULT_SIMULATION, canDisconnect, readingsActive } from "@/lib/connectionPolicy";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";

const ZONE_COLOR = {
  cold: "hsl(var(--cold))", normal: "hsl(var(--success))", warn: "hsl(var(--warning))", critical: "hsl(var(--destructive))",
};
const ZONE_TEXT = { cold: "MOTOR FRIO", normal: "TEMPERATURA IDEAL", warn: "ATENÇÃO – VENTOINHA", critical: "SUPERAQUECIMENTO!" };

function useStored<T>(key: string, init: T) {
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : init; } catch { return init; } });
  useEffect(() => localStorage.setItem(key, JSON.stringify(v)), [key, v]);
  return [v, setV] as const;
}

const Dashboard = () => {
  const [limits, setLimits] = useStored<TempLimits>("limits", DEFAULT_LIMITS);
  const [fontSize, setFontSize] = useStored("fontSize", 72);
  const [mode, setMode] = useStored<"ponteiro" | "digital">("mode", "ponteiro");
  const [sound, setSound] = useStored("sound", true);
  const [order, setOrder] = useStored<string[]>("order", ["temp", "inj", "speed", "rpm"]);
  const [speedAlert, setSpeedAlert] = useStored("speedAlert", false);
  const [speedLimit, setSpeedLimit] = useStored("speedLimit", 60);
  const [showSettings, setShowSettings] = useState(false);
  const [simulation, setSimulation] = useState(DEFAULT_SIMULATION);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [vehicleNames, setVehicleNames] = useStored<Record<string, string>>("vehicleNames", {});
  const [data, setData] = useState({ rpm: 0, speed: 0, temp: 0, maf: 0, closedLoop: false, decelCut: false });
  const [lastReadingAt, setLastReadingAt] = useState(0);
  const [lastSpeedAt, setLastSpeedAt] = useState(0);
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

  const active = readingsActive(Boolean(conn), lastReadingAt, simulation, now);
  const parked = canDisconnect(data.speed, lastSpeedAt, now);
  const vehicleKey = conn?.vin ?? conn?.device?.id ?? "";

  useEffect(() => {
    mounted.current = true;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      mounted.current = false;
      generation.current++;
      clearInterval(timer);
      clearTimeout(retryTimer.current);
      void activeConnection.current?.disconnect();
    };
  }, []);

  // Simulação só por escolha explícita, nunca após uma perda de sinal
  useEffect(() => {
    if (conn || !simulation) return;
    const id = setInterval(() => {
      simTemp.current = simTemp.current >= 106 ? 60 : simTemp.current + 0.8;
      const speed = Math.max(0, Math.round(40 + 30 * Math.sin(Date.now() / 6000)));
      const rpm = speed < 5 ? 850 : 1500 + speed * 25;
      setData({ rpm, speed, temp: simTemp.current, maf: rpm / 300, closedLoop: simTemp.current > 75, decelCut: false });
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
          if (r.temp !== undefined) setLastReadingAt(Date.now());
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
    beep(1200, 150); const id = setInterval(() => beep(1200, 150), 1500);
    return () => clearInterval(id);
  }, [over, sound, active]);

  const zone = tempZone(data.temp, limits);

  useEffect(() => {
    if (!sound || !active || zone !== "critical") return;
    beep(); const id = setInterval(() => beep(), 600);
    return () => clearInterval(id);
  }, [zone, sound, active]);

  const openConn = async (known?: BluetoothDevice) => {
    if (connectionBusy.current || activeConnection.current || !mounted.current) return;
    clearTimeout(retryTimer.current);
    connectionBusy.current = true;
    setConnecting(true);
    setSimulation(false);
    setLastReadingAt(0);
    setLastSpeedAt(0);
    const attempt = generation.current;
    setStatus(known ? "Reconectando ao último leitor..." : "Conectando...");
    const c = new ElmConnection();
    const retry = (device: BluetoothDevice) => {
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
      setData({ rpm: 0, speed: 0, temp: 0, maf: 0, closedLoop: false, decelCut: false });
      setConn(c);
      setStatus("Conectado: " + (c.device?.name ?? "ELM327"));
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
    await openConn();
  };

  const disconnect = async () => {
    if (!conn || !canDisconnect(data.speed, lastSpeedAt)) return;
    generation.current++;
    clearTimeout(retryTimer.current);
    activeConnection.current = null;
    setConn(null);
    setLastReadingAt(0);
    setLastSpeedAt(0);
    setSimulation(false);
    injSmooth.current = 0;
    await conn.disconnect();
    setStatus("Desconectado com segurança");
  };

  const lph = litersPerHour(data.maf);
  const kml = kmPerLiter(data.speed, lph);
  const cut = isCutOff(data.speed, data.rpm, data.maf, data.decelCut);
  const rawInj = cut ? 0 : injectionMs(data.maf, data.rpm);
  injSmooth.current = cut ? 0 : injSmooth.current * 0.6 + rawInj * 0.4; // amortece trocas bruscas de giro
  const inj = injSmooth.current;
  const color = ZONE_COLOR[zone];
  const setLimit = (k: keyof TempLimits, d: number) => setLimits({ ...limits, [k]: limits[k] + d });

  return (
    <div className="min-h-screen bg-background">
      <div className="container px-3 py-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={connect} disabled={Boolean(conn) || connecting} size="lg" variant={conn ? "secondary" : "default"}>
            <Bluetooth className="mr-2" />
            {conn ? "Conectado" : connecting ? "Conectando..." : "Conectar OBD2"}
          </Button>
          <Button size="lg" variant="outline" onClick={() => setShowSettings((s) => !s)}><Settings2 className="mr-2" />Ajustes</Button>
          <Button size="lg" variant="outline" onClick={() => { unlockAudio(); setSound(!sound); }} aria-label="Som">
            {sound ? <Volume2 /> : <VolumeX />}
          </Button>
          <span className="text-sm text-muted-foreground">{simulation && !conn ? "Simulação ativa – dados fictícios" : status}</span>
        </div>

        {conn && (
          <div className="text-sm text-muted-foreground space-y-1">
            <p className="text-foreground">Veículo: {vehicleNames[vehicleKey] || "modelo não informado pela central"}</p>
            <p className="break-all">{conn.vin ? `Chassi (VIN): ${conn.vin}` : "Chassi não disponibilizado pela central"}</p>
          </div>
        )}

        {showSettings && (
          <div className="rounded-2xl border border-border bg-card p-4 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="simulation" className="font-semibold">Modo simulação</label>
              <Switch id="simulation" checked={simulation} disabled={Boolean(conn) || connecting} onCheckedChange={(enabled) => { setSimulation(enabled); injSmooth.current = 0; }} />
            </div>
            {conn && (
              <div className="space-y-3">
                <label htmlFor="vehicle-name" className="font-semibold">Nome do veículo</label>
                <Input id="vehicle-name" value={vehicleNames[vehicleKey] ?? ""} maxLength={80} onChange={(e) => setVehicleNames({ ...vehicleNames, [vehicleKey]: e.target.value })} />
                <Button variant="outline" disabled={!parked} onClick={() => setConfirmDisconnect(true)}><BluetoothOff className="mr-2 h-4 w-4" />Desconectar leitor</Button>
                {!parked && <p className="text-sm text-muted-foreground">Desconexão bloqueada: aguarde a leitura de velocidade zero.</p>}
              </div>
            )}
            <div>
              <p className="font-semibold mb-2">Tamanho dos números: {fontSize}px</p>
              <div className="flex flex-wrap gap-2 mb-3">
                {FONT_PRESETS.map((p) => (
                  <Button key={p.label} variant={fontSize === p.size ? "default" : "outline"} onClick={() => setFontSize(p.size)}>{p.label}</Button>
                ))}
              </div>
              <input type="range" min={FONT_MIN} max={FONT_MAX} value={fontSize} onChange={(e) => setFontSize(+e.target.value)} className="w-full accent-primary" />
            </div>
            <div className="flex gap-2">
              <Button variant={mode === "ponteiro" ? "default" : "outline"} onClick={() => setMode("ponteiro")}>Com ponteiro</Button>
              <Button variant={mode === "digital" ? "default" : "outline"} onClick={() => setMode("digital")}>Só números</Button>
            </div>
            {([["coldUntil", "Azul (frio) até"], ["warnFrom", "Amarelo a partir de"], ["alarmFrom", "Alarme sonoro a partir de"]] as const).map(([k, l]) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span>{l}</span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="lg" onClick={() => setLimit(k, -1)}>−</Button>
                  <span className="font-display text-2xl w-20 text-center">{limits[k]}°C</span>
                  <Button variant="outline" size="lg" onClick={() => setLimit(k, 1)}>+</Button>
                </div>
              </div>
            ))}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Alerta de velocidade (radar)</span>
                <Button variant={speedAlert ? "default" : "outline"} onClick={() => { unlockAudio(); setSpeedAlert(!speedAlert); }}>{speedAlert ? "Ligado" : "Desligado"}</Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {[40, 50, 60, 80, 110].map((v) => (
                  <Button key={v} variant={speedLimit === v ? "default" : "outline"} onClick={() => setSpeedLimit(v)}>{v}</Button>
                ))}
                <Button variant="outline" onClick={() => setSpeedLimit(speedLimit - 5)}>−</Button>
                <span className="font-display text-2xl w-24 text-center">{speedLimit} km/h</span>
                <Button variant="outline" onClick={() => setSpeedLimit(speedLimit + 5)}>+</Button>
              </div>
            </div>
            <Button variant="ghost" onClick={() => setLimits(DEFAULT_LIMITS)}>Voltar ao padrão (Logan)</Button>
          </div>
        )}

        <div className="text-center font-display text-xl font-bold tracking-wider" style={{ color }}>{active ? ZONE_TEXT[zone] : conn ? "AGUARDANDO LEITURA DO CARRO" : "AGUARDANDO CONEXÃO"}</div>

        {speedAlert && active && (
          <div className="flex items-center justify-center gap-2 text-sm" style={{ color: over ? "hsl(var(--warning))" : "hsl(var(--muted-foreground))" }}>
            <Gauge className="h-4 w-4" /> {over ? `ACIMA DE ${speedLimit} KM/H – ALIVIE O PÉ` : `Alerta de velocidade em ${speedLimit} km/h`}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {order.map((key, i) => {
            const g = {
              temp: <BigGauge label="Temperatura" unit="°C" value={data.temp} min={40} max={120} majorStep={10} minorStep={2} color={color} fontSize={fontSize} mode={mode} available={active} blink={active && zone === "critical"} />,
              inj: <BigGauge available={active} label={cut ? "Injeção – CUT-OFF (corte)" : "Tempo de injeção (estimado)"} unit="ms" value={inj} min={0} max={10} majorStep={1} minorStep={0.5} decimals={1} color={cut ? "hsl(var(--success))" : "hsl(var(--primary))"} fontSize={fontSize} mode={mode} />,
              speed: <BigGauge label="Velocidade" unit="km/h" value={data.speed} min={0} max={200} majorStep={20} minorStep={5} color={over ? "hsl(var(--warning))" : "hsl(var(--primary))"} fontSize={fontSize} mode={mode} available={active} blink={active && over} />,
              rpm: <BigGauge available={active} label="Rotação" unit="RPM" value={data.rpm} min={0} max={7000} majorStep={1000} minorStep={250} color="hsl(var(--primary))" fontSize={fontSize} mode={mode} />,
            }[key];
            return (
              <div key={key} className="relative">
                {g}
                <div className="absolute top-2 right-2 flex gap-1">
                  <Button size="icon" variant="outline" disabled={i === 0} onClick={() => setOrder(moveItem(order, i, -1))} aria-label="Subir"><ChevronUp /></Button>
                  <Button size="icon" variant="outline" disabled={i === order.length - 1} onClick={() => setOrder(moveItem(order, i, 1))} aria-label="Descer"><ChevronDown /></Button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid gap-4 grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-4 text-center">
            <p className="text-muted-foreground uppercase text-sm">{kml ? "Consumo km/L" : "Consumo parado L/h"}</p>
            <p className="font-display font-bold text-primary" style={{ fontSize: fontSize * 0.7 }}>{active ? (kml ? kml.toFixed(1) : lph.toFixed(2)) : "—"}</p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-4 text-center flex flex-col justify-center">
            <p className="text-muted-foreground uppercase text-sm">Injeção</p>
            <p className="font-display text-xl font-bold" style={{ color: data.closedLoop ? "hsl(var(--success))" : "hsl(var(--cold))" }}>
              {!active ? "—" : data.closedLoop ? "MALHA FECHADA – econômico" : "MALHA ABERTA – fase fria (rica)"}
            </p>
          </div>
        </div>
      </div>
      <AlertDialog open={confirmDisconnect} onOpenChange={setConfirmDisconnect}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desconectar do leitor OBD2?</AlertDialogTitle>
            <AlertDialogDescription>A leitura e os avisos de temperatura serão interrompidos. Confirme somente com o carro parado.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Manter conectado</AlertDialogCancel>
            <AlertDialogAction disabled={!parked} onClick={() => void disconnect()}>Confirmar desconexão</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
export default Dashboard;
