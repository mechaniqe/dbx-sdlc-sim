from browser_helpers import OUT, VIEWPORTS, game_html, launch
from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as p:
    b = launch(p)
    for w, h in VIEWPORTS:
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
        sizes = col.evaluate('(e)=>[e.scrollHeight,e.clientHeight]')
        assert sizes[0] > sizes[1] or w >= 1920, (w, h, sizes)
        if sizes[0] > sizes[1]:
            # The panel scrolls with the wheel, and a re-render keeps the position.
            col.evaluate('(e)=>e.scrollTop=0')
            col.hover(position={'x': 30, 'y': 100})
            page.mouse.wheel(0, 600)
            page.wait_for_timeout(300)
            before = col.evaluate('(e)=>e.scrollTop')
            assert before > 0, (w, h, before, sizes)
            page.evaluate('__sdlc.render()')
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
