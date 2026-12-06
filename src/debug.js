// window.__sdlc: the one debug surface. The browser tests (tests/browser) inspect and drive the
// game through it instead of page globals. Getters return live state; serial and selectedWorker
// can be set for test setup. Like everything else in this standalone build it is visible to the
// player: not a security boundary.
import * as app from './app.js';
import { supervisionRequests } from './supervision_model.ts';

export function exposeDebugSurface() {
  window.__sdlc = {
    get lab() {
      return app.lab;
    },
    get slots() {
      return app.slots;
    },
    get pendingRelease() {
      return app.pendingRelease;
    },
    get serial() {
      return app.serial;
    },
    set serial(v) {
      app.setSerial(v);
    },
    get selectedWorker() {
      return app.selectedWorker;
    },
    set selectedWorker(id) {
      app.setSelectedWorker(id);
    },
    dialog: app.dialog,
    // Reads
    phase: app.phase,
    end: app.end,
    humans: app.humans,
    agents: app.agents,
    worker: app.worker,
    fstatus: app.fstatus,
    explain: app.explain,
    supervisionRequests,
    // Actions, as the UI performs them
    render: app.render,
    advance: app.advance,
    switchTab: app.switchTab,
    inspect: app.inspect,
    hireRole: app.hireRole,
    configureWorker: app.configureWorker,
    releaseMember: app.releaseMember,
    capacityDetails: app.capacityDetails,
    restartDialog: app.restartDialog,
  };
}
