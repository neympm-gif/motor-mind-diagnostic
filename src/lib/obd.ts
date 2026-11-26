// Conexão Web Bluetooth (BLE) com adaptadores ELM327.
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

export class ElmConnection {
  private notify?: BluetoothRemoteGATTCharacteristic;
  private write?: BluetoothRemoteGATTCharacteristic;
  private buffer = "";
  private resolver?: (s: string) => void;
  private hasMaf?: boolean;
  device?: BluetoothDevice;
  vin?: string;
  onDisconnect?: () => void;
  private handleDisconnect = () => { this.resolver?.(""); this.onDisconnect?.(); };
  private handleNotification = (event: Event) => {
    const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value) return;
    this.buffer += new TextDecoder().decode(value);
    if (this.buffer.includes(">")) {
      const out = this.buffer.replace(/>/g, "").trim();
      this.buffer = "";
      this.resolver?.(out);
    }
  };

  static supported() { return typeof navigator !== "undefined" && "bluetooth" in navigator; }

  /** Retoma somente o leitor autorizado e usado com sucesso, nunca outro aparelho. */
  static async lastDevice(): Promise<BluetoothDevice | undefined> {
    if (!this.supported()) return undefined;
    const bt = navigator.bluetooth as Bluetooth & { getDevices?: () => Promise<BluetoothDevice[]> };
    const id = localStorage.getItem("lastObdId");
    if (!id || !bt.getDevices) return undefined;
    return (await bt.getDevices()).find((d) => d.id === id);
  }

  async connect(known?: BluetoothDevice) {
    this.device = known ?? await navigator.bluetooth.requestDevice({ filters: READER_FILTERS, optionalServices: SERVICES });
    const gatt = this.device.gatt;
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
    for (const cmd of ["ATWS", "ATE0", "ATL0", "ATS0", "ATH0", "ATSP0"]) await this.send(cmd);
    const response = await this.send("0100", 5000);
    if (!/4100/i.test(response.replace(/\s/g, ""))) throw new Error("Leitor conectado, mas a central não respondeu; confira a chave do carro");
    this.vin = parseVin(await this.send("0902", 3000));
    localStorage.setItem("lastObdId", this.device.id);
    this.device.addEventListener("gattserverdisconnected", this.handleDisconnect);
  }

  send(cmd: string, timeout = 2500): Promise<string> {
    const write = this.write;
    if (!write || !this.device?.gatt?.connected) return Promise.resolve("");
    return new Promise((resolve) => {
      this.buffer = "";
      const finish = (value: string) => { clearTimeout(timer); this.resolver = undefined; resolve(value); };
      const timer = setTimeout(() => finish(""), timeout);
      this.resolver = finish;
      const bytes = new TextEncoder().encode(cmd + "\r");
      const operation = write.properties.write ? write.writeValueWithResponse(bytes) : write.writeValueWithoutResponse(bytes);
      operation.catch(() => finish(""));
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
    this.device?.removeEventListener("gattserverdisconnected", this.handleDisconnect);
    this.notify?.removeEventListener("characteristicvaluechanged", this.handleNotification);
    this.resolver?.("");
    try { await this.notify?.stopNotifications(); } catch { /* leitor já desligado */ }
    this.device?.gatt?.disconnect();
  }
}
