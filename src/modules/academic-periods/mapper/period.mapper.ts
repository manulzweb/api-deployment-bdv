import type {
  AcademicPeriod,
  DateWindow,
  PeriodIesConfig,
} from '../academic-periods.types.js';
import type { Page } from '../../../common/dto/page.js';
import type {
  PeriodIesConfigListResponseDto,
  PeriodIesConfigResponseDto,
  PeriodListResponseDto,
  PeriodResponseDto,
} from '../dto/period-response.dto.js';

const toWindowResponse = ({ startDate, endDate, ...label }: DateWindow) => ({
  ...label,
  startDate: startDate.toISOString(),
  endDate: endDate.toISOString(),
});

/** Maps academic periods and their per-IES settings to response DTOs. */
export const PeriodMapper = {
  toResponse(period: AcademicPeriod): PeriodResponseDto {
    return {
      id: period.id,
      code: period.code,
      startDate: period.startDate.toISOString(),
      endDate: period.endDate.toISOString(),
      gradeDeadline: period.gradeDeadline.toISOString(),
      gradeCutoffWindows: period.gradeCutoffWindows.map(toWindowResponse),
      selfReportWindows: period.selfReportWindows.map(toWindowResponse),
      status: period.status,
      createdAt: period.createdAt.toISOString(),
      updatedAt: period.updatedAt.toISOString(),
    };
  },

  toIesConfigResponse(config: PeriodIesConfig): PeriodIesConfigResponseDto {
    return {
      id: config.id,
      periodId: config.periodId,
      iesId: config.iesId,
      extendedDeadline: config.extendedDeadline?.toISOString() ?? null,
      extensionReason: config.extensionReason,
      closed: config.closed,
      closedAt: config.closedAt?.toISOString() ?? null,
      closingReason: config.closingReason,
      closureRequestedAt: config.closureRequestedAt?.toISOString() ?? null,
      closureRequestedById: config.closureRequestedById,
      closureRequestReason: config.closureRequestReason,
      createdAt: config.createdAt.toISOString(),
      updatedAt: config.updatedAt.toISOString(),
    };
  },

  toPageResponse({ data, meta }: Page<AcademicPeriod>): PeriodListResponseDto {
    return {
      data: data.map((period) => PeriodMapper.toResponse(period)),
      meta,
    };
  },

  toIesConfigPageResponse({
    data,
    meta,
  }: Page<PeriodIesConfig>): PeriodIesConfigListResponseDto {
    return {
      data: data.map((config) => PeriodMapper.toIesConfigResponse(config)),
      meta,
    };
  },
};
