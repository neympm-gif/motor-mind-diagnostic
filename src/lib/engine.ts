export type TempZone = "cold" | "normal" | "warn" | "critical";

export interface TempLimits {
  coldUntil: number; // abaixo disso: azul
  warnFrom: number; // a partir disso: amarelo
  alarmFrom: number; // a partir disso: vermelho piscando + som
}

export const DEFAULT_LIMITS: TempLimits = { coldUntil: 75, warnFrom: 96, alarmFrom: 102 };

export function tempZone(t: number, l: TempLimits): TempZone {
  if (t >= l.alarmFrom) return "critical";
  if (t >= l.warnFrom) return "warn";
  if (t < l.coldUntil) return "cold";
  return "normal";
}

/** Consumo em L/h a partir do fluxo de ar MAF (g/s), gasolina (AFR 14.7, densidade 740 g/L). */
export function litersPerHour(mafGs: number, afr = 14.7): number {
  return (mafGs / afr / 740) * 3600;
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
export function isCutOff(speed: number, rpm: number, mafGs: number, decelFlag = false): boolean {
  if (decelFlag) return true;
  return speed > 20 && rpm > 1300 && mafGs < rpm / 1000; // ar mínimo com giro alto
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
