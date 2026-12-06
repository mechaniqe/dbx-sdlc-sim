from browser_helpers import OUT, browser_options, game_html
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(**browser_options())
    page = b.new_page(viewport={'width': 1366, 'height': 768})
    page.set_content(game_html())
    page.click('#join')
    page.evaluate("hireRole(0,'tech_lead')")
    page.click('#confirmHire')
    page.evaluate('advance(120)')
    page.click('#ack')
    page.evaluate('advance(120)')
    page.click('#ack')
    page.evaluate('configureWorker(slots[0])')
    page.locator('[data-editor-tab=style]').click()
    page.locator('[data-expand=arch]').click()
    page.locator('input[name=owner-arch][value=agent]').check()
    assert page.locator('input[name=method-arch]').count() == 1
    assert page.locator('input[name=method-arch][value=ai_only]').is_checked()
    page.locator('input[name=owner-arch][value=skip]').check()
    assert page.locator('input[name=method-arch]').count() == 0
    page.click('#saveEmployee')
    assert page.evaluate("worker(slots[0]).review.arch.method==='skip'")
    page.evaluate('configureWorker(slots[0])')
    page.locator('[data-editor-tab=style]').click()
    page.locator('[data-expand=arch]').click()
    page.locator('input[name=owner-arch][value=agent]').check()
    page.click('#saveEmployee')
    assert page.evaluate(
        "worker(slots[0]).review.arch.owner==='agent' && worker(slots[0]).review.arch.method==='ai_only'"
    )
    page.evaluate('configureWorker(slots[0])')
    page.locator('[data-duty=arch]').uncheck()
    page.click('#saveEmployee')
    assert page.locator('#error').inner_text()
    page.click('#cancelEmployee')
    assert page.evaluate('worker(slots[0]).allocations.arch===1')
    page.evaluate('releaseMember(slots[0])')
    page.click('#confirmRelease')
    assert page.evaluate('pendingRelease.includes(slots[0])')
    print('PASS agentic review, skip, invalid draft, confirmed removal')
    b.close()
