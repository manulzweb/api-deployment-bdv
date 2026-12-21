import type { Page } from '../../../common/dto/page.js';
import type {
  WellbeingIndicatorPageResponseDto,
  WellbeingIndicatorResponseDto,
} from '../dto/wellbeing-indicator-response.dto.js';
import { toRatingValue } from '../rules/wellbeing-catalog.js';
import type { WellbeingIndicator } from '../wellbeing.types.js';

export const WellbeingIndicatorMapper = {
  toResponse(indicator: WellbeingIndicator): WellbeingIndicatorResponseDto {
    return {
      id: indicator.id,
      iesId: indicator.iesId,
      trackingRecordId: indicator.trackingRecordId,
      cycle: indicator.cycle ?? 1,
      beneficiaryId: indicator.beneficiaryId,
      periodId: indicator.periodId,
      dimension: indicator.dimension,
      indicator: indicator.indicator,
      scale: indicator.scale,
      value: toRatingValue(indicator.scale, indicator.value),
      notes: indicator.notes,
      registeredById: indicator.registeredById,
      updatedById: indicator.updatedById,
      createdAt: indicator.createdAt.toISOString(),
      updatedAt: indicator.updatedAt.toISOString(),
    };
  },

  toPageResponse(
    page: Page<WellbeingIndicator>,
  ): WellbeingIndicatorPageResponseDto {
    return {
      data: page.data.map((item) => WellbeingIndicatorMapper.toResponse(item)),
      meta: page.meta,
    };
  },
};
