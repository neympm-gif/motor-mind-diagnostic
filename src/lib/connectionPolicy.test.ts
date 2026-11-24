import { describe, expect, it } from "vitest";
import { DEFAULT_SIMULATION, canDisconnect, readingsActive } from "./connectionPolicy";

describe("simulação e dados válidos", () => {
  it("abre com simulação desativada", () => expect(DEFAULT_SIMULATION).toBe(false));
  it("sem leitor nem simulação não ativa leituras ou alarmes", () => expect(readingsActive(false, 1000, false, 2000)).toBe(false));
  it("simulação só ativa quando escolhida", () => expect(readingsActive(false, 0, true, 2000)).toBe(true));
  it("não usa leitura real vencida", () => expect(readingsActive(true, 1000, false, 16000)).toBe(false));
});

describe("desconexão somente parado", () => {
  it("bloqueia a 1 km/h", () => expect(canDisconnect(1, 1000, 2000)).toBe(false));
  it("permite a 0 km/h com leitura recente", () => expect(canDisconnect(0, 1000, 2000)).toBe(true));
  it("bloqueia velocidade ausente", () => expect(canDisconnect(undefined, 1000, 2000)).toBe(false));
  it("não presume parado antes da primeira leitura", () => expect(canDisconnect(0, 0, 2000)).toBe(false));
  it("bloqueia velocidade antiga", () => expect(canDisconnect(0, 1000, 16000)).toBe(false));
});