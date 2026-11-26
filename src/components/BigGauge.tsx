interface Props {
  value: number; min: number; max: number; label: string; unit: string;
  color: string; fontSize: number; mode: "ponteiro" | "digital"; blink?: boolean;
  majorStep: number; minorStep: number; decimals?: number; available?: boolean; compact?: boolean;
}

const START = 135, SWEEP = 270;
const polar = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return [150 + r * Math.cos(a), 150 + r * Math.sin(a)];
};

const BigGauge = ({ value, min, max, label, unit, color, fontSize, mode, blink, majorStep, minorStep, decimals = 0, available = true, compact = false }: Props) => {
  const clamped = available ? Math.min(max, Math.max(min, value)) : min;
  const angle = START + ((clamped - min) / (max - min)) * SWEEP;
  const ticks: JSX.Element[] = [];
  for (let v = min; v <= max + 0.001; v += minorStep) {
    const major = Math.abs(((v - min) / majorStep) - Math.round((v - min) / majorStep)) < 0.001;
    const a = START + ((v - min) / (max - min)) * SWEEP;
    const [x1, y1] = polar(major ? 112 : 120, a);
    const [x2, y2] = polar(132, a);
    ticks.push(<line key={v} x1={x1} y1={y1} x2={x2} y2={y2} stroke="hsl(var(--muted-foreground))" strokeWidth={major ? 3 : 1.2} />);
    if (major) {
      const [tx, ty] = polar(96, a);
      ticks.push(<text key={"t" + v} x={tx} y={ty} fill="hsl(var(--foreground))" fontSize="13" textAnchor="middle" dominantBaseline="middle">{Math.round(v)}</text>);
    }
  }
  const [sx, sy] = polar(132, START);
  const [ex, ey] = polar(132, angle);
  const large = angle - START > 180 ? 1 : 0;
  const [nx, ny] = polar(118, angle);

  return (
    <div className={`h-full rounded-2xl border-2 bg-card ${compact ? "p-2" : "p-3"} flex flex-col items-center justify-between overflow-hidden ${blink ? "animate-pulse" : ""}`} style={{ borderColor: color, boxShadow: `0 0 24px ${color}55` }}>
      <span className={`font-display tracking-normal uppercase text-muted-foreground w-full flex items-center break-words leading-snug ${compact ? "text-[11px] pr-16 pl-1 min-h-8 justify-start text-left" : "text-sm px-16 min-h-10 justify-center text-center"}`}>{label}</span>
      {mode === "ponteiro" ? (
        <div className="relative w-full max-w-[340px] aspect-square">
          <svg viewBox="0 0 300 300" className="w-full h-full">
            {ticks}
            {angle > START && <path d={`M ${sx} ${sy} A 132 132 0 ${large} 1 ${ex} ${ey}`} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" />}
            {available && <line x1="150" y1="150" x2={nx} y2={ny} stroke={color} strokeWidth="4" strokeLinecap="round" style={{ transition: "all .4s" }} />}
            <circle cx="150" cy="150" r="7" fill={color} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="font-display font-bold leading-none" style={{ fontSize: compact ? `clamp(20px, 8vw, ${Math.min(fontSize, 64)}px)` : Math.min(fontSize, 110), color }}>{available ? value.toFixed(decimals) : "—"}</span>
            <span className={`text-muted-foreground ${compact ? "text-xs" : "text-lg"}`}>{unit}</span>
          </div>
        </div>
      ) : (
        <div className={`${compact ? "py-2" : "py-4"} flex flex-col items-center max-w-full`}>
          <span className="font-display font-bold leading-none" style={{ fontSize: compact ? `clamp(24px, 10vw, ${Math.min(fontSize, 96)}px)` : `clamp(28px, 16vw, ${fontSize}px)`, color }}>{available ? value.toFixed(decimals) : "—"}</span>
          <span className={`text-muted-foreground ${compact ? "text-sm" : "text-xl"}`}>{unit}</span>
        </div>
      )}
    </div>
  );
};
export default BigGauge;
