import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertMonitorSchema, insertIncidentSchema, insertIncidentUpdateSchema } from "@shared/schema";
import https from "https";
import http from "http";
import { z } from "zod";

const updateMonitorSchema = z.object({
  name: z.string().optional(),
  url: z.string().url().optional(),
  type: z.string().optional(),
  interval: z.number().optional(),
  isActive: z.boolean().optional(),
});

const incidentSeverityValues = ["minor", "major", "critical"] as const;
const incidentStatusValues = ["investigating", "identified", "monitoring", "resolved"] as const;

const createIncidentRequestSchema = z.object({
  title: z.string().min(1),
  severity: z.enum(incidentSeverityValues).default("major"),
  status: z.enum(incidentStatusValues).default("investigating"),
  message: z.string().max(2000).optional(),
  affectedMonitorIds: z.array(z.string().uuid()).min(1, "At least one affected service is required"),
});

export async function registerRoutes(app: Express): Promise<Server> {
  
  app.get("/api/monitors", async (req, res) => {
    try {
      const monitors = await storage.getMonitors();
      res.json(monitors);
    } catch (error) {
      console.error("Failed to fetch monitors:", error);
      res.status(500).json({ error: "Failed to fetch monitors" });
    }
  });

  app.get("/api/monitors/:id", async (req, res) => {
    try {
      const monitor = await storage.getMonitor(req.params.id);
      if (!monitor) {
        return res.status(404).json({ error: "Monitor not found" });
      }
      res.json(monitor);
    } catch (error) {
      console.error("Failed to fetch monitor:", error);
      res.status(500).json({ error: "Failed to fetch monitor" });
    }
  });

  app.post("/api/monitors", async (req, res) => {
    try {
      const parsed = insertMonitorSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid monitor data", details: parsed.error.errors });
      }
      const monitor = await storage.createMonitor(parsed.data);
      
      setTimeout(async () => {
        try {
          const result = await performPingCheck(monitor.url);
          await storage.createPingHistory({
            monitorId: monitor.id,
            status: result.status,
            responseTime: result.responseTime,
          });
          await storage.updateMonitor(monitor.id, {
            status: result.status,
            lastChecked: new Date(),
            responseTime: result.responseTime,
          });
        } catch (e) {
          console.error("Initial ping check failed:", e);
        }
      }, 1000);
      
      res.status(201).json(monitor);
    } catch (error) {
      console.error("Failed to create monitor:", error);
      res.status(500).json({ error: "Failed to create monitor" });
    }
  });

  app.patch("/api/monitors/:id", async (req, res) => {
    try {
      const parsed = updateMonitorSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid update data", details: parsed.error.errors });
      }
      
      const existingMonitor = await storage.getMonitor(req.params.id);
      if (!existingMonitor) {
        return res.status(404).json({ error: "Monitor not found" });
      }
      
      const monitor = await storage.updateMonitor(req.params.id, parsed.data);
      res.json(monitor);
    } catch (error) {
      console.error("Failed to update monitor:", error);
      res.status(500).json({ error: "Failed to update monitor" });
    }
  });

  app.delete("/api/monitors/:id", async (req, res) => {
    try {
      const existingMonitor = await storage.getMonitor(req.params.id);
      if (!existingMonitor) {
        return res.status(404).json({ error: "Monitor not found" });
      }
      
      await storage.deleteMonitor(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Failed to delete monitor:", error);
      res.status(500).json({ error: "Failed to delete monitor" });
    }
  });

  app.get("/api/monitors/:id/history", async (req, res) => {
    try {
      const hours = parseInt(req.query.hours as string) || 24;
      const history = await storage.getRecentPingHistory(req.params.id, hours);
      res.json(history);
    } catch (error) {
      console.error("Failed to fetch ping history:", error);
      res.status(500).json({ error: "Failed to fetch ping history" });
    }
  });

  app.get("/api/incidents", async (req, res) => {
    try {
      const incidents = await storage.getIncidents();
      const incidentsWithDetails = await Promise.all(
        incidents.map(async (incident) => {
          const updates = await storage.getIncidentUpdates(incident.id);
          const affectedMonitors = await storage.getAffectedMonitors(incident.id);
          return {
            ...incident,
            updates,
            affectedServices: affectedMonitors.map(m => m.name),
          };
        })
      );
      res.json(incidentsWithDetails);
    } catch (error) {
      console.error("Failed to fetch incidents:", error);
      res.status(500).json({ error: "Failed to fetch incidents" });
    }
  });

  app.get("/api/incidents/:id", async (req, res) => {
    try {
      const incident = await storage.getIncident(req.params.id);
      if (!incident) {
        return res.status(404).json({ error: "Incident not found" });
      }
      const updates = await storage.getIncidentUpdates(incident.id);
      const affectedMonitors = await storage.getAffectedMonitors(incident.id);
      res.json({
        ...incident,
        updates,
        affectedServices: affectedMonitors.map(m => m.name),
      });
    } catch (error) {
      console.error("Failed to fetch incident:", error);
      res.status(500).json({ error: "Failed to fetch incident" });
    }
  });

  app.post("/api/incidents", async (req, res) => {
    try {
      const parsed = createIncidentRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid incident data", details: parsed.error.errors });
      }
      
      const { title, severity, status, message = "", affectedMonitorIds } = parsed.data;
      
      const validMonitors = await storage.validateMonitorIds(affectedMonitorIds);
      if (!validMonitors) {
        return res.status(400).json({ error: "One or more monitor IDs are invalid" });
      }
      
      const incident = await storage.createIncidentWithDetails(
        { title, severity, status },
        affectedMonitorIds,
        message
      );
      
      res.status(201).json(incident);
    } catch (error) {
      console.error("Failed to create incident:", error);
      res.status(500).json({ error: "Failed to create incident" });
    }
  });

  app.patch("/api/incidents/:id", async (req, res) => {
    try {
      const existingIncident = await storage.getIncident(req.params.id);
      if (!existingIncident) {
        return res.status(404).json({ error: "Incident not found" });
      }
      
      const { message, ...updates } = req.body;
      const incident = await storage.updateIncident(req.params.id, updates);
      
      if (message && updates.status) {
        await storage.createIncidentUpdate({
          incidentId: incident!.id,
          status: updates.status,
          message,
        });
      }
      
      res.json(incident);
    } catch (error) {
      console.error("Failed to update incident:", error);
      res.status(500).json({ error: "Failed to update incident" });
    }
  });

  app.post("/api/incidents/:id/updates", async (req, res) => {
    try {
      const existingIncident = await storage.getIncident(req.params.id);
      if (!existingIncident) {
        return res.status(404).json({ error: "Incident not found" });
      }
      
      const parsed = insertIncidentUpdateSchema.safeParse({
        ...req.body,
        incidentId: req.params.id,
      });
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid update data", details: parsed.error.errors });
      }
      const update = await storage.createIncidentUpdate(parsed.data);
      res.status(201).json(update);
    } catch (error) {
      console.error("Failed to create incident update:", error);
      res.status(500).json({ error: "Failed to create incident update" });
    }
  });

  app.get("/api/status", async (req, res) => {
    try {
      const monitors = await storage.getMonitors();
      const incidents = await storage.getIncidents();
      
      const activeIncidents = incidents.filter(i => i.status !== "resolved");
      const operationalCount = monitors.filter(m => m.status === "operational").length;
      const degradedCount = monitors.filter(m => m.status === "degraded").length;
      const downCount = monitors.filter(m => m.status === "down").length;
      
      let overallStatus: "operational" | "degraded" | "down" = "operational";
      if (downCount > 0) {
        overallStatus = "down";
      } else if (degradedCount > 0 || activeIncidents.length > 0) {
        overallStatus = "degraded";
      }
      
      const avgUptime = monitors.length > 0
        ? (monitors.reduce((sum, m) => sum + parseFloat(m.uptime || "100"), 0) / monitors.length).toFixed(2)
        : "100.0";
      
      res.json({
        overallStatus,
        totalServices: monitors.length,
        activeIncidents: activeIncidents.length,
        averageUptime: avgUptime,
        operationalCount,
        degradedCount,
        downCount,
      });
    } catch (error) {
      console.error("Failed to fetch status:", error);
      res.status(500).json({ error: "Failed to fetch status" });
    }
  });

  app.post("/api/monitors/:id/check", async (req, res) => {
    try {
      const monitor = await storage.getMonitor(req.params.id);
      if (!monitor) {
        return res.status(404).json({ error: "Monitor not found" });
      }
      
      const result = await performPingCheck(monitor.url);
      
      await storage.createPingHistory({
        monitorId: monitor.id,
        status: result.status,
        responseTime: result.responseTime,
      });
      
      const recentHistory = await storage.getPingHistory(monitor.id, 100);
      const operationalCount = recentHistory.filter(p => p.status === "operational").length;
      const uptime = recentHistory.length > 0 
        ? ((operationalCount / recentHistory.length) * 100).toFixed(1)
        : "100.0";
      
      await storage.updateMonitor(monitor.id, {
        status: result.status,
        lastChecked: new Date(),
        responseTime: result.responseTime,
        uptime,
      });
      
      res.json({ ...result, uptime });
    } catch (error) {
      console.error("Failed to perform health check:", error);
      res.status(500).json({ error: "Failed to perform health check" });
    }
  });

  const httpServer = createServer(app);

  startPingScheduler();

  return httpServer;
}

