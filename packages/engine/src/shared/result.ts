export type Result<E extends string> = { ok: true } | { ok: false; error: E };

export const ok = <E extends string>(): Result<E> => ({ ok: true });
export const fail = <E extends string>(error: E): Result<E> => ({ ok: false, error });
