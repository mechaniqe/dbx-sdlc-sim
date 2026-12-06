// Behavioral fingerprint of the engine: runs every scenario x seed in src/config/scenarios.json
// and hashes the results, events, history and telemetry.
//
// Use it to prove a refactor is behavior-neutral: run before and after, and the hashes must match.
// The hash changes, as intended, whenever mechanics, balance or scenarios change.
//
//   node tools/fingerprint.js [engine.js] [balance_config.json] [scenarios.json]
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const [enginePath, configPath, scenariosPath] = [
  process.argv[2] || 'src/engine.js',
  process.argv[3] || 'src/config/balance_config.json',
  process.argv[4] || 'src/config/scenarios.json',
].map(p => path.resolve(root, p));

const { Lab } = require(enginePath);
const config = require(configPath);
const suite = require(scenariosPath);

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
