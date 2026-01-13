import { useState } from "react";
import Header from "@/components/Header";
import Dashboard from "@/components/Dashboard";

const Index = () => {
  const [isConnected] = useState(true);

  return (
    <div className="min-h-screen bg-background">
      <Header isConnected={isConnected} />
      <Dashboard />
    </div>
  );
};

export default Index;
