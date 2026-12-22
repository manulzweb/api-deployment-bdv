import fs from 'node:fs';
const p='src/modules/beneficiaries/beneficiaries.service.spec.ts';
let s=fs.readFileSync(p,'utf8');
function rep(a,b){ if(!s.includes(a)) throw new Error('missing: '+a.slice(0,60)); s=s.replace(a,()=>b); }
rep("import { AuditLogger } from '../../common/ports/audit-logger.js';","import { AuditLogger } from '../../common/ports/audit-logger.js';\nimport { EventPublisher } from '../../common/ports/event-publisher.js';");
rep("  RecordingAuditLogger,\n} from '../../../test/support/recording-ports.js';","  RecordingAuditLogger,\n  RecordingEventPublisher,\n} from '../../../test/support/recording-ports.js';");
rep("import type { Beneficiary } from './beneficiaries.types.js';","import {\n  BENEFICIARY_REGISTERED_EVENT,\n  BENEFICIARY_STATUS_CHANGED_EVENT,\n  type Beneficiary,\n} from './beneficiaries.types.js';");
rep("  let audit: RecordingAuditLogger;\n  let service","  let audit: RecordingAuditLogger;\n  let events: RecordingEventPublisher;\n  let service");
rep("        { provide: AuditLogger, useValue: audit },\n        { provide: IesDirectory, useValue: new FakeIesDirectory() },","        { provide: AuditLogger, useValue: audit },\n        { provide: EventPublisher, useValue: events },\n        { provide: IesDirectory, useValue: new FakeIesDirectory() },");
rep("    audit = new RecordingAuditLogger();\n    studentAccounts","    audit = new RecordingAuditLogger();\n    events = new RecordingEventPublisher();\n    studentAccounts");
rep("    it('rejects an email already used by another student'",`    it('announces the registration after the commit, without personal data', async () => {
      const created = await service.create(
        buildCreateBeneficiaryDto(),
        adminUser,
      );

      expect(events.events).toEqual([
        {
          name: BENEFICIARY_REGISTERED_EVENT,
          payload: {
            beneficiaryId: created.id,
            iesId: created.iesId,
            programId: created.programId,
            cohortYear: created.cohortYear,
            userId: adminUser.id,
            occurredAt: expect.any(String),
          },
        },
      ]);
    });

    it('publishes nothing when the registration is rejected', async () => {
      await service.create(buildCreateBeneficiaryDto(), adminUser);
      events.events.length = 0;

      await expect(
        service.create(buildCreateBeneficiaryDto(), adminUser),
      ).rejects.toThrow();

      expect(events.events).toEqual([]);
    });

    it('still registers when a subscriber fails', async () => {
      vi.spyOn(events, 'publish').mockRejectedValueOnce(new Error('boom'));

      const created = await service.create(
        buildCreateBeneficiaryDto(),
        adminUser,
      );

      expect(dao.rows.has(created.id)).toBe(true);
    });

    it('rejects an email already used by another student'`);
rep("    it.each([\n      [\n        BeneficiaryStatus.WITHDRAWN,",`    it('announces the change after the commit', async () => {
      const stored = store();

      await service.updateStatus(stored.id, suspend, adminUser);

      expect(events.events).toEqual([
        {
          name: BENEFICIARY_STATUS_CHANGED_EVENT,
          payload: {
            beneficiaryId: stored.id,
            iesId: 'ies-a',
            from: BeneficiaryStatus.ACTIVE,
            to: BeneficiaryStatus.SUSPENDED,
            effectiveDate: '2026-12-11',
            userId: adminUser.id,
            occurredAt: expect.any(String),
          },
        },
      ]);
    });

    it('publishes nothing when the transition is rejected', async () => {
      const stored = store({ status: BeneficiaryStatus.GRADUATED });

      await expect(
        service.updateStatus(stored.id, suspend, adminUser),
      ).rejects.toThrow(ConflictException);

      expect(events.events).toEqual([]);
    });

    it.each([
      [
        BeneficiaryStatus.WITHDRAWN,`);
fs.writeFileSync(p,s);
