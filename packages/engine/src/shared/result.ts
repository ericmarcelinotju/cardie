/** A failure carries a code for programs and, optionally, a detail such as the name of the rule that refused. */
export type Result<E extends string> = { ok: true } | { ok: false; error: E; detail?: string };

export const ok = <E extends string>(): Result<E> => ({ ok: true });
export const fail = <E extends string>(error: E, detail?: string): Result<E> =>
  detail === undefined ? { ok: false, error } : { ok: false, error, detail };
