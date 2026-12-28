import { useState, type FormEvent } from "react";
import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/ThemeToggle";
import StatusPage from "@/pages/StatusPage";
import Dashboard from "@/pages/Dashboard";
import NotFound from "@/pages/not-found";

function StatusPageLanding() {
  const [slug, setSlug] = useState("");
  const [error, setError] = useState("");
  const [, navigate] = useLocation();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedSlug = slug.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(normalizedSlug)) {
      setError("Enter a valid workspace slug using letters, numbers and hyphens.");
      return;
    }
    navigate(`/status/${encodeURIComponent(normalizedSlug)}`);
  }

  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Status Page</CardTitle>
          <ThemeToggle />
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-5">
            Enter the public workspace slug to view its service status.
          </p>
          <form onSubmit={handleSubmit} className="space-y-3">
            <Input
              value={slug}
              onChange={(event) => { setSlug(event.target.value); setError(""); }}
              placeholder="your-workspace"
              aria-label="Workspace slug"
              autoComplete="off"
            />
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <Button type="submit" className="w-full">View status</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={StatusPageLanding} />
      <Route path="/status/:slug" component={StatusPage} />
      <Route path="/dashboard" component={Dashboard} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
