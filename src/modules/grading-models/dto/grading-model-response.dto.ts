import type { z } from 'zod';
import type {
  assignmentResponseSchema,
  gradingModelHeaderSchema,
  gradingModelResponseSchema,
  versionResponseSchema,
} from '../schemas/grading-model-response.schema.js';
import type { templateResponseSchema } from '../schemas/template-response.schema.js';

export type GradingModelHeaderDto = z.infer<typeof gradingModelHeaderSchema>;
export type GradingModelResponseDto = z.infer<
  typeof gradingModelResponseSchema
>;
export type VersionResponseDto = z.infer<typeof versionResponseSchema>;
export type AssignmentResponseDto = z.infer<typeof assignmentResponseSchema>;
export type TemplateResponseDto = z.infer<typeof templateResponseSchema>;
