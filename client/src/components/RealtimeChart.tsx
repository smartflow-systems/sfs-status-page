import { useEffect, useState, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer,
  Area,
  AreaChart,
  CartesianGrid,
} from "recharts";
import { format } from "date-fns";
import { useWebSocket } from "@/hooks/useWebSocket";

interface DataPoint {
  timestamp: number;
  responseTime: number;
  status: "operational" | "degraded" | "down";
}

interface RealtimeChartProps {
  monitorId: string;
  monitorName: string;
  initialData?: DataPoint[];
  maxPoints?: number;
}

export function RealtimeChart({ 
  monitorId, 
  monitorName,
  initialData = [],
  maxPoints = 30,
}: RealtimeChartProps) {
  const [data, setData] = useState<DataPoint[]>(initialData);
  const [latestResponseTime, setLatestResponseTime] = useState<number>(0);
  const [latestStatus, setLatestStatus] = useState<string>("operational");

  const { isConnected } = useWebSocket({
    onEvent: (event) => {
      if (event.type === "monitor:ping") {
        const pingData = event.data as { 
          monitorId: string; 
          responseTime: number; 
          status: string;
        };
        
        if (pingData.monitorId === monitorId) {
          const newPoint: DataPoint = {
            timestamp: event.timestamp,
            responseTime: pingData.responseTime,
            status: pingData.status as DataPoint["status"],
          };
          
          setData((prev) => {
            const updated = [...prev, newPoint];
            return updated.slice(-maxPoints);
          });
          
          setLatestResponseTime(pingData.responseTime);
          setLatestStatus(pingData.status);
        }
      }
    },
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case "operational": return "hsl(var(--chart-2))";
      case "degraded": return "hsl(var(--chart-3))";
      case "down": return "hsl(var(--chart-5))";
      default: return "hsl(var(--chart-1))";
    }
  };

  const formatTime = (timestamp: number) => {
    return format(new Date(timestamp), "HH:mm:ss");
  };

  const avgResponseTime = data.length > 0 
    ? Math.round(data.reduce((sum, d) => sum + d.responseTime, 0) / data.length)
    : 0;

  const maxResponseTime = data.length > 0 
    ? Math.max(...data.map(d => d.responseTime))
    : 0;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-base font-medium">{monitorName}</CardTitle>
          <div className="flex items-center gap-2">
            {isConnected && (
              <Badge variant="outline" className="text-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 mr-1.5 animate-pulse" />
                Live
              </Badge>
            )}
            <Badge 
              variant={latestStatus === "operational" ? "default" : "destructive"}
              className="text-xs"
            >
              {latestResponseTime}ms
            </Badge>
          </div>
        </div>
        <div className="flex gap-4 text-xs text-muted-foreground mt-1">
          <span>Avg: {avgResponseTime}ms</span>
          <span>Max: {maxResponseTime}ms</span>
        </div>
      </CardHeader>
      <CardContent className="p-0 pb-4">
        <div className="h-32 px-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={`gradient-${monitorId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid 
                strokeDasharray="3 3" 
                vertical={false} 
                stroke="hsl(var(--border))" 
                opacity={0.5}
              />
              <XAxis 
                dataKey="timestamp" 
                tickFormatter={formatTime}
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                minTickGap={30}
              />
              <YAxis 
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                width={35}
                tickFormatter={(v) => `${v}ms`}
              />
              <Tooltip 
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const point = payload[0].payload as DataPoint;
                  return (
                    <div className="bg-popover border border-border rounded-md shadow-lg p-2 text-xs">
                      <p className="font-medium">{formatTime(point.timestamp)}</p>
                      <p className="text-muted-foreground">
                        Response: <span className="font-mono">{point.responseTime}ms</span>
                      </p>
                      <p className="text-muted-foreground">
                        Status: <span className={point.status === "operational" ? "text-green-500" : "text-red-500"}>
                          {point.status}
                        </span>
                      </p>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="responseTime"
                stroke="hsl(var(--chart-1))"
                strokeWidth={2}
                fill={`url(#gradient-${monitorId})`}
                dot={false}
                animationDuration={300}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

interface LiveTimelineProps {
  events: Array<{
    id: string;
    type: string;
    title: string;
    message: string;
    timestamp: number;
    status?: string;
  }>;
}

export function LiveTimeline({ events: initialEvents }: LiveTimelineProps) {
  const [events, setEvents] = useState(initialEvents);
  const containerRef = useRef<HTMLDivElement>(null);

  useWebSocket({
    onEvent: (event) => {
      if (
        event.type === "incident:created" ||
        event.type === "incident:updated" ||
        event.type === "incident:resolved"
      ) {
        const incidentData = event.data as {
          id: string;
          title: string;
          status: string;
          message?: string;
        };

        const newEvent = {
          id: `${event.type}-${event.timestamp}`,
          type: event.type,
          title: incidentData.title,
          message: incidentData.message || `Incident ${event.type.split(":")[1]}`,
          timestamp: event.timestamp,
          status: incidentData.status,
        };

        setEvents((prev) => [newEvent, ...prev.slice(0, 49)]);
      }
    },
  });

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
  }, [events]);

  const getEventIcon = (type: string) => {
    switch (type) {
      case "incident:created": return "🔴";
      case "incident:updated": return "🟡";
      case "incident:resolved": return "🟢";
      default: return "⚪";
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-medium flex items-center gap-2">
          Live Activity
          <Badge variant="outline" className="text-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 mr-1.5 animate-pulse" />
            Real-time
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div 
          ref={containerRef}
          className="space-y-3 max-h-64 overflow-y-auto"
          data-testid="live-timeline"
        >
          {events.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              No recent activity
            </p>
          ) : (
            events.map((event) => (
              <div 
                key={event.id}
                className="flex items-start gap-3 text-sm animate-in slide-in-from-top-2 duration-300"
              >
                <span className="text-lg">{getEventIcon(event.type)}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{event.title}</p>
                  <p className="text-muted-foreground text-xs truncate">
                    {event.message}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {format(new Date(event.timestamp), "HH:mm")}
                </span>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
