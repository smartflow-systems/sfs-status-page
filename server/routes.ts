import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertMonitorSchema, insertIncidentSchema, insertIncidentUpdateSchema } from "@shared/schema";
import https from "https";
import http from "http";
import { z } from "zod";
import { eventBus } from "./websocket";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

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
      
      eventBus.emit("incident:created", {
        id: incident.id,
        title: incident.title,
        status: incident.status,
        severity: incident.severity,
        message,
        affectedMonitorIds,
      });
      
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
      
      const eventType = updates.status === "resolved" ? "incident:resolved" : "incident:updated";
      eventBus.emit(eventType, {
        id: incident!.id,
        title: incident!.title,
        status: incident!.status,
        message,
      });
      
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

  app.get("/api/analytics/uptime", async (req, res) => {
    try {
      const days = parseInt(req.query.days as string) || 30;
      const monitors = await storage.getMonitors();
      
      const analytics = await Promise.all(
        monitors.map(async (monitor) => {
          const history = await storage.getRecentPingHistory(monitor.id, days * 24);
          const responseTimes = history
            .filter(p => p.responseTime !== null)
            .map(p => p.responseTime as number)
            .sort((a, b) => a - b);
          
          const successCount = history.filter(p => p.status === "operational").length;
          const uptimePercentage = history.length > 0 
            ? ((successCount / history.length) * 100).toFixed(2)
            : "100.00";
          
          const avgResponseTime = responseTimes.length > 0
            ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
            : 0;
          
          const p95Index = Math.floor(responseTimes.length * 0.95);
          const p99Index = Math.floor(responseTimes.length * 0.99);
          
          return {
            monitorId: monitor.id,
            monitorName: monitor.name,
            uptimePercentage,
            avgResponseTime,
            p95ResponseTime: responseTimes[p95Index] || 0,
            p99ResponseTime: responseTimes[p99Index] || 0,
            minResponseTime: responseTimes[0] || 0,
            maxResponseTime: responseTimes[responseTimes.length - 1] || 0,
            totalChecks: history.length,
            successfulChecks: successCount,
            failedChecks: history.length - successCount,
          };
        })
      );
      
      const overallUptime = analytics.length > 0
        ? (analytics.reduce((sum, a) => sum + parseFloat(a.uptimePercentage), 0) / analytics.length).toFixed(2)
        : "100.00";
      
      res.json({
        period: `${days} days`,
        overallUptime,
        monitors: analytics,
      });
    } catch (error) {
      console.error("Failed to fetch analytics:", error);
      res.status(500).json({ error: "Failed to fetch analytics" });
    }
  });

  app.get("/api/analytics/trends", async (req, res) => {
    try {
      const monitorId = req.query.monitorId as string;
      const days = parseInt(req.query.days as string) || 7;
      
      if (!monitorId) {
        return res.status(400).json({ error: "Monitor ID is required" });
      }
      
      const history = await storage.getRecentPingHistory(monitorId, days * 24);
      
      const hourlyData: { [key: string]: { sum: number; count: number; success: number } } = {};
      
      history.forEach(ping => {
        if (ping.checkedAt) {
          const hour = new Date(ping.checkedAt);
          hour.setMinutes(0, 0, 0);
          const key = hour.toISOString();
          
          if (!hourlyData[key]) {
            hourlyData[key] = { sum: 0, count: 0, success: 0 };
          }
          
          hourlyData[key].sum += ping.responseTime || 0;
          hourlyData[key].count++;
          if (ping.status === "operational") {
            hourlyData[key].success++;
          }
        }
      });
      
      const trends = Object.entries(hourlyData)
        .map(([timestamp, data]) => ({
          timestamp,
          avgResponseTime: Math.round(data.sum / data.count),
          uptimePercentage: ((data.success / data.count) * 100).toFixed(1),
          checks: data.count,
        }))
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
      
      res.json(trends);
    } catch (error) {
      console.error("Failed to fetch trends:", error);
      res.status(500).json({ error: "Failed to fetch trends" });
    }
  });

  app.post("/api/subscribers", async (req, res) => {
    try {
      const { email } = req.body;
      if (!email || !email.includes("@")) {
        return res.status(400).json({ error: "Valid email is required" });
      }
      
      const subscriber = await storage.createSubscriber({ email });
      
      eventBus.emit("status:changed", {
        type: "subscriber_added",
        email,
      });
      
      res.status(201).json({ message: "Subscribed successfully", id: subscriber.id });
    } catch (error: any) {
      if (error.code === "23505") {
        return res.status(409).json({ error: "Email already subscribed" });
      }
      console.error("Failed to subscribe:", error);
      res.status(500).json({ error: "Failed to subscribe" });
    }
  });

  app.get("/api/public/status", async (req, res) => {
    try {
      const monitors = await storage.getMonitors();
      const incidents = await storage.getIncidents();
      
      const activeIncidents = incidents
        .filter(i => i.status !== "resolved")
        .slice(0, 5);
      
      const publicMonitors = monitors.map(m => ({
        name: m.name,
        status: m.status,
        uptime: m.uptime,
      }));
      
      const overallStatus = monitors.some(m => m.status === "down") 
        ? "down" 
        : monitors.some(m => m.status === "degraded") 
          ? "degraded" 
          : "operational";
      
      res.json({
        status: overallStatus,
        services: publicMonitors,
        activeIncidents: activeIncidents.length,
        lastUpdated: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Failed to fetch public status:", error);
      res.status(500).json({ error: "Failed to fetch status" });
    }
  });

  app.get("/api/public/badge", async (req, res) => {
    try {
      const monitors = await storage.getMonitors();
      const overallStatus = monitors.some(m => m.status === "down") 
        ? "down" 
        : monitors.some(m => m.status === "degraded") 
          ? "degraded" 
          : "operational";
      
      const color = overallStatus === "operational" 
        ? "#22c55e" 
        : overallStatus === "degraded" 
          ? "#f59e0b" 
          : "#ef4444";
      
      const label = overallStatus === "operational" 
        ? "All Systems Operational" 
        : overallStatus === "degraded" 
          ? "Degraded Performance" 
          : "Service Disruption";
      
      const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="150" height="20">
          <linearGradient id="b" x2="0" y2="100%">
            <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
            <stop offset="1" stop-opacity=".1"/>
          </linearGradient>
          <clipPath id="a">
            <rect width="150" height="20" rx="3" fill="#fff"/>
          </clipPath>
          <g clip-path="url(#a)">
            <path fill="#555" d="M0 0h45v20H0z"/>
            <path fill="${color}" d="M45 0h105v20H45z"/>
            <path fill="url(#b)" d="M0 0h150v20H0z"/>
          </g>
          <g fill="#fff" text-anchor="middle" font-family="Verdana,sans-serif" font-size="11">
            <text x="22" y="15" fill="#010101" fill-opacity=".3">status</text>
            <text x="22" y="14">status</text>
            <text x="97" y="15" fill="#010101" fill-opacity=".3">${label}</text>
            <text x="97" y="14">${label}</text>
          </g>
        </svg>
      `.trim();
      
      res.setHeader("Content-Type", "image/svg+xml");
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.send(svg);
    } catch (error) {
      console.error("Failed to generate badge:", error);
      res.status(500).json({ error: "Failed to generate badge" });
    }
  });

  app.get("/api/public/rss", async (req, res) => {
    try {
      const incidents = await storage.getIncidents();
      const recentIncidents = incidents.slice(0, 20);
      
      const items = await Promise.all(
        recentIncidents.map(async (incident) => {
          const updates = await storage.getIncidentUpdates(incident.id);
          const latestUpdate = updates[0];
          
          return `
            <item>
              <title>${escapeXml(incident.title)}</title>
              <description>${escapeXml(latestUpdate?.message || "No updates yet")}</description>
              <pubDate>${new Date(incident.createdAt || Date.now()).toUTCString()}</pubDate>
              <guid>${incident.id}</guid>
              <category>${incident.severity}</category>
            </item>
          `;
        })
      );
      
      const rss = `<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0">
          <channel>
            <title>Status Monitor - Incident Feed</title>
            <link>${req.protocol}://${req.get("host")}</link>
            <description>Latest incidents and status updates</description>
            <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
            ${items.join("")}
          </channel>
        </rss>
      `.trim();
      
      res.setHeader("Content-Type", "application/rss+xml");
      res.send(rss);
    } catch (error) {
      console.error("Failed to generate RSS:", error);
      res.status(500).json({ error: "Failed to generate RSS" });
    }
  });

  app.get("/api/reports/download", async (req, res) => {
    try {
      const days = parseInt(req.query.days as string) || 30;
      const monitors = await storage.getMonitors();
      const incidents = await storage.getIncidents();
      
      const analytics = await Promise.all(
        monitors.map(async (monitor) => {
          const history = await storage.getRecentPingHistory(monitor.id, days * 24);
          const successCount = history.filter(p => p.status === "operational").length;
          const uptimePercentage = history.length > 0 
            ? ((successCount / history.length) * 100).toFixed(2)
            : "100.00";
          
          return {
            name: monitor.name,
            type: monitor.type,
            uptime: `${uptimePercentage}%`,
            totalChecks: history.length,
            successfulChecks: successCount,
            failedChecks: history.length - successCount,
          };
        })
      );
      
      const report = {
        generatedAt: new Date().toISOString(),
        period: `Last ${days} days`,
        summary: {
          totalServices: monitors.length,
          totalIncidents: incidents.length,
          averageUptime: analytics.length > 0
            ? (analytics.reduce((sum, a) => sum + parseFloat(a.uptime), 0) / analytics.length).toFixed(2) + "%"
            : "100.00%",
        },
        services: analytics,
        incidents: incidents.slice(0, 50).map(i => ({
          title: i.title,
          severity: i.severity,
          status: i.status,
          createdAt: i.createdAt,
          resolvedAt: i.resolvedAt,
        })),
      };
      
      res.setHeader("Content-Disposition", `attachment; filename=status-report-${days}d.json`);
      res.json(report);
    } catch (error) {
      console.error("Failed to generate report:", error);
      res.status(500).json({ error: "Failed to generate report" });
    }
  });

  app.get("/api/maintenance", async (req, res) => {
    try {
      const windows = await storage.getMaintenanceWindows();
      const windowsWithMonitors = await Promise.all(
        windows.map(async (window) => {
          const monitors = await storage.getMaintenanceMonitors(window.id);
          return {
            ...window,
            affectedMonitors: monitors.map(m => m.name),
            affectedMonitorIds: monitors.map(m => m.id),
          };
        })
      );
      res.json(windowsWithMonitors);
    } catch (error) {
      console.error("Failed to fetch maintenance windows:", error);
      res.status(500).json({ error: "Failed to fetch maintenance windows" });
    }
  });

  app.post("/api/maintenance", async (req, res) => {
    try {
      const { title, description, startTime, endTime, monitorIds } = req.body;
      
      if (!title || !startTime || !endTime) {
        return res.status(400).json({ error: "Title, start time, and end time are required" });
      }
      
      const window = await storage.createMaintenanceWindow(
        { title, description, startTime: new Date(startTime), endTime: new Date(endTime) },
        monitorIds || []
      );
      
      eventBus.emit("maintenance:created", { 
        window,
        timestamp: Date.now(),
      });
      
      res.status(201).json(window);
    } catch (error) {
      console.error("Failed to create maintenance window:", error);
      res.status(500).json({ error: "Failed to create maintenance window" });
    }
  });

  app.patch("/api/maintenance/:id", async (req, res) => {
    try {
      const window = await storage.updateMaintenanceWindow(req.params.id, req.body);
      if (!window) {
        return res.status(404).json({ error: "Maintenance window not found" });
      }
      res.json(window);
    } catch (error) {
      console.error("Failed to update maintenance window:", error);
      res.status(500).json({ error: "Failed to update maintenance window" });
    }
  });

  app.delete("/api/maintenance/:id", async (req, res) => {
    try {
      await storage.deleteMaintenanceWindow(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Failed to delete maintenance window:", error);
      res.status(500).json({ error: "Failed to delete maintenance window" });
    }
  });

  app.get("/api/templates", async (req, res) => {
    try {
      const templates = await storage.getIncidentTemplates();
      res.json(templates);
    } catch (error) {
      console.error("Failed to fetch incident templates:", error);
      res.status(500).json({ error: "Failed to fetch incident templates" });
    }
  });

  app.post("/api/templates", async (req, res) => {
    try {
      const { name, title, severity, description } = req.body;
      
      if (!name || !title) {
        return res.status(400).json({ error: "Name and title are required" });
      }
      
      const template = await storage.createIncidentTemplate({ name, title, severity, description });
      res.status(201).json(template);
    } catch (error) {
      console.error("Failed to create incident template:", error);
      res.status(500).json({ error: "Failed to create incident template" });
    }
  });

  app.patch("/api/templates/:id", async (req, res) => {
    try {
      const template = await storage.updateIncidentTemplate(req.params.id, req.body);
      if (!template) {
        return res.status(404).json({ error: "Template not found" });
      }
      res.json(template);
    } catch (error) {
      console.error("Failed to update incident template:", error);
      res.status(500).json({ error: "Failed to update incident template" });
    }
  });

  app.delete("/api/templates/:id", async (req, res) => {
    try {
      await storage.deleteIncidentTemplate(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Failed to delete incident template:", error);
      res.status(500).json({ error: "Failed to delete incident template" });
    }
  });

  app.get("/api/webhooks", async (req, res) => {
    try {
      const webhooks = await storage.getWebhooks();
      const sanitizedWebhooks = webhooks.map(w => ({
        ...w,
        secret: w.secret ? "••••••••" : null,
      }));
      res.json(sanitizedWebhooks);
    } catch (error) {
      console.error("Failed to fetch webhooks:", error);
      res.status(500).json({ error: "Failed to fetch webhooks" });
    }
  });

  app.post("/api/webhooks", async (req, res) => {
    try {
      const { name, url, events } = req.body;
      
      if (!name || !url || !events || events.length === 0) {
        return res.status(400).json({ error: "Name, URL, and at least one event type are required" });
      }
      
      const webhook = await storage.createWebhook({ name, url, events });
      res.status(201).json({
        ...webhook,
        secret: webhook.secret ? "••••••••" : null,
      });
    } catch (error) {
      console.error("Failed to create webhook:", error);
      res.status(500).json({ error: "Failed to create webhook" });
    }
  });

  app.patch("/api/webhooks/:id", async (req, res) => {
    try {
      const webhook = await storage.updateWebhook(req.params.id, req.body);
      if (!webhook) {
        return res.status(404).json({ error: "Webhook not found" });
      }
      res.json({
        ...webhook,
        secret: webhook.secret ? "••••••••" : null,
      });
    } catch (error) {
      console.error("Failed to update webhook:", error);
      res.status(500).json({ error: "Failed to update webhook" });
    }
  });

  app.delete("/api/webhooks/:id", async (req, res) => {
    try {
      await storage.deleteWebhook(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Failed to delete webhook:", error);
      res.status(500).json({ error: "Failed to delete webhook" });
    }
  });

  app.get("/api/settings/status-page", async (req, res) => {
    try {
      const settings = await storage.getStatusPageSettings();
      res.json(settings || {
        companyName: "Status Monitor",
        primaryColor: "#FFD700",
        showUptime: true,
        showResponseTime: true,
        showIncidentHistory: true,
      });
    } catch (error) {
      console.error("Failed to fetch status page settings:", error);
      res.status(500).json({ error: "Failed to fetch settings" });
    }
  });

  app.patch("/api/settings/status-page", async (req, res) => {
    try {
      const settings = await storage.updateStatusPageSettings(req.body);
      res.json(settings);
    } catch (error) {
      console.error("Failed to update status page settings:", error);
      res.status(500).json({ error: "Failed to update settings" });
    }
  });

  app.get("/api/incidents/:id/comments", async (req, res) => {
    try {
      const comments = await storage.getIncidentComments(req.params.id);
      res.json(comments);
    } catch (error) {
      console.error("Failed to fetch incident comments:", error);
      res.status(500).json({ error: "Failed to fetch comments" });
    }
  });

  app.post("/api/incidents/:id/comments", async (req, res) => {
    try {
      const { content, mentions } = req.body;
      
      if (!content || content.trim().length === 0) {
        return res.status(400).json({ error: "Comment content is required" });
      }
      
      const extractedMentions = content.match(/@\w+/g)?.map((m: string) => m.slice(1)) || [];
      
      const comment = await storage.createIncidentComment({
        incidentId: req.params.id,
        content,
        mentions: mentions || extractedMentions,
      });
      
      eventBus.emit("incident:comment", {
        incidentId: req.params.id,
        comment,
        timestamp: Date.now(),
      });
      
      res.status(201).json(comment);
    } catch (error) {
      console.error("Failed to create incident comment:", error);
      res.status(500).json({ error: "Failed to create comment" });
    }
  });

  app.get("/api/dependencies", async (req, res) => {
    try {
      const dependencies = await storage.getServiceDependencies();
      const monitors = await storage.getMonitors();
      
      const monitorMap = new Map(monitors.map(m => [m.id, m]));
      
      const enrichedDependencies = dependencies.map(d => ({
        ...d,
        parentName: monitorMap.get(d.parentId)?.name || "Unknown",
        childName: monitorMap.get(d.childId)?.name || "Unknown",
        parentStatus: monitorMap.get(d.parentId)?.status || "unknown",
        childStatus: monitorMap.get(d.childId)?.status || "unknown",
      }));
      
      res.json(enrichedDependencies);
    } catch (error) {
      console.error("Failed to fetch service dependencies:", error);
      res.status(500).json({ error: "Failed to fetch dependencies" });
    }
  });

  app.post("/api/dependencies", async (req, res) => {
    try {
      const { parentId, childId, dependencyType } = req.body;
      
      if (!parentId || !childId) {
        return res.status(400).json({ error: "Parent and child service IDs are required" });
      }
      
      if (parentId === childId) {
        return res.status(400).json({ error: "A service cannot depend on itself" });
      }
      
      const dependency = await storage.createServiceDependency(parentId, childId, dependencyType);
      res.status(201).json(dependency);
    } catch (error) {
      console.error("Failed to create service dependency:", error);
      res.status(500).json({ error: "Failed to create dependency" });
    }
  });

  app.delete("/api/dependencies/:id", async (req, res) => {
    try {
      await storage.deleteServiceDependency(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Failed to delete service dependency:", error);
      res.status(500).json({ error: "Failed to delete dependency" });
    }
  });

  const httpServer = createServer(app);

  eventBus.initialize(httpServer);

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
          
          eventBus.emit("monitor:ping", {
            monitorId: monitor.id,
            monitorName: monitor.name,
            status: result.status,
            responseTime: result.responseTime,
            uptime,
            timestamp: Date.now(),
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
