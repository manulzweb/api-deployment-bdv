import { currentCycle } from './rules/wellbeing-cycle.js';
import type { FrequencyDto } from './schemas/frequency.schema.js';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Page } from '../../common/dto/page.js';
import type { AuthUser } from '../../common/decorators/index.js';
import { AuditLogger } from '../../common/ports/audit-logger.js';
import { EventPublisher } from '../../common/ports/event-publisher.js';
import type { Transaction } from '../../common/ports/transaction-runner.js';
import { describeError } from '../../common/utils/error-details.js';
import { toPage } from '../../common/utils/to-page.js';
import { TrackingContextService } from '../academic-tracking/services/tracking-context.service.js';
import { WellbeingIndicatorDao } from './dao/wellbeing-indicator.dao.js';
import type { CorrectWellbeingIndicatorDto } from './dto/correct-wellbeing-indicator.dto.js';
import type { RegisterWellbeingIndicatorDto } from './dto/register-wellbeing-indicator.dto.js';
import type {
  WellbeingHistoryQueryDto,
  WellbeingRecordQueryDto,
} from './dto/wellbeing-query.dto.js';
import { toRatingValue, toStoredValue } from './rules/wellbeing-catalog.js';
import {
  WELLBEING_INDICATOR_AUDIT_ENTITY,
  WELLBEING_INDICATOR_CHANGED_EVENT,
  type WellbeingChange,
  type WellbeingIndicator,
  type WellbeingIndicatorChangedEvent,
} from './wellbeing.types.js';

interface WriteTarget {
  iesId: string;
  periodId: string;
}

interface CorrectionResult {
  indicator: WellbeingIndicator;
  valueChanged: boolean;
}

/**
 * Registers, corrects and lists the wellbeing and life-project indicators of
 * the tracking records (HU-12). Writes go through the locked tracking record:
 * it must be editable (OPEN or CORRECTION_PENDING) and its period not closed.
 */
@Injectable()
export class WellbeingService {
  private readonly logger = new Logger(WellbeingService.name);

  constructor(
    private readonly context: TrackingContextService,
    private readonly indicators: WellbeingIndicatorDao,
    private readonly audit: AuditLogger,
    private readonly events: EventPublisher,
  ) {}

  /** Reads the configured interval for an accessible tracking record. */
  async frequency(id: string, user: AuthUser) {
    const { record } = await this.context.getAccessibleBundle(id, user);
    const config = await this.indicators.frequency(record.iesId, id);
    return { months: config.months, cycle: currentCycle(config) };
  }

  /** Lock the schedule after the first observation to preserve its meaning. */
  async configureFrequency(id: string, dto: FrequencyDto, user: AuthUser) {
    const target = await this.writableTarget(id, user);
    const { iesId } = target;
    return this.context.runInIes(iesId, async (tx) => {
      await this.lockForWrite(target, id, tx);
      const current = await this.indicators.frequency(iesId, id, tx);
      if (!(await this.indicators.setFrequency(iesId, id, dto.months, tx))) {
        throw new ConflictException(
          'The frequency is frozen after the first indicator.',
        );
      }
      await this.audit.record(
        {
          userId: user.id,
          action: 'UPDATE',
          entity: 'WellbeingFrequency',
          entityId: id,
          iesId,
          oldValue: { months: current.months },
          newValue: { months: dto.months },
          reason: dto.reason,
        },
        tx,
      );
      return {
        months: dto.months,
        cycle: currentCycle({ ...current, months: dto.months }),
      };
    });
  }

