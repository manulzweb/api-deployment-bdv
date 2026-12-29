/**
 * Tells which IES that already worked cannot be read completely right now:
 * their migration is pending or failed.
 */
export abstract class ConsolidatedDataStatus {
  /**
   * Ids in a stable order; empty when the views are complete. The answer may
   * be a few seconds old, unless `fresh` is asked.
   */
  abstract missingIes(options?: { fresh?: boolean }): Promise<string[]>;
}
