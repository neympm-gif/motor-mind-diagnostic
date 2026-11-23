import { describe, it, expect } from "vitest";
import { tempZone, DEFAULT_LIMITS, kmPerLiter, litersPerHour } from "./engine";
import { isCutOff, overSpeed, moveItem } from "./engine";

describe("faixas de temperatura", () => {
  it("azul abaixo de 75°C", () => expect(tempZone(70, DEFAULT_LIMITS)).toBe("cold"));
  it("normal em 90°C", () => expect(tempZone(90, DEFAULT_LIMITS)).toBe("normal"));
  it("amarelo a partir de 96°C", () => expect(tempZone(96, DEFAULT_LIMITS)).toBe("warn"));
  it("alarme a partir de 102°C", () => expect(tempZone(102, DEFAULT_LIMITS)).toBe("critical"));
  it("limite ajustável: carro que trabalha a 105°C não alarma em 103", () =>
    expect(tempZone(103, { coldUntil: 75, warnFrom: 103, alarmFrom: 108 })).toBe("warn"));
});

describe("consumo", () => {
  it("parado não mostra km/L", () => expect(kmPerLiter(0, 0.8)).toBeNull());
  it("MAF 2.5 g/s ≈ 0.83 L/h", () => expect(litersPerHour(2.5)).toBeCloseTo(0.827, 2));
});

describe("novas regras", () => {
  it("cut-off quando ECU sinaliza corte", () => expect(isCutOff(50, 2000, 10, true)).toBe(true));
  it("cut-off descendo engrenado com ar mínimo", () => expect(isCutOff(60, 2000, 1.5)).toBe(true));
  it("sem cut-off parado em lenta", () => expect(isCutOff(0, 900, 2.5)).toBe(false));
  it("apita acima de 60 km/h", () => expect(overSpeed(61, 60, true)).toBe(true));
  it("não apita a 60 km/h", () => expect(overSpeed(60, 60, true)).toBe(false));
  it("não apita se desligado", () => expect(overSpeed(90, 60, false)).toBe(false));
  it("sobe item na lista", () => expect(moveItem(["temp","inj"], 1, -1)).toEqual(["inj","temp"]));
  it("não move além do topo", () => expect(moveItem(["temp","inj"], 0, -1)).toEqual(["temp","inj"]));
});
