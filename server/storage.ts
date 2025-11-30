import { 
  users, type User, type InsertUser,
  monitors, type Monitor, type InsertMonitor,
  incidents, type Incident, type InsertIncident,
  incidentUpdates, type IncidentUpdate, type InsertIncidentUpdate,
  incidentMonitors,
  pingHistory, type PingHistory, type InsertPingHistory,
  subscribers, type Subscriber, type InsertSubscriber,
  maintenanceWindows, type MaintenanceWindow, type InsertMaintenanceWindow,
  maintenanceMonitors,
  incidentTemplates, type IncidentTemplate, type InsertIncidentTemplate,
  webhooks, type Webhook, type InsertWebhook,
  statusPageSettings,
  incidentComments, type IncidentComment, type InsertIncidentComment,
  serviceDependencies, type ServiceDependency,
} from "@shared/schema";
import type { StatusPageSettings } from "@shared/schema";
import { db, pool } from "./db";
import { eq, desc, and, gte, inArray } from "drizzle-orm";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  getMonitors(): Promise<Monitor[]>;
  getMonitor(id: string): Promise<Monitor | undefined>;
  createMonitor(monitor: InsertMonitor): Promise<Monitor>;
  updateMonitor(id: string, updates: Partial<Monitor>): Promise<Monitor | undefined>;
  deleteMonitor(id: string): Promise<void>;
  
  getIncidents(): Promise<Incident[]>;
  getIncident(id: string): Promise<Incident | undefined>;
  createIncident(incident: InsertIncident): Promise<Incident>;
  updateIncident(id: string, updates: Partial<Incident>): Promise<Incident | undefined>;
  
  getIncidentUpdates(incidentId: string): Promise<IncidentUpdate[]>;
  createIncidentUpdate(update: InsertIncidentUpdate): Promise<IncidentUpdate>;
  
  getAffectedMonitors(incidentId: string): Promise<Monitor[]>;
  addAffectedMonitor(incidentId: string, monitorId: string): Promise<void>;
  
  getPingHistory(monitorId: string, limit?: number): Promise<PingHistory[]>;
  createPingHistory(ping: InsertPingHistory): Promise<PingHistory>;
  getRecentPingHistory(monitorId: string, hours?: number): Promise<PingHistory[]>;
  
  createIncidentWithDetails(
    incident: InsertIncident,
    affectedMonitorIds: string[],
    initialMessage: string
  ): Promise<Incident>;
  
  validateMonitorIds(ids: string[]): Promise<boolean>;
  
  createSubscriber(subscriber: InsertSubscriber): Promise<Subscriber>;
  
  getMaintenanceWindows(): Promise<MaintenanceWindow[]>;
  getMaintenanceWindow(id: string): Promise<MaintenanceWindow | undefined>;
  createMaintenanceWindow(window: InsertMaintenanceWindow, monitorIds: string[]): Promise<MaintenanceWindow>;
  updateMaintenanceWindow(id: string, updates: Partial<MaintenanceWindow>): Promise<MaintenanceWindow | undefined>;
  deleteMaintenanceWindow(id: string): Promise<void>;
  getMaintenanceMonitors(maintenanceId: string): Promise<Monitor[]>;
  
  getIncidentTemplates(): Promise<IncidentTemplate[]>;
  getIncidentTemplate(id: string): Promise<IncidentTemplate | undefined>;
  createIncidentTemplate(template: InsertIncidentTemplate): Promise<IncidentTemplate>;
  updateIncidentTemplate(id: string, updates: Partial<IncidentTemplate>): Promise<IncidentTemplate | undefined>;
  deleteIncidentTemplate(id: string): Promise<void>;
  
  getWebhooks(): Promise<Webhook[]>;
  getWebhook(id: string): Promise<Webhook | undefined>;
  createWebhook(webhook: InsertWebhook): Promise<Webhook>;
  updateWebhook(id: string, updates: Partial<Webhook>): Promise<Webhook | undefined>;
  deleteWebhook(id: string): Promise<void>;
  
  getStatusPageSettings(): Promise<StatusPageSettings | undefined>;
  updateStatusPageSettings(settings: Partial<StatusPageSettings>): Promise<StatusPageSettings>;
  
  getIncidentComments(incidentId: string): Promise<IncidentComment[]>;
  createIncidentComment(comment: InsertIncidentComment): Promise<IncidentComment>;
  
  getServiceDependencies(): Promise<ServiceDependency[]>;
  createServiceDependency(parentId: string, childId: string, dependencyType?: string): Promise<ServiceDependency>;
  deleteServiceDependency(id: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async getMonitors(): Promise<Monitor[]> {
    return db.select().from(monitors).orderBy(monitors.name);
  }

  async getMonitor(id: string): Promise<Monitor | undefined> {
    const [monitor] = await db.select().from(monitors).where(eq(monitors.id, id));
    return monitor || undefined;
  }

  async createMonitor(insertMonitor: InsertMonitor): Promise<Monitor> {
    const [monitor] = await db.insert(monitors).values(insertMonitor).returning();
    return monitor;
  }

  async updateMonitor(id: string, updates: Partial<Monitor>): Promise<Monitor | undefined> {
    const [monitor] = await db
      .update(monitors)
      .set(updates)
      .where(eq(monitors.id, id))
      .returning();
    return monitor || undefined;
  }

  async deleteMonitor(id: string): Promise<void> {
    await db.delete(monitors).where(eq(monitors.id, id));
  }

  async getIncidents(): Promise<Incident[]> {
    return db.select().from(incidents).orderBy(desc(incidents.createdAt));
  }

  async getIncident(id: string): Promise<Incident | undefined> {
    const [incident] = await db.select().from(incidents).where(eq(incidents.id, id));
    return incident || undefined;
  }

  async createIncident(insertIncident: InsertIncident): Promise<Incident> {
    const [incident] = await db.insert(incidents).values(insertIncident).returning();
    return incident;
  }

  async updateIncident(id: string, updates: Partial<Incident>): Promise<Incident | undefined> {
    const [incident] = await db
      .update(incidents)
      .set(updates)
      .where(eq(incidents.id, id))
      .returning();
    return incident || undefined;
  }

  async getIncidentUpdates(incidentId: string): Promise<IncidentUpdate[]> {
    return db
      .select()
      .from(incidentUpdates)
      .where(eq(incidentUpdates.incidentId, incidentId))
      .orderBy(desc(incidentUpdates.createdAt));
  }

  async createIncidentUpdate(insertUpdate: InsertIncidentUpdate): Promise<IncidentUpdate> {
    const [update] = await db.insert(incidentUpdates).values(insertUpdate).returning();
    return update;
  }

  async getAffectedMonitors(incidentId: string): Promise<Monitor[]> {
    const affected = await db
      .select({ monitor: monitors })
      .from(incidentMonitors)
      .innerJoin(monitors, eq(incidentMonitors.monitorId, monitors.id))
      .where(eq(incidentMonitors.incidentId, incidentId));
    return affected.map(a => a.monitor);
  }

  async addAffectedMonitor(incidentId: string, monitorId: string): Promise<void> {
    await db.insert(incidentMonitors).values({ incidentId, monitorId }).onConflictDoNothing();
  }

  async getPingHistory(monitorId: string, limit = 100): Promise<PingHistory[]> {
    return db
      .select()
      .from(pingHistory)
      .where(eq(pingHistory.monitorId, monitorId))
      .orderBy(desc(pingHistory.checkedAt))
      .limit(limit);
  }

  async createPingHistory(insertPing: InsertPingHistory): Promise<PingHistory> {
    const [ping] = await db.insert(pingHistory).values(insertPing).returning();
    return ping;
  }

  async getRecentPingHistory(monitorId: string, hours = 24): Promise<PingHistory[]> {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);
    return db
      .select()
      .from(pingHistory)
      .where(
        and(
          eq(pingHistory.monitorId, monitorId),
          gte(pingHistory.checkedAt, since)
        )
      )
      .orderBy(pingHistory.checkedAt);
  }

  async validateMonitorIds(ids: string[]): Promise<boolean> {
    if (ids.length === 0) return false;
    const existingMonitors = await db
      .select({ id: monitors.id })
      .from(monitors)
      .where(inArray(monitors.id, ids));
    return existingMonitors.length === ids.length;
  }

  async createIncidentWithDetails(
    insertIncident: InsertIncident,
    affectedMonitorIds: string[],
    initialMessage: string
  ): Promise<Incident> {
    if (!affectedMonitorIds || affectedMonitorIds.length === 0) {
      throw new Error('At least one affected monitor is required');
    }
    
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      
      const placeholders = affectedMonitorIds.map((_, i) => `$${i + 1}`).join(', ');
      const result = await client.query(
        `SELECT id FROM monitors WHERE id IN (${placeholders})`,
        affectedMonitorIds
      );
      if (result.rows.length !== affectedMonitorIds.length) {
        throw new Error('One or more monitor IDs are invalid');
      }
      
      const incidentResult = await client.query(
        `INSERT INTO incidents (id, title, status, severity, created_at) 
         VALUES (gen_random_uuid(), $1, $2, $3, NOW()) 
         RETURNING *`,
        [insertIncident.title, insertIncident.status || 'investigating', insertIncident.severity || 'major']
      );
      const incident = incidentResult.rows[0];
      
      for (const monitorId of affectedMonitorIds) {
        await client.query(
          `INSERT INTO incident_monitors (id, incident_id, monitor_id) 
           VALUES (gen_random_uuid(), $1, $2) 
           ON CONFLICT DO NOTHING`,
          [incident.id, monitorId]
        );
      }
      
      if (initialMessage) {
        await client.query(
          `INSERT INTO incident_updates (id, incident_id, status, message, created_at) 
           VALUES (gen_random_uuid(), $1, $2, $3, NOW())`,
          [incident.id, incident.status, initialMessage]
        );
      }
      
      await client.query('COMMIT');
      
      return {
        id: incident.id,
        title: incident.title,
        status: incident.status,
        severity: incident.severity,
        createdAt: incident.created_at,
        resolvedAt: incident.resolved_at,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async createSubscriber(insertSubscriber: InsertSubscriber): Promise<Subscriber> {
    const [subscriber] = await db.insert(subscribers).values(insertSubscriber).returning();
    return subscriber;
  }

  async getMaintenanceWindows(): Promise<MaintenanceWindow[]> {
    return db.select().from(maintenanceWindows).orderBy(desc(maintenanceWindows.startTime));
  }

  async getMaintenanceWindow(id: string): Promise<MaintenanceWindow | undefined> {
    const [window] = await db.select().from(maintenanceWindows).where(eq(maintenanceWindows.id, id));
    return window || undefined;
  }

  async createMaintenanceWindow(insertWindow: InsertMaintenanceWindow, monitorIds: string[]): Promise<MaintenanceWindow> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      
      const result = await client.query(
        `INSERT INTO maintenance_windows (id, title, description, start_time, end_time, status, created_at) 
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'scheduled', NOW()) 
         RETURNING *`,
        [insertWindow.title, insertWindow.description || null, insertWindow.startTime, insertWindow.endTime]
      );
      const window = result.rows[0];
      
      for (const monitorId of monitorIds) {
        await client.query(
          `INSERT INTO maintenance_monitors (id, maintenance_id, monitor_id) 
           VALUES (gen_random_uuid(), $1, $2)`,
          [window.id, monitorId]
        );
      }
      
      await client.query('COMMIT');
      
      return {
        id: window.id,
        title: window.title,
        description: window.description,
        startTime: window.start_time,
        endTime: window.end_time,
        status: window.status,
        createdAt: window.created_at,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async updateMaintenanceWindow(id: string, updates: Partial<MaintenanceWindow>): Promise<MaintenanceWindow | undefined> {
    const [window] = await db
      .update(maintenanceWindows)
      .set(updates)
      .where(eq(maintenanceWindows.id, id))
      .returning();
    return window || undefined;
  }

  async deleteMaintenanceWindow(id: string): Promise<void> {
    await db.delete(maintenanceWindows).where(eq(maintenanceWindows.id, id));
  }

  async getMaintenanceMonitors(maintenanceId: string): Promise<Monitor[]> {
    const affected = await db
      .select({ monitor: monitors })
      .from(maintenanceMonitors)
      .innerJoin(monitors, eq(maintenanceMonitors.monitorId, monitors.id))
      .where(eq(maintenanceMonitors.maintenanceId, maintenanceId));
    return affected.map(a => a.monitor);
  }

  async getIncidentTemplates(): Promise<IncidentTemplate[]> {
    return db.select().from(incidentTemplates).orderBy(incidentTemplates.name);
  }

  async getIncidentTemplate(id: string): Promise<IncidentTemplate | undefined> {
    const [template] = await db.select().from(incidentTemplates).where(eq(incidentTemplates.id, id));
    return template || undefined;
  }

  async createIncidentTemplate(insertTemplate: InsertIncidentTemplate): Promise<IncidentTemplate> {
    const [template] = await db.insert(incidentTemplates).values(insertTemplate).returning();
    return template;
  }

  async updateIncidentTemplate(id: string, updates: Partial<IncidentTemplate>): Promise<IncidentTemplate | undefined> {
    const [template] = await db
      .update(incidentTemplates)
      .set(updates)
      .where(eq(incidentTemplates.id, id))
      .returning();
    return template || undefined;
  }

  async deleteIncidentTemplate(id: string): Promise<void> {
    await db.delete(incidentTemplates).where(eq(incidentTemplates.id, id));
  }

  async getWebhooks(): Promise<Webhook[]> {
    return db.select().from(webhooks).orderBy(webhooks.name);
  }

  async getWebhook(id: string): Promise<Webhook | undefined> {
    const [webhook] = await db.select().from(webhooks).where(eq(webhooks.id, id));
    return webhook || undefined;
  }

  async createWebhook(insertWebhook: InsertWebhook): Promise<Webhook> {
    const [webhook] = await db.insert(webhooks).values({
      ...insertWebhook,
      secret: crypto.randomUUID().replace(/-/g, ''),
    }).returning();
    return webhook;
  }

  async updateWebhook(id: string, updates: Partial<Webhook>): Promise<Webhook | undefined> {
    const [webhook] = await db
      .update(webhooks)
      .set(updates)
      .where(eq(webhooks.id, id))
      .returning();
    return webhook || undefined;
  }

  async deleteWebhook(id: string): Promise<void> {
    await db.delete(webhooks).where(eq(webhooks.id, id));
  }

  async getStatusPageSettings(): Promise<StatusPageSettings | undefined> {
    const [settings] = await db.select().from(statusPageSettings).limit(1);
    return settings || undefined;
  }

  async updateStatusPageSettings(updates: Partial<StatusPageSettings>): Promise<StatusPageSettings> {
    const existing = await this.getStatusPageSettings();
    if (existing) {
      const [settings] = await db
        .update(statusPageSettings)
        .set({ ...updates, updatedAt: new Date() })
        .where(eq(statusPageSettings.id, existing.id))
        .returning();
      return settings;
    } else {
      const [settings] = await db.insert(statusPageSettings).values(updates as any).returning();
      return settings;
    }
  }

  async getIncidentComments(incidentId: string): Promise<IncidentComment[]> {
    return db
      .select()
      .from(incidentComments)
      .where(eq(incidentComments.incidentId, incidentId))
      .orderBy(incidentComments.createdAt);
  }

  async createIncidentComment(insertComment: InsertIncidentComment): Promise<IncidentComment> {
    const [comment] = await db.insert(incidentComments).values(insertComment).returning();
    return comment;
  }

  async getServiceDependencies(): Promise<ServiceDependency[]> {
    return db.select().from(serviceDependencies);
  }

  async createServiceDependency(parentId: string, childId: string, dependencyType = "requires"): Promise<ServiceDependency> {
    const [dependency] = await db.insert(serviceDependencies).values({
      parentId,
      childId,
      dependencyType,
    }).returning();
    return dependency;
  }

  async deleteServiceDependency(id: string): Promise<void> {
    await db.delete(serviceDependencies).where(eq(serviceDependencies.id, id));
  }
}

export const storage = new DatabaseStorage();
