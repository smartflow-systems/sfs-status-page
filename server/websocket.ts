import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";

export type EventType = 
  | "monitor:status"
  | "monitor:ping"
  | "incident:created"
  | "incident:updated"
  | "incident:resolved"
  | "incident:comment"
  | "maintenance:created"
  | "status:changed";

export interface WSEvent {
  type: EventType;
  data: unknown;
  timestamp: number;
}

class EventBus {
  private wss: WebSocketServer | null = null;
  private clients: Set<WebSocket> = new Set();

  initialize(server: Server): void {
    this.wss = new WebSocketServer({ server, path: "/ws" });

    this.wss.on("connection", (ws) => {
      console.log("WebSocket client connected");
      this.clients.add(ws);

      ws.send(JSON.stringify({
        type: "connected",
        data: { message: "Connected to real-time updates" },
        timestamp: Date.now(),
      }));

      ws.on("close", () => {
        console.log("WebSocket client disconnected");
        this.clients.delete(ws);
      });

      ws.on("error", (error) => {
        console.error("WebSocket error:", error);
        this.clients.delete(ws);
      });

      ws.on("message", (message) => {
        try {
          const data = JSON.parse(message.toString());
          if (data.type === "ping") {
            ws.send(JSON.stringify({ type: "pong", timestamp: Date.now() }));
          }
        } catch {
          // Ignore invalid messages
        }
      });
    });

    console.log("WebSocket server initialized on /ws");
  }

  broadcast(event: WSEvent): void {
    const message = JSON.stringify(event);
    
    this.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  emit(type: EventType, data: unknown): void {
    this.broadcast({
      type,
      data,
      timestamp: Date.now(),
    });
  }

  getClientCount(): number {
    return this.clients.size;
  }
}

export const eventBus = new EventBus();
