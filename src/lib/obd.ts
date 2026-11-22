// Conexão Web Bluetooth (BLE) com adaptadores ELM327.
const SERVICES = [
  "0000fff0-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "000018f0-0000-1000-8000-00805f9b34fb",
];

export interface ObdReading {
  rpm?: number; speed?: number; temp?: number; maf?: number; closedLoop?: boolean;
}

export class ElmConnection {
  private write?: BluetoothRemoteGATTCharacteristic;
  private buffer = "";
  private resolver?: (s: string) => void;
  device?: BluetoothDevice;
  onDisconnect?: () => void;

  static supported() {
    return typeof navigator !== "undefined" && "bluetooth" in navigator;
  }

  async connect() {
    const nav = navigator as Navigator & { bluetooth: Bluetooth };
    this.device = await nav.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
    this.device.addEventListener("gattserverdisconnected", () => this.onDisconnect?.());
    const server = await this.device.gatt!.connect();
    let notify: BluetoothRemoteGATTCharacteristic | undefined;
    for (const uuid of SERVICES) {
      try {
        const svc = await server.getPrimaryService(uuid);
        for (const c of await svc.getCharacteristics()) {
          if (!notify && (c.properties.notify || c.properties.indicate)) notify = c;
          if (!this.write && (c.properties.write || c.properties.writeWithoutResponse)) this.write = c;
        }
        if (notify && this.write) break;
      } catch { /* serviço não existe neste adaptador */ }
    }
    if (!notify || !this.write) throw new Error("Adaptador sem canal BLE compatível");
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
    for (const cmd of ["ATZ", "ATE0", "ATL0", "ATS0", "ATH0", "ATSP0"]) await this.send(cmd);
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
    const fs = await this.pid("03"); if (fs) out.closedLoop = (fs[0] & 0x02) === 0x02;
    return out;
  }

  disconnect() { this.device?.gatt?.disconnect(); }
}
