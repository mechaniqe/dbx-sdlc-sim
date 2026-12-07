"""Representative live runs through all three phases, driven through the UI (release validation).

Three strategies from docs/09_ROADMAP.md: conventional automation, selective AI assistance and a
lean governed hybrid. The team is hired through the desk grid, milestones are advanced with the
playtest toolbar, and AI and agents are configured through the editors. At every milestone all
four tabs and the Insights dialogs are opened, and every waiting feature must have an
explanation. At the end: final evaluation, report export, restart and new run.
Writes test-output/playthrough_summary.json.
"""

import json

from browser_helpers import OUT, VIEWPORTS, game_html, launch, past_recap
from playwright.sync_api import sync_playwright

# (profession, responsibilities to tick in addition to the primary one, release approver)
TEAM = [
    ('Project Manager', ['ba'], False),
    ('Business Analyst', [], False),
    ('Technical Lead', ['deploy'], True),
    ('Software Developer', [], False),
    ('Software Developer', ['deploy'], False),
    ('QA Engineer', [], True),
]
INSIGHTS = ['Delivery health', 'Phase results', 'Quality & costs', 'Capacity', 'Trend details']


def close_dialog(page):
    if page.locator('dialog[open]').count():
        page.click('#close')


def tool(page, button):
    if not page.locator('#tools').is_visible():
        page.click('#settings')
    page.click(button)
    close_tools(page)


def close_tools(page):
    # The playtest toolbar overlays the office; close it once no dialog is in the way.
    if page.locator('#tools').is_visible() and not page.locator('dialog[open]').count():
        page.click('#settings')


def hire_team(page):
    page.click('#quickLayout')
    for i, (profession, extra, approver) in enumerate(TEAM):
        page.locator('#deskGrid button').nth(i).click()
        page.locator('.rolecard', has_text=profession).click()
        for k in extra:
            page.locator(f'#hireAlloc [data-check={k}]').check()
        if approver:
            page.locator('#releaseApprover').check()
        page.click('#confirmHire')
    assert page.evaluate('__sdlc.humans().length') == len(TEAM)


def worker_scope(page, desk):
    """Open a desk's inspector (desk grid stays on), shown beside the office."""
    page.click('[data-tab=office]')
    page.locator('#deskGrid button').nth(desk).click()
    return page.locator('#desktopWorker')


def configure_employee(page, desk, duties=(), style=None):
    scope = worker_scope(page, desk)
    scope.get_by_role('button', name='Configure employee').click()
    for k in duties:
        page.locator(f'[data-duty={k}]').check()
    if style:
        stage, execution, method = style
        page.locator('[data-editor-tab=style]').click()
        page.locator(f'[data-expand={stage}]').click()
        page.locator(
            f'input[data-follow={stage}]'
        ).uncheck()  # own working style, not the org policy
        page.locator(f'input[name=exec-{stage}][value={execution}]').check()
        page.locator(f'input[name=method-{stage}][value={method}]').check()
    page.click('#saveEmployee')
    close_dialog(page)


def selective_ai(page):
    # Developers execute with AI assistance; their peer review stays human.
    for desk in (3, 4):
        configure_employee(page, desk, style=('dev', 'assisted', 'human'))
    devs = page.evaluate("__sdlc.humans().filter(w=>w.role==='dev').map(w=>w.exec.dev)")
    assert devs == ['assisted', 'assisted'], devs


def governed_hybrid(page):
    # Knowledge base maintained by the BA, Tech Lead supervises a Development agent whose output
    # is reviewed by an independent human.
    page.click('[data-tab=process]')
    page.locator('#processView button:visible', has_text='Shared knowledge').first.click()
    page.locator('button:visible', has_text='Enable knowledge base').click()
    assert page.evaluate('__sdlc.lab.knowledge.enabled')
    close_dialog(page)
    configure_employee(page, 1, duties=['knowledge'])
    configure_employee(page, 2, duties=['supervision'])
    page.click('[data-tab=office]')
    page.click('#quickLayout')  # agent devices live in the isometric office
    page.locator('#scene .server-slot').first.locator('.rack-tag').click()
    page.select_option('#agentStage', 'dev')
    assert page.locator('#agentCoverage .coverage').get_attribute('data-coverage') == 'ok'
    page.click('#activate')
    agent = page.evaluate('__sdlc.agents()[0].id')
    page.evaluate(f"__sdlc.inspect('{agent}')")
    page.click('text=Configure agent')
    page.locator('input[name=owner][value=peer]').check()
    page.locator('input[name=method][value=human]').check()
    page.click('#saveAgent')
    close_dialog(page)
    page.click('#quickLayout')
    assert page.evaluate(f"__sdlc.worker('{agent}').review.dev.owner") == 'peer'


STRATEGIES = {
    'conventional': {},
    'selective_ai': {2: selective_ai},
    'governed_hybrid': {2: selective_ai, 3: governed_hybrid},
}


