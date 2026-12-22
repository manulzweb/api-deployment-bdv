import type { z } from 'zod';
import type {
  assignmentListResponseSchema,
  assignmentResponseSchema,
  gradingModelListResponseSchema,
  gradingModelHeaderSchema,
  gradingModelResponseSchema,
  versionResponseSchema,
} from '../schemas/grading-model-response.schema.js';
import type {
  templateListResponseSchema,
  templateResponseSchema,
} from '../schemas/template-response.schema.js';

export type GradingModelHeaderDto = z.infer<typeof gradingModelHeaderSchema>;
export type GradingModelResponseDto = z.infer<
  typeof gradingModelResponseSchema
>;
export type VersionResponseDto = z.infer<typeof versionResponseSchema>;
export type AssignmentResponseDto = z.infer<typeof assignmentResponseSchema>;
export type TemplateResponseDto = z.infer<typeof templateResponseSchema>;
export type GradingModelListResponseDto = z.infer<
  typeof gradingModelListResponseSchema
>;
export type AssignmentListResponseDto = z.infer<
  typeof assignmentListResponseSchema
>;
export type TemplateListResponseDto = z.infer<
  typeof templateListResponseSchema
>;
