from browser_helpers import OUT, game_html, launch, past_process_announcement, past_recap
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = launch(p)
    page = b.new_page(viewport={'width': 1366, 'height': 768})
    page.set_content(game_html())
    page.click('#join')
    page.evaluate("__sdlc.hireRole(0,'tech_lead')")
    page.click('#confirmHire')
    past_process_announcement(page)
    page.evaluate('__sdlc.advance(120)')
    past_recap(page)
    page.click('#ack')
    page.evaluate('__sdlc.advance(120)')
    past_recap(page)
    page.click('#ack')
    page.evaluate('__sdlc.configureWorker(__sdlc.slots[0])')
    page.locator('[data-editor-tab=style]').click()
    page.locator('[data-expand=arch]').click()
    page.locator('input[data-follow=arch]').uncheck()  # own working style, not the org policy
    page.locator('input[name=owner-arch][value=agent]').check()
    assert page.locator('input[name=method-arch]').count() == 1
    assert page.locator('input[name=method-arch][value=ai_only]').is_checked()
    page.locator('input[name=owner-arch][value=skip]').check()
    assert page.locator('input[name=method-arch]').count() == 0
    page.click('#saveEmployee')
    assert page.evaluate("__sdlc.worker(__sdlc.slots[0]).review.arch.method==='skip'")
    page.evaluate('__sdlc.configureWorker(__sdlc.slots[0])')
    page.locator('[data-editor-tab=style]').click()
    page.locator('[data-expand=arch]').click()
    page.locator('input[data-follow=arch]').uncheck()  # own working style, not the org policy
    page.locator('input[name=owner-arch][value=agent]').check()
    page.click('#saveEmployee')
    assert page.evaluate(
        "__sdlc.worker(__sdlc.slots[0]).review.arch.owner==='agent' && __sdlc.worker(__sdlc.slots[0]).review.arch.method==='ai_only'"
    )
    page.evaluate('__sdlc.configureWorker(__sdlc.slots[0])')
    page.locator('[data-duty=arch]').uncheck()
    page.click('#saveEmployee')
    assert page.locator('#error').inner_text()
    page.click('#cancelEmployee')
    assert page.evaluate('__sdlc.worker(__sdlc.slots[0]).allocations.arch===1')
    released = page.evaluate('__sdlc.slots[0]')
    page.evaluate('__sdlc.releaseMember(__sdlc.slots[0])')
    page.click('#confirmRelease')
    assert page.evaluate(f"!__sdlc.worker('{released}') && __sdlc.slots[0]===null")
    print('PASS agentic review, skip, invalid draft, confirmed removal')
    b.close()
