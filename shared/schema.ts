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

export const monitorDailyStats = pgTable("monitor_daily_stats", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  monitorId: varchar("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
  date: timestamp("date").notNull(),
  avgResponseTime: integer("avg_response_time"),
  p95ResponseTime: integer("p95_response_time"),
  p99ResponseTime: integer("p99_response_time"),
  minResponseTime: integer("min_response_time"),
  maxResponseTime: integer("max_response_time"),
  uptimePercentage: text("uptime_percentage"),
  totalChecks: integer("total_checks").default(0),
  successfulChecks: integer("successful_checks").default(0),
  failedChecks: integer("failed_checks").default(0),
});

export type MonitorDailyStats = typeof monitorDailyStats.$inferSelect;

export const maintenanceWindows = pgTable("maintenance_windows", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description"),
  startTime: timestamp("start_time").notNull(),
  endTime: timestamp("end_time").notNull(),
  status: text("status").notNull().default("scheduled"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertMaintenanceWindowSchema = createInsertSchema(maintenanceWindows).pick({
  title: true,
  description: true,
  startTime: true,
  endTime: true,
});

export type InsertMaintenanceWindow = z.infer<typeof insertMaintenanceWindowSchema>;
export type MaintenanceWindow = typeof maintenanceWindows.$inferSelect;

export const maintenanceMonitors = pgTable("maintenance_monitors", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  maintenanceId: varchar("maintenance_id").notNull().references(() => maintenanceWindows.id, { onDelete: "cascade" }),
  monitorId: varchar("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
});

export const incidentTemplates = pgTable("incident_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  title: text("title").notNull(),
  severity: text("severity").notNull().default("major"),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertIncidentTemplateSchema = createInsertSchema(incidentTemplates).pick({
  name: true,
  title: true,
  severity: true,
  description: true,
});

export type InsertIncidentTemplate = z.infer<typeof insertIncidentTemplateSchema>;
export type IncidentTemplate = typeof incidentTemplates.$inferSelect;

export const subscribers = pgTable("subscribers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  isVerified: boolean("is_verified").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertSubscriberSchema = createInsertSchema(subscribers).pick({
  email: true,
});

export type InsertSubscriber = z.infer<typeof insertSubscriberSchema>;
export type Subscriber = typeof subscribers.$inferSelect;

export const webhooks = pgTable("webhooks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  url: text("url").notNull(),
  events: text("events").array().notNull(),
  isActive: boolean("is_active").default(true),
  secret: text("secret"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertWebhookSchema = createInsertSchema(webhooks).pick({
  name: true,
  url: true,
  events: true,
});

export type InsertWebhook = z.infer<typeof insertWebhookSchema>;
export type Webhook = typeof webhooks.$inferSelect;

export const incidentComments = pgTable("incident_comments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  incidentId: varchar("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  userId: varchar("user_id").references(() => users.id),
  content: text("content").notNull(),
  mentions: text("mentions").array(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertIncidentCommentSchema = createInsertSchema(incidentComments).pick({
  incidentId: true,
  userId: true,
  content: true,
  mentions: true,
});

export type InsertIncidentComment = z.infer<typeof insertIncidentCommentSchema>;
export type IncidentComment = typeof incidentComments.$inferSelect;

export const serviceDependencies = pgTable("service_dependencies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  parentId: varchar("parent_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
  childId: varchar("child_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
  dependencyType: text("dependency_type").default("requires"),
});

export type ServiceDependency = typeof serviceDependencies.$inferSelect;

export const statusPageSettings = pgTable("status_page_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyName: text("company_name").default("Status Monitor"),
  logoUrl: text("logo_url"),
  primaryColor: text("primary_color").default("#FFD700"),
  customCss: text("custom_css"),
  customJs: text("custom_js"),
  showUptime: boolean("show_uptime").default(true),
  showResponseTime: boolean("show_response_time").default(true),
  showIncidentHistory: boolean("show_incident_history").default(true),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type StatusPageSettings = typeof statusPageSettings.$inferSelect;
