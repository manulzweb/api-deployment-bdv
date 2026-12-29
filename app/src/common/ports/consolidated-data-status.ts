/** Tells which IES the consolidated views (public.v_*) leave out right now. */
export abstract class ConsolidatedDataStatus {
  /** Ids in a stable order; empty when the views are complete. */
  abstract missingIes(): Promise<string[]>;
}
