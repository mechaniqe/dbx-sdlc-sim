"""Playtest 1 UI fixes (v0.10.18): calendar clock, desk tags above heads in both rows, editor tab
bar, who supervises an agent (panel line, grouped coverage, office link), phase and competency
tables, working-style trade-off lines derived from the config."""

import re

from browser_helpers import VIEWPORTS, game_html, launch, past_process_announcement, past_recap
from playwright.sync_api import sync_playwright

TEAM = """() => {
  const team = [['pm', {pm: 1}], ['ba', {ba: 1}], ['tech_lead', {arch: 1, deploy: 1}],
                ['dev', {dev: 1}], ['qa', {qa: 1}], ['dev', {dev: 1}]];
  for (const [role, allocations] of team) {
    const id = 'H' + ++__sdlc.serial;
    if (!__sdlc.lab.command({op: 'hire', id, role, allocations})) throw Error('hire ' + role);
    __sdlc.slots[__sdlc.slots.indexOf(null)] = id;
  }
  __sdlc.render();
}"""

with sync_playwright() as p:
    b = launch(p)
    for w, h in VIEWPORTS:
        page = b.new_page(viewport={'width': w, 'height': h})
        page.set_default_timeout(3500)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        page.evaluate(TEAM)

        # Item 7: week of the project, weekday and time of day.
        assert page.locator('#clock').inner_text() == 'Week 1 of 12 · Mon 9:00'
        past_process_announcement(page)  # Monday of week 2
        page.evaluate('__sdlc.advance(13)')
        assert page.locator('#clock').inner_text() == 'Week 2 of 12 · Tue 14:00'
        stamp = page.locator('#events small').first.inner_text()
        assert re.match(r'Week \d+ · (Mon|Tue|Wed|Thu|Fri) \d+:00 · ', stamp), stamp

        # Item 6: every staffed desk's tag sits at the same place relative to its desk, front row
        # included (vacant desks have no person, so their outline differs).
        tops = page.evaluate(
            """() => [...document.querySelectorAll('#scene .desk-tag')].filter(g => __sdlc.slots[+g.dataset.desk]).map(g => {
                 const desk = document.querySelectorAll('#scene .office-desk')[+g.dataset.desk];
                 return [g.getBoundingClientRect().top, desk.getBoundingClientRect().top];
               })"""
        )
        assert len(tops) == 6  # staffed desks, both rows
        offsets = [tag - desk for tag, desk in tops]
        assert max(offsets) - min(offsets) < 2, tops  # same placement in both rows

        page.evaluate('__sdlc.advance(120)')
        past_recap(page)
        page.click('#ack')

        # Item 3: the editor switch is a tab bar; item 4: trade-off line under each option.
        page.evaluate("__sdlc.inspect('H4')")
        page.locator('#desktopWorker').get_by_role('button', name='Configure employee').click()
        tab = page.locator('[data-editor-tab=duties]')
        assert tab.evaluate('e => getComputedStyle(e).borderBottomStyle') == 'solid'
        page.locator('[data-editor-tab=style]').click()
        page.locator('[data-expand=dev]').click()
        page.locator('input[data-follow=dev]').uncheck()  # own working style, not the org policy
        notes = page.locator('input[name=exec-dev] ~ span .option-note').all_inner_texts()
        assert notes == [
            'Baseline effort and defect risk',
            '−28% effort · −5% defect risk · light compute',
            '−51% effort · +35% defect risk · heavy compute · +50% human review time',
        ], notes
        page.click('#cancelEmployee')

        page.evaluate('__sdlc.advance(120)')
        past_recap(page)
        page.click('#ack')

        # Item 10: an agent's panel names its supervisor; the coverage card groups people.
        assert page.evaluate(
            "__sdlc.lab.command({op:'activate_agent',id:'A1',stage:'dev',function:'execution',"
            "review_owner:'self',review_method:'ai_only'})"
        )
        page.evaluate("__sdlc.inspect('A1')")
        line = page.locator('#desktopWorker .supervised-by')
        assert line.get_attribute('data-coverage') == 'warn'
        assert 'Nobody' in line.inner_text()
        assert page.evaluate(
            "__sdlc.lab.command({op:'set_allocations',worker:'H4',allocations:{dev:1,supervision:1}})"
        )
        page.evaluate("__sdlc.render(); __sdlc.inspect('A1')")
        line = page.locator('#desktopWorker .supervised-by')
        assert line.get_attribute('data-coverage') == 'ok'
        assert 'Software Developer · desk 4' in line.inner_text(), line.inner_text()
        groups = page.locator('#desktopWorker .coverage-group').all_inner_texts()
        assert [g.lower() for g in groups] == ['assigned supervisors', 'could supervise'], groups
        assert (
            page.locator('#hybridRelation').inner_text().startswith('Software Developer supervises')
        )

        # Item 13: phase results and competency use are tables.
        page.evaluate("__sdlc.advance(8); __sdlc.switchTab('insights')")
        page.get_by_role('button', name='Phase results', exact=True).click()
        heads = page.locator('dialog .data-table thead th').all_inner_texts()
        assert heads[1:] == ['Human-led', 'AI-assisted', 'Agentic'], heads
        assert page.locator('dialog .data-table tbody tr').count() == 9
        page.click('#close')
        page.get_by_role('button', name='Capacity', exact=True).click()
        page.get_by_role('button', name='Inspect competency use').click()
        assert page.locator('dialog .data-table').count() == 2
        page.get_by_role('button', name='Inspect employee').first.click()
        assert 'Employee competency use' in page.locator('dialog').inner_text()

        assert not errors, errors
        print('PASS playtest UI', w, h, flush=True)
        page.close()
    b.close()
