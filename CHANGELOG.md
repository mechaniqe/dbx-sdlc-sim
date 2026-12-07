# Changelog

Newest first. Versions are the playable single-player build. "Engine unchanged" means
`engine.ts` (`engine.js` before v0.10.13), `balance_config.json` and `scenarios.json` were not
modified. Entries for v0.9.4–v0.10.8
were consolidated from the per-version READMEs of the original handoff; earlier history (v0.9.1–v0.9.3)
survives only in the pre-consolidation specs at git tag `docs-v2.0-r0108`.

## v0.12.2: Dialog close button clear of the scrollbar

The × of a scrolling dialog sat over the content's scrollbar. The content's scroll area now
reaches into the dialog's right padding, so the scrollbar runs along the dialog edge (the text
column keeps its width), and the × moved 14px inward. CSS only (`desktop.css`, `app.css`);
fingerprint unchanged. `test_dialog_close.py` checks that the × stays 17px clear of the scroll
area's right edge. Visual baselines updated for the dialog screens (× position only) in Chromium,
Firefox and WebKit.

## v0.12.1: Milestone recaps

v0.12 milestone, second item: at the two AI milestones a recap of the phase that just ended shows
before the next phase's announcement, for the workshop's milestone pauses. UI only: engine,
config 1.2.2 and scenarios unchanged, no new simulation state (fingerprint `f265ab5d…`,
unchanged).

- **When:** ticks 120 and 240 (`time.assistance_unlock_tick`, `agents_unlock_tick`). The clock
  stops as before; the recap comes first, and its **Continue: what's next** button opens the
  phase announcement. Like the announcement it has no ×, and Esc or a click outside does nothing.
  The Process announcement in week 2 has no recap.
- **Content:** the phase's discussion prompt from 08_WORKSHOP; four metrics for the project so
  far (delivered value, released, spend against budget, detected defects); then the guided
  debrief's phase sections, one column per phase played so far:
  - phase 1 (Human-led): delivery, and where work waited;
  - phase 2 (AI-assisted): delivery, and review and supervision.
- **Nothing early:** undetected and escaped defects and final quality stay hidden until the
  deadline; the recap says so.
- **Code:** new `recap.ts` (`setupRecap`, last in `main.ts`). `app.ts` gains the extensible
  `phaseAnnouncement` hook, which the advance loop calls at the AI milestones; `recap.ts` extends
  it. `debrief.ts` also exports `prompt` and `metricGrid`. The recaps reuse `debriefModel` and
  `deliverySection`, `waitsSection` and `oversightSection` unchanged.
- **Tests:**
  - New helper `past_recap()` in `browser_helpers.py`; every browser test that passes an AI
    milestone continues past the recap first.
  - `test_debrief.py` checks both recaps: locked, title, prompt, sections, one column per phase,
    metrics against the game, no escaped defects or final quality, the clock stays stopped.
  - `test_dialog_close.py`: Esc and an outside click leave the recap open; Continue moves on to
    the announcement.
  - `test_regression.py` checks the recap and the announcement at each AI milestone like dialogs
    and requires Esc to leave them open.
  - `test_visual.py`: two new screens (the phase 1 and phase 2 recaps), 30 per viewport, in
    Chromium, Firefox and WebKit.
  - Full check 33/33 in Chromium; browser suite 19/19 in Firefox and in WebKit.
- **Specs:** 00_CURRENT_STATE (removed milestone recaps from Not implemented), 01_GDD, 03_TDD
  (modules, setup order, pure modules), 04_UI_UX (opening order, new Milestone recaps section,
  dialogs), 06_QA, 08_WORKSHOP (milestone pauses, what the build provides), 09_ROADMAP (v0.12 row,
  a recap question for the v0.13 playtests); version headers in the other specs.

## v0.12.0: Guided debrief

v0.12 milestone, first item: a guided debrief at the deadline, for the workshop's 9-minute results
and discussion block. UI only: engine, config 1.2.2 and scenarios unchanged, no new simulation
state (fingerprint `f265ab5d…`, unchanged).

- **Opening:** at the deadline the debrief opens by itself over Insights, once per run. It closes
  like any information dialog (×, Esc, click outside); a new full-width **Guided debrief** button
  in Insights opens it again at step 1.
