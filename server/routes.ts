import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { setupApiRoutes } from "./api/routes";

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);
  setupApiRoutes(app);

  // Do not accept unauthenticated workspace subscriptions.
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });
  wss.on("connection", (ws: WebSocket) => {
    ws.close(1008, "Authentication required");
  });

  (globalThis as any).broadcastUpdate = () => {
    // Disabled until authenticated workspace membership is enforced.
  };

  return httpServer;
}
