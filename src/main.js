// Entry point (src/app.html). Styles load in cascade order; then each UI layer sets itself up in
// the order the layers build on each other: shell, office, integrated hybrid view, performance.
import './app.css';
import './fixed_mobile.css';
import './desktop.css';
import './unit_name.css';
import { installActions } from './actions.js';
import { setupApp } from './app.js';
import { exposeDebugSurface } from './debug.js';
import { setupHybrid } from './hybrid.js';
import { setupOffice } from './office.js';
import { setupPerformance } from './performance.js';

setupApp();
setupOffice();
setupHybrid();
setupPerformance();
installActions();
exposeDebugSurface();
