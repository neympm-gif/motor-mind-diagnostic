import { useEffect, useState } from "react";

interface GaugeCircularProps {
  value: number;
  max: number;
  min?: number;
  label: string;
  unit: string;
  size?: "sm" | "md" | "lg";
  variant?: "primary" | "warning" | "success" | "destructive";
}

const GaugeCircular = ({
  value,
  max,
  min = 0,
  label,
  unit,
  size = "md",
  variant = "primary",
}: GaugeCircularProps) => {
  const [animatedValue, setAnimatedValue] = useState(min);

  useEffect(() => {
    const timer = setTimeout(() => setAnimatedValue(value), 100);
    return () => clearTimeout(timer);
  }, [value]);

  const percentage = ((animatedValue - min) / (max - min)) * 100;
  const circumference = 2 * Math.PI * 45;
  const strokeDashoffset = circumference - (percentage / 100) * circumference * 0.75;

  const sizeClasses = {
    sm: "w-32 h-32",
    md: "w-44 h-44",
    lg: "w-56 h-56",
  };

  const textSizes = {
    sm: "text-xl",
    md: "text-3xl",
    lg: "text-4xl",
  };

  const variantColors = {
    primary: "stroke-primary",
    warning: "stroke-warning",
    success: "stroke-success",
    destructive: "stroke-destructive",
  };

  const glowClasses = {
    primary: "glow-primary",
    warning: "glow-warning",
    success: "glow-success",
    destructive: "glow-destructive",
  };

  return (
    <div className={`relative ${sizeClasses[size]} flex items-center justify-center`}>
      <svg className="w-full h-full -rotate-[135deg]" viewBox="0 0 100 100">
        {/* Background track */}
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke="hsl(var(--gauge-track))"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${circumference * 0.75} ${circumference * 0.25}`}
        />
        {/* Filled arc */}
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          className={`${variantColors[variant]} transition-all duration-1000 ease-out`}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ filter: `drop-shadow(0 0 8px hsl(var(--${variant})))` }}
        />
      </svg>
      
      {/* Center content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`font-display font-bold ${textSizes[size]} text-foreground text-glow`}>
          {Math.round(animatedValue)}
        </span>
        <span className="text-xs text-muted-foreground uppercase tracking-wider mt-1">
          {unit}
        </span>
        <span className="text-xs text-primary font-medium mt-2 uppercase tracking-widest">
          {label}
        </span>
      </div>

      {/* Glow ring */}
      <div className={`absolute inset-2 rounded-full ${glowClasses[variant]} opacity-30`} />
    </div>
  );
};

export default GaugeCircular;
