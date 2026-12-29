/** Tells which IES the consolidated views (public.v_*) leave out right now. */
export abstract class ConsolidatedDataStatus {
  /**
   * Ids in a stable order; empty when the views are complete. The answer may
   * be a few seconds old, unless `fresh` is asked.
   */
  abstract missingIes(options?: { fresh?: boolean }): Promise<string[]>;
}
