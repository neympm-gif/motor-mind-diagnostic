import { Car, Calendar, Hash, Fuel } from "lucide-react";

interface VehicleInfoProps {
  vin?: string;
  make?: string;
  model?: string;
  year?: number;
  fuelType?: string;
  protocol?: string;
}

const VehicleInfo = ({
  vin = "9BWZZZ377VT004251",
  make = "Volkswagen",
  model = "Golf GTI",
  year = 2023,
  fuelType = "Gasolina",
  protocol = "ISO 15765-4 (CAN 11/500)",
}: VehicleInfoProps) => {
  const infoItems = [
    { icon: Car, label: "Veículo", value: `${make} ${model}` },
    { icon: Calendar, label: "Ano", value: year.toString() },
    { icon: Fuel, label: "Combustível", value: fuelType },
    { icon: Hash, label: "VIN", value: vin },
  ];

  return (
    <div className="p-5 rounded-xl bg-card border border-border">
      <h3 className="font-display text-sm font-semibold text-primary mb-4 uppercase tracking-wider">
        Informações do Veículo
      </h3>
      
      <div className="space-y-3">
        {infoItems.map((item, index) => (
          <div 
            key={item.label}
            className="flex items-center gap-3 animate-fade-in-up"
            style={{ animationDelay: `${index * 100}ms` }}
          >
            <div className="p-2 rounded-lg bg-primary/10">
              <item.icon className="w-4 h-4 text-primary" />
            </div>
            <div className="flex-1">
              <span className="text-xs text-muted-foreground uppercase tracking-wider">
                {item.label}
              </span>
              <p className="text-sm font-medium text-foreground truncate">
                {item.value}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 pt-4 border-t border-border">
        <span className="text-xs text-muted-foreground">Protocolo OBD</span>
        <p className="text-xs font-mono text-primary mt-1">{protocol}</p>
      </div>
    </div>
  );
};

export default VehicleInfo;
