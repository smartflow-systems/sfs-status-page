import { useState, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { SystemStatusBanner } from "@/components/SystemStatusBanner";
import { ServiceListItem } from "@/components/ServiceListItem";
import { IncidentCard } from "@/components/IncidentCard";
import { LiveIndicator } from "@/components/LiveIndicator";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Bell, CheckCircle } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { useWebSocket } from "@/hooks/useWebSocket";
import type { Monitor, Incident, IncidentUpdate } from "@shared/schema";

interface IncidentWithDetails extends Incident {
  updates: IncidentUpdate[];
  affectedServices: string[];
}

interface StatusData {
  overallStatus: "operational" | "degraded" | "down";
  totalServices: number;
  activeIncidents: number;
  averageUptime: string;
}

export default function StatusPage() {
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const { toast } = useToast();

  const handleWebSocketEvent = useCallback((event: any) => {
    if (event.type === "monitor:ping" || event.type === "monitor:status") {
      queryClient.invalidateQueries({ queryKey: ["/api/monitors"] });
      queryClient.invalidateQueries({ queryKey: ["/api/status"] });
    }
    if (event.type.startsWith("incident:")) {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
    }
  }, []);

  const { isConnected } = useWebSocket({
    onEvent: handleWebSocketEvent,
  });

  const { data: monitors, isLoading: monitorsLoading } = useQuery<Monitor[]>({
    queryKey: ["/api/monitors"],
  });

  const { data: incidents, isLoading: incidentsLoading } = useQuery<IncidentWithDetails[]>({
    queryKey: ["/api/incidents"],
  });

  const { data: status } = useQuery<StatusData>({
    queryKey: ["/api/status"],
    refetchInterval: 30000,
  });

  const subscribeMutation = useMutation({
    mutationFn: async (email: string) => {
      return apiRequest("POST", "/api/subscribers", { email });
    },
    onSuccess: () => {
      setSubscribed(true);
      toast({
        title: "Subscribed!",
        description: "You'll receive notifications about status updates.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to subscribe. Please try again.",
        variant: "destructive",
      });
    },
  });

  const recentIncidents = incidents?.slice(0, 5) || [];

  const uptimeStats = [
    { period: "7 days", uptime: status?.averageUptime ? `${status.averageUptime}%` : "99.95%" },
    { period: "30 days", uptime: status?.averageUptime ? `${status.averageUptime}%` : "99.87%" },
    { period: "90 days", uptime: status?.averageUptime ? `${status.averageUptime}%` : "99.92%" },
  ];

  const formatTimestamp = (date: Date | string | null) => {
    if (!date) return "Unknown";
    const d = new Date(date);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes} minutes ago`;
    if (hours < 24) return `${hours} hours ago`;
    if (days === 1) return "Yesterday";
    return `${days} days ago`;
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-background sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <h1 className="text-2xl font-bold">Status Monitor</h1>
              <LiveIndicator isConnected={isConnected} />
            </div>
            <div className="flex items-center gap-2">
              <Link href="/dashboard">
                <Button variant="outline" size="sm" data-testid="link-dashboard">
                  Dashboard
                </Button>
              </Link>
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-8">
        <section className="min-h-[40vh] flex flex-col justify-center">
          <div className="text-center mb-8">
            <h2 className="text-4xl font-bold mb-4">System Status</h2>
            <p className="text-muted-foreground">
              Last updated: Just now
            </p>
          </div>
          <SystemStatusBanner status={status?.overallStatus || "operational"} />
          <div className="mt-6 flex justify-center">
            {subscribed ? (
              <div className="flex items-center gap-2 text-green-500">
                <CheckCircle className="w-5 h-5" />
                <span>Subscribed to updates</span>
              </div>
            ) : (
              <form 
                className="flex gap-3 flex-wrap justify-center"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (email) subscribeMutation.mutate(email);
                }}
              >
                <Input
                  type="email"
                  placeholder="your@email.com"
                  className="w-64"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  data-testid="input-subscribe-email"
                />
                <Button 
                  type="submit"
                  disabled={subscribeMutation.isPending}
                  data-testid="button-subscribe"
                >
                  <Bell className="w-4 h-4 mr-2" />
                  {subscribeMutation.isPending ? "Subscribing..." : "Subscribe to Updates"}
                </Button>
              </form>
            )}
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-semibold mb-6">Services</h2>
          <Card>
            <CardContent className="p-6">
              {monitorsLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="py-4 border-b border-border last:border-0">
                      <div className="flex items-center justify-between mb-3">
                        <Skeleton className="h-6 w-40" />
                        <Skeleton className="h-6 w-24" />
                      </div>
                      <Skeleton className="h-6 w-full" />
                    </div>
                  ))}
                </div>
              ) : monitors && monitors.length > 0 ? (
                monitors.map((monitor) => (
                  <ServiceListItem
                    key={monitor.id}
                    name={monitor.name}
                    type={monitor.type as "api" | "website" | "database" | "cdn"}
                    status={monitor.status as "operational" | "degraded" | "down"}
                    uptime={monitor.uptime || "100.0"}
                  />
                ))
              ) : (
                <div className="py-12 text-center">
                  <p className="text-muted-foreground">No services configured yet.</p>
                  <Link href="/dashboard">
                    <Button variant="outline" className="mt-4">
                      Add Services in Dashboard
                    </Button>
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        <section>
          <h2 className="text-2xl font-semibold mb-6">Recent Incidents</h2>
          <div className="space-y-4">
            {incidentsLoading ? (
              [1, 2].map((i) => (
                <Card key={i}>
                  <CardContent className="p-6">
                    <Skeleton className="h-6 w-48 mb-2" />
                    <Skeleton className="h-4 w-full" />
                  </CardContent>
                </Card>
              ))
            ) : recentIncidents.length > 0 ? (
              recentIncidents.map((incident) => (
                <IncidentCard
                  key={incident.id}
                  title={incident.title}
                  affectedServices={incident.affectedServices}
                  status={incident.status as "investigating" | "identified" | "monitoring" | "resolved"}
                  startedAt={formatTimestamp(incident.createdAt)}
                  updates={incident.updates.map((u) => ({
                    timestamp: formatTimestamp(u.createdAt),
                    status: u.status as "investigating" | "identified" | "monitoring" | "resolved",
                    message: u.message,
                  }))}
                />
              ))
            ) : (
              <Card>
                <CardContent className="p-12 text-center">
                  <p className="text-muted-foreground">No recent incidents</p>
                </CardContent>
              </Card>
            )}
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-semibold mb-6">Uptime Statistics</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {uptimeStats.map((stat) => (
              <Card key={stat.period}>
                <CardHeader>
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {stat.period}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold tabular-nums" data-testid={`text-uptime-${stat.period.replace(/\s+/g, '-')}`}>
                    {stat.uptime}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border mt-16">
        <div className="max-w-5xl mx-auto px-6 py-8">
          <p className="text-sm text-muted-foreground text-center">
            © 2024 Status Monitor. All systems monitored in real-time.
          </p>
        </div>
      </footer>
    </div>
  );
}
