from browser_helpers import OUT, game_html, launch
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = launch(p)
    for w, h in [(1366, 768), (390, 844), (320, 568), (667, 375), (820, 700)]:
        page = b.new_page(viewport={'width': w, 'height': h}, is_mobile=w < 600, has_touch=w < 600)
        page.set_default_timeout(3500)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        assert page.locator('#scene .server-slot').count() == 0
        page.evaluate(
            """() => {for(let role of ['pm','ba','tech_lead','dev','qa']){let id='H'+(++__sdlc.serial);let key={tech_lead:'arch'}[role]||role;__sdlc.lab.command({op:'hire',id,role,allocations:{[key]:100}});__sdlc.slots[__sdlc.slots.indexOf(null)]=id;}__sdlc.render();__sdlc.advance(240);if(__sdlc.lab.tick<240)__sdlc.advance(240-__sdlc.lab.tick);if(__sdlc.dialog.open)__sdlc.dialog.close();__sdlc.render()}"""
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
        assert page.evaluate('__sdlc.agents().length') == 1
        page.evaluate(
            """() => {for(let stage of ['dev','qa','arch'])if(!__sdlc.lab.command({op:'activate_agent',id:'A'+(++__sdlc.serial),stage,function:'execution'}))throw Error('activate');if(__sdlc.lab.command({op:'activate_agent',id:'overflow',stage:'dev',function:'execution'}))throw Error('capacity');__sdlc.render()}"""
        )
        assert page.locator('#scene .server-slot').count() == 4
        page.screenshot(path=f'{OUT}/sdlc_integrated_0107_{w}.png')
        page.locator('#scene .server-slot').last.locator('.rack-tag').click()
        assert page.evaluate('__sdlc.selectedWorker===__sdlc.agents()[3].id')
        if page.locator('dialog').is_visible():
            page.click('#close')
        page.evaluate(
            """() => {let f=__sdlc.lab.features[0],a=__sdlc.agents()[0],h=__sdlc.humans()[0];Object.assign(f,{released:false,stage:2,fn:'verification',producer:a.id,worker:h.id,remaining:2,initialWork:5,policy:{owner:'peer',method:'human'}});h.status='Reviewing · '+f.name;__sdlc.selectedWorker=h.id;__sdlc.render()}"""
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