- **Five steps**, each with its discussion prompt from 08_WORKSHOP above the data. Step tabs open
  any step directly; Back and Next stay in view:
  1. **Outcome:** eight final metrics and the delivery trajectory; no single winner.
  2. **Waiting work:** the longest wait per phase; feature-hours waiting by kind and phase
     (handoffs excluded); human utilization and idle hours.
  3. **AI by phase:** first releases per 40h; value, human delivery hours, agent work, rework,
     spend and the team's decisions (working style, agents, process, team) per phase. **Defects
     by production method** (human only, AI-assisted, AI-generated, autonomous agent):
     introduced, fixed before release, escaped, in unreleased work, share fixed, with a caveat
     that it is a simulated outcome of the run's choices, not evidence about AI in general.
  4. **Review and supervision:** share of paid human hours on verification, release approval and
     supervision per phase; hours by activity per phase; detected defects, automated-check finds,
     approvals, process spend; competency use for the whole project.
  5. **Reflect:** three closing questions, Export report, Close debrief.
- **Data:** new pure module `debrief_model.ts` (Node-testable, in `tsconfig.engine.json`). It
  derives everything from recorded data: phase telemetry, the capacity history grouped by phase
  (weeks align with the unlock ticks), decisions, defects. Defects by method appear only after
  the deadline. The engine records no work per production method, so the table shows the share
  fixed rather than a defect rate.
- **Export:** the JSON report gains `debrief`, the same object the dialog shows. Existing fields
  are unchanged.
- **Code:** `debrief.ts` (setup, `registerActions`, `render.extend` for the Insights button) and
  `debrief.css`; `app.ts` gains the `deadlineReached` extensible hook, called once when a run
  reaches its deadline. `performance.ts` exports `performanceNames`, `trendChart` and
  `competencySummary` for reuse. The phase sections (`phaseTable`, `waitsSection`,
  `deliverySection`, `oversightSection`) are exported for the milestone recaps.
- **Tests:**
  - New `test_debrief.js` (engine): the model across all scenarios at four points of a run;
    phase totals, capacity by phase against human and agent work hours, decisions, defects.
  - New `test_debrief.py` (browser): auto-open, every step, Back, tabs, Esc, reopen, export,
    once per run, restart.
  - `test_regression.py` walks every debrief step at the deadline; the Insights button is
    crawled like any control. `test_playthrough.py` expects the debrief at the deadline.
  - `test_visual.py`: three new screens (debrief outcome, AI by phase, review and supervision)
    and an updated final Insights screen, in Chromium, Firefox and WebKit.
  - Full check 33/33 in Chromium; browser suite 19/19 in WebKit and in Firefox (where
    `test_regression.py` failed once on its week-2 pause check and passed on two reruns).
- **Specs:** 00_CURRENT_STATE, 01_GDD, 03_TDD (modules, export), 04_UI_UX (opening order,
  Insights, new Guided debrief section, dialogs), 06_QA, 08_WORKSHOP (session plan, what the build
  provides), 09_ROADMAP (v0.12 row; debrief question for the v0.13 playtests); version headers in
  the other specs.

## v0.11.1: Interaction regression

Release validation: the interaction regression is automated, and the two issues it found are
fixed. The Process announcement moves from day 2 to week 2. Engine unchanged; config 1.2.2 adds
one UI key, so the scripted fixtures behave exactly as before (fingerprint `f265ab5d…`).

- **Process in week 2:** the Process tab and its announcement open on Monday of week 2 (tick 40,
  new `time.process_unlock_tick`) instead of day 2, which came too soon. The eyebrow and the
  locked tab's notice name the week from the config.
- **Fixes found by the regression:**
  - The **Phase results** dialog had no title; it now has one, like every other dialog.
  - Assigning or configuring a supervisor from an agent's inspector or editor (coverage panel)
    now returns to that agent on Save or Cancel, instead of leaving the inspector on the person.
- **Tests:**
  - New `test_regression.py`: at five stages of a run (before launch, week 2, AI assistance,
    agents, deadline) every visible control in every open tab is clicked, then every detail link
    and editor tab in the dialog it opens (about 700 clicks per viewport). It checks for page
    errors and "undefined"/"NaN" text, that dialogs fit the viewport, have a heading and close
    with Esc, that the page never scrolls sideways, and that viewing never changes the
    simulation. Also play/pause, speed, Step hour, restart from the agent phase, export and new
    run.
  - `browser_helpers.past_day_two` is now `past_process_announcement` and reads the tick from
    the config. `test_onboarding.py` and `test_playthrough.py` expect the announcement at tick 40;
    `test_playtest_ui.py` checks the clock 13 hours after it.
  - Visual baselines updated (week-2 announcement, Phase results title) in Chromium, Firefox and
    WebKit.
