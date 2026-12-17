export const DEFAULT_SIMULATION = false;
export const READING_TIMEOUT_MS = 15000;
export const DEFAULT_BATTERY_ECONOMY = true;
export const ECONOMY_IDLE_MS = 3 * 60 * 1000;

// Only release the display lock, never disconnect or infer ignition state.
// The last complete observation must establish zero speed and safe temperature.
export function economyEligible(enabled: boolean, connected: boolean, simulation: boolean,
  lastSafeStoppedAt: number, lastReadingAt: number, resumeUntil: number, now = Date.now()) {
  return enabled && connected && !simulation && lastSafeStoppedAt > 0 &&
    lastReadingAt === lastSafeStoppedAt && now - lastReadingAt >= ECONOMY_IDLE_MS && now >= resumeUntil;
}

export function canDisconnect(speed: number | undefined, lastSpeedAt: number, now = Date.now()) {
  return speed === 0 && lastSpeedAt > 0 && now - lastSpeedAt < READING_TIMEOUT_MS;
}

export function readingsActive(connected: boolean, lastReadingAt: number, simulation: boolean, now = Date.now()) {
  return connected ? lastReadingAt > 0 && now - lastReadingAt < READING_TIMEOUT_MS : simulation;
}