"""Local validation entry point; no application code changes."""
from pathlib import Path
import argparse, subprocess, sys
p=argparse.ArgumentParser();p.add_argument('--engine-only',action='store_true');a=p.parse_args()
s=Path(__file__).resolve().parents[1]/'source'
commands=[[sys.executable,'build.py']]+[['node',f.name] for f in sorted(s.glob('test_*.js'))]
if not a.engine_only: commands += [[sys.executable,f.name] for f in sorted(s.glob('test_*.py'))]
failed=[]
for cmd in commands:
    print('\n>>> '+' '.join(cmd),flush=True)
    if subprocess.run(cmd,cwd=s).returncode: failed.append(cmd)
print(f'\n{len(commands)-len(failed)}/{len(commands)} commands passed')
for cmd in failed: print('FAILED:', ' '.join(cmd))
sys.exit(bool(failed))
