import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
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
import { useToast } from "@/hooks/use-toast";
import { 
  Calendar, 
  Clock, 
  Wrench, 
  FileText, 
  Webhook, 
  Plus, 
  Trash2,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Palette,
  Settings2,
} from "lucide-react";
import { format } from "date-fns";
import type { Monitor, MaintenanceWindow, IncidentTemplate, Webhook as WebhookType } from "@shared/schema";

interface MaintenanceWindowWithMonitors extends MaintenanceWindow {
  affectedMonitors: string[];
  affectedMonitorIds: string[];
}

interface WebhookDisplay extends WebhookType {
  secret: string | null;
}

export function SettingsPanel() {
  const { toast } = useToast();
  const [activeSection, setActiveSection] = useState<"maintenance" | "templates" | "webhooks" | "appearance">("maintenance");
  
  const { data: monitors } = useQuery<Monitor[]>({
    queryKey: ["/api/monitors"],
  });

  const { data: maintenanceWindows, isLoading: maintenanceLoading } = useQuery<MaintenanceWindowWithMonitors[]>({
    queryKey: ["/api/maintenance"],
  });

  const { data: templates, isLoading: templatesLoading } = useQuery<IncidentTemplate[]>({
    queryKey: ["/api/templates"],
  });

  const { data: webhooks, isLoading: webhooksLoading } = useQuery<WebhookDisplay[]>({
    queryKey: ["/api/webhooks"],
  });

  const { data: statusPageSettings } = useQuery({
    queryKey: ["/api/settings/status-page"],
  });

  return (
    <div className="space-y-6">
      <div className="flex gap-2 flex-wrap">
        <Button
          variant={activeSection === "maintenance" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveSection("maintenance")}
          data-testid="button-settings-maintenance"
        >
          <Wrench className="w-4 h-4 mr-2" />
          Maintenance Windows
        </Button>
        <Button
          variant={activeSection === "templates" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveSection("templates")}
          data-testid="button-settings-templates"
        >
          <FileText className="w-4 h-4 mr-2" />
          Incident Templates
        </Button>
        <Button
          variant={activeSection === "webhooks" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveSection("webhooks")}
          data-testid="button-settings-webhooks"
        >
          <Webhook className="w-4 h-4 mr-2" />
          Webhooks
        </Button>
        <Button
          variant={activeSection === "appearance" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveSection("appearance")}
          data-testid="button-settings-appearance"
        >
          <Palette className="w-4 h-4 mr-2" />
          Appearance
        </Button>
      </div>

      {activeSection === "maintenance" && (
        <MaintenanceSection 
          windows={maintenanceWindows || []} 
          monitors={monitors || []}
          isLoading={maintenanceLoading}
        />
      )}
      {activeSection === "templates" && (
        <TemplatesSection 
          templates={templates || []} 
          isLoading={templatesLoading}
        />
      )}
      {activeSection === "webhooks" && (
        <WebhooksSection 
          webhooks={webhooks || []} 
          isLoading={webhooksLoading}
        />
      )}
      {activeSection === "appearance" && (
        <AppearanceSection settings={statusPageSettings} />
      )}
    </div>
  );
}