- **Specs:** 00_CURRENT_STATE, 01_GDD, 04_UI_UX (opening order, coverage panel, layout
  acceptance), 05_BALANCE, 06_QA (UI full regression done), 08_WORKSHOP, 09_ROADMAP (the
  supervision and organization-policy playtest questions move to v0.13).

## v0.11.0: Organization policy

v0.11 milestone, policy half: organization-wide execution and review policies with per-worker
overrides. Engine and UI; config 1.2.1 and scenarios unchanged, so the scripted fixtures behave
exactly as before (fingerprint `f265ab5d…`, the same as v0.10.20).

- **Engine:** `Lab.org` holds an execution method and review policy per stage.
  - New commands: `set_org_execution_method` and `set_org_review_policy` (same phase gates as a
    person's setting), plus `clear_worker_policy` (drops a person's own settings for a stage).
  - Work a person starts uses their own setting, else the organization policy, else human
    execution with self-review (`Lab.execMethod`, `Lab.reviewPolicy`).
  - Agents ignore the policy. PM coordination is not covered.
- **Process tab:** a new first row, **Organization policy**. It shows the policy per activity and
  how many employees override it. **Edit organization policy** opens a form with one row per
  activity and selects for execution, reviewer and review method, with the config-derived
  trade-off lines.
- **Employee editor:** each activity in Working style has **Follow organization policy**, ticked
  until the employee gets their own setting. Unticking starts from the policy; ticking again
  drops the employee's own setting.
- **AI setup card:** points to Process › Organization policy. A dialog's decisions now apply as
  one batch (`actAll`), so the "tabs open again" message is no longer overwritten.
- **Specs:** 00_CURRENT_STATE, 01_GDD, 02_SDD (working style per stage), 03_TDD (module,
  commands), 04_UI_UX (Process, Working style, setup card), 06_QA, 09_ROADMAP.
- **Tests:**
  - New `test_org_policy.js`: the organization policy runs identically to the same setting on
    every eligible person, plus gates, overrides, clearing and agents.
  - New `test_org_policy.py`.
  - Editor tests untick **Follow organization policy** before choosing an own working style.
    `test_actions.py` selects process rows by name.
  - Visual baselines updated (Process row, AI setup card) in Chromium, Firefox and WebKit.

## v0.10.20: Engine housekeeping

Roadmap P2 item. Config 1.2.1; behavior unchanged (fingerprint `f265ab5d…`, the same as v0.10.19).

- **Stale config metadata removed:** `quality.random` (described a SHA-256 sampler; the engine
  uses its own 32-bit hash, see 02_SDD.md) and `project.prerequisite_gate`. No code read either.
- **Scheduler constants in config:** the new `scheduler` section holds `service_backlog_cap` (2)
  and `service_batch_threshold` (0.8), which were hard-coded in `engine.ts`. Typed in
  `BalanceConfig`.
- **Validation status:** real Safari and the workshop laptops were tested by hand, and the human
  playtests are done (their feedback is in v0.10.15–v0.10.19). 00_CURRENT_STATE, 04_UI_UX, 06_QA
  and 09_ROADMAP updated; the projector, keyboard and accessibility audit stay pending.
- **Specs:** 02_SDD (scheduler step and known divergences), 05_BALANCE, 03_TDD and the version
  headers.

## v0.10.19: Onboarding beats

Playtest items 1, 2 and 5. UI only; engine, config and scenarios unchanged (fingerprint
`f265ab5d…`).

- **Team first (1):** before launch only the Team tab is open; Project, Process and Insights are
  dimmed with a padlock, and a click says when they open. Project and Insights open at launch.
- **Process as its own beat (2):** on day 2 (tick 8) the game pauses for a Process announcement
  that lists the improvements and opens the Process tab. Processes can no longer be planned
  before launch.
- **Focus at AI transitions (5):** after "Continue to team", only the Team tab is open and a setup
  card leads the right column. The tabs reopen on an AI choice (a working-style change, or an
  agent activated or removed), the card's Done, or resuming the clock.
- **Tests:** `test_onboarding.py`; browser tests that advance past day 2 close its announcement
  (`browser_helpers.past_day_two`); visual baselines gain the Process announcement and show the
  locks and setup card.

## v0.10.18: Playtest UI fixes

Playtest items 3, 4, 6, 7, 10 and 13. UI only; engine, config and scenarios unchanged
(fingerprint `f265ab5d…`).

- **Calendar (7):** the clock reads "Week 6 of 12 · Wed 11:00" instead of "Week 6 · Day 28 ·
  Hour 3"; event stamps use the same calendar instead of raw ticks. `hours_per_day` and
  `days_per_week` (already in the config) are now typed.
