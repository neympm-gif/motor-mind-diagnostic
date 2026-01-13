import { Settings, Activity, Menu } from "lucide-react";
import ConnectionStatus from "./ConnectionStatus";

interface HeaderProps {
  isConnected: boolean;
}

const Header = ({ isConnected }: HeaderProps) => {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/80 backdrop-blur-xl">
      <div className="container flex h-16 items-center justify-between px-4">
        <div className="flex items-center gap-4">
          <button className="p-2 rounded-lg hover:bg-muted transition-colors lg:hidden">
            <Menu className="w-5 h-5 text-foreground" />
          </button>
          
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/20 glow-primary">
              <Activity className="w-5 h-5 text-primary" />
            </div>
            <div className="flex flex-col">
              <span className="font-display text-lg font-bold text-foreground tracking-wider">
                OBD<span className="text-primary">SCAN</span>
              </span>
              <span className="text-[10px] text-muted-foreground -mt-1 tracking-widest">
                DIAGNÓSTICO AUTOMOTIVO
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <ConnectionStatus 
            isConnected={isConnected} 
            connectionType="bluetooth" 
            deviceName="ELM327 V2.1"
          />
          
          <button className="p-2 rounded-lg hover:bg-muted transition-colors border border-border">
            <Settings className="w-5 h-5 text-muted-foreground hover:text-foreground transition-colors" />
          </button>
        </div>
      </div>
    </header>
  );
};

export default Header;
