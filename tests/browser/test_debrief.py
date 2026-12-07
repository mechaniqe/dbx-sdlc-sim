"""Guided debrief (v0.12): opens by itself at the deadline, walks five steps with one discussion
prompt each (Next, Back and the step tabs), closes with Esc and reopens from Insights; the export
carries the same numbers. Not offered before the deadline, and only opened once per run."""

import json

from browser_helpers import OUT, VIEWPORTS, game_html, launch, past_process_announcement
from playwright.sync_api import sync_playwright

TITLES = [
    'What your unit delivered',
    'Where work waited',
    'What AI changed, phase by phase',
    'What review and supervision cost',
    'What would you change?',
]


def tool(page, button):
    if not page.locator('#tools').is_visible():
        page.click('#settings')
    page.click(button)
    if page.locator('#tools').is_visible() and not page.locator('dialog[open]').count():
        page.click('#settings')


def to_phase(page, tick):
    page.evaluate(f'__sdlc.advance({tick} - __sdlc.lab.tick)')
    page.click('#ack')
    page.get_by_role('button', name='Done', exact=True).click()


def heading(page):
    return page.locator('#content h2').first.inner_text()


def check_step(page, i, where):
    assert page.locator('dialog[open]').count(), where
    assert heading(page) == TITLES[i], (where, heading(page))
    assert f'STEP {i + 1} OF 5' in page.locator('#content .eyebrow').first.inner_text(), where
    tabs = page.locator('#content .debrief-steps button')
    assert tabs.count() == 5, where
    assert tabs.nth(i).get_attribute('aria-current') == 'step', where
    text = page.locator('#modal').inner_text()
    for bad in ('undefined', 'NaN', '[object Object]'):
        assert bad not in text, (where, bad)
    if i < 4:
        assert page.locator('#content .debrief-prompt').count() == 1, where


with sync_playwright() as p:
    b = launch(p)
    for w, h in VIEWPORTS:
        page = b.new_page(viewport={'width': w, 'height': h})
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        tool(page, '#preset')
        past_process_announcement(page)
        page.evaluate("__sdlc.lab.command({op:'queue_process',id:'ci'})")
        to_phase(page, 120)
        page.evaluate(
            "__sdlc.lab.command({op:'set_org_execution_method',stage:'dev',method:'generated'})"
        )
        to_phase(page, 240)
        page.locator('#scene .server-slot').first.click()
        page.select_option('#agentStage', 'ba')
        page.click('#activate')
        page.evaluate('__sdlc.advance(200)')
        # Before the deadline there is no debrief and no button for it.
        assert not page.evaluate('__sdlc.end()')
        assert not page.locator('dialog[open]').count()
        page.click('[data-tab=insights]')
        assert not page.locator('[data-action=openDebrief]').count()

        # At the deadline it opens by itself, at step 1.
        page.evaluate('__sdlc.advance(480)')
        assert page.evaluate('__sdlc.end()')
        check_step(page, 0, 'auto-open')
        assert page.locator('#insightsView').is_visible()
        page.screenshot(path=f'{OUT}/sdlc_debrief_outcome_{w}.png')

        # Next through every step, then Back.
        for i in range(1, 5):
            page.locator('#content .debrief-nav button.primary').click()
            check_step(page, i, f'next {i}')
            assert page.evaluate(
                '(() => { const r = __sdlc.dialog.getBoundingClientRect();'
                f' return r.left >= 0 && r.top >= 0 && r.right <= {w} && r.bottom <= {h}; }})()'
            ), f'step {i} outside the viewport'
        page.locator('#content .debrief-nav button', has_text='Back').click()
        check_step(page, 3, 'back')

        # Step tabs jump; the phase tables have one column per phase.
        page.locator('#content .debrief-steps button').nth(2).click()
        check_step(page, 2, 'tab')
        heads = page.locator('#content .data-table').first.locator('thead th').all_inner_texts()
        assert heads[1:] == ['Human-led', 'AI-assisted', 'Agentic'], heads
        # Defects by production method, with its caveat; the AI choice made in phase 2 shows.
        assert 'Defects by production method' in page.locator('#content').inner_text()
        assert page.locator('#content .debrief-caveat').count() == 1
        methods = page.locator('#content .data-table').nth(1).locator('tbody th').all_inner_texts()
        assert methods and set(methods) <= {
            'Human only',
            'AI-assisted',
            'AI-generated',
            'Autonomous agent',
        }, methods
        page.screenshot(path=f'{OUT}/sdlc_debrief_ai_{w}.png')
        page.locator('#content .debrief-steps button').nth(1).click()
        check_step(page, 1, 'tab waits')

        # Esc closes it; Insights offers it again, from step 1.
        page.keyboard.press('Escape')
        assert not page.locator('dialog[open]').count()
        page.click('[data-tab=insights]')
        page.locator('#report [data-action=openDebrief]').click()
        check_step(page, 0, 'reopen')

        # Export from the last step: the file carries the debrief's numbers.
        page.locator('#content .debrief-steps button').nth(4).click()
        check_step(page, 4, 'reflect')
        with page.expect_download() as download:
            page.locator('#content [data-action=exportRun]').click()
        data = json.loads(open(download.value.path(), encoding='utf-8').read())
        d = data['debrief']
        assert d['final'] and d['tick'] == 480
        assert [x['phase'] for x in d['phases']] == [1, 2, 3]
        assert sum(x['ticks'] for x in d['phases']) == 480
        assert d['metrics'] == data['metrics']
        assert sum(x['escaped'] for x in d['defects']) == data['metrics']['escaped']
        assert d['phases'][1]['decisions']['workingStyle'] >= 1, d['phases'][1]['decisions']
        assert d['phases'][2]['decisions']['agents'] >= 1, d['phases'][2]['decisions']
        assert [x['agentWork'] for x in d['phases']] == [
            x['agent'] for x in data['telemetry']['phases']
        ]
        page.locator('#content [data-action=closeDebrief]').click()
        assert not page.locator('dialog[open]').count()

        # It opens once per run: stepping on after the deadline does not reopen it.
        page.evaluate('__sdlc.advance(5)')
        assert not page.locator('dialog[open]').count()

        # Restart: a new run has no debrief until its own deadline.
        tool(page, '#restart')
        page.click('#confirmRestart')
        if page.locator('#tools').is_visible():
            page.click('#settings')
        assert page.evaluate('__sdlc.lab.tick') == 0
        assert not page.locator('dialog[open]').count()
        assert not page.locator('[data-action=openDebrief]').count()

        assert not errors, errors
        print(f'PASS guided debrief {w} {h}', flush=True)
        page.close()
    b.close()
