from pathlib import Path
p=Path(__file__).resolve().parent
rd=lambda n:(p/n).read_text(encoding='utf-8')
s=rd('app.html')
s=s.replace('/*FIXED_MOBILE*/',rd('fixed_mobile.css')).replace('/*DESKTOP*/',rd('desktop.css')).replace('/*CONFIG*/','const BASE='+rd('balance_config.json')+';const SCENARIOS='+rd('scenarios.json')+';').replace('/*ENGINE*/',rd('engine.js')).replace('/*APP*/',rd('app.js')+'\n'+rd('assets.js')+'\n'+rd('office.js')+'\n'+rd('hybrid.js')+'\n'+rd('insights_model.js')+'\n'+rd('performance.js'))
(p/'SDLC_Single_Player_v0.10.8.html').write_text(s,encoding='utf-8',newline='\n')
