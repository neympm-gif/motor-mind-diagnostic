import { describe, it, expect } from "vitest";
import { tempZone, DEFAULT_LIMITS, kmPerLiter, litersPerHour } from "./engine";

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
