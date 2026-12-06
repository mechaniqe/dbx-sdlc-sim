from pathlib import Path
p=Path(__file__).resolve().parent
s=(p/'app.html').read_text()
s=s.replace('/*FIXED_MOBILE*/',(p/'fixed_mobile.css').read_text()).replace('/*DESKTOP*/',(p/'desktop.css').read_text()).replace('/*CONFIG*/','const BASE='+(p/'balance_config.json').read_text()+';const SCENARIOS='+(p/'scenarios.json').read_text()+';').replace('/*ENGINE*/',(p/'engine.js').read_text()).replace('/*APP*/',(p/'app.js').read_text()+'\n'+(p/'assets.js').read_text()+'\n'+(p/'office.js').read_text()+'\n'+(p/'hybrid.js').read_text()+'\n'+(p/'insights_model.js').read_text()+'\n'+(p/'performance.js').read_text())
(p/'SDLC_Single_Player_v0.10.8.html').write_text(s)
