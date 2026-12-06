from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w,h in [(1366,768),(390,844)]:
  page=b.new_page(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(Path('SDLC_Single_Player_v0.10.4.html').read_text());page.click('#join');page.evaluate("() => {let id='H'+(++serial);lab.command({op:'hire',id,role:'ba',allocations:{ba:100}});slots[0]=id;render()}");page.evaluate('advance(240)');
  if page.locator('dialog').is_visible():page.click('#close')
  page.evaluate('''() => {if(lab.tick<240)advance(240-lab.tick);if(document.querySelector('dialog').open)document.querySelector('dialog').close(); for(let i=0;i<4;i++){if(!lab.command({op:'activate_agent',id:'A'+(++serial),stage:['dev','qa','arch','ba'][i],function:'execution',review_owner:'self',review_method:'ai_only'}))throw Error('agent activation failed')}render()}''')
  page.get_by_role('button',name='AI agents',exact=True).click();assert page.locator('#serverScene .server-slot').count()==8;assert page.locator('#serverScene .server-slot image').count()==4;page.screenshot(path=f'/mnt/data/office_hybrid_regression_racks_{w}.png');page.locator('#serverScene .rack-tag').first.click();assert 'Development' in page.locator('#desktopWorker' if w>600 else 'dialog').inner_text();page.click('#close') if w<600 else None;page.click('#agentLayout');assert page.locator('#agentGrid .rack-art:visible').count()==4;page.locator('#agentGrid button').first.click();assert not errors,errors;print('PASS racks',w);page.close()
 b.close()
