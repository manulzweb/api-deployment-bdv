import type { BaseEntity } from '../../common/entities/base.entity.js';
import type {
  WellbeingDimension,
  WellbeingScale,
} from '../../common/enums/index.js';

/** Entity name of the wellbeing indicators in the audit log. */
export const WELLBEING_INDICATOR_AUDIT_ENTITY = 'WellbeingIndicator';

/**
 * Published after a wellbeing value is registered or its value or scale is
 * corrected, once the change is committed. It carries no observations. It is
 * a signal: delivery is in memory, at most once and not ordered across
 * requests, so a consumer must read the stored indicator before evaluating.
 */
export const WELLBEING_INDICATOR_CHANGED_EVENT = 'wellbeing.indicator.changed';

/** Wellbeing or life-project indicator of a tracking record (HU-12). */
export interface WellbeingIndicator extends BaseEntity {
  iesId: string;
  trackingRecordId: string;
  cycle?: number;
  beneficiaryId: string;
  periodId: string;
  dimension: WellbeingDimension;
  /** A catalog key, or the original name on rows written before HU-12. */
  indicator: string;
  /** Null only on rows written before HU-12. */
  scale: WellbeingScale | null;
  /** Text stored in the database; see `toRatingValue`. */
  value: string;
  notes: string | null;
  registeredById: string | null;
  updatedById: string | null;
}

export type WellbeingChange = 'REGISTERED' | 'CORRECTED';

export interface WellbeingIndicatorChangedEvent {
  indicatorId: string;
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  trackingRecordId: string;
  dimension: WellbeingDimension;
  indicator: string;
  scale: WellbeingScale;
  value: string | number;
  change: WellbeingChange;
  userId: string;
  /**
   * When the value was stored. A reference only, not a guarantee of order:
   * the consumer reads the current value.
   */
  updatedAt: string;
}
