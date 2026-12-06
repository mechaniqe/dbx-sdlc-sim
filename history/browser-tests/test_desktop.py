from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w,h in [(1280,720),(1366,768),(1920,1080),(820,700),(667,375),(390,844),(320,568)]:
  page=b.new_page(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600);page.set_default_timeout(3500);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(Path('SDLC_Single_Player_v0.10.5.html').read_text());page.click('#join');page.click('#quickLayout');page.locator('#deskGrid button').first.click();page.locator('.rolecard').nth(3).click();page.click('#confirmHire');page.locator('#deskGrid button').first.click()
  if w>600: assert page.locator('#desktopWorker').inner_text().find('Configure')>=0;page.locator('#desktopWorker').get_by_role('button',name='Configure employee').click()
  page.click('#cancelEmployee' if w>600 else '#close');page.locator('[data-tab=process]').click();page.locator('.process-row').nth(1).click();page.locator('#desktopProcess' if w>600 else 'dialog').get_by_role('button',name='Plan improvement').click();page.click('#confirmProcess');page.locator('[data-tab=project]').click();page.locator('.piperow').first.click()
  if w>600: assert 'Authentication' in page.locator('#desktopFeature').inner_text()
  else: page.click('#close')
  page.locator('[data-tab=insights]').click();assert page.evaluate('document.documentElement.scrollHeight <= innerHeight+1');assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1');page.locator('[data-tab=office]').click();page.click('#settings');page.click('#advance');
  if page.locator('dialog').is_visible(): page.click('#close')
  page.click('#advance');
  if page.locator('dialog').is_visible(): page.click('#close')
  page.locator('[data-tab=project]').click()
  if w>600:
   assert page.locator('.piperow:visible').count()==10;print('pipeline overflow',w,h,page.locator('#projectView>.panel').evaluate('(e)=>e.scrollHeight-e.clientHeight'),flush=True)
  assert not errors,errors;print('PASS',w,h,flush=True);page.close()
 b.close()
