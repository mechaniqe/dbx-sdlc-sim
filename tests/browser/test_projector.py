"""Projector page (src/projector.html, dist/projector/projector.html): each view rendered from
fixed projections (projector_fixture.js: seven teams, one catching up) at the projector's
1920x1080 and at 1366x768. Checks that every view fits the screen without scrolling, names
every team, shows no hidden-state wording before the final reveal and no "undefined"/"NaN".
Screenshots go to test-output/projector_<view>_<w>x<h>.png; they are not compared with
baselines (the game's visual regression is test_visual.py)."""

import json
import subprocess
from pathlib import Path

from browser_helpers import OUT, ROOT, launch
from playwright.sync_api import sync_playwright

PAGE = ROOT / 'dist' / 'projector' / 'projector.html'
assert PAGE.exists(), 'build the projector first: npm run build:facilitator'
HERE = Path(__file__).resolve().parent
fixture = json.loads(
    subprocess.run(
        ['node', 'projector_fixture.js'], cwd=HERE, capture_output=True, check=True, text=True
    ).stdout
)
html = PAGE.read_text(encoding='utf-8').replace(
    '<head>', '<head><script>window.__projectorTestMode = true</script>', 1
)
# Wording that belongs to the final reveal only.
HIDDEN_WORDS = ['Escaped', 'Critical escapes', 'Never detected', 'Simulated', 'final quality']

with sync_playwright() as p:
    b = launch(p)
    for w, h in [(1920, 1080), (1366, 768)]:
        page = b.new_page(viewport={'width': w, 'height': h})
        page.set_default_timeout(4000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(html)
        for name, proj in fixture.items():
            page.evaluate('p => window.__projector.render(p)', proj)
            text = page.inner_text('body')
            for t in proj['teams']:
                assert t['alias'] in text, (name, t['alias'])
            assert 'undefined' not in text and 'NaN' not in text, name
            if name != 'reveal':
                for word in HIDDEN_WORDS:
                    assert word.lower() not in text.lower(), (name, word)
            else:
                assert 'Simulated hidden defects' in text
            if name in ('live', 'landscape', 'ecosystem_mid'):
                assert 'catching up' in text or name == 'ecosystem_mid', name
            # Fits the screen: nothing scrolls or is cut off.
            fit = page.evaluate(
                """() => {
                    const d = document.documentElement, m = document.getElementById('main');
                    const kids = [...m.querySelectorAll('.card, tr, svg')];
                    const bottom = Math.max(0, ...kids.map(k => k.getBoundingClientRect().bottom));
                    return { sw: d.scrollWidth, cw: d.clientWidth,
                             bottom, mainBottom: m.getBoundingClientRect().bottom };
                }"""
            )
            assert fit['sw'] <= fit['cw'], (name, w, fit)
            assert fit['bottom'] <= fit['mainBottom'] + 1, (name, w, fit)
            if name in ('live', 'landscape'):
                assert page.locator('#main svg text.label').count() == len(proj['teams'])
            page.screenshot(path=str(OUT / f'projector_{name}_{w}x{h}.png'))
        assert not errors, errors
        print('PASS', w, h, flush=True)
        page.close()
    b.close()
