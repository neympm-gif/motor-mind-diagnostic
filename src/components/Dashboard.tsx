import { useState, useEffect } from "react";
import { 
  Gauge, 
  Thermometer, 
  Droplets, 
  Zap, 
  Timer, 
  Wind,
  Battery,
  Fuel
} from "lucide-react";
import GaugeCircular from "./GaugeCircular";
import LiveDataCard from "./LiveDataCard";
import ErrorCodeCard from "./ErrorCodeCard";
import VehicleInfo from "./VehicleInfo";

const Dashboard = () => {
  const [rpm, setRpm] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [temp, setTemp] = useState(0);
  const [fuel, setFuel] = useState(0);

  // Simulate live data
  useEffect(() => {
    const interval = setInterval(() => {
      setRpm(Math.floor(Math.random() * 2000) + 800);
      setSpeed(Math.floor(Math.random() * 40) + 30);
      setTemp(Math.floor(Math.random() * 10) + 85);
      setFuel(Math.floor(Math.random() * 20) + 50);
    }, 2000);

    // Initial values
    setTimeout(() => {
      setRpm(2400);
      setSpeed(65);
      setTemp(92);
      setFuel(68);
    }, 500);

    return () => clearInterval(interval);
  }, []);

  const errorCodes = [
    {
      code: "P0171",
      description: "Sistema muito pobre (Banco 1) - Mistura ar/combustível abaixo do ideal",
      severity: "warning" as const,
      system: "Motor",
    },
    {
      code: "P0420",
      description: "Eficiência do catalisador abaixo do limite (Banco 1)",
      severity: "critical" as const,
      system: "Emissões",
    },
    {
      code: "P0300",
      description: "Falha de ignição aleatória/múltipla detectada",
      severity: "warning" as const,
      system: "Ignição",
    },
  ];

  const liveDataItems = [
    { icon: Thermometer, label: "Temp. Admissão", value: 42, unit: "°C", trend: "stable" as const },
    { icon: Zap, label: "Tensão Bateria", value: 14.2, unit: "V", trend: "up" as const, variant: "success" as const },
    { icon: Timer, label: "Tempo Ignição", value: 12.5, unit: "°", trend: "stable" as const },
    { icon: Wind, label: "Fluxo MAF", value: 8.4, unit: "g/s", trend: "down" as const },
    { icon: Droplets, label: "Pressão Comb.", value: 380, unit: "kPa", trend: "stable" as const },
    { icon: Battery, label: "Carga Motor", value: 45, unit: "%", trend: "up" as const },
  ];

  return (
    <div className="min-h-screen bg-background bg-grid">
      <div className="container px-4 py-6">
        {/* Main Gauges */}
        <section className="mb-8">
          <h2 className="font-display text-xs font-semibold text-muted-foreground mb-6 uppercase tracking-[0.2em]">
            Dados em Tempo Real
          </h2>
          
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 justify-items-center">
            <div className="flex flex-col items-center">
              <GaugeCircular
                value={rpm}
                max={8000}
                label="RPM"
                unit="x1000"
                size="lg"
                variant={rpm > 6000 ? "destructive" : rpm > 4500 ? "warning" : "primary"}
              />
            </div>
            
            <div className="flex flex-col items-center">
              <GaugeCircular
                value={speed}
                max={240}
                label="Velocidade"
                unit="km/h"
                size="lg"
                variant="primary"
              />
            </div>
            
            <div className="flex flex-col items-center">
              <GaugeCircular
                value={temp}
                max={130}
                label="Temperatura"
                unit="°C"
                size="lg"
                variant={temp > 105 ? "destructive" : temp > 95 ? "warning" : "success"}
              />
            </div>
            
            <div className="flex flex-col items-center">
              <GaugeCircular
                value={fuel}
                max={100}
                label="Combustível"
                unit="%"
                size="lg"
                variant={fuel < 20 ? "destructive" : fuel < 35 ? "warning" : "success"}
              />
            </div>
          </div>
        </section>

        {/* Secondary Data Grid */}
        <section className="mb-8">
          <h2 className="font-display text-xs font-semibold text-muted-foreground mb-4 uppercase tracking-[0.2em]">
            Parâmetros do Motor
          </h2>
          
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {liveDataItems.map((item, index) => (
              <div 
                key={item.label}
                className="animate-fade-in-up"
                style={{ animationDelay: `${index * 50}ms` }}
              >
                <LiveDataCard {...item} />
              </div>
            ))}
          </div>
        </section>

        {/* Bottom Section */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Error Codes */}
          <div className="lg:col-span-2">
            <h2 className="font-display text-xs font-semibold text-muted-foreground mb-4 uppercase tracking-[0.2em]">
              Códigos de Falha (DTC)
            </h2>
            
            <div className="space-y-3">
              {errorCodes.map((error, index) => (
                <div 
                  key={error.code}
                  className="animate-fade-in-up"
                  style={{ animationDelay: `${index * 100}ms` }}
                >
                  <ErrorCodeCard 
                    error={error} 
                    onClear={() => console.log(`Clear ${error.code}`)}
                  />
                </div>
              ))}
            </div>

            {errorCodes.length > 0 && (
              <button className="mt-4 w-full py-3 px-4 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive font-medium text-sm hover:bg-destructive/20 transition-colors">
                Limpar Todos os Códigos
              </button>
            )}
          </div>

          {/* Vehicle Info */}
          <div className="animate-fade-in-up" style={{ animationDelay: "300ms" }}>
            <VehicleInfo />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
