import { describe, expect, it } from "vitest";
import { DEFAULT_BATTERY_ECONOMY, DEFAULT_SIMULATION, ECONOMY_IDLE_MS, canDisconnect, economyEligible, readingsActive } from "./connectionPolicy";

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

describe("economia sem encerrar monitoramento", () => {
  const at = 1000;
  const now = at + ECONOMY_IDLE_MS;
  it("vem ativada por padrão", () => expect(DEFAULT_BATTERY_ECONOMY).toBe(true));
  it("libera somente após três minutos de uma leitura completa segura", () => {
    expect(economyEligible(true, true, false, at, at, 0, now - 1)).toBe(false);
    expect(economyEligible(true, true, false, at, at, 0, now)).toBe(true);
  });
  it("respeita quem desativou", () => expect(economyEligible(false, true, false, at, at, 0, now)).toBe(false));
  it("não presume repouso com perda de Bluetooth", () => expect(economyEligible(true, false, false, at, at, 0, now)).toBe(false));
  it("não presume repouso sem leitura segura de velocidade e temperatura", () => expect(economyEligible(true, true, false, 0, at, 0, now)).toBe(false));
  it("novas leituras retiram do repouso", () => expect(economyEligible(true, true, false, at, now, 0, now)).toBe(false));
  it("toque mantém a tela ativa por três minutos", () => expect(economyEligible(true, true, false, at, at, now + ECONOMY_IDLE_MS, now)).toBe(false));
  it("não aplica repouso a dados simulados", () => expect(economyEligible(true, true, true, at, at, 0, now)).toBe(false));
});