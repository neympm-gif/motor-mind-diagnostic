import { Capacitor, registerPlugin } from "@capacitor/core";

interface MotorGuardPlugin {
  startMonitor(options: { title: string; text: string }): Promise<void>;
  updateMonitor(options: { title: string; text: string }): Promise<void>;
  stopMonitor(): Promise<void>;
  playAlarm(options: { kind: "critical" | "speed" }): Promise<void>;
  enterPip(options?: { frame: string; placeholder: string }): Promise<{ entered: boolean }>;
  updatePipFrame(options: { frame: string }): Promise<void>;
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

export async function updateNativePipFrame(frame: string): Promise<void> {
  if (!isNativeAndroid()) return;
  try { await MotorGuard.updatePipFrame({ frame }); } catch { /* retain last frame until native timeout */ }
}

export async function enterNativePip(frame: string, placeholder: string): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try { return (await MotorGuard.enterPip({ frame, placeholder })).entered; } catch { return false; }
}