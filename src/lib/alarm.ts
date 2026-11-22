let ctx: AudioContext | null = null;
export function beep(freq = 1800, ms = 250) {
  ctx ??= new AudioContext();
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = "square"; o.frequency.value = freq; g.gain.value = 0.3;
  o.connect(g); g.connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + ms / 1000);
}
export function unlockAudio() { ctx ??= new AudioContext(); ctx.resume(); }
