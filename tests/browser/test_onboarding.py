"""Onboarding beats (playtest items 1, 2 and 5): only the Team tab before launch; Project and
Insights open at launch; Process opens in week 2 with its own announcement; after each AI
announcement only the Team tab is open until the players change how someone works with AI, press
Done, or resume the clock. Restart locks the tabs again."""

from browser_helpers import VIEWPORTS, game_html, launch, past_recap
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

        def locked():
            return [
                b.get_attribute('data-tab') for b in page.locator('nav [aria-disabled=true]').all()
            ]

        def visible_tab():
            return page.evaluate(
                "['office','project','process','insights'].find(t => !document.getElementById(t + 'View').classList.contains('hidden'))"
            )

        # Item 1: before launch only the Team tab is open; a click says why and changes nothing.
        assert locked() == ['project', 'process', 'insights'], locked()
        page.click('[data-tab=insights]', force=True)
        assert visible_tab() == 'office'
        assert 'opens when the project launches' in page.locator('#message').inner_text()
        assert 'week 2' in page.locator('[data-tab=process]').get_attribute('title')

        # Launch: Project and Insights open; Process waits for week 2.
        page.evaluate('__sdlc.advance(1)')
        assert locked() == ['process'], locked()

        # Item 2: every advance stops in week 2 (Monday 9:00) for the Process announcement.
        page.evaluate('__sdlc.advance(60)')
        assert page.evaluate('__sdlc.lab.tick') == 40
        assert 'WEEK 2' in page.locator('dialog .eyebrow').inner_text()
        assert 'Process improvements are now available' in page.locator('dialog h2').inner_text()
        assert not page.locator('#close').is_visible()  # an announcement: only its button closes it
        assert page.locator('dialog .item').count() == 5  # one per improvement in the config
        page.click('#ack')
        assert visible_tab() == 'process' and locked() == []

        # Item 5: after the AI-assisted announcement, only the Team tab until a working-style
        # change.
        page.evaluate('__sdlc.advance(200)')
        assert page.evaluate('__sdlc.lab.tick') == 120
        past_recap(page)
        page.click('#ack')
        assert visible_tab() == 'office'
        assert locked() == ['project', 'process', 'insights'], locked()
        card = page.locator('#insight.focus-card')
        assert 'Decide how your people use AI' in card.inner_text()
        page.click('[data-tab=project]', force=True)
        assert visible_tab() == 'office'
        assert 'press Done' in page.locator('#message').inner_text()
        page.evaluate("__sdlc.inspect('H4')")
        page.locator('#desktopWorker').get_by_role('button', name='Configure employee').click()
        page.locator('[data-editor-tab=style]').click()
        page.locator('[data-expand=dev]').click()
        page.locator('input[data-follow=dev]').uncheck()  # own working style, not the org policy
        page.locator('input[name=exec-dev][value=assisted]').check()
        page.click('#saveEmployee')
        if page.locator('dialog[open]').count():
            page.click('#close')
        assert locked() == [] and not card.count()
        assert 'open again' in page.locator('#message').inner_text()

        # Agentic announcement: Done opens the tabs without a decision.
        page.evaluate('__sdlc.advance(200)')
        assert page.evaluate('__sdlc.lab.tick') == 240
        past_recap(page)
        page.click('#ack')
        assert 'Put autonomous agents to work' in page.locator('#insight').inner_text()
        assert locked() == ['project', 'process', 'insights'], locked()
        page.get_by_role('button', name='Done', exact=True).click()
        assert locked() == []
        page.click('[data-tab=insights]')
        assert visible_tab() == 'insights'

        # Restart: back to team preparation, tabs locked again.
        page.evaluate('__sdlc.restartDialog(true)')
        page.click('#confirmRestart')
        assert page.evaluate('__sdlc.lab.tick') == 0
        assert visible_tab() == 'office'
        assert locked() == ['project', 'process', 'insights'], locked()

        assert not errors, errors
        print('PASS onboarding', w, h, flush=True)
        page.close()
    b.close()