function MaintenanceSection({ 
  windows, 
  monitors,
  isLoading 
}: { 
  windows: MaintenanceWindowWithMonitors[]; 
  monitors: Monitor[];
  isLoading: boolean;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    startTime: "",
    endTime: "",
    monitorIds: [] as string[],
  });

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      return apiRequest("POST", "/api/maintenance", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance"] });
      setOpen(false);
      setFormData({ title: "", description: "", startTime: "", endTime: "", monitorIds: [] });
      toast({ title: "Maintenance window scheduled" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/maintenance/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/maintenance"] });
      toast({ title: "Maintenance window deleted" });
    },
  });

  const getStatusBadge = (status: string, startTime: Date, endTime: Date) => {
    const now = new Date();
    const start = new Date(startTime);
    const end = new Date(endTime);
    
    if (now >= start && now <= end) {
      return <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">In Progress</Badge>;
    } else if (now < start) {
      return <Badge className="bg-blue-500/20 text-blue-400 border-blue-500/30">Scheduled</Badge>;
    } else {
      return <Badge className="bg-muted text-muted-foreground">Completed</Badge>;
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Wrench className="w-5 h-5" />
            Maintenance Windows
          </CardTitle>
          <CardDescription>
            Schedule planned maintenance to inform users
          </CardDescription>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" data-testid="button-add-maintenance">
              <Plus className="w-4 h-4 mr-2" />
              Schedule Maintenance
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Schedule Maintenance Window</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="maintenance-title">Title</Label>
                <Input
                  id="maintenance-title"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Database maintenance"
                  data-testid="input-maintenance-title"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="maintenance-description">Description</Label>
                <Textarea
                  id="maintenance-description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Describe what maintenance will be performed..."
                  data-testid="input-maintenance-description"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="maintenance-start">Start Time</Label>
                  <Input
                    id="maintenance-start"
                    type="datetime-local"
                    value={formData.startTime}
                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                    data-testid="input-maintenance-start"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="maintenance-end">End Time</Label>
                  <Input
                    id="maintenance-end"
                    type="datetime-local"
                    value={formData.endTime}
                    onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                    data-testid="input-maintenance-end"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Affected Services (optional)</Label>
                <div className="flex flex-wrap gap-2">
                  {monitors.map((monitor) => (
                    <Badge
                      key={monitor.id}
                      className={`cursor-pointer ${
                        formData.monitorIds.includes(monitor.id)
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted hover-elevate"
                      }`}
                      onClick={() => {
                        setFormData({
                          ...formData,
                          monitorIds: formData.monitorIds.includes(monitor.id)
                            ? formData.monitorIds.filter(id => id !== monitor.id)
                            : [...formData.monitorIds, monitor.id]
                        });
                      }}
                    >
                      {monitor.name}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={() => createMutation.mutate(formData)}
                disabled={createMutation.isPending || !formData.title || !formData.startTime || !formData.endTime}
                data-testid="button-create-maintenance"
              >
                {createMutation.isPending ? "Scheduling..." : "Schedule Maintenance"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-muted-foreground">Loading...</div>
        ) : windows.length === 0 ? (
          <div className="text-center text-muted-foreground py-8">
            No maintenance windows scheduled
          </div>
        ) : (
          <div className="space-y-4">
            {windows.map((window) => (
              <div
                key={window.id}
                className="flex items-start justify-between p-4 border border-border rounded-md"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{window.title}</span>
                    {getStatusBadge(window.status, window.startTime, window.endTime)}
                  </div>
                  {window.description && (
                    <p className="text-sm text-muted-foreground">{window.description}</p>
                  )}
                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {format(new Date(window.startTime), "MMM d, yyyy HH:mm")}
                    </span>
                    <span>-</span>
                    <span>{format(new Date(window.endTime), "MMM d, yyyy HH:mm")}</span>
                  </div>
                  {window.affectedMonitors.length > 0 && (
                    <div className="flex gap-1 flex-wrap mt-2">
                      {window.affectedMonitors.map((name, i) => (
                        <Badge key={i} variant="outline" className="text-xs">
                          {name}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => deleteMutation.mutate(window.id)}
                  data-testid={`button-delete-maintenance-${window.id}`}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TemplatesSection({ 
  templates, 
  isLoading 
}: { 
  templates: IncidentTemplate[]; 
  isLoading: boolean;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    title: "",
    severity: "major" as "minor" | "major" | "critical",
    description: "",
  });

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      return apiRequest("POST", "/api/templates", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
      setOpen(false);
      setFormData({ name: "", title: "", severity: "major", description: "" });
      toast({ title: "Template created" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/templates/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
      toast({ title: "Template deleted" });
    },
  });

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case "critical":
        return <XCircle className="w-4 h-4 text-red-500" />;
      case "major":
        return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
      default:
        return <CheckCircle className="w-4 h-4 text-blue-500" />;
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Incident Templates
          </CardTitle>
          <CardDescription>
            Create reusable templates for common incident types
          </CardDescription>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" data-testid="button-add-template">
              <Plus className="w-4 h-4 mr-2" />
              Create Template
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Incident Template</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="template-name">Template Name</Label>
                <Input
                  id="template-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="API Outage"
                  data-testid="input-template-name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="template-title">Incident Title</Label>
                <Input
                  id="template-title"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="API Service Degradation"
                  data-testid="input-template-title"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="template-severity">Severity</Label>
                <Select
                  value={formData.severity}
                  onValueChange={(value: "minor" | "major" | "critical") => 
                    setFormData({ ...formData, severity: value })
                  }
                >
                  <SelectTrigger data-testid="select-template-severity">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="minor">Minor</SelectItem>
                    <SelectItem value="major">Major</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="template-description">Initial Message (optional)</Label>
                <Textarea
                  id="template-description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="We are investigating reports of..."
                  data-testid="input-template-description"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={() => createMutation.mutate(formData)}
                disabled={createMutation.isPending || !formData.name || !formData.title}
                data-testid="button-create-template"
              >
                {createMutation.isPending ? "Creating..." : "Create Template"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-muted-foreground">Loading...</div>
        ) : templates.length === 0 ? (
          <div className="text-center text-muted-foreground py-8">
            No incident templates created
          </div>
        ) : (
          <div className="space-y-4">
            {templates.map((template) => (
              <div
                key={template.id}
                className="flex items-start justify-between p-4 border border-border rounded-md"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {getSeverityIcon(template.severity)}
                    <span className="font-medium">{template.name}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Title: {template.title}
                  </p>
                  {template.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {template.description}
                    </p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => deleteMutation.mutate(template.id)}
                  data-testid={`button-delete-template-${template.id}`}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function WebhooksSection({ 
  webhooks, 
  isLoading 
}: { 
  webhooks: WebhookDisplay[]; 
  isLoading: boolean;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    url: "",
    events: [] as string[],
  });

  const eventTypes = [
    { value: "incident.created", label: "Incident Created" },
    { value: "incident.updated", label: "Incident Updated" },
    { value: "incident.resolved", label: "Incident Resolved" },
    { value: "monitor.down", label: "Service Down" },
    { value: "monitor.recovered", label: "Service Recovered" },
    { value: "maintenance.scheduled", label: "Maintenance Scheduled" },
  ];

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      return apiRequest("POST", "/api/webhooks", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/webhooks"] });
      setOpen(false);
      setFormData({ name: "", url: "", events: [] });
      toast({ title: "Webhook created" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/webhooks/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/webhooks"] });
      toast({ title: "Webhook deleted" });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      return apiRequest("PATCH", `/api/webhooks/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/webhooks"] });
    },
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Webhook className="w-5 h-5" />
            Webhooks
          </CardTitle>
          <CardDescription>
            Send notifications to external services
          </CardDescription>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" data-testid="button-add-webhook">
              <Plus className="w-4 h-4 mr-2" />
              Add Webhook
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Webhook</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="webhook-name">Name</Label>
                <Input
                  id="webhook-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Slack Notifications"
                  data-testid="input-webhook-name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="webhook-url">Webhook URL</Label>
                <Input
                  id="webhook-url"
                  type="url"
                  value={formData.url}
                  onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                  placeholder="https://hooks.slack.com/..."
                  data-testid="input-webhook-url"
                />
              </div>
              <div className="space-y-2">
                <Label>Event Types</Label>
                <div className="flex flex-wrap gap-2">
                  {eventTypes.map((event) => (
                    <Badge
                      key={event.value}
                      className={`cursor-pointer ${
                        formData.events.includes(event.value)
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted hover-elevate"
                      }`}
                      onClick={() => {
                        setFormData({
                          ...formData,
                          events: formData.events.includes(event.value)
                            ? formData.events.filter(e => e !== event.value)
                            : [...formData.events, event.value]
                        });
                      }}
                    >
                      {event.label}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={() => createMutation.mutate(formData)}
                disabled={createMutation.isPending || !formData.name || !formData.url || formData.events.length === 0}
                data-testid="button-create-webhook"
              >
                {createMutation.isPending ? "Creating..." : "Add Webhook"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-muted-foreground">Loading...</div>
        ) : webhooks.length === 0 ? (
          <div className="text-center text-muted-foreground py-8">
            No webhooks configured
          </div>
        ) : (
          <div className="space-y-4">
            {webhooks.map((webhook) => (
              <div
                key={webhook.id}
                className="flex items-start justify-between p-4 border border-border rounded-md"
              >
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{webhook.name}</span>
                    {webhook.isActive ? (
                      <Badge className="bg-green-500/20 text-green-400 border-green-500/30">Active</Badge>
                    ) : (
                      <Badge className="bg-muted text-muted-foreground">Inactive</Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground truncate max-w-md">
                    {webhook.url}
                  </p>
                  <div className="flex gap-1 flex-wrap mt-2">
                    {webhook.events.map((event, i) => (
                      <Badge key={i} variant="outline" className="text-xs">
                        {event}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={webhook.isActive ?? true}
                    onCheckedChange={(checked) => toggleMutation.mutate({ id: webhook.id, isActive: checked })}
                    data-testid={`switch-webhook-${webhook.id}`}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => deleteMutation.mutate(webhook.id)}
                    data-testid={`button-delete-webhook-${webhook.id}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AppearanceSection({ settings }: { settings: any }) {
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    companyName: settings?.companyName || "Status Monitor",
    primaryColor: settings?.primaryColor || "#FFD700",
    showUptime: settings?.showUptime ?? true,
    showResponseTime: settings?.showResponseTime ?? true,
    showIncidentHistory: settings?.showIncidentHistory ?? true,
  });

  const updateMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      return apiRequest("PATCH", "/api/settings/status-page", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/settings/status-page"] });
      toast({ title: "Settings saved" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Settings2 className="w-5 h-5" />
          Status Page Appearance
        </CardTitle>
        <CardDescription>
          Customize how your public status page looks
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="company-name">Company Name</Label>
          <Input
            id="company-name"
            value={formData.companyName}
            onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
            placeholder="Your Company"
            data-testid="input-company-name"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="primary-color">Primary Color</Label>
          <div className="flex gap-2 items-center">
            <Input
              id="primary-color"
              type="color"
              value={formData.primaryColor}
              onChange={(e) => setFormData({ ...formData, primaryColor: e.target.value })}
              className="w-16 h-10 p-1 cursor-pointer"
              data-testid="input-primary-color"
            />
            <Input
              value={formData.primaryColor}
              onChange={(e) => setFormData({ ...formData, primaryColor: e.target.value })}
              className="flex-1"
              data-testid="input-primary-color-text"
            />
          </div>
        </div>

        <Separator />

        <div className="space-y-4">
          <h4 className="font-medium">Display Options</h4>
          
          <div className="flex items-center justify-between">
            <div>
              <Label>Show Uptime Percentage</Label>
              <p className="text-sm text-muted-foreground">Display uptime stats on the status page</p>
            </div>
            <Switch
              checked={formData.showUptime}
              onCheckedChange={(checked) => setFormData({ ...formData, showUptime: checked })}
              data-testid="switch-show-uptime"
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <Label>Show Response Time</Label>
              <p className="text-sm text-muted-foreground">Display response time metrics</p>
            </div>
            <Switch
              checked={formData.showResponseTime}
              onCheckedChange={(checked) => setFormData({ ...formData, showResponseTime: checked })}
              data-testid="switch-show-response-time"
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <Label>Show Incident History</Label>
              <p className="text-sm text-muted-foreground">Display past incidents timeline</p>
            </div>
            <Switch
              checked={formData.showIncidentHistory}
              onCheckedChange={(checked) => setFormData({ ...formData, showIncidentHistory: checked })}
              data-testid="switch-show-incident-history"
            />
          </div>
        </div>

        <Button
          onClick={() => updateMutation.mutate(formData)}
          disabled={updateMutation.isPending}
          className="w-full"
          data-testid="button-save-appearance"
        >
          {updateMutation.isPending ? "Saving..." : "Save Settings"}
        </Button>
      </CardContent>
    </Card>
  );
}
