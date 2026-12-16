/** An active operator who can receive academic period notices. */
export interface DeadlineRecipient {
  email: string;
  name: string;
  iesId: string;
}

/** Reads active IES operators who are eligible for deadline notices. */
export abstract class DeadlineRecipientDao {
  abstract findActiveOperators(): Promise<DeadlineRecipient[]>;
}
