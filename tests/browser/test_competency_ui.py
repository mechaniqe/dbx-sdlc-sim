from browser_helpers import OUT, browser_options, game_html
from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as p:
    b = p.chromium.launch(**browser_options())
    for w, h in [(1366, 768), (390, 844), (320, 568)]:
        page = b.new_page(viewport={'width': w, 'height': h}, is_mobile=w < 600, has_touch=w < 600)
        page.set_default_timeout(3500)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        page.click('#quickLayout')
        page.locator('#deskGrid button').first.click()
        page.locator('.rolecard').nth(2).click()
        assert page.locator('#hireAlloc input[type=range]').count() == 0
        assert page.locator('#hireAlloc').get_by_text('Expert', exact=True).count() == 1
        page.locator('#hireAlloc [data-check=dev]').check()
        page.locator('#hireAlloc [data-check=qa]').check()
        page.locator('#confirmHire').click()
        assert page.evaluate('Object.keys(lab.workers[0].allocations).length') == 3
        page.locator('#settings').click()
        page.locator('#advance').click()
        if page.locator('dialog').is_visible():
            page.click('#close')
        if page.locator('#tools').is_visible():
            page.click('#settings')
        page.locator('[data-tab=office]').click()
        page.locator('#deskGrid button').first.click()
        page.get_by_role('button', name='Actual capacity', exact=True).click()
        assert 'actual hours' in page.locator('dialog').inner_text()
        page.click('#close')
        page.locator('[data-tab=insights]').click()
        page.get_by_role('button', name='Capacity', exact=True).click()
        assert 'Human capacity' in page.locator('dialog').inner_text()
        assert not errors, errors
        print('PASS competency UI', w, h)
        page.close()
    b.close()
