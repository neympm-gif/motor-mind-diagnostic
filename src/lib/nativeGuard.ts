import { Capacitor, registerPlugin } from "@capacitor/core";

interface MotorGuardPlugin {
  startMonitor(options: { title: string; text: string }): Promise<void>;
  updateMonitor(options: { title: string; text: string }): Promise<void>;
  stopMonitor(): Promise<void>;
  playAlarm(options: { kind: "critical" | "speed" }): Promise<void>;
  enterPip(): Promise<{ entered: boolean }>;
}

const MotorGuard = registerPlugin<MotorGuardPlugin>("MotorGuard");

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

export async function startNativeMonitor(title: string, text: string): Promise<void> {
  if (!isNativeAndroid()) return;
  try { await MotorGuard.startMonitor({ title, text }); } catch { /* segue sem serviço nativo */ }
}

export async function updateNativeMonitor(title: string, text: string): Promise<void> {
  if (!isNativeAndroid()) return;
  try { await MotorGuard.updateMonitor({ title, text }); } catch { /* ignora falha pontual */ }
}

export async function stopNativeMonitor(): Promise<void> {
  if (!isNativeAndroid()) return;
  try { await MotorGuard.stopMonitor(); } catch { /* serviço já parado */ }
}

export async function playNativeAlarm(kind: "critical" | "speed"): Promise<void> {
  if (!isNativeAndroid()) return;
  try { await MotorGuard.playAlarm({ kind }); } catch { /* fallback no Web Audio */ }
}

export async function enterNativePip(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try { return (await MotorGuard.enterPip()).entered; } catch { return false; }
}