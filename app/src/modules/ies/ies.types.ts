import type { BaseEntity } from '../../common/entities/base.entity.js';
import type { CreateIesDto } from './dto/create-ies.dto.js';
import type { IesStatus } from '../../common/enums/index.js';

export interface Ies extends BaseEntity {
  name: string;
  taxId: string;
  contactInfo: NonNullable<CreateIesDto['contactInfo']> | null;
  status: IesStatus;
  delegatesGradingModel?: boolean;
}

/** Payload of the `grading-model.published` event (HU-BE-03.3). */
export interface GradingModelPublishedEvent {
  iesId: string;
  gradingModelId: string;
  version: number;
  userId?: string | null;
}
