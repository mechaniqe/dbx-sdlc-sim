"""Build the game, type-check it (all modules, then the engine and models without the DOM), then
run the engine tests (Node) and browser tests (Playwright).

python tools/check.py                # everything
python tools/check.py --engine-only  # build, typecheck and engine tests (no browser)
python tools/check.py --browser firefox --browser-only   # browser tests in Firefox (or webkit)
"""

from pathlib import Path
import argparse
import os
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]

ap = argparse.ArgumentParser()
ap.add_argument('--engine-only', action='store_true')
ap.add_argument('--browser-only', action='store_true', help='build, then browser tests only')
ap.add_argument('--browser', choices=['chromium', 'firefox', 'webkit'], default='chromium')
args = ap.parse_args()
os.environ['SDLC_BROWSER'] = args.browser

TSC = ROOT / 'node_modules' / 'typescript' / 'bin' / 'tsc'

commands = [(ROOT, [sys.executable, 'tools/build.py'])]
engine = ROOT / 'tests' / 'engine'
if not args.browser_only:
    # npm run typecheck
    commands.append((ROOT, ['node', str(TSC), '--noEmit']))
    commands.append((ROOT, ['node', str(TSC), '--noEmit', '-p', 'tsconfig.engine.json']))
    commands.append((ROOT, ['node', str(TSC), '--noEmit', '-p', 'server/tsconfig.json']))
    commands += [(engine, ['node', f.name]) for f in sorted(engine.glob('test_*.js'))]
    # Session server end to end (server/README.md)
    commands.append((ROOT, ['node', 'server/test_integration.ts']))
if not args.engine_only:
    browser = ROOT / 'tests' / 'browser'
    commands += [(browser, [sys.executable, f.name]) for f in sorted(browser.glob('test_*.py'))]

(ROOT / 'test-output').mkdir(exist_ok=True)
failed = []
for cwd, cmd in commands:
    print('\n>>> ' + ' '.join(cmd), flush=True)
    if subprocess.run(cmd, cwd=cwd).returncode:
        failed.append(cmd)
print(f'\n{len(commands) - len(failed)}/{len(commands)} commands passed')
for cmd in failed:
    print('FAILED:', ' '.join(cmd))
sys.exit(bool(failed))
