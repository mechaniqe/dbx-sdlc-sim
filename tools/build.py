"""Assemble src/ into one offline HTML file: dist/SDLC_Single_Player_v<VERSION>.html

app.html contains placeholder comments that are replaced with the stylesheets,
the JSON config, the engine and the UI modules (in the order below).
"""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src'
VERSION = (ROOT / 'VERSION').read_text(encoding='utf-8').strip()
OUT = ROOT / 'dist' / f'SDLC_Single_Player_v{VERSION}.html'

# UI modules concatenated into /*APP*/, in load order.
APP_MODULES = [
    'app.js',
    'assets.js',
    'office.js',
    'hybrid.js',
    'insights_model.js',
    'supervision_model.js',
    'supervision.js',
    'performance.js',
]


def read(rel):
    return (SRC / rel).read_text(encoding='utf-8')


def build():
    html = read('app.html')
    html = html.replace('/*FIXED_MOBILE*/', read('fixed_mobile.css'))
    html = html.replace('/*DESKTOP*/', read('desktop.css'))
    html = html.replace(
        '/*CONFIG*/',
        'const BASE='
        + read('config/balance_config.json')
        + ';const SCENARIOS='
        + read('config/scenarios.json')
        + ';',
    )
    html = html.replace('/*ENGINE*/', read('engine.js'))
    html = html.replace('/*APP*/', '\n'.join(read(m) for m in APP_MODULES))
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(html, encoding='utf-8', newline='\n')
    return OUT


if __name__ == '__main__':
    print('Built', build().relative_to(ROOT))
