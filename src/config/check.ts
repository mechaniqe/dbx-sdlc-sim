/* Type-checks the config against the engine's types (`npm run typecheck`); never imported or run.
   The JSON stays the numerical authority: these types only fix its shape. JSON imports widen
   string literals to `string`, so literal fields (command ops, review owners) are compared as
   plain strings here. */
import type { BalanceConfig, ScenarioSuite } from '../types.ts';
import balance from './balance_config.json' with { type: 'json' };
import scenarios from './scenarios.json' with { type: 'json' };

// The shape of T as a JSON import types it: literal string unions become `string`, and
// record values may be undefined (the import gives objects in one array the union of their
// keys, typing each missing key as `?: undefined`).
type Widen<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? Widen<U>[]
    : T extends object
      ? string extends keyof T
        ? { [K in keyof T]: Widen<T[K]> | undefined }
        : { [K in keyof T]: Widen<T[K]> }
      : T;

balance satisfies BalanceConfig;
scenarios satisfies Widen<ScenarioSuite>;
