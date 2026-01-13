import { AlertTriangle, CheckCircle, XCircle, Info } from "lucide-react";

interface ErrorCode {
  code: string;
  description: string;
  severity: "critical" | "warning" | "info" | "cleared";
  system: string;
}

interface ErrorCodeCardProps {
  error: ErrorCode;
  onClear?: () => void;
}

const ErrorCodeCard = ({ error, onClear }: ErrorCodeCardProps) => {
  const severityConfig = {
    critical: {
      icon: XCircle,
      bg: "bg-destructive/10",
      border: "border-destructive/30",
      text: "text-destructive",
      glow: "glow-destructive",
    },
    warning: {
      icon: AlertTriangle,
      bg: "bg-warning/10",
      border: "border-warning/30",
      text: "text-warning",
      glow: "glow-warning",
    },
    info: {
      icon: Info,
      bg: "bg-primary/10",
      border: "border-primary/30",
      text: "text-primary",
      glow: "glow-primary",
    },
    cleared: {
      icon: CheckCircle,
      bg: "bg-success/10",
      border: "border-success/30",
      text: "text-success",
      glow: "glow-success",
    },
  };

  const config = severityConfig[error.severity];
  const Icon = config.icon;

  return (
    <div 
      className={`relative p-4 rounded-lg ${config.bg} border ${config.border} transition-all duration-300 hover:scale-[1.02]`}
    >
      <div className="flex items-start gap-3">
        <Icon className={`w-5 h-5 ${config.text} mt-0.5 flex-shrink-0`} />
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`font-display font-bold text-sm ${config.text}`}>
              {error.code}
            </span>
            <span className="text-xs text-muted-foreground px-2 py-0.5 bg-muted rounded-full">
              {error.system}
            </span>
          </div>
          <p className="text-sm text-foreground/80 leading-relaxed">
            {error.description}
          </p>
        </div>

        {error.severity !== "cleared" && onClear && (
          <button
            onClick={onClear}
            className="text-xs text-muted-foreground hover:text-primary transition-colors px-2 py-1 rounded border border-border hover:border-primary"
          >
            Limpar
          </button>
        )}
      </div>
    </div>
  );
};

export default ErrorCodeCard;