  async register(
    trackingRecordId: string,
    dto: RegisterWellbeingIndicatorDto,
    user: AuthUser,
  ): Promise<WellbeingIndicator> {
    const target = await this.writableTarget(trackingRecordId, user);
    const { iesId } = target;
    const saved = await this.context.runInIes(iesId, async (tx) => {
      await this.lockForWrite(target, trackingRecordId, tx);
      const cycle = currentCycle(
        await this.indicators.frequency(iesId, trackingRecordId, tx),
      );
      if (cycle === null)
        throw new ConflictException('The reporting interval is not active.');
      const existing = await this.indicators.findByIndicator(
        iesId,
        trackingRecordId,
        dto.indicator,
        tx,
        cycle,
      );
      if (existing) {
        throw new ConflictException(
          `The tracking record already has indicator ${dto.indicator}: correct it with PATCH instead.`,
        );
      }
      const created = await this.indicators.create(
        iesId,
        {
          trackingRecordId,
          cycle,
          dimension: dto.dimension,
          indicator: dto.indicator,
          scale: dto.scale,
          value: toStoredValue(dto.value),
          notes: dto.notes ?? null,
          userId: user.id,
        },
        tx,
      );
      await this.recordAudit(created, null, user.id, null, tx);
      return created;
    });
    await this.publishChange(saved, 'REGISTERED', user.id);
    return saved;
  }

  async correct(
    trackingRecordId: string,
    indicatorId: string,
    dto: CorrectWellbeingIndicatorDto,
    user: AuthUser,
  ): Promise<WellbeingIndicator> {
    const target = await this.writableTarget(trackingRecordId, user);
    const result = await this.context.runInIes(target.iesId, (tx) =>
      this.applyCorrection(
        target,
        trackingRecordId,
        indicatorId,
        dto,
        user,
        tx,
      ),
    );
    if (result.valueChanged) {
      await this.publishChange(result.indicator, 'CORRECTED', user.id);
    }
    return result.indicator;
  }

  async findOne(
    trackingRecordId: string,
    indicatorId: string,
    user: AuthUser,
  ): Promise<WellbeingIndicator> {
    const { record } = await this.context.getAccessibleBundle(
      trackingRecordId,
      user,
    );
    const found = await this.indicators.findInRecord(
      record.iesId,
      trackingRecordId,
      indicatorId,
    );
    if (!found) throw notFound(indicatorId);
    return found;
  }

  async listForRecord(
    trackingRecordId: string,
    query: WellbeingRecordQueryDto,
    user: AuthUser,
  ): Promise<Page<WellbeingIndicator>> {
    const { record } = await this.context.getAccessibleBundle(
      trackingRecordId,
      user,
    );
    const rows = await this.indicators.listByRecord(
      record.iesId,
      trackingRecordId,
      query,
    );
    return toPage(rows.data, rows.total, query);
  }

  async listHistory(
    beneficiaryId: string,
    query: WellbeingHistoryQueryDto,
    user: AuthUser,
  ): Promise<Page<WellbeingIndicator>> {
    const beneficiary = await this.context.getAccessibleBeneficiary(
      beneficiaryId,
      user,
    );
    const { page, limit, ...filter } = query;
    const rows = await this.indicators.listHistory(
      beneficiary.iesId,
      { beneficiaryId, ...filter },
      { page, limit },
    );
    return toPage(rows.data, rows.total, { page, limit });
  }

  /**
   * Record in the user's scope whose period is not closed. Everything is
   * checked again under the locks of {@link lockForWrite}.
   */
  private async writableTarget(
    trackingRecordId: string,
    user: AuthUser,
  ): Promise<WriteTarget> {
    const { record } = await this.context.getAccessibleBundle(
      trackingRecordId,
      user,
    );
    await this.context.assertPeriodNotGloballyClosed(record.periodId);
    return { iesId: record.iesId, periodId: record.periodId };
  }

  /**
   * Locks, in this order, the period and its IES configuration (FOR SHARE)
   * and the tracking record (FOR UPDATE), then checks that none is closed. A
   * closure committed first is seen here; one that starts later waits for
   * this transaction. The IES approval locks the period row too, so it also
   * waits when the IES had no configuration yet. No closure locks the record,
   * so the order cannot deadlock with them.
   */
  private async lockForWrite(
    { iesId, periodId }: WriteTarget,
    trackingRecordId: string,
    tx: Transaction,
  ): Promise<void> {
    const period = await this.indicators.lockPeriodForWrite(
      iesId,
      periodId,
      tx,
    );
    if (period.globallyClosed) {
      throw new ConflictException(
        'The academic period is closed: its wellbeing indicators cannot change.',
      );
    }
    if (period.closedForIes) {
      throw new ConflictException(
        'The academic period is closed for this IES: its wellbeing indicators cannot change.',
      );
    }
    await this.context.lockEditableBundle(iesId, trackingRecordId, tx);
  }