- **Desk tags (6):** the front row's tags float above heads like the back row's, instead of on the
  floor in front of the desk.
- **Editor tabs (3):** the employee and agent editors' switch is a tab bar (underlined active
  tab) rather than two look-alike buttons.
- **Working-style trade-offs (4):** each execution and review method shows a one-line trade-off
  against human-only work, computed from the config (for example AI-generated: "−51% effort ·
  +35% defect risk · heavy compute · +50% human review time"). AI-generated execution stays
  available from phase 2; the line makes it a visible decision.
- **Who supervises an agent (10):** a **Supervised by** line in the agent panel; the coverage
  card is split into Assigned supervisors / Assigned, not qualified / Could supervise; selecting
  an agent draws a teal link to its supervisors' desks (and selecting a supervisor, to its
  agents).
- **Tables instead of text (13):** Phase results is a phase × measure table; competency use shows
  per-activity and per-employee tables, with the method note collapsed.
- **Tests:** new `test_playtest_ui.py`. Visual baselines updated (the clock is on every screen).

## v0.10.17: Closing dialogs

Playtest item 12. UI only; engine, config and scenarios unchanged (fingerprint `f265ab5d…`).

- **× in the corner:** every dialog closes from a × in its top-right corner instead of a Close
  button at the bottom, which also frees the strip the pinned Close button took.
- **Esc and click outside:** Esc closes any dialog but an announcement. A click outside closes
  information dialogs; in a form (any dialog with an input) it does nothing, so a stray click on a
  shared laptop can't lose choices. In the employee and agent editors × and Esc act as Cancel
  (back to the inspector).
- **Announcements:** no ×; only **Continue to team** closes them.
- **Tests:** new `test_dialog_close.py`; `test_visual.py` and `test_competency_ui.py` close
  announcements with Continue. Baselines updated for the 16 dialog screens per browser.

## v0.10.16: Laptop-only layout

The workshop moved to six or seven teams, each sharing one organizer-provided laptop, so the phone
and tablet layout is gone and the UI targets 1920×1080. Engine, config and scenarios unchanged
(fingerprint `f265ab5d…`). Removing the mobile code left every 1366×768 screen pixel-identical
before the layout changes below.

- **Mobile removed:** `fixed_mobile.css`, every phone/tablet media query (≤1000 px wide, very short
  screens), and the mobile UI layer (project/insight action bars, five-feature pagination, the
  process dialog copy, the office "Workstations / AI agents" switch). Pieces the desktop already
  reused are kept under neutral names: `#processRows`, `.report-chart`, `showDetails`,
  `syncTeamView`.
- **Large-screen zoom:** from 1800×900 CSS px the whole UI is zoomed 1.25×, so 1920×1080 shows the
  1536×864 layout at a size a group can read. Viewport units go through `--vh`/`--vw` so full-height
  layouts still fit. OS display scaling (125%+) gives a smaller viewport and no extra zoom.
- **Dialogs (playtest item 8):** up to 760 px wide instead of 470 px. The content
  scrolls while Close or the editor footer stays in view, shadows mark more content above or
  below, and a closing main action (Activate, Confirm, …) stays pinned in view. The agent
  activation dialog no longer scrolls at either viewport.
- **Employee editor:** the working-style choices (execution, reviewer, review method) sit in three
  columns, so an expanded activity fits without scrolling at 1366×768.
- **Tests:** browser tests run at `browser_helpers.VIEWPORTS` (1920×1080, 1366×768) instead of
  phone sizes; the playthrough checks both give identical results. Visual baselines: 24 screens ×
  the two laptop viewports; phone baselines removed.

## v0.10.15: Playtest fixes (supervision priority, immediate removal)

First fixes from the December 2026 playtest. Config and scenarios unchanged (1.2.0). The
fingerprint changes (`f265ab5d…`) through the scheduling rule; only `governed_agentic` moves (mean
lead time 187 → 183 h, quality 94 → 96, releases and spend essentially unchanged).

- **Supervision interrupts own work:** people with Agent supervision now answer open agent
  requests at the start of each hour, then return to their task for the rest of the hour.
  Previously a supervisor finished an assigned multi-hour task first, so agents sat idle
  ("BA ?", "DEV ?") while the only qualified supervisor was busy. No context-switch cost is
  added.
- **Request states:** "Supervisor busy" is gone, since it can no longer happen. A waiting request
  shows "Starting next hour" and names the supervisor and the task they will pause; the coverage
  panel shows a busy supervisor as "Working on <task> · requests first".
- **Removal applies at once:** deactivating an agent or returning an employee during the game
  takes effect immediately, also while paused. It used to wait for the next simulated hour, so
  while paused the button seemed to do nothing. `pendingRelease` is removed from the UI and the
  debug surface.

