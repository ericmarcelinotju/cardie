import { randomInt } from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alikes (0/O, 1/I)
const CODE_LENGTH = 5;
const ACTIVE_CODES_KEY = 'tabletop:room-codes';

export interface CodeRegistry {
  smembers(key: string): Promise<string[]>;
  sadd(key: string, value: string): unknown;
  srem(key: string, value: string): unknown;
}

export async function reserveRoomCode(registry: CodeRegistry): Promise<string> {
  const active = new Set(await registry.smembers(ACTIVE_CODES_KEY));
  let code: string;
  do code = randomCode();
  while (active.has(code));
  await registry.sadd(ACTIVE_CODES_KEY, code);
  return code;
}

export async function releaseRoomCode(registry: CodeRegistry, code: string): Promise<void> {
  await registry.srem(ACTIVE_CODES_KEY, code);
}

function randomCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}
