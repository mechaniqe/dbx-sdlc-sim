/* Entry point: `node server/index.ts` (Node ≥ 22.18 runs the TypeScript by type stripping).
   Configuration from the environment; see server/README.md. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import balance from '../src/config/balance_config.json' with { type: 'json' };
import type { BalanceConfig } from '../src/types.ts';
import { buildId, startServer } from './server.ts';

const config: BalanceConfig = balance;
const root = (p: string) => fileURLToPath(new URL('../' + p, import.meta.url));
const version = readFileSync(root('VERSION'), 'utf8').trim();
const env = process.env;

const srv = await startServer({
  config,
  build: buildId(version, config),
  port: Number(env.PORT ?? 8080),
  host: env.HOST ?? '0.0.0.0',
  stateFile: env.STATE_FILE ?? root('server/data/session.json'),
  tickMs: env.TICK_MS ? Number(env.TICK_MS) : balance.time.seconds_per_tick * 1000,
  allowedOrigins: (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean),
  adminKey: env.ADMIN_KEY || undefined,
  consoleFile: env.CONSOLE_FILE ?? root('dist/facilitator/facilitator.html'),
  projectorFile: env.PROJECTOR_FILE ?? root('dist/projector/projector.html'),
});

const shutdown = async (signal: string) => {
  console.log(`${signal}: saving and closing`);
  await srv.close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