## v0.10.14: Toolchain migration, stage 3 (TypeScript UI)

No behavior, mechanics or UI changes. Config and scenarios unchanged (1.2.0); engine unchanged
apart from two unused type imports. Fingerprint unchanged (`52700b99…`); every key screen matches
its baseline in Chromium, Firefox and WebKit. With the types stripped, every UI module parses to
the same syntax tree as its v0.10.13 `.js` (comments aside); only import paths differ.

- **TypeScript UI:** `main`, `app`, `office`, `hybrid`, `supervision`, `performance`, `hooks`,
  `actions` and `debug` are now `.ts`: strict, no `any`, erasable syntax only, like the engine.
  `app.html` loads `main.ts`. Types only: the code is unchanged, and invariants the compiler
  cannot see are asserted with `!` or `as` (for example, an element a dialog just rendered exists,
  or a desk's worker is a person). `$(id)` takes the element type where it matters, `lab` is typed
  as present (it is null only between sessions), `extensible()` keeps each function's signature,
  action handlers get typed `data-*` arguments, and `window.__sdlc` has a declared type
  (`DebugSurface`).
- **Typed config for the UI:** new `src/config/typed.ts` re-exports the two JSON objects as
  `BalanceConfig` and `ScenarioSuite` (`BASE`, `SCENARIOS`); the UI imports them from there. The
  JSON import's own type has one literal key per role and process, which a runtime id cannot
  index. Same objects, same values.
- **Generated assets:** `src/assets.js` is untouched; the hand-written `src/assets.d.ts` types its
  `OFFICE_ASSETS` export.
- **Two typecheck configs:** `tsconfig.json` now covers every module, with the DOM types and
  Vite's module resolution. The new `tsconfig.engine.json` checks the engine, the models, the
  domain types and the config check again without the DOM types and with Node's module
  resolution, so the engine stays browser-free. `npm run typecheck` runs both, and so does
  `tools/check.py` (23 commands). `vite.config.js` and the tools stay JavaScript.

## v0.10.13: Toolchain migration, stage 2 (TypeScript engine and models)

No behavior, mechanics or UI changes. Config and scenarios unchanged (1.2.0). Fingerprint
unchanged (`52700b99…`); every key screen matches its baseline in Chromium, Firefox and WebKit.
With the types stripped, the engine and both models are the v0.10.12 code token for token (only
comments and blank lines differ).

- **TypeScript:** `engine.js`, `insights_model.js` and `supervision_model.js` are now `.ts`, in
  strict mode, with no `any`. They use erasable syntax only (`erasableSyntaxOnly`): Node 22.18+
  runs them directly by type stripping, and Vite bundles them unchanged. `Lab`'s fields are
  `declare`d, so its objects are unchanged at runtime. Lifecycle invariants the compiler cannot
  see (a feature's review policy exists once it is in verification; `remaining` is set once work
  starts) are asserted with `!` and commented.
- **Domain types:** new type-only `src/types.ts` covers the balance config, scenarios, commands
  (one variant per op), human and agent workers, features, defects, process jobs, metrics,
  waiting work and telemetry. The models export their result types (`InsightModel`,
  `CompetencyModel`, `SupervisionCoverage`, `SupervisionRequest`).
- **Config check:** new `src/config/check.ts` checks `balance_config.json` and `scenarios.json`
  against those types at typecheck time. Only the shape is typed, never the values, so the JSON
  stays the numerical authority.
- **Tooling:** `tsconfig.json` (check only, no emit, no DOM lib) and `npm run typecheck`
  (`tsc --noEmit`, TypeScript 7). `tools/check.py` runs it after the build (not with
  `--browser-only`). The engine tests and `tools/fingerprint.js` import `src/engine.ts` directly.
  The UI modules stay plain JavaScript (stage 3); only their import paths changed.
- **Requirement:** Node.js 22.18 or later (type stripping on by default).

## v0.10.12: Toolchain migration, stage 1 (Vite and ES modules)

No behavior, mechanics or UI changes. Config and scenarios unchanged (1.2.0); `engine.js` changed
only its export statement. Fingerprint unchanged (`52700b99…`); every key screen matches its
baseline in Chromium, Firefox and WebKit.

- **Visual baselines (step 0, captured from the v0.10.11 build before the migration):**
  `test_visual.py` drives the game through the UI only and compares 24 screens per viewport
  (1366×768, 390×844) with committed baselines per browser engine: intro, office and desk grid in
  each phase, inspector, all tabs, both announcements, agent activation, the five Insights dialogs,
  final report. For this, the browser tests put the page in test mode
  (`window.__sdlcTestMode`), where random unit names come from a fixed seed. Presentation only:
  without the flag names stay random, and simulation state is untouched.
- **Build:** Vite with `vite-plugin-singlefile` (`vite.config.js`). The output is still one offline,
  unminified file, `dist/SDLC_Single_Player_v<VERSION>.html`. `python tools/build.py` is now a thin
  wrapper around `vite build` (`npm run build`), so `tools/check.py` is unchanged. `npm install` is
  now needed to build, not just to format.
- **ES modules:** every `src/*.js` file has explicit imports and exports. `BASE` and `SCENARIOS`
  are JSON imports, and `assets.js` exports `OFFICE_ASSETS` (`render_assets.py` writes the export;
  new `--manifest-only` regenerates it from the committed sprites). The inline styles moved from
  `app.html` to `app.css` and `unit_name.css`, which load in the old cascade order; the inlined CSS
  is identical apart from whitespace. New `main.js` runs each UI module's `setup…()` in the old
  script order. Layers that used to reassign globals (`render`, `inspect`, `featureDetails`,
  `showPerformance`, `capacityDetail(s)`, `feedbackSummary`, `syncMobileTeam`, the temporary
  `show` capture) now call `extend()` from `hooks.js`, in the same order.
- **Event delegation:** the 50 inline handler attributes in generated markup (48 `onclick`, 2
  `onkeydown`) are now `data-action` attributes, dispatched by one document listener
  (`actions.js`). SVG desks and agent racks still respond to Enter and Space.
- **Debug surface:** `window.__sdlc` (`debug.js`) is the only way the browser tests reach game
  state (`lab`, `slots`, `advance()`, …); there are no page globals any more.
- **Node:** `package.json` has `"type": "module"`. The engine tests and `tools/fingerprint.js` are
  ES modules (the fingerprint also accepts a CommonJS engine). New `research/package.json` keeps the
  frozen research scripts runnable as CommonJS. Requires Node 22.12+ (Vite 8).
- **Tests:** new `test_actions.py` covers each kind of delegated control, keyboard activation of
  desks and racks, and checks that no inline `on*` attribute remains. All browser tests use
  `window.__sdlc`. Full check 21/21 in Chromium; browser suite 12/12 in Firefox and WebKit.
- **Known issue (06_QA):** WebKit on Windows occasionally stops delivering animation frames, and a
  Playwright click then times out (`test_playthrough.py`, roughly one run of 10–15). Builds before
  and after the migration fail at the same rate; rerun the failed test.
- Specs: 00, 03, 06, 09 (the Vite + TypeScript migration now comes before more game logic, not
  after v0.11); version headers of 01, 02, 04, 05, 07.

## v0.10.11: Release validation, part 1

Engine and config unchanged; fingerprint unchanged.

- **Cross-browser:** browser tests can now run in Firefox and WebKit as well as Chromium
  (`python tools/check.py --browser firefox|webkit`, or `SDLC_BROWSER`). The whole browser suite
  passes in all three engines.
- **Live runs:** new `test_playthrough.py` plays conventional, selective-AI and governed-hybrid
  strategies through all three phases using the real controls (desk grid hiring, playtest
  toolbar, employee and agent editors, knowledge base). At each milestone it opens all tabs and
  Insights dialogs and requires every waiting feature to have an explanation. At the end it
  checks the final evaluation, report export, restart and new run, on 1366×768 and 390×844.
  Results are identical across viewports and browsers (seed 1: 7/10 released and value 62
  conventional; 8/10 and 71 selective AI; 8/10 and 71 governed hybrid at about $2,200 more).
- **UI:** the settings gear is an inline SVG (WebKit drew a colour emoji); warning, play and
  process glyphs request text presentation.
- **Finding for playtests:** a team whose only release approver also prepares deployments
  stalls high-risk releases. The UI explains it (Attention panel, feature explanation, Insights),
  so this is a lesson to watch for, not a bug.
- Specs: 00, 06, 09. Tests: full check 19/19 in Chromium; browser suite and playthrough 10/10 in
  Firefox and WebKit.

## v0.10.10: Agent requests no longer hold work hostage

Resolves two of the three open questions from v0.10.9 (decided 2026-12-06).

- **Human takeover:** an open agent request now blocks only agents. A free person eligible to
  execute or verify that stage can take the task over; the request is withdrawn and logged
  (`handover`). Missing supervision now leaves the agent idle instead of stalling the feature.
- **Withdrawal on deactivation:** deactivating an agent withdraws its open requests (logged);
  the work returns to normal scheduling. `requestBy` is now used by the engine, no longer
  telemetry only.
- **Kept as is:** one agent can still raise requests on every ready feature in the same hour.
  Limiting it to one open request was tested and rejected: with a supervisor, value fell from 83
  to 75 because the other features went to slower humans instead of waiting for the agent.
- UI: request explanations name who can take the task over; the deactivation confirmation says
  open requests are withdrawn.
- Evidence (30 seeds, `traditional_balanced` + Analysis agent with independent human review at
  tick 240): mean value 65 → 84 without a supervisor (same as the human-only team), 66 → 84 when
  the agent is deactivated at tick 270, 83 → 84 with the BA supervising. Scenario fingerprint
  unchanged (`52700b99…`): no scripted scenario hits either case. Config unchanged (1.2.0).
- Specs: 00, 01, 02, 04, 05, 06, 09. Tests: `test_supervision.js` (takeover, agent-only
  Analysis cases, deactivation), `test_agent_supervision.py`.

## v0.10.9: Agent supervision feedback

From the playtest where an Analysis agent's requests stayed context-blocked. Reproduced in
`test_supervision.js`: with the default team nobody holds Agent supervision.

- Every open agent request shows its state: being resolved (by whom, hours left), supervisor busy
  (with which task), queued, budget blocked, starting next hour, or no qualified supervisor (with
  qualified roles and the team members to assign). Used in feature explanations, the Attention
  panel and the agent inspector. Idle agents with open requests show "Awaiting supervision".
- Supervision coverage panel per stage, also in the activation dialog. Links open the employee
  inspector or the responsibilities editor with Agent supervision highlighted; normal validation
  applies.
- Agent configuration rebuilt on the employee editor's shell (Working style / Supervision tabs,
  draft with Save/Cancel). Deactivation moved to the inspector's action menu with confirmation.
  Switching to a human reviewer defaults to human review. Legacy agent popup removed.
