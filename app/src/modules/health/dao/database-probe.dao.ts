export abstract class DatabaseProbeDao {
  /** Resolves when the database answers. */
  abstract ping(): Promise<void>;
}
