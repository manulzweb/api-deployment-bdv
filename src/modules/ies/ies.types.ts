import type { StoredRecord } from '../../common/persistence/in-memory-store.js';
import type { CreateIesDto } from './dto/create-ies.dto.js';
import type { z } from 'zod';
import type { iesStatusSchema } from './schemas/ies-response.schema.js';

type IesStatus = z.infer<typeof iesStatusSchema>;

export interface Ies extends StoredRecord {
  name: string;
  taxId: string;
  contactInfo: NonNullable<CreateIesDto['contactInfo']> | null;
  status: IesStatus;
}

/** Payload of the `grading-model.published` event (HU-BE-03.3). */
export interface GradingModelPublishedEvent {
  iesId: string;
  gradingModelId: string;
  version: number;
  userId?: string | null;
}
