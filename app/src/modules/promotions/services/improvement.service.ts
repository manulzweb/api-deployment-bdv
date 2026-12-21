import { Injectable, NotFoundException } from '@nestjs/common';
import { ImprovementDao } from '../dao/improvement.dao.js';
import type { AuthUser } from '../../../common/decorators/index.js';
import { PromotionContextService } from './promotion-context.service.js';

@Injectable()
export class ImprovementService {
  constructor(
    private readonly context: PromotionContextService,
    private readonly dao: ImprovementDao,
  ) {}
  async read(id: string, user: AuthUser) {
    const { promotion } = await this.context.getAccessiblePromotion(id, user);
    const plan = await this.context.runInIes(promotion.iesId, (tx) =>
      this.dao.find(id, promotion.beneficiaryId, tx),
    );
    if (!plan) throw new NotFoundException('Improvement plan not found.');
    return {
      ...plan,
      periodId: promotion.periodId,
      semester: promotion.previousSemester,
    };
  }
}
