import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const here = path.dirname(fileURLToPath(import.meta.url));

const ConfigSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(2567),
  CLIENT_DIST: z.string().default(path.resolve(here, '../../../client/dist')),
  RECONNECT_SECONDS: z.coerce.number().int().min(0).max(600).default(60),
});
export type Config = z.infer<typeof ConfigSchema>;

/** Fails fast on bad environment values. */
export const loadConfig = (env: NodeJS.ProcessEnv): Config => ConfigSchema.parse(env);
