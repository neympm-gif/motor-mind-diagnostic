import { describe, it, expect } from "vitest";
import {
  tempZone, DEFAULT_LIMITS, FUEL_SPECS, calibratedVoltage, effectiveMaf, estimateMafFromMap,
  kmPerLiter, litersPerHour, isCutOff, overSpeed, moveItem, toggleVisibleSensor, moveVisibleItem, syncSensorOrder,
} from "./engine";

describe("faixas de temperatura", () => {
  it("azul abaixo de 75°C", () => expect(tempZone(70, DEFAULT_LIMITS)).toBe("cold"));
  it("normal em 90°C", () => expect(tempZone(90, DEFAULT_LIMITS)).toBe("normal"));
  it("ainda normal em 97°C", () => expect(tempZone(97, DEFAULT_LIMITS)).toBe("normal"));
  it("amarelo em 98°C", () => expect(tempZone(98, DEFAULT_LIMITS)).toBe("warn"));
  it("amarelo em 99°C, antes do vermelho", () => expect(tempZone(99, DEFAULT_LIMITS)).toBe("warn"));
  it("alarme vermelho a partir de 100°C", () => expect(tempZone(100, DEFAULT_LIMITS)).toBe("critical"));
  it("volta ao normal quando cai abaixo do amarelo", () => {
    expect([98, 99, 97].map(t => tempZone(t, DEFAULT_LIMITS))).toEqual(["warn", "warn", "normal"]);
  });
  it("limite ajustável: carro que trabalha a 105°C não alarma em 103", () =>
    expect(tempZone(103, { coldUntil: 75, warnFrom: 103, alarmFrom: 108 })).toBe("warn"));
});

describe("consumo", () => {
  it("parado não mostra km/L", () => expect(kmPerLiter(0, 0.8)).toBeNull());
  it("MAF 2.5 g/s ≈ 0.83 L/h", () => expect(litersPerHour(2.5)).toBeCloseTo(0.827, 2));
  it("ajuste fino de 0.8 reduz o consumo em 20%", () =>
    expect(litersPerHour(2.5, 14.7, 740, 0.8)).toBeCloseTo(litersPerHour(2.5) * 0.8, 3));
  it("etanol consome mais L/h que gasolina para o mesmo ar", () => {
    const gas = litersPerHour(3, FUEL_SPECS.gasolina.afr, FUEL_SPECS.gasolina.density);
    const eth = litersPerHour(3, FUEL_SPECS.etanol.afr, FUEL_SPECS.etanol.density);
    expect(eth).toBeGreaterThan(gas);
  });
});

describe("novas regras", () => {
  it("cut-off quando ECU sinaliza corte", () => expect(isCutOff(50, 2000, 10, true)).toBe(true));
  it("cut-off descendo engrenado com ar mínimo", () => expect(isCutOff(60, 2000, 1.5)).toBe(true));
  it("cut-off com borboleta fechada (<=14%) em movimento acima da lenta", () => expect(isCutOff(50, 2200, 4, false, 12)).toBe(true));
  it("sem cut-off acelerando com borboleta aberta", () => expect(isCutOff(50, 2200, 4, false, 28)).toBe(false));
  it("sem cut-off parado em lenta mesmo com borboleta em 12%", () => expect(isCutOff(0, 900, 2.5, false, 12)).toBe(false));
  it("sem cut-off parado em lenta", () => expect(isCutOff(0, 900, 2.5)).toBe(false));
  it("apita acima de 60 km/h", () => expect(overSpeed(61, 60, true)).toBe(true));
  it("não apita a 60 km/h", () => expect(overSpeed(60, 60, true)).toBe(false));
  it("não apita se desligado", () => expect(overSpeed(90, 60, false)).toBe(false));
  it("sobe item na lista", () => expect(moveItem(["temp","inj"], 1, -1)).toEqual(["inj","temp"]));
  it("não move além do topo", () => expect(moveItem(["temp","inj"], 0, -1)).toEqual(["temp","inj"]));
  it("alterna itens visíveis mantendo ao menos um item na tela", () => {
    expect(toggleVisibleSensor(["temp", "rpm"], "rpm")).toEqual(["temp"]);
    expect(toggleVisibleSensor(["temp"], "temp")).toEqual(["temp"]);
    expect(toggleVisibleSensor(["temp"], "voltage")).toEqual(["temp", "voltage"]);
  });
  it("inclui novos sensores ao sincronizar ordem antiga", () => {
    expect(syncSensorOrder(["temp", "inj"])).toEqual(["temp", "inj", "speed", "rpm", "voltage", "throttle", "consumption", "map", "iat", "timing", "load"]);
  });
  it("reordena item visível pulando itens ocultos", () => {
    expect(moveVisibleItem(["temp", "inj", "speed", "voltage"], ["temp", "voltage"], "voltage", -1)).toEqual(["voltage", "inj", "speed", "temp"]);
  });
  it("estima fluxo de ar via Speed-Density (MAP + temperatura do ar) para motor 1.0 sem MAF", () => {
    const maf = estimateMafFromMap(850, 33, 35, 1.0, 0.8);
    expect(maf).toBeGreaterThan(1.8);
    expect(maf).toBeLessThan(2.5);
    expect(effectiveMaf(0, 850, 33, 35, 3)).toBeCloseTo(maf, 3);
    expect(effectiveMaf(4.2, 850, 33, 35, 3)).toBe(4.2);
  });
  it("aplica compensação de voltagem para casar com o multímetro", () => {
    expect(calibratedVoltage(16.2, -2.0)).toBe(14.2);
    expect(calibratedVoltage(undefined, -2.0)).toBeUndefined();
  });
});