- Fixed the Attention panel's agent count (showed /8; cap is 4).
- Engine: request and supervision telemetry only (`requestKind`, `requestWork`, `requestBy`,
  `supervisor`, `supervising`); fingerprint unchanged. Config unchanged (1.2.0).
- New modules `supervision_model.js` (pure) and `supervision.js` (presentation).
- Specs: 00, 02, 03, 04, 05, 06, 09. Tests: `test_supervision.js`, `test_agent_supervision.py`
  (1366×768, 390×844); full check 18/18.
- Open questions recorded in `docs/09_ROADMAP.md`: open requests block human execution and
  outlive their agent.

### Repository reorganization (no gameplay changes)

- Layout: `src/` (game), `tests/engine` and `tests/browser`, `tools/` (build, assets, checks),
  `dist/` (gitignored build output). Version is set once in `VERSION`.
- Source reformatted with Prettier/Ruff. Engine behavior verified identical over all 300
  scenario × seed runs; screenshots pixel-identical apart from the random unit name.
- Fixed `build.py` on Windows (UTF-8 input, LF output).
- Removed unused `mobile.css` (never part of the build).
- Specs rewritten as current-state documents: per-version amendments folded in, stale values
  corrected against config/code (agent cap 4, workload tables, benchmark), forward-looking content
  moved to `docs/09_ROADMAP.md`, `_v2.0` suffixes dropped from filenames. Originals at git tag
  `docs-v2.0-r0108`.
