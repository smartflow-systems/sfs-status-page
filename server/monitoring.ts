/**
 * Legacy monitoring engine disabled.
 *
 * The active application uses the workspace-aware database model. The former
 * engine targeted a retired in-memory storage contract and performed
 * unrestricted outbound fetches. Monitoring remains disabled until
 * authenticated configuration and SSRF-safe destination validation exist.
 */
export class MonitoringEngine {
  async start(): Promise<void> {
    console.warn("Monitoring disabled: security controls are not implemented.");
  }

  stop(): void {}

  async monitorService(_serviceId: string): Promise<void> {
    throw new Error("Monitoring is disabled pending SSRF and authentication hardening.");
  }

  stopMonitoringService(_serviceId: string): void {}
}

export const monitoringEngine = new MonitoringEngine();
