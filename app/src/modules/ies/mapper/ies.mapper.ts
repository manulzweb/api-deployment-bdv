import type { Page } from '../../../common/dto/page.js';
import type {
  IesListResponseDto,
  IesResponseDto,
} from '../dto/ies-response.dto.js';
import type { Ies } from '../ies.types.js';

/** Maps IES entities to response DTOs. */
export const IesMapper = {
  toResponse(ies: Ies): IesResponseDto {
    return {
      id: ies.id,
      name: ies.name,
      taxId: ies.taxId,
      contactInfo: ies.contactInfo,
      status: ies.status,
      delegatesGradingModel: ies.delegatesGradingModel ?? false,
      createdAt: ies.createdAt.toISOString(),
      updatedAt: ies.updatedAt.toISOString(),
    };
  },

  toPageResponse({ data, meta }: Page<Ies>): IesListResponseDto {
    return { data: data.map((ies) => IesMapper.toResponse(ies)), meta };
  },
};
