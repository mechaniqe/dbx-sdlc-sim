"""Build the game, then run the engine tests (Node) and browser tests (Playwright).

  python tools/check.py                # everything
  python tools/check.py --engine-only  # skip browser tests
"""
from pathlib import Path
import argparse
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]

ap = argparse.ArgumentParser()
ap.add_argument('--engine-only', action='store_true')
args = ap.parse_args()

commands = [(ROOT, [sys.executable, 'tools/build.py'])]
engine = ROOT / 'tests' / 'engine'
commands += [(engine, ['node', f.name]) for f in sorted(engine.glob('test_*.js'))]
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
