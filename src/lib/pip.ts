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
export const PIP_HEIGHT = 300;

function pipColor(role: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--${role}`).trim();
  return `hsl(${value})`;
}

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
  const colors = {
    background: pipColor("background"), track: pipColor("gauge-track"),
    text: pipColor("foreground"), muted: pipColor("muted-foreground"),
    primary: pipColor("primary"), cold: pipColor("cold"), normal: pipColor("success"),
    warn: pipColor("warning"), critical: pipColor("destructive"),
  };
  const accent = s.active ? colors[s.zone] : colors.muted;
  const criticalFlash = s.active && s.zone === "critical" && Boolean(s.blinkOn);
  const values = formatPipValues(s);

  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cx = w / 2, cy = 120, radius = 85;
  const start = Math.PI * 0.78, sweep = Math.PI * 1.44;
  const arc = (from: number, to: number, color: string, width = 12) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, start + sweep * from, start + sweep * to);
    ctx.stroke();
  };
  arc(0, 1, colors.track, 16);
  if (criticalFlash) arc(0, 1, colors.critical, 16);
  else {
    arc(0, 0.25, colors.primary);
    arc(0.27, 0.64, colors.normal);
    arc(0.66, 0.81, colors.warn);
    arc(0.83, 1, colors.critical);
  }
  if (s.active) {
    const angle = start + sweep * Math.min(1, Math.max(0, (s.temp - 40) / 80));
    ctx.strokeStyle = colors.critical;
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * 68, cy + Math.sin(angle) * 68); ctx.stroke();
    ctx.fillStyle = colors.primary;
    ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = accent;
  ctx.font = "900 68px Arial, sans-serif";
  ctx.fillText(values.tempText, cx, 217, 310);
  ctx.font = "700 16px Arial, sans-serif";
  ctx.fillText(values.header, cx, 20, w - 20);
  ctx.strokeStyle = colors.track;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(15, 248); ctx.lineTo(w - 15, 248); ctx.stroke();
  ctx.font = "700 22px Arial, sans-serif";
  ctx.fillStyle = s.active && s.overSpeed ? colors.warn : colors.text;
  ctx.fillText(values.speedText, 72, 278, 125);
  ctx.fillStyle = colors.text;
  ctx.fillText(values.rpmText, 214, 278, 138);
  ctx.fillStyle = s.cutOff ? colors.normal : colors.primary;
  ctx.fillText(values.extraText, 353, 278, 112);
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