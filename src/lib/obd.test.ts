import { afterEach, describe, expect, it, vi } from "vitest";
import { Capacitor } from "@capacitor/core";
import { ElmConnection, READER_FILTERS, parseVin, parseVoltage } from "./obd";

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

describe("seleção do leitor", () => {
  it("inclui OBDLE e OBDBLE, exclui fones e televisão", () => {
    const accepts = (name: string) => READER_FILTERS.some((filter) => filter.namePrefix && name.startsWith(filter.namePrefix));
    expect(accepts("OBDLE")).toBe(true);
    expect(accepts("OBDBLE")).toBe(true);
    expect(accepts("Headphones")).toBe(false);
    expect(accepts("Smart TV")).toBe(false);
  });
  it("não reconecta a outro Bluetooth autorizado", async () => {
    localStorage.setItem("lastObdId", "reader");
    vi.stubGlobal("navigator", { bluetooth: { getDevices: async () => [{ id: "headphones" }] } });
    expect(await ElmConnection.lastDevice()).toBeUndefined();
  });
  it("retoma exatamente o leitor salvo", async () => {
    localStorage.setItem("lastObdId", "reader");
    const reader = { id: "reader", name: "OBDLE" };
    vi.stubGlobal("navigator", { bluetooth: { getDevices: async () => [{ id: "headphones" }, reader] } });
    expect(await ElmConnection.lastDevice()).toBe(reader);
  });
  it("no APK nativo lembra o último leitor salvo sem precisar de Web Bluetooth", async () => {
    const spy = vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
    localStorage.setItem("lastNativeObdId", "AA:BB:CC:DD:EE:FF");
    localStorage.setItem("lastNativeObdName", "OBDBLE");
    expect(ElmConnection.supported()).toBe(true);
    expect(await ElmConnection.lastDevice()).toEqual({ id: "AA:BB:CC:DD:EE:FF", name: "OBDBLE", native: true });
    spy.mockRestore();
  });
});

describe("identificação sem adivinhação", () => {
  const vin = "VF1BBBBBB12345678";
  const hex = Array.from(vin, (c) => c.charCodeAt(0).toString(16)).join("");
  it("decodifica chassi retornado em modo 09", () => expect(parseVin("490201" + hex)).toBe(vin));
  it("decodifica resposta com linhas numeradas", () => expect(parseVin("014\n0: 490201" + hex.slice(0, 8) + "\n1: " + hex.slice(8))).toBe(vin));
  it("não inventa identificação se central não suporta VIN", () => expect(parseVin("NO DATA")).toBeUndefined());
});

describe("tensão da bateria (ATRV)", () => {
  it("lê voltagem com unidade", () => expect(parseVoltage("14.2V")).toBe(14.2));
  it("lê voltagem com espaço", () => expect(parseVoltage("12.6 V")).toBe(12.6));
  it("ignora resposta sem dado", () => expect(parseVoltage("NO DATA")).toBeUndefined());
  it("ignora leitura fora da faixa automotiva", () => expect(parseVoltage("2.1V")).toBeUndefined());
});