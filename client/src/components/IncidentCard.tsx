import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown, MessageSquare } from "lucide-react";
import { useState } from "react";
import { IncidentDetailDialog } from "./IncidentDetail";

type IncidentStatus = "investigating" | "identified" | "monitoring" | "resolved";

interface IncidentUpdate {
  timestamp: string;
  status: IncidentStatus;
  message: string;
}

interface IncidentCardProps {
  id?: string;
  title: string;
  affectedServices: string[];
  status: IncidentStatus;
  severity?: "minor" | "major" | "critical";
  startedAt: string;
  createdAt?: Date | null;
  resolvedAt?: Date | null;
  updates: IncidentUpdate[];
}

const statusConfig = {
  investigating: { label: "Investigating", color: "bg-status-degraded text-foreground" },
  identified: { label: "Identified", color: "bg-blue-600 text-primary-foreground" },
  monitoring: { label: "Monitoring", color: "bg-purple-600 text-primary-foreground" },
  resolved: { label: "Resolved", color: "bg-status-operational text-primary-foreground" },
};

export function IncidentCard({ id, title, affectedServices, status, severity = "major", startedAt, createdAt, resolvedAt, updates }: IncidentCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const config = statusConfig[status];

  const incidentForDetail = id ? {
    id,
    title,
    status,
    severity,
    createdAt: createdAt || new Date(),
    resolvedAt: resolvedAt || null,
    updates: updates.map((u, i) => ({
      id: `update-${i}`,
      incidentId: id,
      status: u.status,
      message: u.message,
      createdAt: new Date(u.timestamp),
    })),
    affectedServices,
  } : null;

  return (
    <Card data-testid={`card-incident-${title.toLowerCase().replace(/\s+/g, '-')}`}>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CardHeader className="pb-4">
          <CollapsibleTrigger className="w-full hover-elevate active-elevate-2 -m-6 p-6 rounded-md" data-testid={`button-toggle-incident-${title.toLowerCase().replace(/\s+/g, '-')}`}>
            <div className="flex items-start justify-between gap-4">
              <div className="text-left min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <Badge className={config.color}>{config.label}</Badge>
                  <span className="text-xs text-muted-foreground">{startedAt}</span>
                </div>
                <h3 className="text-lg font-semibold" data-testid={`text-incident-title-${title.toLowerCase().replace(/\s+/g, '-')}`}>
                  {title}
                </h3>
                <div className="flex gap-2 mt-2 flex-wrap">
                  {affectedServices.map((service) => (
                    <Badge key={service} variant="secondary" className="text-xs">
                      {service}
                    </Badge>
                  ))}
                </div>
              </div>
              <ChevronDown className={`w-5 h-5 transition-transform shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
            </div>
          </CollapsibleTrigger>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="pt-0">
            <div className="space-y-4">
              <div className="border-l-2 border-border pl-4 space-y-4">
                {updates.map((update, i) => (
                  <div key={i} className="relative">
                    <div className="absolute -left-[1.3rem] w-2 h-2 rounded-full bg-primary" />
                    <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-1">
                      {update.timestamp}
                    </div>
                    <div className="text-sm font-semibold mb-1">{statusConfig[update.status].label}</div>
                    <p className="text-sm text-muted-foreground">{update.message}</p>
                  </div>
                ))}
              </div>
              {incidentForDetail && (
                <div className="pt-2">
                  <IncidentDetailDialog
                    incident={incidentForDetail}
                    trigger={
                      <Button variant="outline" size="sm" data-testid={`button-view-details-${id}`}>
                        <MessageSquare className="w-4 h-4 mr-2" />
                        View Details & Notes
                      </Button>
                    }
                  />
                </div>
              )}
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
