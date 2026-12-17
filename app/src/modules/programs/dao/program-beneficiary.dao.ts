/**
 * Beneficiaries per program. They live in the Postgres schema of each IES
 * (prisma/tenant), not in `public`.
 */
export abstract class ProgramBeneficiaryDao {
  /**
   * Number of beneficiaries of each program of these IES (of every IES when
   * omitted), keyed by program id. Programs without beneficiaries are absent.
   */
  abstract countByProgram(iesIds?: string[]): Promise<Map<string, number>>;
}
