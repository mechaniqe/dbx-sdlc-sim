from browser_helpers import OUT, browser_options, game_html
from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as p:
    b = p.chromium.launch(**browser_options())
    for w, h in [(1366, 768), (390, 844), (320, 568)]:
        page = b.new_page(viewport={'width': w, 'height': h}, is_mobile=w < 600, has_touch=w < 600)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        page.evaluate(
            """()=>{lab.command({op:'hire',id:'H1',role:'dev',allocations:{dev:100}});slots[0]='H1';advance(30);switchTab('insights')}"""
        )
        assert 'Delivered value' in page.locator('#report').inner_text()
        page.get_by_role('button', name='Delivery health', exact=True).click()
        assert 'Missing delivery competency' in page.locator('dialog').inner_text()
        page.click('#close')
        page.get_by_role('button', name='Quality & costs', exact=True).click()
        assert 'Escaped defects' not in page.locator('dialog').inner_text()
        page.click('#close')
        page.get_by_role('button', name='Phase results', exact=True).click()
        assert 'Human-led' in page.locator('dialog').inner_text()
        page.click('#close')
        page.screenshot(path=f'{OUT}/sdlc_insights_0101_{w}.png')
        page.evaluate("""()=>{lab.run();render()}""")
        page.get_by_role('button', name='Quality & costs', exact=True).click()
        assert 'Escaped defects' in page.locator('dialog').inner_text()
        assert not errors, errors
        print('PASS performance UI', w, h)
        page.close()
    b.close()
