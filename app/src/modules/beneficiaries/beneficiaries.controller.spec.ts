import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildBeneficiary } from '../../../test/fixtures/beneficiaries.js';
import { adminUser } from '../../../test/support/users.js';
import { BeneficiariesController } from './beneficiaries.controller.js';
import { BeneficiariesService } from './beneficiaries.service.js';
import { beneficiaryResponseSchema } from './schemas/beneficiary-response.schema.js';

describe('BeneficiariesController', () => {
  let controller: BeneficiariesController;
  const service = { findOne: vi.fn() };

  beforeEach(async () => {
    service.findOne.mockReset().mockResolvedValue(buildBeneficiary());

    const module: TestingModule = await Test.createTestingModule({
      controllers: [BeneficiariesController],
      providers: [{ provide: BeneficiariesService, useValue: service }],
    })
      .useMocker(() => ({}))
      .compile();

    controller = module.get<BeneficiariesController>(BeneficiariesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('passes the authenticated user and answers with the response contract', async () => {
    const response = await controller.findOne('beneficiary-1', adminUser);

    expect(service.findOne).toHaveBeenCalledWith('beneficiary-1', adminUser);
    expect(beneficiaryResponseSchema.parse(response).createdAt).toBe(
      '2026-08-01T15:30:00.000Z',
    );
  });
});
