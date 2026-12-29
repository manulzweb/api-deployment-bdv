import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { TrackingRecordStatus } from '../../../common/enums/index.js';
import type {
  AcademicStatusView,
  ConsolidatedTrackingItem,
} from '../academic-tracking.types.js';

export interface TrackingConsolidatedFilter {
  periodId?: string;
  iesId?: string;
  programId?: string;
  beneficiaryId?: string;
  status?: TrackingRecordStatus;
  academicStatus?: AcademicStatusView;
  search?: string;
}

/** Reads the tracking records of every IES in one list. */
export abstract class TrackingConsolidatedDao {
  abstract findConsolidated(
    filter: TrackingConsolidatedFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<ConsolidatedTrackingItem>>;
}
