import type {
  FollowUpStatus,
  RiskDimension,
  RiskLevel,
  RiskTrend,
} from '../../common/enums/index.js';

export interface AlertSummary {
  id: string;
  iesId: string;
  iesName: string;
  beneficiaryId: string;
  studentName: string;
  alertType: string;
  reason: string;
  status: FollowUpStatus;
  createdAt: Date;
  closedAt: Date | null;
  closingReason: string | null;
}

export interface AlertHistoryEntry {
  id: string;
  riskAssessmentId: string | null;
  level: string | null;
  reason: string;
  createdAt: Date;
}

export interface StudentRisk {
  beneficiaryId: string;
  studentName: string;
  iesId: string;
  iesName: string;
  programId: string;
  currentSemester: number;
  level: RiskLevel;
  trend: RiskTrend | null;
  dimensions: Partial<Record<RiskDimension, RiskLevel>>;
}
