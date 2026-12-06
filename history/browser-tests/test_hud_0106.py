from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w,h in [(1366,768),(820,700),(390,844),(320,568),(667,375)]:
  page=b.new_page(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600);page.set_default_timeout(3000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(Path('SDLC_Single_Player_v0.10.6.html').read_text());page.click('#join');page.click('#settings');page.click('#preset');page.click('#settings');assert page.locator('#play').get_attribute('aria-label')=='Launch project';page.click('#play');assert page.locator('#play').get_attribute('aria-label')=='Pause';page.click('#play');assert page.locator('#play').get_attribute('aria-label')=='Resume';assert page.locator('#timeProgress').is_visible();assert 'Running' not in page.locator('#clock').inner_text();page.get_by_role('button',name='Activity',exact=True).click();page.click('#close');page.screenshot(path=f'/mnt/data/sdlc_hud_0106_{w}.png');print(w, page.locator('#scene').evaluate('(e)=>({height:e.clientHeight,scale:e.getScreenCTM().a})'),flush=True);assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1');page.click('#settings');page.click('#advance');
  if page.locator('dialog').is_visible():page.click('#close')
  page.click('#advance');
  if page.locator('dialog').is_visible():page.click('#close')
  if page.locator('#tools').is_visible():page.click('#settings')
  assert page.locator('#timeProgress').evaluate('e=>e.value')==240;page.get_by_role('button',name='AI agents',exact=True).click();assert page.locator('#serverScene').is_visible();page.get_by_role('button',name='Workstations',exact=True).click();assert page.locator('#scene').is_visible();page.get_by_role('button',name='Overview',exact=True).click();assert page.locator('#serverScene').is_visible();assert not errors,errors;print('PASS',w,flush=True);page.close()
 b.close()
