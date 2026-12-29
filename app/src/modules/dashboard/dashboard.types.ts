import type { DashboardQuery } from './dashboard.schema.js';

export type CountRow = { key: string; count: bigint | number };
export type DimensionRow = {
  dimension: string;
  level: string;
  count: bigint | number;
};
export type InstitutionRow = {
  iesId: string;
  name: string;
  beneficiaries: bigint | number;
  riskByLevel: Record<string, number>;
  pendingTracking: bigint | number;
};
export type ProgramRow = {
  programId: string;
  name: string;
  beneficiaries: bigint | number;
  riskByLevel: Record<string, number>;
  pendingTracking: bigint | number;
};

/** The query, already narrowed to the scope of the user. */
export type DashboardFilter = Omit<DashboardQuery, 'iesId'> & {
  iesId?: string | null;
  studentId?: string;
};

export interface DashboardRows {
  statuses: CountRow[];
  tracking: {
    total: bigint;
    closed: bigint;
    normalized: number | null;
    attendance: number | null;
  }[];
  academic: CountRow[];
  risks: CountRow[];
  dimensions: DimensionRow[];
  plans: CountRow[];
  byInstitution: InstitutionRow[];
  byProgram: ProgramRow[];
}
