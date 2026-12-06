"""Build the game into one offline HTML file: dist/SDLC_Single_Player_v<VERSION>.html

Thin wrapper around the Vite build (vite.config.js, the same as `npm run build`), so
`python tools/build.py` and tools/check.py keep working. Needs `npm install` once.
"""

from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
VERSION = (ROOT / 'VERSION').read_text(encoding='utf-8').strip()
OUT = ROOT / 'dist' / f'SDLC_Single_Player_v{VERSION}.html'
VITE = ROOT / 'node_modules' / 'vite' / 'bin' / 'vite.js'


def build():
    if not VITE.exists():
        sys.exit('Vite is not installed: run `npm install` first.')
    result = subprocess.run(['node', str(VITE), 'build', '--logLevel', 'warn'], cwd=ROOT)
    if result.returncode or not OUT.exists():
        sys.exit(f'Build failed (exit {result.returncode}).')
    return OUT


if __name__ == '__main__':
    print('Built', build().relative_to(ROOT))
