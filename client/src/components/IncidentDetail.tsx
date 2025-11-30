import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { 
  AlertTriangle, 
  CheckCircle, 
  Clock, 
  MessageSquare, 
  Send,
  XCircle,
  User,
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import type { Incident, IncidentUpdate, IncidentComment } from "@shared/schema";

interface IncidentDetailProps {
  incident: Incident & { 
    updates: IncidentUpdate[]; 
    affectedServices: string[];
  };
  onClose?: () => void;
}

export function IncidentDetail({ incident, onClose }: IncidentDetailProps) {
  const { toast } = useToast();
  const [comment, setComment] = useState("");

  const { data: comments = [], isLoading: commentsLoading } = useQuery<IncidentComment[]>({
    queryKey: ["/api/incidents", incident.id, "comments"],
  });

  const commentMutation = useMutation({
    mutationFn: async (content: string) => {
      return apiRequest("POST", `/api/incidents/${incident.id}/comments`, { content });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents", incident.id, "comments"] });
      setComment("");
      toast({ title: "Comment added" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case "critical":
        return <XCircle className="w-5 h-5 text-red-500" />;
      case "major":
        return <AlertTriangle className="w-5 h-5 text-yellow-500" />;
      default:
        return <CheckCircle className="w-5 h-5 text-blue-500" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "resolved":
        return <Badge className="bg-green-500/20 text-green-400 border-green-500/30">Resolved</Badge>;
      case "monitoring":
        return <Badge className="bg-blue-500/20 text-blue-400 border-blue-500/30">Monitoring</Badge>;
      case "identified":
        return <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">Identified</Badge>;
      default:
        return <Badge className="bg-red-500/20 text-red-400 border-red-500/30">Investigating</Badge>;
    }
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (comment.trim()) {
      commentMutation.mutate(comment);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            {getSeverityIcon(incident.severity)}
            <h2 className="text-xl font-semibold">{incident.title}</h2>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {getStatusBadge(incident.status)}
            <span className="text-sm text-muted-foreground flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Started {formatDistanceToNow(new Date(incident.createdAt!), { addSuffix: true })}
            </span>
          </div>
        </div>
      </div>

      {incident.affectedServices.length > 0 && (
        <div>
          <h4 className="text-sm font-medium mb-2">Affected Services</h4>
          <div className="flex gap-2 flex-wrap">
            {incident.affectedServices.map((service, i) => (
              <Badge key={i} variant="outline">{service}</Badge>
            ))}
          </div>
        </div>
      )}

      <Separator />

      <div>
        <h3 className="text-lg font-medium mb-4">Timeline</h3>
        <div className="space-y-4">
          {incident.updates.map((update, index) => (
            <div key={update.id} className="relative pl-8 pb-4">
              {index < incident.updates.length - 1 && (
                <div className="absolute left-3 top-6 bottom-0 w-px bg-border" />
              )}
              <div className="absolute left-0 top-1 w-6 h-6 rounded-full bg-muted flex items-center justify-center">
                {update.status === "resolved" ? (
                  <CheckCircle className="w-4 h-4 text-green-500" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-yellow-500" />
                )}
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium capitalize">{update.status}</span>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(update.createdAt!), "MMM d, yyyy HH:mm")}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">{update.message}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-medium mb-4 flex items-center gap-2">
          <MessageSquare className="w-5 h-5" />
          Internal Notes ({comments.length})
        </h3>
        
        <form onSubmit={handleSubmitComment} className="mb-4">
          <div className="flex gap-2">
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add a note... (use @username to mention)"
              className="flex-1 min-h-[80px] resize-none"
              data-testid="input-incident-comment"
            />
          </div>
          <div className="flex justify-end mt-2">
            <Button 
              type="submit"
              size="sm"
              disabled={commentMutation.isPending || !comment.trim()}
              data-testid="button-submit-comment"
            >
              <Send className="w-4 h-4 mr-2" />
              {commentMutation.isPending ? "Sending..." : "Add Note"}
            </Button>
          </div>
        </form>

        <ScrollArea className="h-[300px]">
          {commentsLoading ? (
            <div className="text-muted-foreground text-center py-4">Loading...</div>
          ) : comments.length === 0 ? (
            <div className="text-muted-foreground text-center py-8">
              No internal notes yet
            </div>
          ) : (
            <div className="space-y-4">
              {comments.map((c) => (
                <div key={c.id} className="flex gap-3">
                  <Avatar className="w-8 h-8">
                    <AvatarFallback>
                      <User className="w-4 h-4" />
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">Team Member</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(c.createdAt!), { addSuffix: true })}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                      {c.content.split(/(@\w+)/g).map((part, i) => 
                        part.startsWith("@") ? (
                          <span key={i} className="text-primary font-medium">{part}</span>
                        ) : part
                      )}
                    </p>
                    {c.mentions && c.mentions.length > 0 && (
                      <div className="flex gap-1 mt-1">
                        {c.mentions.map((mention, i) => (
                          <Badge key={i} variant="outline" className="text-xs">
                            @{mention}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    </div>
  );
}

interface IncidentDetailDialogProps {
  incident: Incident & { 
    updates: IncidentUpdate[]; 
    affectedServices: string[];
  };
  trigger: React.ReactNode;
}

export function IncidentDetailDialog({ incident, trigger }: IncidentDetailDialogProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        {trigger}
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="sr-only">{incident.title}</DialogTitle>
        </DialogHeader>
        <IncidentDetail incident={incident} />
      </DialogContent>
    </Dialog>
  );
}
