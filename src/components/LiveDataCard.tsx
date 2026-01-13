import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { LucideIcon } from "lucide-react";

interface LiveDataCardProps {
  icon: LucideIcon;
  label: string;
  value: number | string;
  unit: string;
  trend?: "up" | "down" | "stable";
  variant?: "default" | "warning" | "success" | "destructive";
}

const LiveDataCard = ({
  icon: Icon,
  label,
  value,
  unit,
  trend = "stable",
  variant = "default",
}: LiveDataCardProps) => {
  const TrendIcon = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;

  const variantClasses = {
    default: "border-border",
    warning: "border-warning/30 bg-warning/5",
    success: "border-success/30 bg-success/5",
    destructive: "border-destructive/30 bg-destructive/5",
  };

  const valueClasses = {
    default: "text-foreground",
    warning: "text-warning text-glow-warning",
    success: "text-success text-glow-success",
    destructive: "text-destructive text-glow-destructive",
  };

  const trendColors = {
    up: "text-success",
    down: "text-destructive",
    stable: "text-muted-foreground",
  };

  return (
    <div className={`p-4 rounded-xl bg-card border ${variantClasses[variant]} transition-all duration-300 hover:scale-[1.02]`}>
      <div className="flex items-center justify-between mb-3">
        <div className="p-2 rounded-lg bg-primary/10">
          <Icon className="w-4 h-4 text-primary" />
        </div>
        <TrendIcon className={`w-4 h-4 ${trendColors[trend]}`} />
      </div>
      
      <div className="space-y-1">
        <div className="flex items-baseline gap-1">
          <span className={`font-display text-2xl font-bold ${valueClasses[variant]}`}>
            {value}
          </span>
          <span className="text-xs text-muted-foreground">{unit}</span>
        </div>
        <span className="text-xs text-muted-foreground uppercase tracking-wider">
          {label}
        </span>
      </div>
    </div>
  );
};

export default LiveDataCard;