  private async applyCorrection(
    target: WriteTarget,
    trackingRecordId: string,
    indicatorId: string,
    dto: CorrectWellbeingIndicatorDto,
    user: AuthUser,
    tx: Transaction,
  ): Promise<CorrectionResult> {
    const { iesId } = target;
    await this.lockForWrite(target, trackingRecordId, tx);
    // Read after the record lock: every writer takes it first, so this is
    // the value the audit entry compares against.
    const current = await this.indicators.findInRecord(
      iesId,
      trackingRecordId,
      indicatorId,
      tx,
    );
    if (!current) throw notFound(indicatorId);
    if (current.scale === null) {
      throw new ConflictException(
        `Wellbeing indicator "${indicatorId}" has no scale: it was registered before the scales existed and is kept as it was.`,
      );
    }

    const scale = dto.scale ?? current.scale;
    const value =
      dto.value === undefined ? current.value : toStoredValue(dto.value);
    const notes = dto.notes === undefined ? current.notes : dto.notes;
    const valueChanged = scale !== current.scale || value !== current.value;
    if (!valueChanged && notes === current.notes) {
      return { indicator: current, valueChanged };
    }

    const updated = await this.indicators.update(
      iesId,
      indicatorId,
      { scale, value, notes, userId: user.id },
      tx,
    );
    await this.recordAudit(updated, current, user.id, dto.reason ?? null, tx);
    return { indicator: updated, valueChanged };
  }

  /** Audit entry without the observations: only whether they exist or changed. */
  private recordAudit(
    saved: WellbeingIndicator,
    previous: WellbeingIndicator | null,
    userId: string,
    reason: string | null,
    tx: Transaction,
  ): Promise<void> {
    return this.audit.record(
      {
        userId,
        action: previous ? 'UPDATE' : 'CREATE',
        entity: WELLBEING_INDICATOR_AUDIT_ENTITY,
        entityId: saved.id,
        iesId: saved.iesId,
        studentId: saved.beneficiaryId,
        oldValue: previous ? auditSnapshot(previous) : null,
        newValue: {
          ...auditSnapshot(saved),
          notesChanged: previous ? previous.notes !== saved.notes : false,
        },
        reason,
      },
      tx,
    );
  }

  /**
   * Publishes a change after commit. The database independently queues risk.
   * A publication failure does not undo the
   * saved value: it is logged without the observations. Two commits close in
   * time may publish in either order: the event only says that the indicator
   * changed. The consumer reads the current value; `updatedAt` is a hint, not
   * a guarantee of order.
   */
  private async publishChange(
    indicator: WellbeingIndicator,
    change: WellbeingChange,
    userId: string,
  ): Promise<void> {
    if (indicator.scale === null) return;
    const payload: WellbeingIndicatorChangedEvent = {
      indicatorId: indicator.id,
      iesId: indicator.iesId,
      beneficiaryId: indicator.beneficiaryId,
      periodId: indicator.periodId,
      trackingRecordId: indicator.trackingRecordId,
      dimension: indicator.dimension,
      indicator: indicator.indicator,
      scale: indicator.scale,
      value: toRatingValue(indicator.scale, indicator.value),
      change,
      userId,
      updatedAt: indicator.updatedAt.toISOString(),
    };
    try {
      await this.events.publish(WELLBEING_INDICATOR_CHANGED_EVENT, payload);
    } catch (error) {
      this.logger.error(
        `Could not publish ${WELLBEING_INDICATOR_CHANGED_EVENT} for wellbeing indicator ${indicator.id}: ${describeError(error)}`,
      );
    }
  }
}

function auditSnapshot(indicator: WellbeingIndicator) {
  return {
    trackingRecordId: indicator.trackingRecordId,
    periodId: indicator.periodId,
    dimension: indicator.dimension,
    indicator: indicator.indicator,
    scale: indicator.scale,
    value: toRatingValue(indicator.scale, indicator.value),
    hasNotes: indicator.notes !== null,
  };
}

function notFound(indicatorId: string): NotFoundException {
  return new NotFoundException(
    `Wellbeing indicator "${indicatorId}" does not exist in this tracking record.`,
  );
}
