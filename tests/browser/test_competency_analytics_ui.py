from browser_helpers import OUT, game_html, launch
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = launch(p)
    for w, h in [(1366, 768), (390, 844), (320, 568)]:
        page = b.new_page(viewport={'width': w, 'height': h}, is_mobile=w < 600, has_touch=w < 600)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        page.evaluate(
            """()=>{__sdlc.lab.command({op:'hire',id:'H1',role:'dev',allocations:{dev:1,qa:1}});__sdlc.slots[0]='H1';__sdlc.advance(30);__sdlc.lab.capacityHistory.H1={role:'dev',type:'human',weeks:{0:{'DEV execution':6,'QA verification':4,Idle:10,'Coordination overhead':1,'Release approval':2}}};__sdlc.switchTab('insights')}"""
        )
        page.get_by_role('button', name='Capacity', exact=True).click()
        assert 'Competency use' in page.locator('#content').inner_text()
        assert '40%' in page.locator('#content').inner_text()
        page.get_by_role('button', name='Inspect competency use', exact=True).click()
        assert 'Team competency use' in page.locator('#content').inner_text()
        assert '10.0h assessed' in page.locator('#content').inner_text()
        assert 'Review lower-competency assignments' in page.locator('#content').inner_text()
        page.get_by_role('button', name='Project to date', exact=True).click()
        assert 'Project to date · human execution' in page.locator('#content').inner_text()
        page.get_by_role('button', name='Inspect employee', exact=True).click()
        assert 'Employee competency use' in page.locator('#content').inner_text()
        page.get_by_role('button', name='Current week', exact=True).click()
        assert 'Week 1 to date' in page.locator('#content').inner_text()
        page.screenshot(path=f'{OUT}/sdlc_competency_0103_{w}.png')
        page.click('#close')
        page.get_by_role('button', name='Delivery health', exact=True).click()
        assert 'Review lower-competency assignments' in page.locator('#content').inner_text()
        page.click('#close')
        page.evaluate("()=>__sdlc.capacityDetails('H1')")
        assert 'Competency use' in page.locator('#content').inner_text()
        page.get_by_role('button', name='Inspect competency use', exact=True).click()
        assert 'Employee competency use' in page.locator('#content').inner_text()
        page.click('#close')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), 'page overflow'
        assert not errors, errors
        print('PASS competency analytics UI', w, h)
        page.close()
    b.close()
