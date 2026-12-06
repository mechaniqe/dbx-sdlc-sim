"""Portable Playwright launch configuration for local smoke tests."""
import os
from pathlib import Path

def browser_options():
    Path('test-output').mkdir(exist_ok=True)
    exe = os.environ.get('CHROMIUM_PATH')
    options = {'args': ['--no-sandbox']} if os.environ.get('SDLC_NO_SANDBOX') == '1' else {}
    if exe:
        options['executable_path'] = exe
    return options
