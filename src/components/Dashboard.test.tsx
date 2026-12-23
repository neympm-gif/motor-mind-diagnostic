import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Dashboard from "./Dashboard";

const pip = vi.hoisted(() => ({ open: vi.fn(), close: vi.fn() }));
vi.mock("@/lib/pip", () => ({
  PIP_WIDTH: 420, PIP_HEIGHT: 240, pipSupported: () => true,
  drawPipFrame: vi.fn(), openPipWindow: pip.open, closePipWindow: pip.close,
}));

const guard = vi.hoisted(() => ({
  native: false, start: vi.fn(), update: vi.fn(), stop: vi.fn(), alarm: vi.fn(), pip: vi.fn(), frame: vi.fn(),
  awake: vi.fn(), protection: vi.fn(), finish: vi.fn(), available: vi.fn(), authenticate: vi.fn(), cancel: vi.fn(),
}));
vi.mock("@/lib/nativeGuard", () => ({
  isNativeAndroid: () => guard.native,
  nativeBiometricAvailable: guard.available, authenticateNativeBiometric: guard.authenticate, cancelNativeBiometric: guard.cancel,
  startNativeMonitor: guard.start, updateNativeMonitor: guard.update,
  stopNativeMonitor: guard.stop, playNativeAlarm: guard.alarm, enterNativePip: guard.pip,
  updateNativePipFrame: guard.frame,
  setNativeScreenAwake: guard.awake, setNativeExitProtection: guard.protection, finishNativeApp: guard.finish,
}));

const fake = vi.hoisted(() => ({ speed: 60, temp: 90, noData: false, throttle: 25, voltage: 14.2, disconnect: vi.fn(), beep: vi.fn() }));
vi.mock("@/lib/alarm", () => ({ beep: fake.beep, unlockAudio: vi.fn() }));
vi.mock("@/lib/obd", () => ({ ElmConnection: class {
  static supported() { return true; }
  static async lastDevice() { return undefined; }
  device = { id: "reader", name: "OBDLE" };
  vin = "VF1BBBBBB12345678";
  async connect() {}
  async read() { return fake.noData ? {} : { rpm: 2000, speed: fake.speed, temp: fake.temp, map: 48, iat: 35, timing: 18.5, load: 42, throttle: fake.throttle, voltage: fake.voltage, closedLoop: true }; }
  disconnect = fake.disconnect;
} }));

