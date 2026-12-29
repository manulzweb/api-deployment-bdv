import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../../../src/common/enums/index.js';
import {
  INCOMPLETE_IES_HEADER,
  IncompleteDataInterceptor,
} from '../../../src/common/interceptors/incomplete-data.interceptor.js';
import { ConsolidatedDataStatus } from '../../../src/common/ports/consolidated-data-status.js';
import { IesModule } from '../../../src/modules/ies/ies.module.js';
import { TestApi } from '../../helpers/test-api.js';

let missing: string[] = [];

@Global()
@Module({
  providers: [
    {
      provide: ConsolidatedDataStatus,
      useValue: { missingIes: async () => missing },
    },
    { provide: APP_INTERCEPTOR, useClass: IncompleteDataInterceptor },
  ],
  exports: [ConsolidatedDataStatus],
})
class DataStatusModule {}

describe('Notice of incomplete data (e2e)', () => {
  let api: TestApi;

  beforeAll(async () => {
    api = await TestApi.start([DataStatusModule, IesModule]);
  });

  afterAll(async () => {
    await api?.close();
  });

  it('names the IES left out to whoever may see them', async () => {
    const admin = await api.signInAs(Role.ADMIN);
    const ids: string[] = [];
    for (const taxId of ['910000001-1', '910000002-2']) {
      const { body } = await admin
        .post('/ies', { name: `University ${taxId}`, taxId })
        .expect(201);
      ids.push((body as { id: string }).id);
    }
    const [own, other] = ids;
    const operator = await api.signInAs(Role.IES_OPERATOR, own);
    const header = INCOMPLETE_IES_HEADER.toLowerCase();

    missing = [other];
    const seenByAdmin = await admin.get('/ies').expect(200);
    expect(seenByAdmin.headers[header]).toBe(other);
    const seenByOperator = await operator.get(`/ies/${own}`).expect(200);
    expect(seenByOperator.headers).not.toHaveProperty(header);

    missing = [own, other];
    const again = await operator.get(`/ies/${own}`).expect(200);
    expect(again.headers[header]).toBe(own);

    missing = [];
    const complete = await admin.get('/ies').expect(200);
    expect(complete.headers).not.toHaveProperty(header);
  });
});
