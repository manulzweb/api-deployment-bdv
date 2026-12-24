import type { DashboardFilter, DashboardRows } from '../dashboard.types.js';

export abstract class DashboardDao {
  abstract aggregate(filter: DashboardFilter): Promise<DashboardRows>;
}
