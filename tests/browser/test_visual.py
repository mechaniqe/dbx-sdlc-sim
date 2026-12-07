"""Visual regression: key screens compared against committed baseline screenshots.

Drives the game through the UI only (no page globals), so the same script checks any build:
intro, office (isometric and desk grid) during setup and in each phase, worker inspector, every
tab, the announcements (Process in week 2, then each phase), the Insights dialogs, the guided
debrief (three of its five steps) and the final report, at both laptop viewports
(browser_helpers.VIEWPORTS).

    python test_visual.py           # compare against baselines/<browser>/
    python test_visual.py --update  # rewrite the baselines (review the images before committing)

Baselines are per browser and were captured on Windows: font rendering differs between operating
systems, so another OS needs its own --update. A pixel counts as different when a colour channel
differs by more than CHANNEL_TOLERANCE; a screen fails when more than MAX_DIFF_FRACTION of its
pixels differ (font anti-aliasing noise), or when its size changes. On failure the actual image
and a diff mask are written to test-output/visual/<browser>/.
"""

import io
import sys

import numpy as np
from browser_helpers import BROWSER, OUT, ROOT, VIEWPORTS, game_html, launch
from PIL import Image
from playwright.sync_api import sync_playwright

BASELINES = ROOT / 'tests' / 'browser' / 'baselines' / BROWSER
RESULTS = ROOT / 'test-output' / 'visual' / BROWSER
CHANNEL_TOLERANCE = 16
MAX_DIFF_FRACTION = 0.0001
INSIGHTS = ['Delivery health', 'Phase results', 'Quality & costs', 'Capacity', 'Trend details']
UPDATE = '--update' in sys.argv

# Sprites are data URIs drawn by SVG <image>; decode them all before a capture.
SETTLE = """async () => {
  const hrefs = new Set([...document.querySelectorAll('image')].map(i => i.getAttribute('href')));
  await Promise.all([...hrefs].map(h => { const im = new Image(); im.src = h; return im.decode().catch(() => {}); }));
  await document.fonts.ready;
  window.scrollTo(0, 0);
  document.activeElement?.blur();
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
}"""

# The status toast clears itself after six seconds, so whether it shows depends on test speed.
HIDE = '#message { visibility: hidden !important; }'

failures, captured = [], []


def compare(name, png):
    baseline = BASELINES / f'{name}.png'
    if UPDATE:
        baseline.write_bytes(png)
        return
    if not baseline.exists():
        failures.append(f'{name}: no baseline (run test_visual.py --update)')
        return
    actual = np.asarray(Image.open(io.BytesIO(png)).convert('RGB'), dtype=np.int16)
    expected = np.asarray(Image.open(baseline).convert('RGB'), dtype=np.int16)
    if actual.shape != expected.shape:
        (RESULTS / f'{name}.actual.png').write_bytes(png)
        failures.append(f'{name}: size {actual.shape[1::-1]} != baseline {expected.shape[1::-1]}')
        return
    diff = np.abs(actual - expected).max(axis=2) > CHANNEL_TOLERANCE
    changed = int(diff.sum())
    if changed > MAX_DIFF_FRACTION * diff.size:
        (RESULTS / f'{name}.actual.png').write_bytes(png)
        Image.fromarray((diff * 255).astype(np.uint8)).save(RESULTS / f'{name}.diff.png')
        failures.append(f'{name}: {changed} pixels differ ({100 * changed / diff.size:.3f}%)')


def shot(page, name, full_page=True):
    page.mouse.move(0, 0)
    page.evaluate(SETTLE)
    png = page.screenshot(full_page=full_page, animations='disabled', style=HIDE)
    (OUT / 'visual').mkdir(exist_ok=True)
    (OUT / 'visual' / f'{name}.png').write_bytes(png)
    compare(name, png)
    captured.append(name)


