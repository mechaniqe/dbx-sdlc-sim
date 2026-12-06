from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w,h in [(1366,768),(390,844),(320,568),(667,375)]:
  vals=[]
  for v in ['0.10.4','0.10.5']:
   page=b.new_page(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600);page.set_default_timeout(3500);page.set_content(Path(f'SDLC_Single_Player_v{v}.html').read_text());page.click('#join');page.click('#settings');page.click('#preset');page.click('#settings');
   # measure actual SVG rendered artwork scale, not just allocated box
   vals.append(page.locator('#scene').evaluate('(e)=>({height:e.clientHeight,width:e.clientWidth,scale:e.getScreenCTM().a,top:e.getBoundingClientRect().top})'))
   if v=='0.10.5':
    page.screenshot(path=f'/mnt/data/sdlc_compact_0105_{w}.png');assert not page.locator('#humanZone .zone-heading').is_visible();assert not page.locator('#occupancy').is_visible();page.click('#quickLayout');assert page.locator('#deskGrid').is_visible();page.click('#quickLayout');assert page.locator('#scene').is_visible()
   page.close()
  print(w,h,vals,flush=True)
 b.close()
