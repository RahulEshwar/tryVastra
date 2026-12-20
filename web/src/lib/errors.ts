/** A message to show for a caught error. */
export const errorMessage = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);
