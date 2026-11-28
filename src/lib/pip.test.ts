import { describe, expect, it } from "vitest";
import { formatPipValues } from "./pip";

describe("janela flutuante (PiP)", () => {
  it("não inventa números quando não há leitura ativa", () => {
    const v = formatPipValues({
      active: false, temp: 95, zone: "normal", zoneText: "TEMPERATURA IDEAL",
      speed: 80, rpm: 3000, overSpeed: true, speedLimit: 60, voltage: 14.2, cutOff: false,
    });
    expect(v.header).toBe("AGUARDANDO LEITURA");
    expect(v.tempText).toBe("--°C");
    expect(v.speedText).toBe("-- km/h");
    expect(v.rpmText).toBe("-- RPM");
    expect(v.extraText).toBe("--");
  });

  it("exibe temperatura, velocidade, rotação e bateria quando leitura está ativa", () => {
    const v = formatPipValues({
      active: true, temp: 98.6, zone: "warn", zoneText: "ATENÇÃO – VENTOINHA",
      speed: 58, rpm: 2150, overSpeed: false, speedLimit: 60, voltage: 14.1, cutOff: false,
    });
    expect(v.header).toBe("ATENÇÃO – VENTOINHA");
    expect(v.tempText).toBe("99°C");
    expect(v.speedText).toBe("58 km/h");
    expect(v.rpmText).toBe("2150 RPM");
    expect(v.extraText).toBe("14.1 V");
  });

  it("destaca alerta de velocidade e cut-off quando ativos", () => {
    const v = formatPipValues({
      active: true, temp: 91, zone: "normal", zoneText: "TEMPERATURA IDEAL",
      speed: 72, rpm: 2400, overSpeed: true, speedLimit: 60, voltage: 14.2, cutOff: true,
    });
    expect(v.header).toBe("ACIMA DE 60 KM/H");
    expect(v.extraText).toBe("CUT-OFF");
  });
});