async function performPingCheck(url: string): Promise<{ status: "operational" | "degraded" | "down"; responseTime: number }> {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const protocol = url.startsWith("https") ? https : http;
    
    const request = protocol.get(url, { timeout: 10000 }, (response) => {
      const responseTime = Date.now() - startTime;
      
      if (response.statusCode && response.statusCode >= 200 && response.statusCode < 400) {
        if (responseTime > 3000) {
          resolve({ status: "degraded", responseTime });
        } else {
          resolve({ status: "operational", responseTime });
        }
      } else {
        resolve({ status: "down", responseTime });
      }
    });
    
    request.on("error", () => {
      resolve({ status: "down", responseTime: Date.now() - startTime });
    });
    
    request.on("timeout", () => {
      request.destroy();
      resolve({ status: "down", responseTime: 10000 });
    });
  });
}

async function startPingScheduler() {
  console.log("Starting ping scheduler...");
  
  const checkAllMonitors = async () => {
    try {
      const monitors = await storage.getMonitors();
      
      for (const monitor of monitors) {
        if (!monitor.isActive) continue;
        
        try {
          const result = await performPingCheck(monitor.url);
          
          await storage.createPingHistory({
            monitorId: monitor.id,
            status: result.status,
            responseTime: result.responseTime,
          });
          
          const recentHistory = await storage.getPingHistory(monitor.id, 100);
          const operationalCount = recentHistory.filter(p => p.status === "operational").length;
          const uptime = recentHistory.length > 0 
            ? ((operationalCount / recentHistory.length) * 100).toFixed(1)
            : "100.0";
          
          await storage.updateMonitor(monitor.id, {
            status: result.status,
            lastChecked: new Date(),
            responseTime: result.responseTime,
            uptime,
          });
          
          console.log(`Checked ${monitor.name}: ${result.status} (${result.responseTime}ms)`);
        } catch (e) {
          console.error(`Failed to check ${monitor.name}:`, e);
        }
      }
    } catch (error) {
      console.error("Error in ping scheduler:", error);
    }
  };

  setInterval(checkAllMonitors, 60000);
  
  setTimeout(checkAllMonitors, 5000);
}
