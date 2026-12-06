from browser_helpers import OUT, browser_options, game_html
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(**browser_options())
    for w, h in [(1366, 768), (390, 844), (320, 568), (667, 375), (820, 700)]:
        page = b.new_page(viewport={'width': w, 'height': h}, is_mobile=w < 600, has_touch=w < 600)
        page.set_default_timeout(3500)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        assert page.locator('#scene .server-slot').count() == 0
        page.evaluate(
            """() => {for(let role of ['pm','ba','tech_lead','dev','qa']){let id='H'+(++serial);let key={tech_lead:'arch'}[role]||role;lab.command({op:'hire',id,role,allocations:{[key]:100}});slots[slots.indexOf(null)]=id;}render();advance(240);if(lab.tick<240)advance(240-lab.tick);if(dialog.open)dialog.close();render()}"""
        )
        assert (
            page.locator('#scene .office-desk').count() == 8
            and page.locator('#scene .server-slot').count() == 4
            and page.locator('#agentPanel').is_hidden()
        )
        assert page.locator('#teamActions button').count() == 1
        page.locator('#scene .server-slot').first.locator('.rack-tag').click()
        assert page.get_by_role('heading', name='Activate autonomous agent').is_visible()
        page.click('#activate')
        assert page.evaluate('agents().length') == 1
        page.evaluate(
            """() => {for(let stage of ['dev','qa','arch'])if(!lab.command({op:'activate_agent',id:'A'+(++serial),stage,function:'execution'}))throw Error('activate');if(lab.command({op:'activate_agent',id:'overflow',stage:'dev',function:'execution'}))throw Error('capacity');render()}"""
        )
        assert page.locator('#scene .server-slot').count() == 4
        page.screenshot(path=f'{OUT}/sdlc_integrated_0107_{w}.png')
        page.locator('#scene .server-slot').last.locator('.rack-tag').click()
        assert page.evaluate('selectedWorker===agents()[3].id')
        if page.locator('dialog').is_visible():
            page.click('#close')
        page.evaluate(
            """() => {let f=lab.features[0],a=agents()[0],h=humans()[0];Object.assign(f,{released:false,stage:2,fn:'verification',producer:a.id,worker:h.id,remaining:2,initialWork:5,policy:{owner:'peer',method:'human'}});h.status='Reviewing · '+f.name;selectedWorker=h.id;render()}"""
        )
        assert page.locator('#hybridLinks path').count() == 1
        page.click('#quickLayout')
        assert page.locator('#deskGrid .integrated-agent').count() == 4
        assert page.locator('#deskGrid').is_visible()
        page.click('#quickLayout')
        assert page.locator('#scene').is_visible()
        assert not errors, errors
        print('PASS', w, flush=True)
        page.close()
    b.close()
