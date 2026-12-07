// Entry point (src/app.html). Styles load in cascade order; then each UI layer sets itself up in
// the order the layers build on each other: shell, office, integrated hybrid view, performance,
// organization policy, the guided debrief (its Insights button goes into performance's report) and
// the milestone recaps (shown before each AI announcement, with the debrief's phase sections).
import './app.css';
import './desktop.css';
import './unit_name.css';
import './debrief.css';
import { installActions } from './actions.ts';
import { setupApp } from './app.ts';
import { setupDebrief } from './debrief.ts';
import { exposeDebugSurface } from './debug.ts';
import { setupHybrid } from './hybrid.ts';
import { setupOffice } from './office.ts';
import { setupOrgPolicy } from './org_policy.ts';
import { setupPerformance } from './performance.ts';
import { setupRecap } from './recap.ts';

setupApp();
setupOffice();
setupHybrid();
setupPerformance();
setupOrgPolicy();
setupDebrief();
setupRecap();
installActions();
exposeDebugSurface();
