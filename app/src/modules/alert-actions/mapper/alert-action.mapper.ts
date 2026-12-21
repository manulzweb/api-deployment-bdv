import { FollowUpStatus } from '../../../common/enums/index.js';
import { todayColombiaCalendarDate } from '../../../common/utils/local-calendar-date.js';
import type { AlertActionDetail } from '../alert-actions.types.js';
import type { AlertActionResponse } from '../dto/alert-action.dto.js';

const DATE_LENGTH = 10;

export const AlertActionMapper = {
  toResponse(
    { alert, ...action }: AlertActionDetail,
    now = new Date(),
  ): AlertActionResponse {
    const dueDate = action.dueDate?.toISOString().slice(0, DATE_LENGTH) ?? null;
    return {
      id: action.id,
      alertId: action.alertId,
      iesId: alert.iesId,
      beneficiaryId: alert.beneficiaryId,
      studentName: alert.studentName,
      alertType: alert.alertType,
      description: action.description,
      assigneeId: action.assigneeId,
      dueDate,
      status: action.status,
      overdue:
        action.status === FollowUpStatus.OPEN &&
        dueDate !== null &&
        dueDate < todayColombiaCalendarDate(now),
      createdById: action.createdById,
      completedAt: action.completedAt?.toISOString() ?? null,
      createdAt: action.createdAt.toISOString(),
      updatedAt: action.updatedAt.toISOString(),
    };
  },
};
