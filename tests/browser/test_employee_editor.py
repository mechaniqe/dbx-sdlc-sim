from browser_helpers import OUT, VIEWPORTS, game_html, launch, past_process_announcement, past_recap
from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as p:
    b = launch(p)
    for w, h in VIEWPORTS:
        page = b.new_page(viewport={'width': w, 'height': h})
        page.set_default_timeout(3000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        page.click('#quickLayout')
        page.locator('#deskGrid button').first.click()
        page.locator('.rolecard').nth(2).click()
        page.click('#confirmHire')
        page.locator('#deskGrid button').first.click()
        scope = page.locator('#desktopWorker')
        scope.locator('.staff-menu summary').click()
        scope.get_by_role('button', name='Return to talent pool').click()
        assert page.locator('#confirmRelease').is_visible()
        page.locator('dialog').get_by_role('button', name='Cancel').click()
        scope.get_by_role('button', name='Configure employee').click()
        assert page.locator('dialog').get_by_text('Return to talent pool', exact=True).count() == 0
        page.locator('[data-duty=dev]').check()
        page.locator('[data-editor-tab=style]').click()
        page.locator('[data-expand=dev]').click()
        page.locator('input[data-follow=dev]').uncheck()  # own working style, not the org policy
        assert page.locator('input[name=exec-dev]').count() == 1
        page.locator('input[name=owner-dev][value=peer]').check()
        page.locator('[data-editor-tab=duties]').click()
        assert page.locator('[data-duty=dev]').is_checked()
        page.locator('[data-editor-tab=style]').click()
        assert page.locator('input[name=owner-dev][value=peer]').is_checked()
        page.click('#saveEmployee')
        assert page.evaluate(
            "__sdlc.worker(__sdlc.slots[0]).allocations.dev===1 && __sdlc.worker(__sdlc.slots[0]).review.dev.owner==='peer'"
        )
        scope.get_by_role('button', name='Configure employee').click()
        page.locator('[data-duty=dev]').uncheck()
        page.click('#cancelEmployee')
        assert page.evaluate('__sdlc.worker(__sdlc.slots[0]).allocations.dev===1')
        past_process_announcement(page)
        page.evaluate('__sdlc.advance(120)')
        past_recap(page)
        page.click('#ack')
        page.evaluate('__sdlc.inspect(__sdlc.slots[0])')
        scope.get_by_role('button', name='Configure employee').click()
        page.locator('[data-editor-tab=style]').click()
        page.locator('[data-expand=dev]').click()
        page.locator('input[data-follow=dev]').uncheck()  # own working style, not the org policy
        page.locator('input[name=exec-dev][value=assisted]').check()
        page.locator('input[name=method-dev][value=assisted]').check()
        page.screenshot(path=f'{OUT}/sdlc_editor_0105_{w}.png')
        page.click('#saveEmployee')
        assert page.evaluate(
            "__sdlc.worker(__sdlc.slots[0]).exec.dev==='assisted' && __sdlc.worker(__sdlc.slots[0]).review.dev.method==='assisted'"
        )
        assert not errors, errors
        print('PASS', w, h, flush=True)
        page.close()
    b.close()
