/** Postgres error fields we rely on (the pg driver attaches them to thrown errors). */
type PgError = Error & { code?: string; constraint?: string };

const UNIQUE_VIOLATION = '23505';

/** True when `err` is a unique-constraint violation on `constraint`. */
export function isUniqueViolation(err: unknown, constraint: string): boolean {
  if (!(err instanceof Error)) return false;
  const pgErr = err as PgError;
  return pgErr.code === UNIQUE_VIOLATION && pgErr.constraint === constraint;
}