- Rebuilt HTML is no longer byte-identical to `release/` (formatting); `release/` stays the frozen
  v0.10.8 reference.

## v0.10.8: Delivery unit name randomizer

- Onboarding pre-fills an editable random unit name; dice button rerolls (never repeats the current
  name); new session suggests a fresh name, restart keeps it; blank input falls back to a default.
- Name generation is presentation-only and does not consume simulation randomness.
- Engine unchanged. Tested: `test_random_name.py` at three resolutions; full regression not rerun at
  the time (rerun and passed at handoff).

## v0.10.7: Integrated office, four-agent cap

- One integrated office: four independently selectable agent devices behind the rear desk row, one
  per column, appearing in phase 3. Separate agent server room and view switchers removed.
- Active autonomous agent cap reduced from eight to four; `aggressive_automation` scenario adapted.
  Other balance parameters unchanged.

## v0.10.6: Compact HUD and scene controls

- One HUD row at ≥850 px, two below. Calendar shows week/day/hour plus a progress bar of elapsed
  ticks (of 480). Play icon for Launch/Resume, pause icon for Pause, with accessible names.
- Office focus and Activity become icon-only overlays; overview/workstation focus shown in the
  agentic phase.
- Engine unchanged. Tested in Chromium at 1366×768, 820×700, 667×375, 390×844, 320×568.

