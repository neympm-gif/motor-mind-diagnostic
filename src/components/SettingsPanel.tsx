import { BluetoothOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { DEFAULT_CALIBRATION, DEFAULT_LIMITS, EngineCalibration, FONT_MAX, FONT_MIN, FONT_PRESETS, FUEL_SPECS, FuelType, TempLimits } from "@/lib/engine";

interface Props {
  biometrics: boolean;
  biometricAvailable: boolean;
  onBiometricsChange: (enabled: boolean) => void;
  batteryEconomy: boolean;
  onBatteryEconomyChange: (enabled: boolean) => void;
  keepScreenOn: boolean;
  onKeepScreenOnChange: (enabled: boolean) => void;
  connected: boolean;
  connecting: boolean;
  parked: boolean;
  simulation: boolean;
  onSimulationChange: (enabled: boolean) => void;
  autoPip: boolean;
  onAutoPipChange: (enabled: boolean) => void;
  vehicleName: string;
  onVehicleNameChange: (name: string) => void;
  onRequestDisconnect: () => void;
  fontSize: number;
  onFontSizeChange: (size: number) => void;
  mode: "ponteiro" | "digital";
  onModeChange: (mode: "ponteiro" | "digital") => void;
  limits: TempLimits;
  onLimitsChange: (limits: TempLimits) => void;
  calibration: EngineCalibration;
  onCalibrationChange: (cal: EngineCalibration) => void;
  speedAlert: boolean;
  onSpeedAlertToggle: () => void;
  speedLimit: number;
  onSpeedLimitChange: (limit: number) => void;
}

const SettingsPanel = ({
  connected, connecting, parked, simulation, onSimulationChange, vehicleName, onVehicleNameChange, onRequestDisconnect,
  fontSize, onFontSizeChange, mode, onModeChange, limits, onLimitsChange, calibration, onCalibrationChange,
  speedAlert, onSpeedAlertToggle, speedLimit, onSpeedLimitChange, autoPip, onAutoPipChange,
  keepScreenOn, onKeepScreenOnChange, batteryEconomy, onBatteryEconomyChange,
  biometrics, biometricAvailable, onBiometricsChange,
}: Props) => {
  const setLimit = (k: keyof TempLimits, d: number) => onLimitsChange({ ...limits, [k]: limits[k] + d });
  const pct = Math.round((calibration.consumptionFactor - 1) * 100);
  const stepFactor = (delta: number) => {
    const next = Math.min(1.5, Math.max(0.5, Number((calibration.consumptionFactor + delta).toFixed(2))));
    onCalibrationChange({ ...calibration, consumptionFactor: next });
  };
  const vOffset = calibration.voltageOffset ?? 0;
  const stepVoltage = (delta: number) => {
    const next = Math.min(3, Math.max(-3, Number((vOffset + delta).toFixed(1))));
    onCalibrationChange({ ...calibration, voltageOffset: next });
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-4 space-y-5">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="biometrics" className="font-semibold">Usar biometria para confirmar ações</label>
          <Switch id="biometrics" checked={biometrics} disabled={!biometricAvailable} onCheckedChange={onBiometricsChange} />
        </div>
        <p className="text-sm text-muted-foreground">Digital ou rosto compatível para desconectar, encerrar e liberar a tela. O PIN continua disponível.</p>
        {!biometricAvailable && <p className="text-sm text-muted-foreground">Disponível no APK atualizado, em Android com biometria de segurança cadastrada e compatível. Neste aparelho ou versão, use o PIN.</p>}
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="battery-economy" className="font-semibold">Economia de bateria automática</label>
          <Switch id="battery-economy" checked={batteryEconomy} onCheckedChange={onBatteryEconomyChange} />
        </div>
        <p className="text-sm text-muted-foreground">Ligada por padrão. Permite apagar a tela sem leitor ou após 3 minutos sem dados, se a última leitura completa mostrou velocidade zero e temperatura abaixo dos avisos. Não identifica a chave desligada: mantém conexão, tentativas de leitura e vigilância. Novas leituras retomam a tela acesa enquanto o app está visível.</p>
        <p className="text-sm text-muted-foreground">Não desliga o leitor OBD2 nem garante economia da bateria do carro. Com a tela apagada, o retorno e os alertas precisam ser testados no seu Android.</p>
      </div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="keep-screen-on" className="font-semibold">Manter tela acesa</label>
        <Switch id="keep-screen-on" checked={keepScreenOn} onCheckedChange={onKeepScreenOnChange} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="simulation" className="font-semibold">Modo simulação</label>
        <Switch id="simulation" checked={simulation} disabled={connected || connecting} onCheckedChange={onSimulationChange} />
      </div>

      <div className="flex items-center justify-between gap-3">
        <label htmlFor="auto-pip" className="font-semibold">Abrir janela flutuante ao tocar em Conectar</label>
        <Switch id="auto-pip" checked={autoPip} onCheckedChange={onAutoPipChange} />
      </div>

      {connected && (
        <div className="space-y-3">
          <label htmlFor="vehicle-name" className="font-semibold">Nome do veículo</label>
          <Input id="vehicle-name" value={vehicleName} maxLength={80} onChange={(e) => onVehicleNameChange(e.target.value)} />
          <Button variant="outline" disabled={!parked} onClick={onRequestDisconnect}><BluetoothOff className="mr-2 h-4 w-4" />Desconectar leitor</Button>
          {!parked && <p className="text-sm text-muted-foreground">Desconexão bloqueada: aguarde a leitura de velocidade zero.</p>}
        </div>
      )}

      <div className="space-y-3">
        <p className="font-semibold">Motor e calibração de consumo</p>
        <div className="flex flex-wrap gap-2">
          {([3, 4] as const).map((cyl) => (
            <Button key={cyl} variant={calibration.cylinders === cyl ? "default" : "outline"} onClick={() => onCalibrationChange({ ...calibration, cylinders: cyl })}>
              {cyl === 3 ? "3 cilindros (Logan)" : "4 cilindros"}
            </Button>
          ))}
          {(Object.keys(FUEL_SPECS) as FuelType[]).map((fuel) => (
            <Button key={fuel} variant={calibration.fuel === fuel ? "default" : "outline"} onClick={() => onCalibrationChange({ ...calibration, fuel })}>
              {FUEL_SPECS[fuel].label}
            </Button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>Ajuste fino (igualar ao painel)</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="lg" onClick={() => stepFactor(-0.05)} aria-label="Reduzir ajuste de consumo">−</Button>
            <span className="font-display text-2xl w-20 text-center">{pct > 0 ? `+${pct}%` : `${pct}%`}</span>
            <Button variant="outline" size="lg" onClick={() => stepFactor(0.05)} aria-label="Aumentar ajuste de consumo">+</Button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>Compensação da bateria (multímetro)</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="lg" onClick={() => stepVoltage(-0.1)} aria-label="Reduzir voltagem">−</Button>
            <span className="font-display text-2xl w-24 text-center">{vOffset > 0 ? `+${vOffset.toFixed(1)}V` : `${vOffset.toFixed(1)}V`}</span>
            <Button variant="outline" size="lg" onClick={() => stepVoltage(0.1)} aria-label="Aumentar voltagem">+</Button>
          </div>
        </div>
      </div>

      <div>
        <p className="font-semibold mb-2">Tamanho dos números: {fontSize}px</p>
        <div className="flex flex-wrap gap-2 mb-3">
          {FONT_PRESETS.map((p) => (
            <Button key={p.label} variant={fontSize === p.size ? "default" : "outline"} onClick={() => onFontSizeChange(p.size)}>{p.label}</Button>
          ))}
        </div>
        <input type="range" min={FONT_MIN} max={FONT_MAX} value={fontSize} onChange={(e) => onFontSizeChange(+e.target.value)} className="w-full accent-primary" />
      </div>

      <div className="flex gap-2">
        <Button variant={mode === "ponteiro" ? "default" : "outline"} onClick={() => onModeChange("ponteiro")}>Com ponteiro</Button>
        <Button variant={mode === "digital" ? "default" : "outline"} onClick={() => onModeChange("digital")}>Só números</Button>
      </div>

      <p className="text-sm text-muted-foreground">Amarelo: atenção, ainda abaixo do alarme; observe se a temperatura baixa. Vermelho: atingiu o limite de alarme configurado. Ajuste conforme o veículo; 98°C e 100°C são valores iniciais, não limites universais. Escolhas já salvas são mantidas.</p>
      {([["coldUntil", "Azul (frio) até"], ["warnFrom", "Amarelo (atenção) a partir de"], ["alarmFrom", "Vermelho e alarme sonoro a partir de"]] as const).map(([k, l]) => (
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
          <Button variant={speedAlert ? "default" : "outline"} onClick={onSpeedAlertToggle}>{speedAlert ? "Ligado" : "Desligado"}</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[40, 50, 60, 80, 110].map((v) => (
            <Button key={v} variant={speedLimit === v ? "default" : "outline"} onClick={() => onSpeedLimitChange(v)}>{v}</Button>
          ))}
          <Button variant="outline" onClick={() => onSpeedLimitChange(Math.max(10, speedLimit - 5))}>−</Button>
          <span className="font-display text-2xl w-24 text-center">{speedLimit} km/h</span>
          <Button variant="outline" onClick={() => onSpeedLimitChange(Math.min(200, speedLimit + 5))}>+</Button>
        </div>
      </div>

      <Button variant="ghost" onClick={() => { onLimitsChange(DEFAULT_LIMITS); onCalibrationChange(DEFAULT_CALIBRATION); }}>
        Voltar ao padrão (Logan)
      </Button>
    </div>
  );
};

export default SettingsPanel;