beforeEach(() => {
  localStorage.clear(); fake.speed = 60; fake.temp = 90; fake.noData = false; fake.throttle = 25; fake.voltage = 14.2; guard.native = false; vi.clearAllMocks();
  pip.open.mockResolvedValue({ getTracks: () => [] });
  guard.pip.mockResolvedValue(true);
  guard.available.mockResolvedValue(false);
  guard.authenticate.mockResolvedValue(false);
  guard.awake.mockResolvedValue(true);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,frame");
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("protecões do painel", () => {
  it("não abre PiP ao conectar com a chavinha desligada por padrão", async () => {
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await screen.findByText("Conectado: OBDLE");
    expect(pip.open).not.toHaveBeenCalled();
  });
  it("salva a escolha e abre PiP no toque em conectar; fechar mantém o leitor conectado", async () => {
    const view = render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    fireEvent.click(screen.getByRole("switch", { name: "Abrir janela flutuante ao tocar em Conectar" }));
    expect(JSON.parse(localStorage.getItem("autoPip") ?? "false")).toBe(true);
    view.unmount();
    render(<Dashboard />);
    expect(pip.open).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    expect(pip.open).toHaveBeenCalledTimes(1);
    await screen.findByText("Conectado: OBDLE");
    fireEvent.click(screen.getByRole("button", { name: "Fechar flutuante" }));
    await screen.findByRole("button", { name: "Janela flutuante" });
    expect(screen.getByText("Conectado: OBDLE")).toBeInTheDocument();
    expect(fake.disconnect).not.toHaveBeenCalled();
  });
  it("continua conectando se o navegador bloquear PiP", async () => {
    localStorage.setItem("autoPip", "true");
    pip.open.mockRejectedValue(new Error("NotAllowedError"));
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await screen.findByText("Conectado: OBDLE");
    expect(pip.open).toHaveBeenCalledTimes(1);
    expect(fake.disconnect).not.toHaveBeenCalled();
  });
  it("sem leitor não simula nem apita, mesmo com limite de alarme baixo", async () => {
    localStorage.setItem("limits", JSON.stringify({ coldUntil: 75, warnFrom: 80, alarmFrom: 85 }));
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    expect(screen.getByRole("switch", { name: "Modo simulação" })).not.toBeChecked();
    await act(async () => { await new Promise((r) => setTimeout(r, 800)); });
    expect(fake.beep).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("switch", { name: "Modo simulação" }));
    expect(screen.getByRole("switch", { name: "Modo simulação" })).toBeChecked();
  });
  it("não desconecta em movimento; exige confirmação parado e cancelar mantém a leitura", async () => {
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await screen.findByText("Conectado: OBDLE");
    expect(screen.getByRole("button", { name: /^Conectado$/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    expect(screen.getByRole("button", { name: "Desconectar leitor" })).toBeDisabled();
    fake.speed = 0;
    await waitFor(() => expect(screen.getByRole("button", { name: "Desconectar leitor" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Desconectar leitor" }));
    expect(fake.disconnect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Manter conectado" }));
    expect(fake.disconnect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Desconectar leitor" }));
    fireEvent.change(screen.getByLabelText("Senha de confirmação"), { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar desconexão" }));
    await screen.findByText("Desconectado com segurança");
    expect(fake.disconnect).toHaveBeenCalledTimes(1);
  });
  it("permite escolher quais itens ver ao mesmo tempo e mostra bateria e cut-off 0.0 ms", async () => {
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await screen.findByText("14.2");
    fake.throttle = 11;
    await screen.findByText("Injeção – CUT-OFF (corte)");
    expect(screen.getByText("0.0")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Itens/ }));
    fireEvent.click(screen.getByRole("button", { name: "Consumo" }));
    expect(screen.getByText("Consumo – CUT-OFF")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Velocidade" }));
    expect(screen.queryByText("Velocidade", { selector: "span" })).not.toBeInTheDocument();
  });
  it("ativa sensores precisos (MAP, ar, ignição, carga), alterna 2 colunas e calibra voltagem", async () => {
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await screen.findByText("14.2");
    fireEvent.click(screen.getByRole("button", { name: /^Itens/ }));
    fireEvent.click(screen.getByRole("button", { name: "Pressão MAP (kPa)" }));
    expect(screen.getByText("48")).toBeInTheDocument();
    const colBtn = screen.getByRole("button", { name: "1 coluna" });
    fireEvent.click(colBtn);
    expect(screen.getByRole("button", { name: "2 colunas" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    fireEvent.click(screen.getByRole("button", { name: "Reduzir voltagem" }));
    await screen.findByText("14.1");
  });
  it("no APK Android inicia vigilância em 2º plano, usa PiP nativo e para ao desconectar", async () => {
    guard.native = true;
    fake.speed = 0;
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await screen.findByText("Conectado: OBDLE");
    expect(guard.start).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Janela flutuante" }));
    await waitFor(() => expect(guard.pip).toHaveBeenCalledTimes(1));
    expect(guard.pip).toHaveBeenCalledWith("data:image/png;base64,frame", "data:image/png;base64,frame");
    await waitFor(() => expect(guard.frame).toHaveBeenCalled());
    act(() => { window.dispatchEvent(new CustomEvent("motorPipChanged", { detail: { active: false } })); });
    expect(screen.getByRole("button", { name: "Janela flutuante" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Desconectar leitor" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Desconectar leitor" }));
    fireEvent.change(screen.getByLabelText("Senha de confirmação"), { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar desconexão" }));
    await waitFor(() => expect(guard.stop).toHaveBeenCalledTimes(1));
  });
  it("mantém a tela ligada por padrão e exige 1234 para liberar a suspensão", async () => {
    guard.native = true;
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await screen.findByText("Conectado: OBDLE");
    await waitFor(() => expect(guard.awake).toHaveBeenCalledWith(true));
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    expect(screen.getByRole("switch", { name: "Manter tela acesa" })).toBeChecked();
    fireEvent.click(screen.getByRole("switch", { name: "Manter tela acesa" }));
    fireEvent.change(screen.getByLabelText("Senha de confirmação"), { target: { value: "9999" } });
    fireEvent.click(screen.getByRole("button", { name: "Liberar suspensão" }));
    expect(JSON.parse(localStorage.getItem("keepScreenOn") ?? "false")).toBe(true);
    fireEvent.change(screen.getByLabelText("Senha de confirmação"), { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Liberar suspensão" }));
    await waitFor(() => expect(JSON.parse(localStorage.getItem("keepScreenOn") ?? "true")).toBe(false));
    expect(guard.awake).toHaveBeenCalledWith(false);
  });
  it("economia vem ligada e a escolha de desligar permanece ao reabrir", () => {
    const view = render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    expect(screen.getByRole("switch", { name: "Economia de bateria automática" })).toBeChecked();
    fireEvent.click(screen.getByRole("switch", { name: "Economia de bateria automática" }));
    view.unmount();
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    expect(screen.getByRole("switch", { name: "Economia de bateria automática" })).not.toBeChecked();
  });
  it("repouso libera só a tela, toque retoma e nova leitura quente ainda dispara alarme", async () => {
    vi.useFakeTimers();
    guard.native = true;
    fake.speed = 0;
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    fake.noData = true;
    await act(async () => { await vi.advanceTimersByTimeAsync(181000); });
    expect(screen.getByText(/Economia em repouso/)).toBeInTheDocument();
    expect(guard.awake).toHaveBeenLastCalledWith(false);
    expect(fake.disconnect).not.toHaveBeenCalled();
    expect(guard.stop).not.toHaveBeenCalled();
    fireEvent.pointerDown(window);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(guard.awake).toHaveBeenLastCalledWith(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(181000); });
    expect(screen.getByText(/Economia em repouso/)).toBeInTheDocument();
    fake.noData = false;
    fake.temp = 120;
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(screen.queryByText(/Economia em repouso/)).not.toBeInTheDocument();
    expect(guard.awake).toHaveBeenLastCalledWith(true);
    expect(guard.alarm).toHaveBeenCalledWith("critical");
  });
  it.each([{ speed: 50, temp: 90 }, { speed: 0, temp: 120 }])("não libera tela após dados ausentes quando última leitura era $speed km/h e $temp°C", async ({ speed, temp }) => {
    vi.useFakeTimers();
    guard.native = true;
    fake.speed = speed;
    fake.temp = temp;
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    fake.noData = true;
    await act(async () => { await vi.advanceTimersByTimeAsync(181000); });
    expect(screen.queryByText(/Economia em repouso/)).not.toBeInTheDocument();
    expect(guard.awake).toHaveBeenLastCalledWith(true);
    expect(fake.disconnect).not.toHaveBeenCalled();
  });
  it("Voltar solicita senha; senha errada não encerra e 1234 encerra somente o app", async () => {
    guard.native = true;
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await screen.findByText("Conectado: OBDLE");
    act(() => window.dispatchEvent(new Event("motorExitRequested")));
    fireEvent.change(screen.getByLabelText("Senha de confirmação"), { target: { value: "1235" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar encerramento" }));
    expect(fake.disconnect).not.toHaveBeenCalled();
    expect(guard.finish).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Senha de confirmação"), { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar encerramento" }));
    await waitFor(() => expect(guard.finish).toHaveBeenCalledTimes(1));
    expect(fake.disconnect).toHaveBeenCalledTimes(1);
    expect(guard.stop).toHaveBeenCalledTimes(1);
    expect(guard.protection).toHaveBeenCalledWith(false);
    expect(guard.awake).toHaveBeenCalledWith(false);
    await act(async () => { await new Promise((r) => setTimeout(r, 350)); });
    expect(screen.getByRole("button", { name: "Conectar OBD2" })).toBeEnabled();
    expect(guard.start).toHaveBeenCalledTimes(1);
  });
  it("abrir e cancelar encerramento não interrompe monitoramento", async () => {
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await screen.findByText("Conectado: OBDLE");
    fireEvent.click(screen.getByRole("button", { name: "Encerrar" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(fake.disconnect).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Conectado" })).toBeDisabled();
  });
});

describe("biometria opcional", () => {
  it("permite ativar e salva a escolha somente quando disponível", async () => {
    guard.available.mockResolvedValue(true);
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    const toggle = screen.getByRole("switch", { name: "Usar biometria para confirmar ações" });
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(localStorage.getItem("biometrics")).toBe("true");
  });
  it("biometria indisponível não impede confirmar pelo PIN", async () => {
    localStorage.setItem("biometrics", "true");
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Encerrar" }));
    fireEvent.change(screen.getByLabelText("Senha de confirmação"), { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar encerramento" }));
    await screen.findByText("Monitoramento encerrado por você");
    expect(guard.authenticate).not.toHaveBeenCalled();
  });
  it.each(["stop", "screen", "disconnect"])("sucesso biométrico autoriza %s sem PIN", async (action) => {
    localStorage.setItem("biometrics", "true");
    guard.available.mockResolvedValue(true);
    guard.authenticate.mockResolvedValue(true);
    fake.speed = 0;
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await screen.findByText("Conectado: OBDLE");
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Usar biometria para confirmar ações" })).toBeEnabled());
    if (action === "stop") fireEvent.click(screen.getByRole("button", { name: "Encerrar" }));
    if (action === "screen") fireEvent.click(screen.getByRole("switch", { name: "Manter tela acesa" }));
    if (action === "disconnect") {
      await waitFor(() => expect(screen.getByRole("button", { name: "Desconectar leitor" })).toBeEnabled());
      fireEvent.click(screen.getByRole("button", { name: "Desconectar leitor" }));
    }
    await waitFor(() => expect(screen.queryByLabelText("Senha de confirmação")).not.toBeInTheDocument());
    expect(guard.authenticate).toHaveBeenCalledTimes(1);
    if (action === "screen") {
      expect(localStorage.getItem("keepScreenOn")).toBe("false");
      expect(fake.disconnect).not.toHaveBeenCalled();
    } else expect(fake.disconnect).toHaveBeenCalledTimes(1);
  });
  it("falha não encerra e mantém PIN alternativo", async () => {
    localStorage.setItem("biometrics", "true");
    guard.available.mockResolvedValue(true);
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Usar biometria para confirmar ações" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Encerrar" }));
    await screen.findByText("Biometria não confirmada. Tente novamente ou digite o PIN.");
    expect(guard.finish).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Senha de confirmação"), { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar encerramento" }));
    await screen.findByText("Monitoramento encerrado por você");
  });
  it("biometria não desconecta se o carro se mover enquanto confirma", async () => {
    localStorage.setItem("biometrics", "true");
    guard.available.mockResolvedValue(true);
    let resolve: (approved: boolean) => void;
    guard.authenticate.mockImplementation(() => new Promise<boolean>((done) => { resolve = done; }));
    fake.speed = 0;
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar OBD2" }));
    await screen.findByText("Conectado: OBDLE");
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Desconectar leitor" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Desconectar leitor" }));
    await screen.findByRole("button", { name: "Aguardando biometria..." });
    fake.speed = 50;
    await waitFor(() => expect(screen.getByRole("button", { name: "Confirmar desconexão" })).toBeDisabled());
    await screen.findByText("Desconexão bloqueada: aguarde a leitura de velocidade zero.");
    await act(async () => resolve(true));
    expect(fake.disconnect).not.toHaveBeenCalled();
    expect(screen.getByText("Aguarde uma leitura recente de velocidade zero.")).toBeInTheDocument();
  });
  it("cancelar ignora sucesso atrasado e mantém monitoramento", async () => {
    localStorage.setItem("biometrics", "true");
    guard.available.mockResolvedValue(true);
    let resolve: (approved: boolean) => void;
    guard.authenticate.mockImplementation(() => new Promise<boolean>((done) => { resolve = done; }));
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Usar biometria para confirmar ações" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Encerrar" }));
    await screen.findByRole("button", { name: "Aguardando biometria..." });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await act(async () => resolve(true));
    expect(guard.finish).not.toHaveBeenCalled();
    expect(screen.queryByText("Monitoramento encerrado por você")).not.toBeInTheDocument();
    expect(guard.cancel).toHaveBeenCalled();
  });
});