def check_milestone(page, label):
    """All tabs and Insights dialogs open; every waiting feature has an explanation."""
    for t in ['office', 'project', 'process', 'insights']:
        page.click(f'[data-tab={t}]')
        assert page.locator(f'#{t}View').is_visible(), (label, t)
    for name in INSIGHTS:
        page.locator('#insightsView').get_by_role('button', name=name, exact=True).click()
        assert page.locator('dialog[open]').inner_text().strip(), (label, name)
        page.click('#close')
    unexplained = page.evaluate(
        """__sdlc.lab.features.filter(f => !f.released && f.release_tick <= __sdlc.lab.tick)
             .filter(f => !String(__sdlc.fstatus(f) || '').trim() || !String(__sdlc.explain(f) || '').trim())
             .map(f => f.id)"""
    )
    assert not unexplained, (label, unexplained)
    page.click('[data-tab=office]')


summary = {}
with sync_playwright() as p:
    b = launch(p)
    for w, h in VIEWPORTS:
        for strategy, steps in STRATEGIES.items():
            page = b.new_page(viewport={'width': w, 'height': h})
            page.set_default_timeout(5000)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.set_content(game_html())
            page.click('#join')
            hire_team(page)
            # Before launch only the Team tab is open.
            locked = page.locator('nav [aria-disabled=true]')
            assert [b.get_attribute('data-tab') for b in locked.all()] == [
                'project',
                'process',
                'insights',
            ]
            phases = []
            for target in (120, 240, 480):
                # A few single hours, then the rest of the phase.
                for _ in range(3):
                    tool(page, '#step')
                tool(page, '#advance')
                if target == 120:  # week 2: Process opens with its own announcement
                    assert page.evaluate('__sdlc.lab.tick') == 40, strategy
                    page.click('#ack')
                    assert page.locator('#processView').is_visible()
                    check_milestone(page, f'{strategy}@week2')
                    tool(page, '#advance')
                assert page.evaluate('__sdlc.lab.tick') == target, (strategy, target)
                if target < 480:
                    past_recap(page)
                    page.click('#ack')
                    close_dialog(page)
                    close_tools(page)
                    # Only the Team tab is open until the players finish the AI setup.
                    page.get_by_role('button', name='Done', exact=True).click()
                    check_milestone(page, f'{strategy}@{target}')
                    phase = page.evaluate('__sdlc.phase()')
                    if phase in steps:
                        steps[phase](page)
                phases.append(page.evaluate('({tick: __sdlc.lab.tick, ...__sdlc.lab.metrics()})'))

            # Final evaluation and latent defects revealed only now.
            assert page.evaluate('__sdlc.end()')
            assert page.locator('#insightsView').is_visible()
            # The guided debrief opens by itself (test_debrief.py walks it).
            assert page.locator('#content h2').first.inner_text() == 'What your unit delivered'
            page.keyboard.press('Escape')
            assert not page.locator('dialog[open]').count()
            assert 'Final evaluation' in page.locator('#report').inner_text()
            check_milestone(page, f'{strategy}@end')
            page.click('[data-tab=insights]')
            page.screenshot(path=f'{OUT}/sdlc_playthrough_{strategy}_{w}.png')
            with page.expect_download() as download:
                page.locator('button', has_text='Export').first.click()
            assert download.value.suggested_filename == 'sdlc-final-report.json'
            close_dialog(page)

            # Restart restores the launch team; new run returns to onboarding.
            tool(page, '#restart')
            page.click('#confirmRestart')
            assert page.evaluate('__sdlc.lab.tick') == 0 and page.evaluate(
                '__sdlc.humans().length'
            ) == len(TEAM)
            assert page.evaluate(
                "__sdlc.humans().filter(w=>w.role==='dev').map(w=>w.exec.dev||'manual')"
            ) == [
                'manual',
                'manual',
            ], 'restart kept phase-2 AI settings'
            tool(page, '#new')
            page.click('#confirmRestart')
            assert page.locator('#intro').is_visible()

            assert not errors, (strategy, w, errors)
            final = phases[-1]
            summary.setdefault(strategy, {})[w] = final
            print(
                f'PASS {strategy} {w}: released {final["released"]}/10, value {final["value"]},'
                f' spent ${final["spent"]:,.0f}, quality {final["quality"]}',
                flush=True,
            )
            page.close()
    b.close()

# Same decisions at every viewport must give the same result (determinism through the UI).
for strategy, runs in summary.items():
    a, c = runs[1920], runs[1366]
    assert a == c, (strategy, a, c)
values = {s: r[1920]['value'] for s, r in summary.items()}
assert len(set(values.values())) > 1, f'strategies indistinguishable: {values}'
(OUT / 'playthrough_summary.json').write_text(json.dumps(summary, indent=2), encoding='utf-8')
print('PASS playthrough: three strategies, all phases, final evaluation, export, restart, new run')
