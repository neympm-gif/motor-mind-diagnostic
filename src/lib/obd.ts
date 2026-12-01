// Conexão Bluetooth BLE com adaptadores ELM327 (Capacitor nativo no APK e Web Bluetooth no navegador).
import { Capacitor } from "@capacitor/core";
import { BleClient } from "@capacitor-community/bluetooth-le";

const SERVICES = [
  "0000fff0-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "000018f0-0000-1000-8000-00805f9b34fb",
];
const READER_PREFIXES = ["OBD", "obd", "Obd", "ELM", "elm", "Vgate", "vLink", "VLINK", "Viecar", "VEEPEAK", "Veepeak", "CARISTA", "Carista"];
export const READER_FILTERS: BluetoothLEScanFilter[] = READER_PREFIXES.map((namePrefix) => ({ namePrefix }));

export function parseVin(response: string): string | undefined {
  const hex = response.toUpperCase().replace(/^\s*\d+:/gm, "").replace(/\s/g, "");
  const start = hex.indexOf("4902");
  if (start < 0) return undefined;
  const payload = hex.slice(start).replace(/4902[0-9A-F]{2}/g, "");
  let decoded = "";
  for (let i = 0; i + 1 < payload.length; i += 2) {
    const byte = Number.parseInt(payload.slice(i, i + 2), 16);
    if (byte) decoded += String.fromCharCode(byte);
  }
  return decoded.match(/[A-HJ-NPR-Z0-9]{17}/)?.[0];
}

export function parseVoltage(response: string): number | undefined {
  const match = response.match(/(\d{1,2}\.\d{1,2})\s*V?/i);
  if (!match?.[1]) return undefined;
  const volts = Number.parseFloat(match[1]);
  return volts >= 5 && volts <= 20 ? volts : undefined;
}

export interface ObdReading {
  rpm?: number; speed?: number; temp?: number; maf?: number; map?: number; iat?: number; timing?: number; load?: number;
  throttle?: number; voltage?: number; closedLoop?: boolean; decelCut?: boolean;
}

export type NativeObdDevice = { id: string; name?: string; native: true };
export type ObdDevice = BluetoothDevice | NativeObdDevice;

function isNativeDevice(d: ObdDevice): d is NativeObdDevice {
  return "native" in d && d.native === true;
}

const NATIVE_ID_KEY = "lastNativeObdId";
const NATIVE_NAME_KEY = "lastNativeObdName";

export class ElmConnection {
  private notify?: BluetoothRemoteGATTCharacteristic;
  private write?: BluetoothRemoteGATTCharacteristic;
  private nativeChannel?: { deviceId: string; service: string; notify: string; write: string; withResponse: boolean };
  private buffer = "";
  private resolver?: (s: string) => void;
  private hasMaf?: boolean;
  device?: ObdDevice;
  vin?: string;
  onDisconnect?: () => void;
  private handleDisconnect = () => { this.resolver?.(""); this.onDisconnect?.(); };
  private feedBytes(view: DataView) {
    this.buffer += new TextDecoder().decode(view);
    if (this.buffer.includes(">")) {
      const out = this.buffer.replace(/>/g, "").trim();
      this.buffer = "";
      this.resolver?.(out);
    }
  }
  private handleNotification = (event: Event) => {
    const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
    if (value) this.feedBytes(value);
  };

  static supported() { return Capacitor.isNativePlatform() || (typeof navigator !== "undefined" && "bluetooth" in navigator); }

  /** Retoma somente o leitor autorizado e usado com sucesso, nunca outro aparelho. */
  static async lastDevice(): Promise<ObdDevice | undefined> {
    if (!this.supported()) return undefined;
    if (Capacitor.isNativePlatform()) {
      const id = localStorage.getItem(NATIVE_ID_KEY);
      if (!id) return undefined;
      return { id, name: localStorage.getItem(NATIVE_NAME_KEY) ?? "ELM327", native: true };
    }
    const bt = navigator.bluetooth as Bluetooth & { getDevices?: () => Promise<BluetoothDevice[]> };
    const id = localStorage.getItem("lastObdId");
    if (!id || !bt.getDevices) return undefined;
    return (await bt.getDevices()).find((d) => d.id === id);
  }

