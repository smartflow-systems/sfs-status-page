import { cn } from "@/lib/utils";
import { Wifi, WifiOff } from "lucide-react";

interface LiveIndicatorProps {
  isConnected: boolean;
  className?: string;
  showLabel?: boolean;
}

export function LiveIndicator({ 
  isConnected, 
  className,
  showLabel = true 
}: LiveIndicatorProps) {
  return (
    <div 
      className={cn(
        "flex items-center gap-2 text-sm",
        className
      )}
      data-testid="status-live-indicator"
    >
      <div className="relative">
        {isConnected ? (
          <>
            <span className="absolute inline-flex h-2 w-2 rounded-full bg-green-500 opacity-75 animate-ping" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
          </>
        ) : (
          <span className="inline-flex h-2 w-2 rounded-full bg-muted-foreground" />
        )}
      </div>
      {showLabel && (
        <span className={cn(
          "font-medium",
          isConnected ? "text-green-500" : "text-muted-foreground"
        )}>
          {isConnected ? "Live" : "Connecting..."}
        </span>
      )}
      {isConnected ? (
        <Wifi className="w-4 h-4 text-green-500" />
      ) : (
        <WifiOff className="w-4 h-4 text-muted-foreground" />
      )}
    </div>
  );
}