def dialog_shot(page, name):
    assert page.locator('dialog[open]').count(), name
    shot(page, name, full_page=False)
    # A recap or an announcement has no ×; only its Continue button closes it.
    for button in ('#recapNext', '#ack', '#close'):
        if page.locator(button).is_visible():
            page.click(button)
            break


def tool(page, button):
    if not page.locator('#tools').is_visible():
        page.click('#settings')
    page.click(button)
    close_tools(page)


def close_tools(page):
    # The playtest toolbar overlays the office; close it once no dialog is in the way.
    if page.locator('#tools').is_visible() and not page.locator('dialog[open]').count():
        page.click('#settings')


def office_views(page, label):
    page.click('[data-tab=office]')
    shot(page, f'{label}_office')
    page.click('#quickLayout')
    shot(page, f'{label}_grid')
    page.click('#quickLayout')


def tabs(page, label):
    for t in ['project', 'process', 'insights']:
        page.click(f'[data-tab={t}]')
        shot(page, f'{label}_{t}')
    page.click('[data-tab=office]')


def run(page, w):
    def name(s):
        return f'{s}_{w}'

    shot(page, name('intro'))
    page.click('#join')
    tool(page, '#preset')
    office_views(page, name('setup'))

    tool(page, '#advance')  # week 2: Process opens
    dialog_shot(page, name('announce_process'))
    close_tools(page)
    tool(page, '#advance')  # tick 120: the phase 1 recap, then AI assistance
    dialog_shot(page, name('recap_phase1'))
    dialog_shot(page, name('announce_ai'))
    close_tools(page)
    office_views(page, name('w4'))  # only the Team tab open, with the setup card
    page.click('#quickLayout')
    page.locator('#deskGrid button').nth(1).click()  # Business Analyst
    if page.locator('dialog[open]').count():
        dialog_shot(page, name('w4_inspector'))
    else:
        shot(page, name('w4_inspector'))
    page.click('#quickLayout')
    page.get_by_role('button', name='Done', exact=True).click()
    tabs(page, name('w4'))

    tool(page, '#advance')  # tick 240: the phase 2 recap, then agents
    dialog_shot(page, name('recap_phase2'))
    dialog_shot(page, name('announce_agents'))
    close_tools(page)
    page.locator('#scene .server-slot').first.locator('.rack-tag').click()
    page.select_option('#agentStage', 'dev')
    shot(page, name('w7_activate'), full_page=False)
    page.click('#activate')
    office_views(page, name('w7'))
    tabs(page, name('w7'))
    page.click('[data-tab=insights]')
    for label in INSIGHTS:
        page.locator('#insightsView').get_by_role('button', name=label, exact=True).click()
        dialog_shot(page, name('w7_insights_' + label.split()[0].lower()))

    tool(page, '#advance')  # deadline: the guided debrief opens by itself
    for step, label in [(0, 'outcome'), (2, 'ai'), (3, 'review')]:
        page.locator('#content .debrief-steps button').nth(step).click()
        shot(page, name('debrief_' + label), full_page=False)
    page.click('#close')
    close_tools(page)
    assert page.locator('#insightsView').is_visible()
    shot(page, name('final_insights'))
    page.click('[data-tab=project]')
    shot(page, name('final_project'))


BASELINES.mkdir(parents=True, exist_ok=True)
RESULTS.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = launch(p)
    for w, h in VIEWPORTS:
        page = b.new_page(
            viewport={'width': w, 'height': h},
            device_scale_factor=1,
            locale='en-US',
            timezone_id='UTC',
        )
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        run(page, w)
        assert not errors, errors
        page.close()
    b.close()

if UPDATE:
    print(f'UPDATED {len(captured)} baselines in {BASELINES.relative_to(ROOT)}')
elif failures:
    print('\n'.join('FAIL ' + f for f in failures))
    sys.exit(f'{len(failures)}/{len(captured)} screens differ from {BASELINES.relative_to(ROOT)}')
else:
    print(f'PASS {len(captured)} screens match the {BROWSER} baselines')
