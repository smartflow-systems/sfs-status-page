import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ServiceDependencyGraph } from "./ServiceDependencyGraph";
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  Legend,
} from "recharts";
import { format } from "date-fns";
import { TrendingUp, TrendingDown, Clock, CheckCircle, XCircle, Download, Activity } from "lucide-react";

interface MonitorAnalytics {
  monitorId: string;
  monitorName: string;
  uptimePercentage: string;
  avgResponseTime: number;
  p95ResponseTime: number;
  p99ResponseTime: number;
  minResponseTime: number;
  maxResponseTime: number;
  totalChecks: number;
  successfulChecks: number;
  failedChecks: number;
}

interface AnalyticsData {
  period: string;
  overallUptime: string;
  monitors: MonitorAnalytics[];
}

interface TrendData {
  timestamp: string;
  avgResponseTime: number;
  uptimePercentage: string;
  checks: number;
}

export function AnalyticsDashboard() {
  const { data: analytics, isLoading: analyticsLoading } = useQuery<AnalyticsData>({
    queryKey: ["/api/analytics/uptime", { days: 30 }],
  });

  const handleDownloadReport = async (days: number) => {
    window.open(`/api/reports/download?days=${days}`, "_blank");
  };

  if (analyticsLoading) {
    return (
      <div className="space-y-6">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="animate-pulse">
            <CardContent className="h-32" />
          </Card>
        ))}
      </div>
    );
  }

  const overallUptime = parseFloat(analytics?.overallUptime || "100");
  const uptimeTrend = overallUptime >= 99.9 ? "up" : overallUptime >= 99 ? "stable" : "down";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-bold">Analytics & SLA</h2>
          <p className="text-muted-foreground text-sm">
            Performance metrics and uptime tracking
          </p>
        </div>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => handleDownloadReport(7)}
            data-testid="button-download-7d"
          >
            <Download className="w-4 h-4 mr-2" />
            7 Days
          </Button>
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => handleDownloadReport(30)}
            data-testid="button-download-30d"
          >
            <Download className="w-4 h-4 mr-2" />
            30 Days
          </Button>
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => handleDownloadReport(90)}
            data-testid="button-download-90d"
          >
            <Download className="w-4 h-4 mr-2" />
            90 Days
          </Button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Overall Uptime
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <span className="text-3xl font-bold" data-testid="text-overall-uptime">
                {analytics?.overallUptime || "100.00"}%
              </span>
              {uptimeTrend === "up" && <TrendingUp className="w-5 h-5 text-green-500" />}
              {uptimeTrend === "down" && <TrendingDown className="w-5 h-5 text-red-500" />}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {analytics?.period || "30 days"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Avg Response Time
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-muted-foreground" />
              <span className="text-3xl font-bold" data-testid="text-avg-response">
                {analytics?.monitors?.length 
                  ? Math.round(analytics.monitors.reduce((a, m) => a + m.avgResponseTime, 0) / analytics.monitors.length)
                  : 0}ms
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Across all services
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Checks
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-muted-foreground" />
              <span className="text-3xl font-bold" data-testid="text-total-checks">
                {analytics?.monitors?.reduce((a, m) => a + m.totalChecks, 0).toLocaleString() || "0"}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Health checks performed
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Success Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-green-500" />
              <span className="text-3xl font-bold text-green-500" data-testid="text-success-rate">
                {analytics?.monitors?.length
                  ? (
                      (analytics.monitors.reduce((a, m) => a + m.successfulChecks, 0) /
                        analytics.monitors.reduce((a, m) => a + m.totalChecks, 0)) *
                      100
                    ).toFixed(1)
                  : "100"}%
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Successful health checks
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Service Performance</CardTitle>
          <CardDescription>
            Response time percentiles and uptime for each service
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3 px-4 font-medium">Service</th>
                  <th className="text-right py-3 px-4 font-medium">Uptime</th>
                  <th className="text-right py-3 px-4 font-medium">Avg</th>
                  <th className="text-right py-3 px-4 font-medium">P95</th>
                  <th className="text-right py-3 px-4 font-medium">P99</th>
                  <th className="text-right py-3 px-4 font-medium">Checks</th>
                  <th className="text-right py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {analytics?.monitors?.map((monitor) => (
                  <tr 
                    key={monitor.monitorId} 
                    className="border-b hover-elevate"
                    data-testid={`row-monitor-${monitor.monitorId}`}
                  >
                    <td className="py-3 px-4 font-medium">{monitor.monitorName}</td>
                    <td className="text-right py-3 px-4 tabular-nums">
                      <Badge 
                        variant={parseFloat(monitor.uptimePercentage) >= 99.9 ? "default" : "destructive"}
                      >
                        {monitor.uptimePercentage}%
                      </Badge>
                    </td>
                    <td className="text-right py-3 px-4 tabular-nums">{monitor.avgResponseTime}ms</td>
                    <td className="text-right py-3 px-4 tabular-nums">{monitor.p95ResponseTime}ms</td>
                    <td className="text-right py-3 px-4 tabular-nums">{monitor.p99ResponseTime}ms</td>
                    <td className="text-right py-3 px-4 tabular-nums">{monitor.totalChecks.toLocaleString()}</td>
                    <td className="text-right py-3 px-4">
                      {monitor.failedChecks === 0 ? (
                        <CheckCircle className="w-4 h-4 text-green-500 ml-auto" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-500 ml-auto" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Response Time Distribution</CardTitle>
          <CardDescription>
            Average response times across all monitored services
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics?.monitors || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis 
                  dataKey="monitorName" 
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis 
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${v}ms`}
                />
                <Tooltip 
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const data = payload[0].payload as MonitorAnalytics;
                    return (
                      <div className="bg-popover border border-border rounded-md shadow-lg p-3 text-sm">
                        <p className="font-medium">{data.monitorName}</p>
                        <div className="mt-2 space-y-1 text-muted-foreground">
                          <p>Avg: <span className="font-mono">{data.avgResponseTime}ms</span></p>
                          <p>P95: <span className="font-mono">{data.p95ResponseTime}ms</span></p>
                          <p>P99: <span className="font-mono">{data.p99ResponseTime}ms</span></p>
                          <p>Min: <span className="font-mono">{data.minResponseTime}ms</span></p>
                          <p>Max: <span className="font-mono">{data.maxResponseTime}ms</span></p>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar 
                  dataKey="avgResponseTime" 
                  fill="hsl(var(--chart-1))" 
                  radius={[4, 4, 0, 0]}
                  name="Avg Response Time"
                />
                <Bar 
                  dataKey="p95ResponseTime" 
                  fill="hsl(var(--chart-2))" 
                  radius={[4, 4, 0, 0]}
                  name="P95"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <ServiceDependencyGraph />
    </div>
  );
}

interface ServiceTrendChartProps {
  monitorId: string;
  monitorName: string;
}

export function ServiceTrendChart({ monitorId, monitorName }: ServiceTrendChartProps) {
  const { data: trends, isLoading } = useQuery<TrendData[]>({
    queryKey: ["/api/analytics/trends", { monitorId, days: 7 }],
  });

  if (isLoading) {
    return (
      <Card className="animate-pulse">
        <CardContent className="h-48" />
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{monitorName} - 7 Day Trend</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trends || []}>
              <defs>
                <linearGradient id={`gradient-${monitorId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
              <XAxis 
                dataKey="timestamp" 
                tickFormatter={(v) => format(new Date(v), "MM/dd")}
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis 
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${v}ms`}
              />
              <Tooltip 
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const data = payload[0].payload as TrendData;
                  return (
                    <div className="bg-popover border border-border rounded-md shadow-lg p-2 text-xs">
                      <p className="font-medium">{format(new Date(data.timestamp), "MMM d, HH:mm")}</p>
                      <p className="text-muted-foreground">
                        Response: <span className="font-mono">{data.avgResponseTime}ms</span>
                      </p>
                      <p className="text-muted-foreground">
                        Uptime: <span className="font-mono">{data.uptimePercentage}%</span>
                      </p>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="avgResponseTime"
                stroke="hsl(var(--chart-1))"
                strokeWidth={2}
                fill={`url(#gradient-${monitorId})`}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
