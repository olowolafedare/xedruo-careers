/**
 * True when a query failed because its table is not there yet.
 *
 * The admin tables arrive with migration 0016. Until it has been run, sign-in and
 * the public pages must keep working, so their extra lookups treat this as "none".
 */
export function isMissingTable(error: unknown) {
  let current = error;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth += 1) {
    const value = current as { code?: unknown; cause?: unknown };
    if (value.code === "42P01") return true;
    current = value.cause;
  }
  return false;
}

export async function orIfMissing<T>(query: PromiseLike<T>, fallback: T): Promise<T> {
  try {
    return await query;
  } catch (error) {
    if (isMissingTable(error)) return fallback;
    throw error;
  }
}
