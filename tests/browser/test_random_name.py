from browser_helpers import OUT, browser_options, game_html
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(**browser_options())
    for w, h in [(1366, 768), (390, 844), (320, 568)]:
        page = b.new_page(viewport={'width': w, 'height': h}, is_mobile=w < 600, has_touch=w < 600)
        page.set_default_timeout(4000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        field = page.locator('#alias')
        dice = page.get_by_role('button', name='Generate random delivery unit name')
        assert field.input_value()
        for _ in range(12):
            old = field.input_value()
            dice.click()
            assert field.input_value() and field.input_value() != old
        assert page.locator('#seed').input_value() == '1'
        field.fill('Custom Team')
        page.click('#join')
        assert page.locator('#name').inner_text() == 'Custom Team'
        page.evaluate('restartDialog(true)')
        page.click('#confirmRestart')
        assert page.locator('#name').inner_text() == 'Custom Team'
        page.evaluate('restartDialog(false)')
        page.click('#confirmRestart')
        assert field.input_value() not in ('', 'Custom Team')
        field.fill('   ')
        page.click('#join')
        assert page.locator('#name').inner_text() not in ('', 'Delivery Unit')
        assert not errors, errors
        print('PASS', w, h, flush=True)
        page.close()
    b.close()
