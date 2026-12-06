"""Shared setup for the Playwright browser tests.

Environment:
  CHROMIUM_PATH     use a system Chromium executable instead of Playwright's
  SDLC_NO_SANDBOX=1 launch with --no-sandbox (containers/CI only)
"""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VERSION = (ROOT / 'VERSION').read_text(encoding='utf-8').strip()
BUILD = ROOT / 'dist' / f'SDLC_Single_Player_v{VERSION}.html'
OUT = ROOT / 'test-output'
OUT.mkdir(exist_ok=True)


def game_html():
    """Contents of the current build (run tools/build.py first)."""
    return BUILD.read_text(encoding='utf-8')


def browser_options():
    exe = os.environ.get('CHROMIUM_PATH')
    options = {'args': ['--no-sandbox']} if os.environ.get('SDLC_NO_SANDBOX') == '1' else {}
    if exe:
        options['executable_path'] = exe
    return options
