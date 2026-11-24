export const DEFAULT_SIMULATION = false;
export const READING_TIMEOUT_MS = 15000;

export function canDisconnect(speed: number | undefined, lastSpeedAt: number, now = Date.now()) {
  return speed === 0 && lastSpeedAt > 0 && now - lastSpeedAt < READING_TIMEOUT_MS;
}

export function readingsActive(connected: boolean, lastReadingAt: number, simulation: boolean, now = Date.now()) {
  return connected ? lastReadingAt > 0 && now - lastReadingAt < READING_TIMEOUT_MS : simulation;
}