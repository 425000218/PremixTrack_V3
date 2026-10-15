// Interface lớp Repository mà service kiểm tra sức khỏe dùng (Controller → Service ← Repository, đặc tả E.0).

export type DatabaseHealthStatus = 'UP' | 'DOWN' | 'NOT_RUN';

export interface DatabaseHealth {
  status: DatabaseHealthStatus;
  name: string;
  compatibilityLevel?: number;
  responseTimeMs?: number;
  reason?: string;
}

export interface HealthRepository {
  checkDatabase(): Promise<DatabaseHealth>;
}

export const HEALTH_REPOSITORY = Symbol('HealthRepository');
