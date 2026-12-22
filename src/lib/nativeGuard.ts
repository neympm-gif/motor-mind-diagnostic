import { Capacitor, registerPlugin } from "@capacitor/core";
import { APP_VERSION, trustedApkUrl } from "./appUpdates";

interface MotorGuardPlugin {
  biometricAvailable(): Promise<{ available: boolean }>;
  authenticateBiometric(): Promise<{ authenticated: boolean }>;
  cancelBiometric(): Promise<void>;
  getAppVersion(): Promise<{ versionName: string; versionCode: number }>;
  openApk(options: { url: string }): Promise<void>;
  setScreenAwake(options: { enabled: boolean }): Promise<void>;
  setExitProtection(options: { enabled: boolean }): Promise<void>;
  finishApp(): Promise<void>;
  startMonitor(options: { title: string; text: string }): Promise<void>;
  updateMonitor(options: { title: string; text: string }): Promise<void>;
  stopMonitor(): Promise<void>;
  playAlarm(options: { kind: "critical" | "speed" }): Promise<void>;
  enterPip(options?: { frame: string; placeholder: string }): Promise<{ entered: boolean }>;
  updatePipFrame(options: { frame: string }): Promise<void>;
}

const MotorGuard = registerPlugin<MotorGuardPlugin>("MotorGuard");

export async function getNativeAppVersion(): Promise<typeof APP_VERSION> {
  if (!isNativeAndroid()) return APP_VERSION;
  return MotorGuard.getAppVersion();
}

export async function openNativeApk(url: string): Promise<void> {
  if (!trustedApkUrl(url)) throw new Error("Download não autorizado");
  await MotorGuard.openApk({ url });
}

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

export async function setNativeScreenAwake(enabled: boolean): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try { await MotorGuard.setScreenAwake({ enabled }); return true; } catch { return false; }
}

export async function setNativeExitProtection(enabled: boolean): Promise<void> {
  if (!isNativeAndroid()) return;
  try { await MotorGuard.setExitProtection({ enabled }); } catch { /* old APK needs update */ }
}

export async function finishNativeApp(): Promise<void> {
  if (!isNativeAndroid()) return;
  try { await MotorGuard.finishApp(); } catch { /* monitoring is already stopped */ }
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
export async function nativeBiometricAvailable(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try { return (await MotorGuard.biometricAvailable()).available === true; } catch { return false; }
}

export async function authenticateNativeBiometric(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try { return (await MotorGuard.authenticateBiometric()).authenticated === true; } catch { return false; }
}

export async function cancelNativeBiometric(): Promise<void> {
  if (!isNativeAndroid()) return;
  try { await MotorGuard.cancelBiometric(); } catch { /* PIN remains available on older APKs */ }
}
