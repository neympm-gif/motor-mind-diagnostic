// Conexão Web Bluetooth (BLE) com adaptadores ELM327.
const SERVICES = [
  "0000fff0-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "000018f0-0000-1000-8000-00805f9b34fb",
];

export interface ObdReading {
  rpm?: number; speed?: number; temp?: number; maf?: number; closedLoop?: boolean; decelCut?: boolean;
}

export class ElmConnection {
  private server?: BluetoothRemoteGATTServer;
  private notify?: BluetoothRemoteGATTCharacteristic;
  private write?: BluetoothRemoteGATTCharacteristic;
  private buffer = "";
  private resolver?: (s: string) => void;
  device?: BluetoothDevice;
  onDisconnect?: () => void;

  static supported() {
    return typeof navigator !== "undefined" && "bluetooth" in navigator;
  }

  /** Tenta reconectar ao último leitor usado, sem abrir a lista (quando o Chrome permitir). */
  static async lastDevice(): Promise<BluetoothDevice | undefined> {
    const bt = (navigator as Navigator & { bluetooth: Bluetooth & { getDevices?: () => Promise<BluetoothDevice[]> } }).bluetooth;
    if (!bt?.getDevices) return undefined;
    const id = localStorage.getItem("lastObdId");
    const list = await bt.getDevices();
    return list.find((d) => d.id === id) ?? list[0];
  }

  async connect(known?: BluetoothDevice) {
    const nav = navigator as Navigator & { bluetooth: Bluetooth };
    this.device = known ?? await nav.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
    localStorage.setItem("lastObdId", this.device.id);
    this.device.addEventListener("gattserverdisconnected", () => this.onDisconnect?.());
    // Se o leitor ficou "preso" na sessão anterior, solta e tenta de novo
    if (this.device.gatt!.connected) this.device.gatt!.disconnect();
    let server: BluetoothRemoteGATTServer | undefined;
    for (let i = 0; i < 3 && !server; i++) {
      try { server = await this.device.gatt!.connect(); } catch (e) { if (i === 2) throw e; await new Promise((r) => setTimeout(r, 800)); }
    }
    this.server = server!;
    let notify: BluetoothRemoteGATTCharacteristic | undefined;
    for (const uuid of SERVICES) {
      try {
        const svc = await this.server!.getPrimaryService(uuid);
        for (const c of await svc.getCharacteristics()) {
          if (!notify && (c.properties.notify || c.properties.indicate)) notify = c;
          if (!this.write && (c.properties.write || c.properties.writeWithoutResponse)) this.write = c;
        }
        if (notify && this.write) break;
      } catch { /* serviço não existe neste adaptador */ }
    }
    if (!notify || !this.write) throw new Error("Adaptador sem canal BLE compatível");
    this.notify = notify;
    await notify.startNotifications();
    notify.addEventListener("characteristicvaluechanged", (e) => {
      const v = (e.target as BluetoothRemoteGATTCharacteristic).value!;
      this.buffer += new TextDecoder().decode(v);
      if (this.buffer.includes(">")) {
        const out = this.buffer.replace(/>/g, "").trim();
        this.buffer = "";
        this.resolver?.(out);
      }
    });
    for (const cmd of ["ATWS", "ATE0", "ATL0", "ATS0", "ATH0", "ATSP0"]) await this.send(cmd);
  }

  send(cmd: string, timeout = 2500): Promise<string> {
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(""), timeout);
      this.resolver = (s) => { clearTimeout(t); resolve(s); };
      this.write!.writeValue(new TextEncoder().encode(cmd + "\r"));
    });
  }

  private async pid(p: string): Promise<number[] | null> {
    const r = (await this.send("01" + p)).replace(/\s/g, "").toUpperCase();
    const i = r.indexOf("41" + p);
    if (i < 0) return null;
    const hex = r.slice(i + 4);
    const bytes: number[] = [];
    for (let k = 0; k + 1 < hex.length; k += 2) bytes.push(parseInt(hex.slice(k, k + 2), 16));
    return bytes;
  }

  async read(): Promise<ObdReading> {
    const out: ObdReading = {};
    const rpm = await this.pid("0C"); if (rpm && rpm.length >= 2) out.rpm = (rpm[0] * 256 + rpm[1]) / 4;
    const sp = await this.pid("0D"); if (sp) out.speed = sp[0];
    const tp = await this.pid("05"); if (tp) out.temp = tp[0] - 40;
    const maf = await this.pid("10"); if (maf && maf.length >= 2) out.maf = (maf[0] * 256 + maf[1]) / 100;
    const fs = await this.pid("03"); if (fs) { out.closedLoop = (fs[0] & 0x02) === 0x02; out.decelCut = (fs[0] & 0x04) === 0x04; }
    return out;
  }

  /** Desconexão limpa: para leituras, reseta o leitor e solta o Bluetooth. */
  async disconnect() {
    const d = this.device; this.onDisconnect = undefined;
    try { if (this.write) await this.send("ATPC", 800); } catch { /* ok */ }
    try { await this.notify?.stopNotifications(); } catch { /* ok */ }
    d?.gatt?.disconnect();
  }
}
