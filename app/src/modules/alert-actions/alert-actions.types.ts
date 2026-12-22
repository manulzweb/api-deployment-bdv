import type { FollowUpStatus } from '../../common/enums/index.js';

/** The alert an action belongs to, with the IES that scopes it. */
export interface AlertRef {
  id: string;
  iesId: string;
  beneficiaryId: string;
  studentName: string;
  alertType: string;
  status: FollowUpStatus;
}

export interface AlertAction {
  id: string;
  alertId: string;
  description: string;
  assigneeId: string | null;
  /** Calendar date, at midnight UTC as the DATE column returns it. */
  dueDate: Date | null;
  status: FollowUpStatus;
  createdById: string;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type AlertActionDetail = AlertAction & { alert: AlertRef };

export type AlertActionChanges = Partial<
  Pick<
    AlertAction,
    'description' | 'assigneeId' | 'dueDate' | 'status' | 'completedAt'
  >
>;
