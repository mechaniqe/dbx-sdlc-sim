"""Presentation fixtures + real clock controls; no engine changes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1366,'height':768});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(Path('SDLC_Single_Player_v0.10.4.html').read_text());page.click('#join')
 page.evaluate('''() => {for(let role of ['dev','dev','qa','tech_lead','pm']){let id='H'+(++serial);let allocations={[{pm:'pm',dev:'dev',tech_lead:'arch',qa:'qa'}[role]]:100};if(!lab.command({op:'hire',id,role,allocations}))throw Error('hire');slots[slots.indexOf(null)]=id}render();advance(1)}''')
 # Fixed presentation fixture: identify state-specific sprite without altering renderer.
 page.evaluate('''() => {stop();let h=humans();h[0].status='Idle';h[1].status='Budget blocked';h[2].status='Reviewing · Authentication';h[3].status='Executing · Storage';h[4].status='Coordinating';render()}''')
 assert page.evaluate('''() => {let desks=[...document.querySelectorAll('.office-desk')];return desks[0].querySelector('image').getAttribute('href')===OFFICE_ASSETS.desk_dev_0_idle&&desks[1].querySelector('image').getAttribute('href')===OFFICE_ASSETS.desk_dev_1_blocked&&desks[2].querySelector('image').getAttribute('href')===OFFICE_ASSETS.desk_qa_2}''')
 assert page.locator('.office-desk[data-state=blocked] .desk-light').count()==1
 assert page.locator('#scene .monitor-active').count()==3
 assert page.locator('#scene .monitor-active .monitor-line').first.evaluate('(e)=>getComputedStyle(e).animationName')=='none'
 assert page.locator('#officeStatus .infra-module').count()==3
 page.evaluate('''() => {timer=setInterval(()=>{},60000);let f=lab.features.find(f=>f.name==='Storage');f.released=true;f.releaseTick=lab.tick;render()}''')
 assert page.locator('#scene .office-desk[data-state=execute] .release-pulse').count()==1
 assert page.locator('#scene .monitor-active .monitor-line').first.evaluate('(e)=>getComputedStyle(e).animationName')=='screenActivity'
 page.evaluate('''() => {humans()[0].status='Executing · Storage';render()}''');assert page.locator('#scene .release-pulse').count()==0
 page.evaluate('''() => {humans()[0].status='Idle';render()}''');page.screenshot(path='/mnt/data/office_hybrid_regression_live_1366.png')
 page.emulate_media(reduced_motion='reduce');assert page.locator('#scene .monitor-active .monitor-line').first.evaluate('(e)=>getComputedStyle(e).animationName')=='none'
 page.emulate_media(reduced_motion='no-preference');page.evaluate('stop();render()');assert page.locator('#scene .release-pulse').count()==0
 assert page.locator('#scene .monitor-active .monitor-line').first.evaluate('(e)=>getComputedStyle(e).animationName')=='none'
 # Infrastructure labels derived from engine state. Fixture only, restored on page close.
 page.evaluate('''() => {let old=lab.processOn.bind(lab);lab.processOn=k=>k==='ci'||old(k);render()}''');assert page.locator('#officeStatus .infra-module.on').first.inner_text().strip().startswith('CI')
 assert not errors,errors
 print('PASS poses, running/paused, unique release mapping, reduced motion, infrastructure state')
 page.close();page=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);page.set_content(Path('SDLC_Single_Player_v0.10.4.html').read_text());page.click('#join')
 page.evaluate('''() => {let id='H'+(++serial);lab.command({op:'hire',id,role:'ba',allocations:{ba:100}});slots[0]=id;render();advance(240)}''');
 page.evaluate('''() => {if(lab.tick<240)advance(240-lab.tick);if(document.querySelector('dialog').open)document.querySelector('dialog').close();for(let i=0;i<2;i++)lab.command({op:'activate_agent',id:'A'+(++serial),stage:['dev','qa'][i],function:'execution',review_owner:'self',review_method:'ai_only'});agents()[0].status='Executing · Storage';agents()[1].status='Idle';timer=setInterval(()=>{},60000);render()}''')
 page.get_by_role('button',name='AI agents',exact=True).click();assert page.locator('.rack-active .rack-led').count()==7
 assert page.locator('.rack-active .rack-led').first.evaluate('(e)=>getComputedStyle(e).animationName')=='rackActivity'
 assert page.locator('.server-slot[data-state=idle] .rack-led').first.evaluate('(e)=>getComputedStyle(e).animationName')=='none'
 page.emulate_media(reduced_motion='reduce');assert page.locator('.rack-active .rack-led').first.evaluate('(e)=>getComputedStyle(e).animationName')=='none'
 page.emulate_media(reduced_motion='no-preference');page.evaluate('stop();render()');assert page.locator('.rack-active .rack-led').first.evaluate('(e)=>getComputedStyle(e).animationName')=='none'
 print('PASS active/idle rack LEDs, paused and reduced motion on mobile');b.close()
