export type TempZone = "cold" | "normal" | "warn" | "critical";
export type FuelType = "gasolina" | "etanol";
export type SensorKey = "temp" | "inj" | "speed" | "rpm" | "voltage" | "throttle" | "consumption" | "map" | "iat" | "timing" | "load";

export interface TempLimits {
  coldUntil: number; // abaixo disso: azul
  warnFrom: number; // a partir disso: amarelo
  alarmFrom: number; // a partir disso: vermelho piscando + som
}

export interface EngineCalibration {
  cylinders: 3 | 4;
  fuel: FuelType;
  consumptionFactor: number; // multiplicador de ajuste fino (0.50 a 1.50)
  voltageOffset?: number; // compensação de voltagem do leitor (-3.0 a +3.0 V)
}

export const DEFAULT_LIMITS: TempLimits = { coldUntil: 75, warnFrom: 96, alarmFrom: 102 };
export const DEFAULT_CALIBRATION: EngineCalibration = { cylinders: 3, fuel: "gasolina", consumptionFactor: 1, voltageOffset: 0 };
export const FUEL_SPECS: Record<FuelType, { label: string; afr: number; density: number }> = {
  gasolina: { label: "Gasolina (E27)", afr: 13.2, density: 755 },
  etanol: { label: "Etanol", afr: 9.0, density: 789 },
};
export const ALL_SENSORS: { key: SensorKey; label: string }[] = [
  { key: "temp", label: "Temperatura" },
  { key: "inj", label: "Tempo de injeção" },
  { key: "speed", label: "Velocidade" },
  { key: "rpm", label: "Rotação (RPM)" },
  { key: "voltage", label: "Bateria (V)" },
  { key: "throttle", label: "Borboleta (%)" },
  { key: "consumption", label: "Consumo" },
  { key: "map", label: "Pressão MAP (kPa)" },
  { key: "iat", label: "Ar admissão (°C)" },
  { key: "timing", label: "Avanço ignição (°)" },
  { key: "load", label: "Carga motor (%)" },
];
export const DEFAULT_ORDER: SensorKey[] = ALL_SENSORS.map((s) => s.key);
export const DEFAULT_VISIBLE: SensorKey[] = ["temp", "inj", "speed", "rpm", "voltage", "throttle"];

export function tempZone(t: number, l: TempLimits): TempZone {
  if (t >= l.alarmFrom) return "critical";
  if (t >= l.warnFrom) return "warn";
  if (t < l.coldUntil) return "cold";
  return "normal";
}

/** Estima fluxo de ar MAF (g/s) via Speed-Density (MAP + temperatura do ar + RPM) para carros sem sensor MAF. */
export function estimateMafFromMap(rpm: number, mapKpa: number, iatC = 30, displacementL = 1.0, ve = 0.8): number {
  if (rpm < 100 || mapKpa <= 0) return 0;
  const kelvin = Math.max(220, iatC + 273.15);
  const imap = (rpm * mapKpa) / kelvin;
  return (imap / 120) * ve * displacementL * (28.97 / 8.314);
}

/** Retorna o MAF real quando presente; caso contrário estima pelo MAP (Speed-Density). */
export function effectiveMaf(maf?: number, rpm?: number, mapKpa?: number, iatC?: number, cylinders: 3 | 4 = 3): number {
  if (maf !== undefined && maf > 0) return maf;
  if (rpm && mapKpa !== undefined && mapKpa > 0) return estimateMafFromMap(rpm, mapKpa, iatC ?? 30, cylinders === 3 ? 1.0 : 1.6);
  return 0;
}

/** Aplica compensação manual de voltagem do leitor (ex: -2.0 V) para casar com o multímetro. */
export function calibratedVoltage(volts: number | undefined, offset = 0): number | undefined {
  if (volts === undefined) return undefined;
  return Number((volts + offset).toFixed(2));
}

