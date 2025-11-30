import { 
  users, type User, type InsertUser,
  monitors, type Monitor, type InsertMonitor,
  incidents, type Incident, type InsertIncident,
  incidentUpdates, type IncidentUpdate, type InsertIncidentUpdate,
  incidentMonitors,
  pingHistory, type PingHistory, type InsertPingHistory,
  subscribers, type Subscriber, type InsertSubscriber,
} from "@shared/schema";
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
}

export const storage = new DatabaseStorage();
