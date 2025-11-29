import { sql, relations } from "drizzle-orm";
import { pgTable, text, varchar, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export const monitors = pgTable("monitors", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  url: text("url").notNull(),
  type: text("type").notNull().default("api"),
  interval: integer("interval").notNull().default(60),
  status: text("status").notNull().default("operational"),
  lastChecked: timestamp("last_checked"),
  responseTime: integer("response_time"),
  uptime: text("uptime").default("100.0"),
  isActive: boolean("is_active").notNull().default(true),
});

export const insertMonitorSchema = createInsertSchema(monitors).pick({
  name: true,
  url: true,
  type: true,
  interval: true,
});

export type InsertMonitor = z.infer<typeof insertMonitorSchema>;
export type Monitor = typeof monitors.$inferSelect;

export const incidents = pgTable("incidents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  status: text("status").notNull().default("investigating"),
  severity: text("severity").notNull().default("major"),
  createdAt: timestamp("created_at").defaultNow(),
  resolvedAt: timestamp("resolved_at"),
});

export const insertIncidentSchema = createInsertSchema(incidents).pick({
  title: true,
  status: true,
  severity: true,
});

export type InsertIncident = z.infer<typeof insertIncidentSchema>;
export type Incident = typeof incidents.$inferSelect;

export const incidentUpdates = pgTable("incident_updates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  incidentId: varchar("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  status: text("status").notNull(),
  message: text("message").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertIncidentUpdateSchema = createInsertSchema(incidentUpdates).pick({
  incidentId: true,
  status: true,
  message: true,
});

export type InsertIncidentUpdate = z.infer<typeof insertIncidentUpdateSchema>;
export type IncidentUpdate = typeof incidentUpdates.$inferSelect;

export const incidentMonitors = pgTable("incident_monitors", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  incidentId: varchar("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  monitorId: varchar("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
}, (table) => ({
  uniqueIncidentMonitor: sql`UNIQUE(${table.incidentId}, ${table.monitorId})`,
}));

export const pingHistory = pgTable("ping_history", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  monitorId: varchar("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
  status: text("status").notNull(),
  responseTime: integer("response_time"),
  checkedAt: timestamp("checked_at").defaultNow(),
});

export const insertPingHistorySchema = createInsertSchema(pingHistory).pick({
  monitorId: true,
  status: true,
  responseTime: true,
});

export type InsertPingHistory = z.infer<typeof insertPingHistorySchema>;
export type PingHistory = typeof pingHistory.$inferSelect;

export const monitorsRelations = relations(monitors, ({ many }) => ({
  pingHistory: many(pingHistory),
  incidentMonitors: many(incidentMonitors),
}));

export const incidentsRelations = relations(incidents, ({ many }) => ({
  updates: many(incidentUpdates),
  affectedMonitors: many(incidentMonitors),
}));

export const incidentUpdatesRelations = relations(incidentUpdates, ({ one }) => ({
  incident: one(incidents, {
    fields: [incidentUpdates.incidentId],
    references: [incidents.id],
  }),
}));

export const incidentMonitorsRelations = relations(incidentMonitors, ({ one }) => ({
  incident: one(incidents, {
    fields: [incidentMonitors.incidentId],
    references: [incidents.id],
  }),
  monitor: one(monitors, {
    fields: [incidentMonitors.monitorId],
    references: [monitors.id],
  }),
}));

export const pingHistoryRelations = relations(pingHistory, ({ one }) => ({
  monitor: one(monitors, {
    fields: [pingHistory.monitorId],
    references: [monitors.id],
  }),
}));
