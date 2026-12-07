// Entry point (src/app.html). Styles load in cascade order; then each UI layer sets itself up in
// the order the layers build on each other: shell, office, integrated hybrid view, performance.
import './app.css';
import './fixed_mobile.css';
import './desktop.css';
import './unit_name.css';
import { installActions } from './actions.ts';
import { setupApp } from './app.ts';
import { exposeDebugSurface } from './debug.ts';
import { setupHybrid } from './hybrid.ts';
import { setupOffice } from './office.ts';
import { setupPerformance } from './performance.ts';

setupApp();
setupOffice();
setupHybrid();
setupPerformance();
installActions();
exposeDebugSurface();
