"""Event delegation (data-action): every kind of generated control works by click, the SVG desks
and agent racks also by Enter and Space, and no element carries an inline on* handler."""

from browser_helpers import VIEWPORTS, game_html, launch, past_recap
from playwright.sync_api import sync_playwright

NO_INLINE = """[...document.querySelectorAll('*')]
  .filter(e => [...e.attributes].some(a => a.name.startsWith('on'))).map(e => e.outerHTML.slice(0, 80))"""


def heading(page, text):
    return page.locator('dialog[open] h2', has_text=text)


def tool(page, button):
    if not page.locator('#tools').is_visible():
        page.click('#settings')
    page.click(button)
    if page.locator('#tools').is_visible() and not page.locator('dialog[open]').count():
        page.click('#settings')


def done_with_setup(page):
    # After an AI announcement only the Team tab is open until the setup card's Done.
    page.get_by_role('button', name='Done', exact=True).click()


def insights_dialog(page, name):
    page.click('[data-tab=insights]')
    page.locator('#insightsView').get_by_role('button', name=name, exact=True).click()


with sync_playwright() as p:
    b = launch(p)
    for w, h in VIEWPORTS:
        page = b.new_page(viewport={'width': w, 'height': h})
        page.set_default_timeout(4000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        tool(page, '#preset')
        team = page.evaluate('__sdlc.humans().length')

        # Keyboard on a vacant SVG desk: hire dialog; profession card and back link.
        page.locator('#scene .office-desk').nth(7).focus()
        page.keyboard.press('Enter')
        assert heading(page, 'Add team member').is_visible()
        page.locator('.rolecard', has_text='QA Engineer').click()
        assert page.locator('#confirmHire').is_visible()
        page.get_by_role('button', name='‹ Choose profession').click()
        assert heading(page, 'Add team member').is_visible()
        page.locator('.rolecard', has_text='QA Engineer').click()
        page.click('#confirmHire')
        assert page.evaluate('__sdlc.humans().length') == team + 1

        # Space on a staffed desk opens its inspector in the side panel.
        page.locator('#scene .office-desk').first.focus()
        page.keyboard.press(' ')
        first = page.evaluate('__sdlc.slots[0]')
        assert page.evaluate('__sdlc.selectedWorker') == first
        scope = page.locator('#desktopWorker')
        assert scope.get_by_role('button', name='Configure employee').is_visible()
        # Removal, then Cancel returns to the inspector.
        scope.locator('.staff-menu summary').click()
        scope.get_by_role('button', name='Return to talent pool').click()
        page.get_by_role('button', name='Cancel', exact=True).click()
        scope = page.locator('#desktopWorker')
        assert scope.get_by_role('button', name='Configure employee').is_visible()
        if page.locator('dialog[open]').count():
            page.click('#close')

        # Process (opens in week 2 with its own announcement): plan, then cancel.
        tool(page, '#advance')
        page.click('#ack')
        page.click('#settings')  # the toolbar stayed open behind the announcement
        assert page.locator('#processView').is_visible()
        page.locator('#processRows .process-row', has_text='Requirements templates').click()
        scope = page.locator('#desktopProcess')
        scope.get_by_role('button', name='Plan improvement').click()
        page.click('#confirmProcess')
        assert page.evaluate('__sdlc.lab.process.requirements.state') == 'Queued'
        scope.get_by_role('button', name='Cancel setup').click()
        assert page.evaluate('!__sdlc.lab.process.requirements')
        assert page.locator('dialog[open]').count() == 0

        # Insights: issue -> affected feature; issue -> open project.
        tool(page, '#advance')
        past_recap(page)
        page.click('#ack')
        done_with_setup(page)
        insights_dialog(page, 'Delivery health')
        page.locator('dialog[open] .ins-issue').first.click()
        page.get_by_role('button', name='Open project').click()
        assert (
            page.locator('#projectView').is_visible() and not page.locator('dialog[open]').count()
        )
        insights_dialog(page, 'Delivery health')
        page.locator('dialog[open] .ins-issue').first.click()
        feature = page.locator('dialog[open] button.full', has_text='›').first
        name = feature.inner_text().split(' · ')[0]
        feature.click()
        assert heading(page, name).is_visible(), name
        page.click('#close')

        # Competency: team -> employee -> project to date.
        insights_dialog(page, 'Capacity')
        page.get_by_role('button', name='Inspect competency use').click()
        assert heading(page, 'Team competency use').is_visible()
        page.get_by_role('button', name='Inspect employee').first.click()
        assert heading(page, 'Employee competency use').is_visible()
        page.get_by_role('button', name='Project to date').click()
        assert heading(page, 'Employee competency use').is_visible()
        assert page.get_by_role('button', name='Project to date').is_disabled()
        page.click('#close')

        # Detail links inside dialogs.
        insights_dialog(page, 'Trend details')
        page.get_by_role('button', name='Delivery history').click()
        assert heading(page, 'Delivery history').is_visible()
        page.click('#close')

        # Agentic phase: Enter on a vacant agent rack opens activation.
        tool(page, '#advance')
        past_recap(page)
        page.click('#ack')
        page.click('[data-tab=office]')
        page.locator('#scene .server-slot').first.focus()
        page.keyboard.press('Enter')
        assert heading(page, 'Activate autonomous agent').is_visible()
        page.click('#activate')
        assert page.evaluate('__sdlc.agents().length') == 1

        inline = page.evaluate(NO_INLINE)
        assert not inline, inline
        assert not errors, errors
        print('PASS actions: clicks, keyboard desks and racks, no inline handlers', w, flush=True)
        page.close()
    b.close()
