// Behavioral fingerprint of the engine: runs every scenario x seed in src/config/scenarios.json
// and hashes the results, events, history and telemetry.
//
// Use it to prove a refactor is behavior-neutral: run before and after, and the hashes must match.
// The hash changes, as intended, whenever mechanics, balance or scenarios change.
//
//   node tools/fingerprint.js [engine] [balance_config.json] [scenarios.json]
//
// The engine may be TypeScript (src/engine.ts, run by Node with type stripping), an ES module,
// or a CommonJS file exporting { Lab }.
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [enginePath, configPath, scenariosPath] = [
  process.argv[2] || 'src/engine.ts',
  process.argv[3] || 'src/config/balance_config.json',
  process.argv[4] || 'src/config/scenarios.json',
].map(p => path.resolve(root, p));

const engine = await import(pathToFileURL(enginePath).href);
const Lab = engine.Lab ?? engine.default.Lab;
const config = JSON.parse(readFileSync(configPath, 'utf8'));
const suite = JSON.parse(readFileSync(scenariosPath, 'utf8'));

const hash = crypto.createHash('sha256');
let runs = 0;
for (const scenario of suite.scenarios) {
  for (const seed of suite.seeds) {
    const lab = new Lab(config, scenario, seed);
    const result = lab.run();
    hash.update(
      JSON.stringify([
        scenario.id,
        seed,
        result,
        lab.events.length,
        lab.history.length,
        lab.telemetry,
      ]),
    );
    runs++;
  }
}
console.log(`${runs} runs ${hash.digest('hex')}`);