## v0.10.5: Workforce configuration and compact workspace

- Employee configuration becomes a two-tab editor (Responsibilities / Working style) with a shared
  draft, conditional activity cards, phase-gated policy options and one Save/Cancel footer.
- Staffing removal moved to the worker inspector action menu, with confirmation.
- Desktop HUD one row at ≥1100 px; portrait HUD combines metrics and launch/pause on row two.
  Redundant office title, occupancy label and human-zone heading hidden. Notices become a transient
  six-second overlay.
- Engine unchanged.

## v0.10.4: Team inspector usability

- Single desktop right-column scroll container; normal mouse wheel; scroll position kept across live
  refresh.
- Inspector is read-only (summary, capacity); the configure dialog owns editing and removal. Save
  returns to the summary.
- Engine and assets unchanged.

## v0.10.3: Competency analytics (+ experimental backup study)

- Insights → Capacity and Delivery health link to a competency report (also per employee), for the
  current week and project-to-date.
- Splits human execution/verification hours per stage into primary, other ≥70% reference, and <70%
  reference. With ≥8 assessed hours and ≥25% below 70%, shows a provisional review prompt (no
  penalty, no causal claim). Excludes coordination, overhead, supervision, knowledge, idle, process,
  authorization and agents.
- The 960-run regular/backup scheduling experiment is a separate engine fork in
  `research/backup_study/`, not part of the playable build.
- Engine unchanged from v0.10.2.

## v0.10.2: Competency-based workforce

- Responsibility checkboxes replace allocation sliders; legacy positive allocations normalize to 1.
- Competency levels from manual rates: Expert ≥1, Proficient ≥0.85, Competent ≥0.70, Basic ≥0.50,
  Limited >0. Knowledge and supervision are service assignments, not ranked skills.
- New scheduler (heuristic, not an optimizer): keep active work and immediate self-review → service
  supervision and accumulated coordination/knowledge demand → process jobs → globally match free
  workers to flow-ordered tasks by stage competency (stable ID tie-break) → residual continuous
  demand. Service backlog capped at 2 reference hours; batch threshold 0.8; coordination coverage
  smoothed 0.85/0.15. One active duty per tick.
- Actual capacity by employee and unit per week, including idle and human overhead.
- No productivity, accuracy, budget, workload or AI coefficient changes. Automated human-led
  benchmark: 9.70 releases / 96.03% value.

## v0.10.1: Insights feedback

- Pure `insightModel`: weekly history, spend projection (average rate, after 40 h; not a forecast),
  prioritized waiting-work groups, phase-normalized first-release throughput, paid human capacity.
- Chart dialog on short phones. Latent quality stays hidden until the final report (not a security
  boundary in the standalone build).
- Engine unchanged.

## v0.10: Simulation balance and performance

- Workload calibrated: 30 shared seeds × strategies × multipliers 1.0/1.4/1.7/2.0 (1,320 runs);
  selected **1.7×** (see `research/calibration/calibration.txt`). Do not apply it again.
- Engine telemetry, first-release deduplication, waiting-work classification; new Insights UI and
  diagnostic dialogs. Diagnostics are snapshot classifications, not causal analysis.
- No changes to deadline, budget, AI factors, process costs, governance or visuals.

## v0.9.7: Hybrid delivery office

- Team workspace shows human desks before phase 3, then a joint overview of human desks and agent
  slots (side by side on desktop, stacked in portrait) with focus/overview buttons.
- Selecting a worker highlights its current cross-type verification/approval relationship.
- Engine, config, scenarios and assets unchanged.

## v0.9.6: Dynamic office

- 40 alternate seated poses (64 assets total): relaxed for idle/ready, hand-to-head for blocked.
- Status-driven desk lighting, monitor activity, AI cyan light, rack LEDs, CI/Tests/CD indicators,
  release confirmation effect. Reduced motion respected.
- `render_assets.py --poses-only` regenerates poses and the manifest.
- Engine unchanged.

## v0.9.5: Rendered office and server room

- 24 offline-rendered WebP assets (office, server room, rack, workstations) from a custom
  NumPy/SciPy/Pillow renderer, embedded via `assets.js`; no network or WebGL.
- Eight-slot agent server room (later replaced in v0.10.7).
- Engine unchanged.

## v0.9.4: Office visual finish

- Presentation-only procedural SVG detail pass (flooring, windows, desks, characters, racks).
- Engine unchanged.
