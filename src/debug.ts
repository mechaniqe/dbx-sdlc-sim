// window.__sdlc: the one debug surface. The browser tests (tests/browser) inspect and drive the
// game through it instead of page globals. Getters return live state; serial and selectedWorker
// can be set for test setup. Like everything else in this standalone build it is visible to the
// player: not a security boundary.
import * as app from './app.ts';
import { supervisionRequests } from './supervision_model.ts';

declare global {
  interface Window {
    __sdlc: DebugSurface;
    /** Set by the browser tests before the page loads: repeatable unit names (app.ts). */
    __sdlcTestMode?: boolean;
  }
}

export interface DebugSurface {
  readonly lab: typeof app.lab;
  readonly slots: typeof app.slots;
  readonly pendingRelease: typeof app.pendingRelease;
  serial: number;
  selectedWorker: typeof app.selectedWorker;
  dialog: typeof app.dialog;
  phase: typeof app.phase;
  end: typeof app.end;
  humans: typeof app.humans;
  agents: typeof app.agents;
  worker: typeof app.worker;
  fstatus: typeof app.fstatus;
  explain: typeof app.explain;
  supervisionRequests: typeof supervisionRequests;
  render: typeof app.render;
  advance: typeof app.advance;
  switchTab: typeof app.switchTab;
  inspect: typeof app.inspect;
  hireRole: typeof app.hireRole;
  configureWorker: typeof app.configureWorker;
  releaseMember: typeof app.releaseMember;
  capacityDetails: typeof app.capacityDetails;
  restartDialog: typeof app.restartDialog;
}

export function exposeDebugSurface(): void {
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
    set serial(v: number) {
      app.setSerial(v);
    },
    get selectedWorker() {
      return app.selectedWorker;
    },
    set selectedWorker(id: string | null) {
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
