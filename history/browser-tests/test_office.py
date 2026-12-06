from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w,h in [(1366,768),(390,844),(320,568)]:
  page=b.new_page(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(Path('SDLC_Single_Player_v0.10.4.html').read_text());page.click('#join');assert page.locator('#scene .office-desk[data-state=vacant]').count()==8
  page.locator('#scene .desk-tag').first.click();page.locator('.rolecard').nth(3).click();page.click('#confirmHire');assert page.locator('#scene .office-desk[data-state=ready]').count()==1
  page.evaluate("""() => {for(let role of ['pm','ba','tech_lead','qa']){let id='H'+(++serial);let allocations={[{pm:'pm',ba:'ba',tech_lead:'arch',qa:'qa'}[role]]:100};if(lab.command({op:'hire',id,role,allocations}))slots[slots.indexOf(null)]=id}render();advance(8)}""")
  assert page.locator('#scene .office-desk[data-state=vacant]').count()==3
  assert page.locator('#officeStatus').inner_text().find('Last simulated hour')>=0
  assert page.locator('#scene .office-desk[data-state=execute]').count()>0
  assert page.locator('#scene .desk-tag > text').count()==8
  assert all(len(t.strip())<=6 for t in page.locator('#scene .desk-tag > text').all_text_contents())
  assert 'Software Developer' in page.locator('#scene .desk-tag > title').first.text_content()
  assert page.locator('#scene .desk-tag rect').count()>8
  assert page.evaluate('document.documentElement.scrollHeight <= innerHeight+1 && document.documentElement.scrollWidth <= innerWidth+1')
  page.screenshot(path=f'/mnt/data/office_hybrid_regression_{w}.png');page.locator('#scene .desk-tag').first.click();assert page.locator('#desktopWorker' if w>600 else 'dialog').inner_text().find('Software Developer')>=0
  if w<600:page.click('#close')
  page.click('#quickLayout');assert page.locator('#deskGrid .status-slot').count()==8;assert page.locator('#deskGrid .slot-state').first.is_visible();assert not errors,errors
  print('PASS office',w,h,flush=True);page.close()
 b.close()
