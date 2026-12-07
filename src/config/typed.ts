// The config files with their domain types, for the UI. The JSON import's own type has one
// literal key per role and process, so a runtime id can't index it; these are the same objects.
import balance from './balance_config.json';
import scenarios from './scenarios.json';
import type { BalanceConfig, ScenarioSuite } from '../types.ts';

export const BASE: BalanceConfig = balance;
// check.ts checks the JSON against ScenarioSuite (JSON imports widen literal fields to string).
export const SCENARIOS = scenarios as ScenarioSuite;