  private async initElm() {
    for (const cmd of ["ATWS", "ATE0", "ATL0", "ATS0", "ATH0", "ATSP0"]) await this.send(cmd);
    const response = await this.send("0100", 5000);
    if (!/4100/i.test(response.replace(/\s/g, ""))) throw new Error("Leitor conectado, mas a central não respondeu; confira a chave do carro");
    this.vin = parseVin(await this.send("0902", 3000));
  }

  private async connectNative(known?: NativeObdDevice) {
    await BleClient.initialize({ androidNeverForLocation: true });
    const picked = known
      ? { deviceId: known.id, name: known.name }
      : await BleClient.requestDevice({ optionalServices: SERVICES });
    this.device = { id: picked.deviceId, name: picked.name ?? "ELM327", native: true };
    await BleClient.connect(picked.deviceId, () => this.handleDisconnect(), { timeout: 10000 });
    const services = await BleClient.getServices(picked.deviceId);
    const wanted = new Set(SERVICES.map((s) => s.toLowerCase()));
    for (const svc of services) {
      if (!wanted.has(svc.uuid.toLowerCase())) continue;
      let notifyUuid = "";
      let writeUuid = "";
      let withResponse = true;
      for (const ch of svc.characteristics) {
        if (!notifyUuid && (ch.properties.notify || ch.properties.indicate)) notifyUuid = ch.uuid;
        if (!writeUuid && (ch.properties.write || ch.properties.writeWithoutResponse)) {
          writeUuid = ch.uuid;
          withResponse = Boolean(ch.properties.write);
        }
      }
      if (notifyUuid && writeUuid) {
        this.nativeChannel = { deviceId: picked.deviceId, service: svc.uuid, notify: notifyUuid, write: writeUuid, withResponse };
        break;
      }
    }
    if (!this.nativeChannel) throw new Error("Adaptador sem canal BLE compatível");
    await BleClient.startNotifications(
      this.nativeChannel.deviceId,
      this.nativeChannel.service,
      this.nativeChannel.notify,
      (value) => this.feedBytes(value),
    );
    await this.initElm();
    localStorage.setItem(NATIVE_ID_KEY, picked.deviceId);
    localStorage.setItem(NATIVE_NAME_KEY, picked.name ?? "ELM327");
  }

  async connect(known?: ObdDevice) {
    if (Capacitor.isNativePlatform()) {
      await this.connectNative(known && isNativeDevice(known) ? known : undefined);
      return;
    }
    const webKnown = known && !isNativeDevice(known) ? known : undefined;
    const dev = webKnown ?? await navigator.bluetooth.requestDevice({ filters: READER_FILTERS, optionalServices: SERVICES });
    this.device = dev;
    const gatt = dev.gatt;
    if (!gatt) throw new Error("Leitor sem Bluetooth BLE compatível");
    let server: BluetoothRemoteGATTServer | undefined;
    for (let i = 0; i < 3 && !server; i++) {
      try { server = await gatt.connect(); }
      catch (error) { if (i === 2) throw error; await new Promise((r) => setTimeout(r, 800)); }
    }
    if (!server) throw new Error("Não foi possível conectar ao leitor");
    for (const uuid of SERVICES) {
      try {
        const service = await server.getPrimaryService(uuid);
        for (const c of await service.getCharacteristics()) {
          if (!this.notify && (c.properties.notify || c.properties.indicate)) this.notify = c;
          if (!this.write && (c.properties.write || c.properties.writeWithoutResponse)) this.write = c;
        }
        if (this.notify && this.write) break;
      } catch { /* serviço não existe neste adaptador */ }
    }
    if (!this.notify || !this.write) throw new Error("Adaptador sem canal BLE compatível");
    this.notify.addEventListener("characteristicvaluechanged", this.handleNotification);
    await this.notify.startNotifications();
    await this.initElm();
    localStorage.setItem("lastObdId", dev.id);
    dev.addEventListener("gattserverdisconnected", this.handleDisconnect);
  }