/** Consumo em L/h a partir do fluxo de ar MAF (g/s), AFR, densidade (g/L) e fator de calibração. */
export function litersPerHour(mafGs: number, afr = 14.7, density = 740, factor = 1): number {
  if (mafGs <= 0) return 0;
  return (mafGs / afr / density) * 3600 * factor;
}

/** km/L a partir de velocidade e L/h; null quando parado. */
export function kmPerLiter(speedKmh: number, lph: number): number | null {
  if (speedKmh < 3 || lph <= 0) return null;
  return speedKmh / lph;
}

/** Tempo de injeção estimado (ms) por ciclo: combustível por cilindro / vazão do bico. */
export function injectionMs(mafGs: number, rpm: number, cylinders = 4, injectorGperMin = 150, afr = 14.7): number {
  if (rpm < 100) return 0;
  const fuelGs = mafGs / afr;
  const injPerSecPerCyl = rpm / 60 / 2; // 4 tempos
  const gramsPerInj = fuelGs / cylinders / injPerSecPerCyl;
  return (gramsPerInj / (injectorGperMin / 60)) * 1000;
}

/** Cut-off: ECU cortou o combustível (desaceleração engrenada, pé fora). */
export function isCutOff(speed: number, rpm: number, mafGs: number, decelFlag = false, throttle?: number): boolean {
  if (decelFlag) return true;
  if (speed > 15 && rpm > 1250 && throttle !== undefined && throttle <= 14) return true;
  return speed > 20 && rpm > 1300 && mafGs < rpm / 1000; // ar mínimo com giro alto
}

/** Cor da bateria: alerta abaixo de 12.2V ou acima de 14.7V. */
export function voltageColor(volts: number): string {
  if (volts < 11.8 || volts > 15.0) return "hsl(var(--destructive))";
  if (volts < 12.2 || volts > 14.7) return "hsl(var(--warning))";
  if (volts >= 13.2) return "hsl(var(--success))";
  return "hsl(var(--primary))";
}

/** Mantém ordem salva e adiciona sensores novos que ainda não estavam na lista. */
export function syncSensorOrder(saved: string[]): SensorKey[] {
  const valid = saved.filter((k): k is SensorKey => DEFAULT_ORDER.includes(k as SensorKey));
  const missing = DEFAULT_ORDER.filter((k) => !valid.includes(k));
  return [...valid, ...missing];
}

/** Alterna exibição de um sensor, mantendo pelo menos 1 item visível no painel. */
export function toggleVisibleSensor(visible: SensorKey[], key: SensorKey): SensorKey[] {
  if (visible.includes(key)) return visible.length > 1 ? visible.filter((k) => k !== key) : visible;
  return [...visible, key];
}

/** Move um sensor visível para cima/baixo na ordem global, pulando itens ocultos. */
export function moveVisibleItem(order: SensorKey[], visible: SensorKey[], key: SensorKey, dir: -1 | 1): SensorKey[] {
  const shown = order.filter((k) => visible.includes(k));
  const pos = shown.indexOf(key);
  const target = shown[pos + dir];
  if (pos < 0 || !target) return order;
  const i = order.indexOf(key), j = order.indexOf(target);
  const out = [...order];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** Alerta de velocidade: true quando passa do limite escolhido. */
export function overSpeed(speed: number, limit: number, enabled: boolean): boolean {
  return enabled && speed > limit;
}

/** Move um item da lista para cima (-1) ou para baixo (+1). */
export function moveItem<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const j = index + dir;
  if (j < 0 || j >= list.length) return list;
  const out = [...list]; [out[index], out[j]] = [out[j], out[index]];
  return out;
}

export const FONT_PRESETS = [
  { label: "Vista normal", size: 44 },
  { label: "Óculos 2 graus", size: 72 },
  { label: "Óculos 4 graus", size: 120 },
];
export const FONT_MIN = 30;
export const FONT_MAX = 200;
