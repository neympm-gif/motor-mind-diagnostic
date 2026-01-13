import { Bluetooth, BluetoothOff, Wifi, WifiOff } from "lucide-react";

interface ConnectionStatusProps {
  isConnected: boolean;
  connectionType: "bluetooth" | "wifi";
  deviceName?: string;
}

const ConnectionStatus = ({
  isConnected,
  connectionType,
  deviceName = "ELM327",
}: ConnectionStatusProps) => {
  const Icon = connectionType === "bluetooth" 
    ? (isConnected ? Bluetooth : BluetoothOff)
    : (isConnected ? Wifi : WifiOff);

  return (
    <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-card border border-border">
      <div className="relative">
        <Icon 
          className={`w-6 h-6 ${isConnected ? "text-success" : "text-muted-foreground"}`} 
        />
        {isConnected && (
          <>
            <span className="absolute -top-1 -right-1 w-3 h-3 bg-success rounded-full animate-pulse-glow" />
            <span className="absolute -top-1 -right-1 w-3 h-3 bg-success rounded-full animate-pulse-ring" />
          </>
        )}
      </div>
      
      <div className="flex flex-col">
        <span className={`text-sm font-medium ${isConnected ? "text-success text-glow-success" : "text-muted-foreground"}`}>
          {isConnected ? "Conectado" : "Desconectado"}
        </span>
        <span className="text-xs text-muted-foreground">
          {isConnected ? deviceName : "Aguardando OBD2..."}
        </span>
      </div>
    </div>
  );
};

export default ConnectionStatus;
