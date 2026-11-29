import { TempZone } from "./engine";

export interface PipSnapshot {
  active: boolean;
  temp: number;
  zone: TempZone;
  zoneText: string;
  speed: number;
  rpm: number;
  overSpeed: boolean;
  speedLimit: number;
  voltage?: number;
  cutOff: boolean;
  blinkOn?: boolean;
}

export const PIP_WIDTH = 420;
export const PIP_HEIGHT = 240;

const ZONE_HEX: Record<TempZone, string> = {
  cold: "#3399ff",
  normal: "#17cf64",
  warn: "#ff9500",
  critical: "#ee2b2b",
};

export function pipSupported(): boolean {
  return (
    typeof document !== "undefined" &&
    Boolean(document.pictureInPictureEnabled) &&
    typeof HTMLVideoElement !== "undefined" &&
    "requestPictureInPicture" in HTMLVideoElement.prototype &&
    typeof HTMLCanvasElement !== "undefined" &&
    "captureStream" in HTMLCanvasElement.prototype
  );
}

/** Formata os textos exibidos na janela flutuante sem inventar valores fora de leitura. */
export function formatPipValues(s: PipSnapshot) {
  if (!s.active) {
    return {
      header: "AGUARDANDO LEITURA",
      tempText: "--°C",
      speedText: "-- km/h",
      rpmText: "-- RPM",
      extraText: "--",
    };
  }
  return {
    header: s.overSpeed ? `ACIMA DE ${s.speedLimit} KM/H` : s.zoneText,
    tempText: `${Math.round(s.temp)}°C`,
    speedText: `${Math.round(s.speed)} km/h`,
    rpmText: `${Math.round(s.rpm)} RPM`,
    extraText: s.cutOff ? "CUT-OFF" : s.voltage !== undefined ? `${s.voltage.toFixed(1)} V` : "ATIVO",
  };
}

/** Desenha o mini-painel de alta visibilidade no canvas transmitido para o PiP. */
export function drawPipFrame(ctx: CanvasRenderingContext2D, s: PipSnapshot): void {
  const w = PIP_WIDTH;
  const h = PIP_HEIGHT;
  const accent = s.active ? ZONE_HEX[s.zone] : "#7a869a";
  const criticalFlash = s.active && s.zone === "critical" && Boolean(s.blinkOn);
  const values = formatPipValues(s);

  ctx.fillStyle = criticalFlash ? "#3a0b0b" : "#0c0f14";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = s.active && s.overSpeed && s.blinkOn ? "#ff9500" : accent;
  ctx.lineWidth = s.active && s.zone === "critical" ? 10 : 6;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = s.active && s.overSpeed ? "#ff9500" : accent;
  ctx.font = "700 20px Orbitron, sans-serif";
  ctx.fillText(values.header, w / 2, 34, w - 28);

  ctx.fillStyle = accent;
  ctx.font = "900 104px Orbitron, sans-serif";
  ctx.fillText(values.tempText, w / 2, 122, w - 24);

  ctx.strokeStyle = "#242c38";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, 184);
  ctx.lineTo(w - 20, 184);
  ctx.stroke();

  ctx.font = "700 24px Inter, sans-serif";
  ctx.fillStyle = s.active && s.overSpeed ? "#ff9500" : "#e6ffff";
  ctx.fillText(values.speedText, w * 0.2, 212, w * 0.34);

  ctx.fillStyle = "#c8f0f0";
  ctx.fillText(values.rpmText, w * 0.54, 212, w * 0.32);

  ctx.fillStyle = s.cutOff ? "#17cf64" : "#9be8e8";
  ctx.fillText(values.extraText, w * 0.85, 212, w * 0.26);
}

export async function openPipWindow(canvas: HTMLCanvasElement, video: HTMLVideoElement): Promise<MediaStream> {
  const stream = canvas.captureStream(5);
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try {
  await video.play();
  if (video.readyState < 1) {
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      video.addEventListener("loadedmetadata", done, { once: true });
      setTimeout(done, 400);
    });
  }
  await video.requestPictureInPicture();
  return stream;
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    video.pause();
    video.srcObject = null;
    throw error;
  }
}

export async function closePipWindow(video: HTMLVideoElement | null, stream: MediaStream | null): Promise<void> {
  if (typeof document !== "undefined" && document.pictureInPictureElement) {
    try { await document.exitPictureInPicture(); } catch { /* já encerrado */ }
  }
  stream?.getTracks().forEach((t) => t.stop());
  if (video) {
    video.pause();
    video.srcObject = null;
  }
}