import { MODULE_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../../../src/app.module.js';
import { TrackingSweep } from '../../../src/modules/academic-tracking/services/tracking-sweep.service.js';
import { AlertSweep } from '../../../src/modules/notifications/alert-sweep.service.js';
import { ReportExportWorker } from '../../../src/modules/reports/services/report-export-worker.service.js';
import { RiskWorker } from '../../../src/modules/risk/services/risk-worker.service.js';
import { WorkerModule } from '../../../src/worker/worker.module.js';

type ModuleRef = object & { module?: object };

/** Every value of a metadata key in a module and the ones it imports. */
function collect(root: ModuleRef, key: string, seen = new Set<object>()) {
  const module = root.module ?? root;
  if (seen.has(module)) return [];
  seen.add(module);
  const own = (Reflect.getMetadata(key, module) ?? []) as unknown[];
  const imports = (Reflect.getMetadata(MODULE_METADATA.IMPORTS, module) ??
    []) as ModuleRef[];
  const inherited: unknown[] = imports.flatMap((imported) =>
    collect(imported, key, seen),
  );
  return [...own, ...inherited];
}

const WORKERS = [RiskWorker, ReportExportWorker, AlertSweep, TrackingSweep];

describe('background jobs', () => {
  it('run in the worker process, which serves no route', () => {
    expect(collect(WorkerModule, MODULE_METADATA.PROVIDERS)).toEqual(
      expect.arrayContaining(WORKERS),
    );
    expect(collect(WorkerModule, MODULE_METADATA.CONTROLLERS)).toEqual([]);
  });

  it.each(WORKERS)('do not run in the API: %o', (worker) => {
    expect(collect(AppModule, MODULE_METADATA.PROVIDERS)).not.toContain(worker);
  });
});
