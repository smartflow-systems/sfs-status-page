import { useQuery } from "@tanstack/react-query";
import { useRoute } from "wouter";
import { Loader2, AlertTriangle } from "lucide-react";
import { SystemStatusBanner } from "@/components/SystemStatusBanner";
import { ServiceListItem } from "@/components/ServiceListItem";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type PublicStatus = {
  workspace: { name: string; logoUrl: string | null; primaryColor: string | null };
  services: Array<{
    id: string;
    name: string;
    description: string | null;
    type: string;
    status: string;
    displayOrder: number | null;
  }>;
  activeIncidents: Array<{
    id: string;
    title: string;
    description: string | null;
    status: string;
    severity: string;
    createdAt: string;
    updatedAt: string;
    resolvedAt: string | null;
  }>;
  upcomingMaintenance: Array<{
    id: string;
    title: string;
    description: string | null;
    status: string;
    scheduledStart: string;
    scheduledEnd: string;
  }>;
};

function displayServiceStatus(status: string): "operational" | "degraded" | "down" {
  if (status === "down") return "down";
  if (status === "degraded") return "degraded";
  if (status === "operational") return "operational";
  return "degraded";
}

function displaySystemStatus(services: PublicStatus["services"], incidents: PublicStatus["activeIncidents"]) {
  if (services.some((service) => service.status === "down")) return "down";
  if (incidents.length > 0 || services.some((service) => service.status !== "operational")) return "degraded";
  return "operational";
}

export default function StatusPage() {
  const [matched, params] = useRoute("/status/:slug");
  const slug = matched ? params.slug : "";

  const { data, isLoading, error } = useQuery<PublicStatus, Error>({
    queryKey: ["public-status", slug],
    enabled: Boolean(slug),
    queryFn: async () => {
      const response = await fetch(`/api/public/status/${encodeURIComponent(slug)}`);
      if (!response.ok) {
        if (response.status === 404) throw new Error("This public status page could not be found.");
        throw new Error("Unable to load this status page. Please try again later.");
      }
      return response.json() as Promise<PublicStatus>;
    },
    refetchInterval: 30000,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading status page...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <Card className="max-w-md w-full">
          <CardContent className="p-8 text-center">
            <AlertTriangle className="w-12 h-12 text-destructive mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Status page unavailable</h2>
            <p className="text-muted-foreground mb-4">{error?.message || "A workspace slug is required."}</p>
            <Button onClick={() => { window.location.href = "/"; }}>Choose another workspace</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const services = [...data.services].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  const systemStatus = displaySystemStatus(services, data.activeIncidents);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-background sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            {data.workspace.logoUrl && (
              <img src={data.workspace.logoUrl} alt="" className="h-9 w-9 rounded object-contain" />
            )}
            <h1 className="text-2xl font-bold truncate">{data.workspace.name}</h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-8">
        <section className="space-y-5">
          <div className="text-center">
            <h2 className="text-4xl font-bold mb-3">System status</h2>
            <p className="text-muted-foreground">Status information refreshes automatically.</p>
          </div>
          <SystemStatusBanner status={systemStatus} />
        </section>

        <section>
          <h2 className="text-2xl font-semibold mb-5">Services</h2>
          <Card>
            <CardContent className="p-6">
              {services.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No public services configured.</p>
              ) : services.map((service) => (
                <ServiceListItem
                  key={service.id}
                  name={service.name}
                  type={service.type as "api" | "website" | "database" | "cdn"}
                  status={displayServiceStatus(service.status)}
                  uptime="—"
                  showUptimeGrid={false}
                />
              ))}
            </CardContent>
          </Card>
        </section>

        <section>
          <h2 className="text-2xl font-semibold mb-5">Current incidents</h2>
          {data.activeIncidents.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">No active incidents.</CardContent></Card>
          ) : (
            <div className="space-y-4">
              {data.activeIncidents.map((incident) => (
                <Card key={incident.id}>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle>{incident.title}</CardTitle>
                      <span className="text-sm capitalize text-muted-foreground">{incident.severity} · {incident.status}</span>
                    </div>
                  </CardHeader>
                  {incident.description && <CardContent><p className="text-sm text-muted-foreground">{incident.description}</p></CardContent>}
                </Card>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="text-2xl font-semibold mb-5">Upcoming maintenance</h2>
          {data.upcomingMaintenance.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">No upcoming maintenance.</CardContent></Card>
          ) : (
            <div className="space-y-4">
              {data.upcomingMaintenance.map((maintenance) => (
                <Card key={maintenance.id}>
                  <CardHeader><CardTitle>{maintenance.title}</CardTitle></CardHeader>
                  <CardContent className="space-y-2">
                    {maintenance.description && <p className="text-sm text-muted-foreground">{maintenance.description}</p>}
                    <p className="text-sm text-muted-foreground">
                      {new Date(maintenance.scheduledStart).toLocaleString()} – {new Date(maintenance.scheduledEnd).toLocaleString()}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-border mt-16">
        <div className="max-w-5xl mx-auto px-6 py-8 text-center text-sm text-muted-foreground">
          Public status information for {data.workspace.name}.
        </div>
      </footer>
    </div>
  );
}
