import type { BaseEntity } from '../../common/entities/base.entity.js';
import type { ProgramSchedule } from '../../common/enums/index.js';

/** Name and id of the IES that offers a program. */
export interface IesSummary {
  id: string;
  name: string;
}

/** Academic program of an IES (functional design, F1 step 1). */
export interface Program extends BaseEntity {
  iesId: string;
  ies: IesSummary;
  name: string;
  durationSemesters: number;
  schedule: ProgramSchedule;
  active: boolean;
}

/** A program with the number of beneficiaries enrolled in it. */
export interface ProgramWithStats extends Program {
  beneficiaryCount: number;
}

/** Figures for the summary cards of the programs screen. */
export interface ProgramKpis {
  total: number;
  active: number;
  inactive: number;
  linkedBeneficiaries: number;
}
