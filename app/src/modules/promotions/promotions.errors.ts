export class DuplicatePromotionError extends Error {
  constructor(beneficiaryId: string, periodId: string) {
    super(
      `Promotion has already been executed for beneficiary "${beneficiaryId}" in period "${periodId}".`,
    );
    this.name = DuplicatePromotionError.name;
  }
}

export class DuplicatePromotionExceptionError extends Error {
  constructor(beneficiaryId: string, periodId: string) {
    super(
      `An exception request already exists for beneficiary "${beneficiaryId}" in period "${periodId}".`,
    );
    this.name = DuplicatePromotionExceptionError.name;
  }
}
