import { useState, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SystemStatusBanner } from "@/components/SystemStatusBanner";
import { ServiceCard } from "@/components/ServiceCard";
import { MetricCard } from "@/components/MetricCard";
import { IncidentCard } from "@/components/IncidentCard";
import { AddServiceDialog } from "@/components/AddServiceDialog";
import { CreateIncidentDialog } from "@/components/CreateIncidentDialog";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LiveIndicator } from "@/components/LiveIndicator";
import { RealtimeChart, LiveTimeline } from "@/components/RealtimeChart";
import { AnalyticsDashboard } from "@/components/AnalyticsDashboard";
import { SettingsPanel } from "@/components/SettingsPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Activity, AlertTriangle, TrendingUp, Search, Eye, RefreshCw, BarChart3, Rss, Code, Settings } from "lucide-react";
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

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const { toast } = useToast();

  const handleWebSocketEvent = useCallback((event: any) => {
    if (event.type === "monitor:ping" || event.type === "monitor:status") {
      queryClient.invalidateQueries({ queryKey: ["/api/monitors"] });
      queryClient.invalidateQueries({ queryKey: ["/api/status"] });
    }
    if (event.type.startsWith("incident:")) {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/status"] });
    }
  }, []);

  const { isConnected } = useWebSocket({
    onEvent: handleWebSocketEvent,
  });

  const { data: monitors, isLoading: monitorsLoading } = useQuery<Monitor[]>({
    queryKey: ["/api/monitors"],
    refetchInterval: 30000,
  });

  const { data: incidents, isLoading: incidentsLoading } = useQuery<IncidentWithDetails[]>({
    queryKey: ["/api/incidents"],
    refetchInterval: 30000,
  });

  const { data: status, isLoading: statusLoading } = useQuery<StatusData>({
    queryKey: ["/api/status"],
    refetchInterval: 30000,
  });

  const addMonitorMutation = useMutation({
    mutationFn: async (monitor: { name: string; url: string; type: string; interval: string }) => {
      return apiRequest("POST", "/api/monitors", {
        name: monitor.name,
        url: monitor.url,
        type: monitor.type,
        interval: parseInt(monitor.interval),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/monitors"] });
      queryClient.invalidateQueries({ queryKey: ["/api/status"] });
      toast({
        title: "Service added",
        description: "The service has been added and monitoring has started.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add service. Please try again.",
        variant: "destructive",
      });
    },
  });

  const createIncidentMutation = useMutation({
    mutationFn: async (incident: {
      title: string;
      severity: string;
      affectedService: string;
      description: string;
    }) => {
      return apiRequest("POST", "/api/incidents", {
        title: incident.title,
        severity: incident.severity,
        status: "investigating",
        message: incident.description,
        affectedMonitorIds: incident.affectedService ? [incident.affectedService] : [],
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/status"] });
      toast({
        title: "Incident created",
        description: "The incident has been created and stakeholders will be notified.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create incident. Please try again.",
        variant: "destructive",
      });
    },
  });

  const checkMonitorMutation = useMutation({
    mutationFn: async (monitorId: string) => {
      return apiRequest("POST", `/api/monitors/${monitorId}/check`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/monitors"] });
      queryClient.invalidateQueries({ queryKey: ["/api/status"] });
      toast({
        title: "Health check complete",
        description: "The service status has been updated.",
      });
    },
  });

  const filteredServices = (monitors || []).filter((service) => {
    const matchesSearch = service.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || service.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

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
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <h1 className="text-2xl font-bold">Dashboard</h1>
              <LiveIndicator isConnected={isConnected} />
            </div>
            <div className="flex items-center gap-3">
              <Link href="/" data-testid="link-status-page">
                <Button variant="outline" size="sm">
                  <Eye className="w-4 h-4 mr-2" />
                  View Status Page
                </Button>
              </Link>
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList data-testid="tabs-dashboard">
            <TabsTrigger value="overview" data-testid="tab-overview">Overview</TabsTrigger>
            <TabsTrigger value="services" data-testid="tab-services">Services</TabsTrigger>
            <TabsTrigger value="incidents" data-testid="tab-incidents">Incidents</TabsTrigger>
            <TabsTrigger value="analytics" data-testid="tab-analytics">
              <BarChart3 className="w-4 h-4 mr-1" />
              Analytics
            </TabsTrigger>
            <TabsTrigger value="settings" data-testid="tab-settings">
              <Settings className="w-4 h-4 mr-1" />
              Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6 mt-6">
            {statusLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : (
              <SystemStatusBanner status={status?.overallStatus || "operational"} />
            )}

            <div className="grid gap-6 md:grid-cols-3">
              {statusLoading ? (
                [1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)
              ) : (
                <>
                  <MetricCard
                    title="Total Services"
                    value={status?.totalServices || 0}
                    icon={Activity}
                    description="Monitored endpoints"
                  />
                  <MetricCard
                    title="Active Incidents"
                    value={status?.activeIncidents || 0}
                    icon={AlertTriangle}
                    description="Currently investigating"
                  />
                  <MetricCard
                    title="Average Uptime"
                    value={`${status?.averageUptime || "100.0"}%`}
                    icon={TrendingUp}
                    description="Last 30 days"
                  />
                </>
              )}
            </div>

            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Services Overview</h2>
              <AddServiceDialog onAdd={(service) => addMonitorMutation.mutate(service)} />
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {monitorsLoading ? (
                [1, 2, 3].map((i) => <Skeleton key={i} className="h-48" />)
              ) : monitors && monitors.length > 0 ? (
                monitors.map((monitor) => (
                  <ServiceCard
                    key={monitor.id}
                    name={monitor.name}
                    type={monitor.type as "api" | "website" | "database" | "cdn"}
                    status={monitor.status as "operational" | "degraded" | "down"}
                    uptime={monitor.uptime || "100.0"}
                    responseTime={monitor.responseTime || 0}
                    onClick={() => checkMonitorMutation.mutate(monitor.id)}
                  />
                ))
              ) : (
                <Card className="col-span-full">
                  <CardContent className="p-12 text-center">
                    <p className="text-muted-foreground mb-4">No services configured yet</p>
                    <AddServiceDialog onAdd={(service) => addMonitorMutation.mutate(service)} />
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          <TabsContent value="services" className="space-y-6 mt-6">
            <div className="flex items-center gap-4 flex-wrap">
              <div className="relative flex-1 min-w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search services..."
                  className="pl-9"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  data-testid="input-search-services"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40" data-testid="select-status-filter">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="operational">Operational</SelectItem>
                  <SelectItem value="degraded">Degraded</SelectItem>
                  <SelectItem value="down">Down</SelectItem>
                </SelectContent>
              </Select>
              <AddServiceDialog onAdd={(service) => addMonitorMutation.mutate(service)} />
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {monitorsLoading ? (
                [1, 2, 3].map((i) => <Skeleton key={i} className="h-48" />)
              ) : filteredServices.length > 0 ? (
                filteredServices.map((monitor) => (
                  <ServiceCard
                    key={monitor.id}
                    name={monitor.name}
                    type={monitor.type as "api" | "website" | "database" | "cdn"}
                    status={monitor.status as "operational" | "degraded" | "down"}
                    uptime={monitor.uptime || "100.0"}
                    responseTime={monitor.responseTime || 0}
                    onClick={() => checkMonitorMutation.mutate(monitor.id)}
                  />
                ))
              ) : (
                <Card className="col-span-full">
                  <CardContent className="p-12 text-center">
                    <p className="text-muted-foreground">No services match your filters</p>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          <TabsContent value="incidents" className="space-y-6 mt-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Incident Management</h2>
              <CreateIncidentDialog onCreateIncident={(incident) => createIncidentMutation.mutate(incident)} />
            </div>

            <div className="space-y-4">
              {incidentsLoading ? (
                [1, 2].map((i) => <Skeleton key={i} className="h-32" />)
              ) : incidents && incidents.length > 0 ? (
                incidents.map((incident) => (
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
                    <p className="text-muted-foreground">No incidents to display</p>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          <TabsContent value="analytics" className="space-y-6 mt-6">
            <AnalyticsDashboard />
            
            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardContent className="p-6">
                  <h3 className="font-medium mb-4">Embed Status Badge</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Add this badge to your website to show your current status:
                  </p>
                  <div className="bg-muted p-4 rounded-md">
                    <img 
                      src="/api/public/badge" 
                      alt="Status Badge" 
                      className="mb-4"
                      data-testid="img-status-badge"
                    />
                    <code className="text-xs block overflow-x-auto">
                      {`<img src="${window.location.origin}/api/public/badge" alt="Status" />`}
                    </code>
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardContent className="p-6">
                  <h3 className="font-medium mb-4">RSS Feed</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Subscribe to incident updates via RSS:
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => window.open("/api/public/rss", "_blank")}
                      data-testid="button-rss-feed"
                    >
                      <Rss className="w-4 h-4 mr-2" />
                      View RSS Feed
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => window.open("/api/public/status", "_blank")}
                      data-testid="button-json-api"
                    >
                      <Code className="w-4 h-4 mr-2" />
                      JSON API
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="settings" className="space-y-6 mt-6">
            <SettingsPanel />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
