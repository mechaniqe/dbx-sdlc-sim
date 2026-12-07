"""Shared setup for the Playwright browser tests.

Environment:
  SDLC_BROWSER      chromium (default), firefox or webkit
  CHROMIUM_PATH     use a system Chromium executable instead of Playwright's
  SDLC_NO_SANDBOX=1 launch with --no-sandbox (containers/CI only)
"""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VERSION = (ROOT / 'VERSION').read_text(encoding='utf-8').strip()
BUILD = ROOT / 'dist' / f'SDLC_Single_Player_v{VERSION}.html'
BROWSER = os.environ.get('SDLC_BROWSER', 'chromium')
# Screenshots from other browsers go to their own subfolder.
OUT = ROOT / 'test-output' / ('' if BROWSER == 'chromium' else BROWSER)
OUT.mkdir(parents=True, exist_ok=True)
# Laptop viewports: the workshop's 1920x1080 laptops, and 1366x768 as the smallest supported size.
VIEWPORTS = [(1920, 1080), (1366, 768)]


def game_html():
    """Contents of the current build (run tools/build.py first), in test mode: the game then
    draws its random unit names from a fixed seed, so runs and screenshots repeat (presentation
    only; the simulation is seeded anyway). page.set_content() skips init scripts, so the flag is
    written into the page itself."""
    html = BUILD.read_text(encoding='utf-8')
    return html.replace('<head>', '<head><script>window.__sdlcTestMode = true</script>', 1)


def past_process_announcement(page):
    """Launch and run to week 2 (time.process_unlock_tick), where the Process tab opens with its
    own announcement (every advance stops there), then close it and return to the Team tab."""
    page.evaluate(
        '(t => __sdlc.advance(Math.max(0, t - __sdlc.lab.tick)))(__sdlc.lab.c.time.process_unlock_tick)'
    )
    page.click('#ack')
    page.evaluate("__sdlc.switchTab('office')")


def past_recap(page):
    """At an AI milestone (time.assistance_unlock_tick or agents_unlock_tick) the recap of the
    phase that just ended shows first; continue past it to the phase announcement."""
    page.click('#recapNext')
    assert page.locator('#ack').is_visible()


def browser_options():
    exe = os.environ.get('CHROMIUM_PATH')
    options = {'args': ['--no-sandbox']} if os.environ.get('SDLC_NO_SANDBOX') == '1' else {}
    if exe:
        options['executable_path'] = exe
    return options


def launch(p):
    """Launch the browser selected by SDLC_BROWSER."""
    if BROWSER == 'chromium':
        return p.chromium.launch(**browser_options())
    return getattr(p, BROWSER).launch()
