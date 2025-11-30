import { useEffect, useRef, useState, useCallback } from "react";

export type EventType = 
  | "monitor:status"
  | "monitor:ping"
  | "incident:created"
  | "incident:updated"
  | "incident:resolved"
  | "incident:comment"
  | "maintenance:created"
  | "status:changed"
  | "connected"
  | "pong";

export interface WSEvent {
  type: EventType;
  data: unknown;
  timestamp: number;
}

type EventHandler = (event: WSEvent) => void;

interface UseWebSocketOptions {
  onEvent?: EventHandler;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
}

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const {
    onEvent,
    reconnectInterval = 3000,
    maxReconnectAttempts = 10,
  } = options;

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<WSEvent | null>(null);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

    ws.onopen = () => {
      console.log("WebSocket connected");
      setIsConnected(true);
      reconnectAttemptsRef.current = 0;
    };

    ws.onclose = () => {
      console.log("WebSocket disconnected");
      setIsConnected(false);
      wsRef.current = null;

      if (reconnectAttemptsRef.current < maxReconnectAttempts) {
        reconnectAttemptsRef.current++;
        reconnectTimeoutRef.current = setTimeout(connect, reconnectInterval);
      }
    };

    ws.onerror = (error) => {
      console.error("WebSocket error:", error);
    };

    ws.onmessage = (event) => {
      try {
        const wsEvent: WSEvent = JSON.parse(event.data);
        setLastEvent(wsEvent);
        onEvent?.(wsEvent);
      } catch (error) {
        console.error("Failed to parse WebSocket message:", error);
      }
    };

    wsRef.current = ws;
  }, [onEvent, reconnectInterval, maxReconnectAttempts]);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  const sendPing = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "ping" }));
    }
  }, []);

  return {
    isConnected,
    lastEvent,
    sendPing,
  };
}

export function useRealtimeData<T>(
  queryKey: string,
  eventTypes: EventType[],
  getCurrentData: () => T | undefined,
  refetch: () => void
) {
  const [liveData, setLiveData] = useState<T | undefined>(getCurrentData());

  const handleEvent = useCallback((event: WSEvent) => {
    if (eventTypes.includes(event.type)) {
      refetch();
    }
  }, [eventTypes, refetch]);

  useWebSocket({
    onEvent: handleEvent,
  });

  useEffect(() => {
    setLiveData(getCurrentData());
  }, [getCurrentData]);

  return liveData;
}
