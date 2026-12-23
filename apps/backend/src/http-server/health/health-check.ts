export interface HealthCheck {
  ping(): Promise<void>;
}
