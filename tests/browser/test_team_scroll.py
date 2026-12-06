from browser_helpers import OUT, browser_options, game_html
from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as p:
    b = p.chromium.launch(**browser_options())
    for w, h in [(1366, 768), (820, 700), (667, 375)]:
        page = b.new_page(viewport={'width': w, 'height': h})
        page.set_default_timeout(4000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        page.click('#quickLayout')
        page.locator('#deskGrid button').first.click()
        page.locator('.rolecard').nth(2).click()
        for cb in page.locator('#hireAlloc [data-check]').all():
            cb.check()
        page.click('#confirmHire')
        page.locator('#deskGrid button').first.click()
        side = page.locator('#desktopWorker')
        col = page.locator('#officeView .layout>div:nth-child(2)')
        assert not side.get_by_text('Return to talent pool', exact=True).is_visible()
        col.evaluate('(e)=>e.scrollTop=0')
        col.hover(position={'x': 30, 'y': 100})
        page.mouse.wheel(0, 600)
        page.wait_for_timeout(300)
        before = col.evaluate('(e)=>e.scrollTop')
        assert before > 0, (w, h, before, col.evaluate('(e)=>[e.scrollHeight,e.clientHeight]'))
        page.evaluate('render()')
        assert col.evaluate('(e)=>e.scrollTop') == before
        side.get_by_role('button', name='Configure employee').click()
        assert page.locator('dialog').get_by_text('Return to talent pool', exact=True).count() == 0
        assert page.locator('dialog').get_by_text('Actual capacity', exact=True).count() == 0
        page.click('#saveEmployee')
        assert not page.locator('dialog').is_visible()
        assert not errors, errors
        print('PASS wheel, refresh, unique actions, save', w, h, flush=True)
        page.close()
    b.close()
