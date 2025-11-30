import { useEffect } from "react";
import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import StatusPage from "@/pages/StatusPage";
import Dashboard from "@/pages/Dashboard";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={StatusPage} />
      <Route path="/dashboard" component={Dashboard} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  useEffect(() => {
    // Initialize circuit flow after component mounts
    const initCircuit = () => {
      const canvas = document.getElementById('circuit-canvas') as HTMLCanvasElement;
      if (canvas && (window as any).initCircuitFlow) {
        (window as any).initCircuitFlow();
      }
    };
    
    // Small delay to ensure canvas is ready
    setTimeout(initCircuit, 100);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        {/* Circuit Flow Canvas */}
        <canvas id="circuit-canvas" style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: 0, opacity: 0.4, pointerEvents: 'none' }} />
        
        {/* SFS Logo */}
        <a href="/" className="sfs-fixed-logo" style={{ position: 'fixed', top: '15px', left: '15px', zIndex: 1001, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '56px', height: '56px', background: 'linear-gradient(135deg, #0D0D0D 0%, #1a1a1a 100%)', border: '2px solid rgba(255, 215, 0, 0.4)', borderRadius: '12px', padding: '8px', transition: 'all 0.3s ease', boxShadow: '0 4px 12px rgba(0, 0, 0, 0.5), 0 0 20px rgba(255, 215, 0, 0.2)', textDecoration: 'none' }}>
          <img src="/assets/sfs-logo-square-128.png" alt="SmartFlow Systems" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        </a>
        
        <div style={{ position: 'relative', zIndex: 1 }}>
          <Toaster />
          <Router />
        </div>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