  send(cmd: string, timeout = 2500): Promise<string> {
    const native = this.nativeChannel;
    const webDev = this.device && !isNativeDevice(this.device) ? this.device : undefined;
    const write = this.write;
    if (!native && (!write || !webDev?.gatt?.connected)) return Promise.resolve("");
    return new Promise((resolve) => {
      this.buffer = "";
      const finish = (value: string) => { clearTimeout(timer); this.resolver = undefined; resolve(value); };
      const timer = setTimeout(() => finish(""), timeout);
      this.resolver = finish;
      const bytes = new TextEncoder().encode(cmd + "\r");
      if (native) {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const op = native.withResponse
          ? BleClient.write(native.deviceId, native.service, native.write, view)
          : BleClient.writeWithoutResponse(native.deviceId, native.service, native.write, view);
        op.catch(() => finish(""));
      } else if (write) {
        const operation = write.properties.write ? write.writeValueWithResponse(bytes) : write.writeValueWithoutResponse(bytes);
        operation.catch(() => finish(""));
      } else {
        finish("");
      }
    });
  }

  private async pid(p: string): Promise<number[] | null> {
    const r = (await this.send("01" + p)).replace(/\s/g, "").toUpperCase();
    const i = r.indexOf("41" + p);
    if (i < 0) return null;
    const hex = r.slice(i + 4);
    const bytes: number[] = [];
    for (let k = 0; k + 1 < hex.length; k += 2) {
      const byte = parseInt(hex.slice(k, k + 2), 16);
      if (!Number.isFinite(byte)) break;
      bytes.push(byte);
    }
    return bytes.length ? bytes : null;
  }

  async read(): Promise<ObdReading> {
    const out: ObdReading = {};
    const rpm = await this.pid("0C"); if (rpm && rpm.length >= 2) out.rpm = (rpm[0] * 256 + rpm[1]) / 4;
    const sp = await this.pid("0D"); if (sp) out.speed = sp[0];
    const tp = await this.pid("05"); if (tp) out.temp = tp[0] - 40;
    if (this.hasMaf !== false) {
      const maf = await this.pid("10");
      if (maf && maf.length >= 2) { out.maf = (maf[0] * 256 + maf[1]) / 100; this.hasMaf = true; }
      else if (out.rpm !== undefined) this.hasMaf = false;
    }
    const map = await this.pid("0B"); if (map) out.map = map[0];
    const iat = await this.pid("0F"); if (iat) out.iat = iat[0] - 40;
    const tim = await this.pid("0E"); if (tim) out.timing = tim[0] / 2 - 64;
    const load = await this.pid("04"); if (load) out.load = (load[0] * 100) / 255;
    const thr = await this.pid("11"); if (thr) out.throttle = (thr[0] * 100) / 255;
    const fs = await this.pid("03"); if (fs) { out.closedLoop = (fs[0] & 0x02) === 0x02; out.decelCut = (fs[0] & 0x04) === 0x04; }
    const volt = parseVoltage(await this.send("ATRV")); if (volt !== undefined) out.voltage = volt;
    return out;
  }

  /** Solta o canal BLE sem enviar comandos concorrentes à leitura em andamento. */
  async disconnect() {
    this.onDisconnect = undefined;
    this.resolver?.("");
    if (this.nativeChannel) {
      const ch = this.nativeChannel;
      this.nativeChannel = undefined;
      try { await BleClient.stopNotifications(ch.deviceId, ch.service, ch.notify); } catch { /* leitor já desligado */ }
      try { await BleClient.disconnect(ch.deviceId); } catch { /* já desconectado */ }
      return;
    }
    const webDev = this.device && !isNativeDevice(this.device) ? this.device : undefined;
    webDev?.removeEventListener("gattserverdisconnected", this.handleDisconnect);
    this.notify?.removeEventListener("characteristicvaluechanged", this.handleNotification);
    try { await this.notify?.stopNotifications(); } catch { /* leitor já desligado */ }
    webDev?.gatt?.disconnect();
  }
}
