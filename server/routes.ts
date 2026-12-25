import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { setupApiRoutes } from "./api/routes";
import { log } from "./vite";

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);

  // Register the workspace-aware API exactly once.
  setupApiRoutes(app);

  // WebSocket channel retained for future authenticated real-time updates.
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws: WebSocket) => {
    log("WebSocket client connected");

    ws.on("message", (message) => {
      try {
        const data = JSON.parse(message.toString());
        if (data.type === "subscribe" && typeof data.workspaceId === "string") {
          (ws as any).workspaceId = data.workspaceId;
          ws.send(JSON.stringify({ type: "subscribed", workspaceId: data.workspaceId }));
        }
      } catch {
        ws.close(1003, "Invalid message");
      }
    });

    ws.on("close", () => log("WebSocket client disconnected"));
    ws.on("error", (error) => console.error("WebSocket error:", error));
  });

  (globalThis as any).broadcastUpdate = (workspaceId: string, event: string, data: unknown) => {
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN && (client as any).workspaceId === workspaceId) {
        client.send(JSON.stringify({ type: event, data }));
      }
    });
  };

  return httpServer;
}
