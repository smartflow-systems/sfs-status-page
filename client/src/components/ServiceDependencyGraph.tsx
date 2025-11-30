import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { 
  GitBranch, 
  Plus, 
  Trash2,
  ArrowRight,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Network,
} from "lucide-react";
import type { Monitor, ServiceDependency } from "@shared/schema";

interface EnrichedDependency extends ServiceDependency {
  parentName: string;
  childName: string;
  parentStatus: string;
  childStatus: string;
}

export function ServiceDependencyGraph() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [parentId, setParentId] = useState("");
  const [childId, setChildId] = useState("");
  const [dependencyType, setDependencyType] = useState("requires");

  const { data: monitors = [] } = useQuery<Monitor[]>({
    queryKey: ["/api/monitors"],
  });

  const { data: dependencies = [], isLoading } = useQuery<EnrichedDependency[]>({
    queryKey: ["/api/dependencies"],
  });

  const createMutation = useMutation({
    mutationFn: async (data: { parentId: string; childId: string; dependencyType: string }) => {
      return apiRequest("POST", "/api/dependencies", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/dependencies"] });
      setOpen(false);
      setParentId("");
      setChildId("");
      toast({ title: "Dependency created" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/dependencies/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/dependencies"] });
      toast({ title: "Dependency removed" });
    },
  });

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "operational":
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case "degraded":
        return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
      case "down":
        return <XCircle className="w-4 h-4 text-red-500" />;
      default:
        return <CheckCircle className="w-4 h-4 text-muted-foreground" />;
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "operational":
        return "bg-green-500/20 text-green-400 border-green-500/30";
      case "degraded":
        return "bg-yellow-500/20 text-yellow-400 border-yellow-500/30";
      case "down":
        return "bg-red-500/20 text-red-400 border-red-500/30";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  const getDependentServices = (monitorId: string): EnrichedDependency[] => {
    return dependencies.filter(d => d.parentId === monitorId);
  };

  const getUpstreamServices = (monitorId: string): EnrichedDependency[] => {
    return dependencies.filter(d => d.childId === monitorId);
  };

  const findAffectedDownstream = (monitorId: string, visited = new Set<string>()): string[] => {
    if (visited.has(monitorId)) return [];
    visited.add(monitorId);
    
    const affected: string[] = [];
    const directDependents = getDependentServices(monitorId);
    
    for (const dep of directDependents) {
      affected.push(dep.childId);
      affected.push(...findAffectedDownstream(dep.childId, visited));
    }
    
    return affected;
  };

  const downMonitors = monitors.filter(m => m.status === "down");
  const potentiallyAffected = new Set<string>();
  
  downMonitors.forEach(m => {
    const affected = findAffectedDownstream(m.id);
    affected.forEach(id => potentiallyAffected.add(id));
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Network className="w-5 h-5" />
            Service Dependencies
          </CardTitle>
          <CardDescription>
            Map relationships between services to understand impact chains
          </CardDescription>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" data-testid="button-add-dependency">
              <Plus className="w-4 h-4 mr-2" />
              Add Dependency
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Service Dependency</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Parent Service (depended upon)</Label>
                <Select value={parentId} onValueChange={setParentId}>
                  <SelectTrigger data-testid="select-parent-service">
                    <SelectValue placeholder="Select service" />
                  </SelectTrigger>
                  <SelectContent>
                    {monitors.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex justify-center">
                <ArrowRight className="w-6 h-6 text-muted-foreground" />
              </div>
              <div className="space-y-2">
                <Label>Child Service (dependent)</Label>
                <Select value={childId} onValueChange={setChildId}>
                  <SelectTrigger data-testid="select-child-service">
                    <SelectValue placeholder="Select service" />
                  </SelectTrigger>
                  <SelectContent>
                    {monitors.filter(m => m.id !== parentId).map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Dependency Type</Label>
                <Select value={dependencyType} onValueChange={setDependencyType}>
                  <SelectTrigger data-testid="select-dependency-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="requires">Requires (hard dependency)</SelectItem>
                    <SelectItem value="uses">Uses (soft dependency)</SelectItem>
                    <SelectItem value="optional">Optional</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={() => createMutation.mutate({ parentId, childId, dependencyType })}
                disabled={createMutation.isPending || !parentId || !childId}
                data-testid="button-create-dependency"
              >
                {createMutation.isPending ? "Creating..." : "Add Dependency"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-muted-foreground">Loading...</div>
        ) : dependencies.length === 0 ? (
          <div className="text-center text-muted-foreground py-8">
            <GitBranch className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No service dependencies configured</p>
            <p className="text-sm mt-2">
              Map how your services depend on each other to understand outage impact
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {potentiallyAffected.size > 0 && (
              <div className="p-4 border border-yellow-500/30 bg-yellow-500/10 rounded-md">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="w-5 h-5 text-yellow-500" />
                  <span className="font-medium text-yellow-500">
                    Potential Cascade Impact
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mb-2">
                  The following services may be affected by current outages:
                </p>
                <div className="flex gap-2 flex-wrap">
                  {Array.from(potentiallyAffected).map(id => {
                    const monitor = monitors.find(m => m.id === id);
                    return monitor ? (
                      <Badge key={id} className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
                        {monitor.name}
                      </Badge>
                    ) : null;
                  })}
                </div>
              </div>
            )}

            <div className="space-y-3">
              {dependencies.map((dep) => (
                <div
                  key={dep.id}
                  className="flex items-center justify-between p-3 border border-border rounded-md"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      {getStatusIcon(dep.parentStatus)}
                      <span className="font-medium">{dep.parentName}</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground" />
                    <div className="flex items-center gap-2">
                      {getStatusIcon(dep.childStatus)}
                      <span className="font-medium">{dep.childName}</span>
                    </div>
                    <Badge variant="outline" className="text-xs ml-2">
                      {dep.dependencyType}
                    </Badge>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => deleteMutation.mutate(dep.id)}
                    data-testid={`button-delete-dependency-${dep.id}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="mt-8">
              <h4 className="font-medium mb-4">Service Overview</h4>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {monitors.map((monitor) => {
                  const upstream = getUpstreamServices(monitor.id);
                  const downstream = getDependentServices(monitor.id);
                  const isAffected = potentiallyAffected.has(monitor.id);
                  
                  return (
                    <div
                      key={monitor.id}
                      className={`p-4 border rounded-md ${
                        isAffected ? "border-yellow-500/50 bg-yellow-500/5" : "border-border"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-3">
                        {getStatusIcon(monitor.status)}
                        <span className="font-medium">{monitor.name}</span>
                        <Badge className={`ml-auto ${getStatusBadgeClass(monitor.status)}`}>
                          {monitor.status}
                        </Badge>
                      </div>
                      <div className="text-xs space-y-2 text-muted-foreground">
                        {upstream.length > 0 && (
                          <div>
                            <span className="font-medium">Depends on:</span>{" "}
                            {upstream.map(d => d.parentName).join(", ")}
                          </div>
                        )}
                        {downstream.length > 0 && (
                          <div>
                            <span className="font-medium">Depended by:</span>{" "}
                            {downstream.map(d => d.childName).join(", ")}
                          </div>
                        )}
                        {upstream.length === 0 && downstream.length === 0 && (
                          <div className="italic">No dependencies</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
