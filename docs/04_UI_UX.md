# UI/UX Design Document

Describes the interface of build v0.12.1, plus approved requirements and future production
direction (marked as such).

## Information architecture

- **Team** (default tab): individual human and agent capability.
- **Project:** work and blockers.
- **Process:** organizational capability.
- **Insights:** performance.

A global HUD shows budget, time and delivery, and controls and navigation are always visible. The
shell is a fixed viewport with no whole-page scrolling. Contextual panels and dialogs may scroll
internally.

**Opening order** (onboarding beats, so a group looks at one thing at a time):

- **Before launch:** only Team is open. Project, Process and Insights are dimmed with a padlock;
  their tooltip, and the notice shown on a click, say when they open.
- **At launch:** Project and Insights open.
- **Week 2** (Monday 9:00, tick 40, `time.process_unlock_tick`): the game pauses for the Process announcement, which lists
  the improvements from the config and opens the Process tab.
- **At the AI milestones** (ticks 120 and 240, `time.assistance_unlock_tick` and
  `agents_unlock_tick`): the game pauses and a recap of the phase that just ended shows first
  (see [Milestone recaps](#milestone-recaps)). Its **Continue: what's next** button opens the
  phase announcement.
- **After the AI-assisted and agentic announcements:** only Team is open again. A setup card
  leads the right column ("Decide how your people use AI" / "Put autonomous agents to work").
  The other tabs reopen when the players change someone's working style (or activate or remove
  an agent), press the card's **Done**, or resume the clock. The AI-assisted card also points to
  Process › Organization policy for setting a working style for everyone at once.
- **After the deadline:** every tab is open, and the guided debrief opens over Insights (see
  below).

| Tab | Layout |
| --- | --- |
| Team | Integrated isometric office (or accessible desk grid) plus selected-worker panel |
| Project | Ten-feature pipeline plus feature/blocker details |
| Process | Improvement rows plus cost/status/action details |
| Insights | Metrics and chart with contextual detail panel |

**Target hardware:** laptops only. A team of several players shares one laptop, provided by the
organizers; there is no phone or tablet layout (removed in v0.10.16).

- Designed for 1920×1080; 1366×768 is the smallest supported viewport. The workspace is at most
  1600 CSS px wide.
- **Scaling:** from 1800×900 CSS px the whole UI is zoomed 1.25× (`--zoom` in `app.css`), so a
  1920×1080 screen shows the 1536×864 layout, readable for a group around one screen. Viewport
  units go through `--vh`/`--vw`, which undo the zoom. A laptop with OS display scaling (125% and
  up) reports a smaller viewport and is not zoomed again.

## HUD and controls

- **Rows:** one row.
- **Metrics:** Budget, Features and Delivery.
- **Calendar:** project week, weekday and time of day ("Week 6 of 12 · Wed 11:00"; the working
  day runs 9:00–16:00), with a native progress bar of elapsed ticks out of 480. Event stamps use
  the same calendar ("Week 6 · Wed 11:00"); the recent-activity list shows week and weekday.
- **Play/pause:** Launch and Resume share a play icon; Pause has a pause icon. Accessible names
  identify each action.
- Office focus and Activity are icon-only overlay buttons in the scene. The overview/workstation
  focus control appears in the agentic phase.
- **Notices:** a transient six-second overlay.

## Onboarding

- The unit name field is pre-filled with a random name from a curated 48-name pool, and is
  editable.
- The 44 px dice icon button (accessible label and tooltip) rerolls the name, never repeating the
  current one.
- A new session suggests a fresh name; restarting the project keeps the chosen name. A blank name
  at join is generated automatically.
- Names are local only; uniqueness across units is future multiplayer work.

## Team: integrated office

- **Layout:** one integrated office with eight fixed human desks. In phase 3, four independently
  selectable agent devices appear behind the rear desk row, one per column. There is no separate
  agent room and no view switcher. Selecting a vacant device opens the existing agent activation
  flow, and the phase gate and agent cap still apply.
- **Desk overlays** float above the person's head in both desk rows and are symbol-first:
  - role abbreviation (PM/BA/TL/DEV/QA);
  - a state symbol;
  - an optional thin progress bar for the component;
  - an optional AI sparkle.

  There are no permanent task names, status words or percentages: full activity is in hover titles
  and on selection. Vacant desks show a plus sign. Outlines stay restrained except when a desk is
  selected or blocked.
- **State presentation:**

  | State | Pose | Lighting and color |
  | --- | --- | --- |
  | Idle / ready | Relaxed | Dim monitor |
  | Working | Forward seated | Localized light; monitor rhythm differs for verification |
  | Blocked | Hand-to-head | Red status, restrained light |

  - Confirmed AI use adds cyan light, and active agent hardware shows animated LEDs.
  - Compact CI/Tests/CD indicators show actual operational state.
  - Every status also has a non-animated equivalent, and reduced motion is respected.
- **Status semantics:**
  - Status reflects the last simulated hour, not future availability.
  - Idle means no eligible work was selected. A feature's blocker is not automatically its worker's
    blocker.
  - Rework and AI badges need a matching observable assignment.
  - Configured AI settings are distinct from current AI activity.
- **Selection:** selecting a worker highlights its current cross-type verification or approval
  relationship (purple link). Selecting an agent also links it to the assigned qualified
  supervisors of its stage (teal link, "X supervises Y"); selecting a supervisor links it to the
  agents it covers. Agent exceptions are shown separately from artifact review.
- **Desk grid:** an accessible alternative to the isometric desks, following the same compact
  scheme.

## Team: worker inspector and configuration

- **Inspector:** read-only summary showing status, responsibilities, salary, actual capacity, and a
  Configure action. On desktop the right column is the single vertical scroll owner, and its
  position survives live refreshes.
- **Configuration dialog:** a modal editor with a tab bar (**Responsibilities** / **Working
  style**; flat labels on a rule, the open tab bold and underlined)
  with a shared draft, conditional activity cards, phase-gated policy options and one Save/Cancel
  footer. Saving returns to the summary.
- **Responsibilities:** compatible checkboxes with competency labels derived from the manual work
  rate: Expert ≥1, Proficient ≥0.85, Competent ≥0.70, Basic ≥0.50, Limited >0. The tooltip shows
  the manual rate and review competency. Knowledge and supervision are marked **Service**.
  Execution and review are explicit, as is the governance authorization.
- **Working style:** AI execution and review methods by phase. Each activity card starts with
  **Follow organization policy** ticked, and its header then reads "Organization policy · …".
  Unticking it gives the employee their own working style for that activity, starting from the
  policy; ticking it again drops their own setting. From phase 2 each execution and review method
  shows a one-line trade-off against human-only work, derived from the config (effort or review
  time, defect risk or defects caught, light/heavy compute; AI-generated work also notes the
  longer human review).
- **Removal:** in the inspector's action menu, with confirmation. The staffing menu sits outside
  the configuration editor.
- **Agent inspector:** status (an idle agent with open requests shows "Awaiting supervision"),
  its review policy, a **Supervised by** line naming the assigned qualified supervisors (or a
  warning that nobody is), its open supervision requests, and the supervision coverage for its
  stage.
  Deactivation is in the action menu (⋯), with a confirmation that says any open requests will be
  withdrawn. It applies at once, also while paused (as does returning an employee).
- **Agent configuration:** the same modal shell as the employee editor, with two tabs:
  - **Working style:** execution is fixed (autonomous agent). Reviewer: agent self-review,
    independent qualified human, independent review agent, or skip where permitted. Methods:
    AI-only for agent reviewers; human, AI-assisted or AI-only for a human reviewer.
    Verification and coordination agents have no review policy.
  - **Supervision:** open requests and coverage, read-only. Links are disabled while the
    working-style draft has unsaved changes.

## Team: agent supervision

- **Request states** (shown per request and in the feature explanation): being resolved (by whom,
  hours left), queued behind other requests, budget blocked, starting next hour (naming the
  supervisor and the task they will pause), or no qualified supervisor (with the qualified roles and the team members
  to assign). Waiting requests also name the people who can take the task over when free.
  Eligibility comes from the config and engine state, not from profession labels.
- **Coverage panel** for a stage: qualified roles, then three labelled groups: **Assigned
  supervisors** with their activity (**Open** → inspector), **Assigned, not qualified**
  (**Configure**), and **Could supervise**: qualified team members without the responsibility
  (**Assign**). Configure and Assign open the
  employee editor with Agent supervision highlighted; saving uses the normal validation. Opened
  from an agent's inspector or editor, the employee editor's Save and Cancel return to that agent.
- **Activation dialog:** shows the coverage for the selected specialization before activating.
- Supervision is presented as distinct from artifact review and QA.

## Project: pipeline semantics

| State | Indicator |
| --- | --- |
| Completed | Green check |
| Execution | Blue progress |
| Verification | Purple progress |
| Rework | Orange |
| Waiting | Amber clock |
| Dependency blocked | Lock |
| Missing worker | Warning |
| Governance blocked | Distinct purple symbol |
| Context blocked | Question mark |
| Budget blocked | Currency |
| Pending | Gray dash |

- Features show risk labels, and high-risk approval is clearly indicated, staying visible after
  technical preparation.
- Only the currently affected stage is shown as blocked; future stages stay pending.
- Selecting a feature shows the current explanation plus its dependency and approval requirements.
- Progress is based on modeled effort, not elapsed time.

## Process

Opens in week 2 (see Opening order); improvements can no longer be planned before launch. Each
improvement shows status, setup progress, costs, maintenance, effects and prerequisite, with
plan/cancel where available. Shared knowledge is managed here. Individual AI settings and approval
authorization belong in Team.

**Organization policy** (the first row): a table of the five activities with the execution method,
the review (who and how) and how many employees override it. The row's tag reads "Applies to
everyone" or "N own settings". **Edit organization policy** opens a form with one row per activity
and a select for each of execution, reviewer and review method, each with the same config-derived
trade-off line as the employee editor. The choices follow the phase (human only in phase 1; review
agents from phase 3), and choosing "Skip review" hides the method. Agents are not covered: they
keep their own review settings.

## Insights

- **Primary view:** six compact metrics, plus a value/spend trajectory with a linear reference line
  (a reference, not a target).
  - Actionable issue groups from the latest tick, and a phase comparison.
  - History and events are reached through the trend details.
- **Contextual buttons:** Delivery health, Phase results, Quality & costs. On desktop, phase
  results sit in the right panel. After the deadline a full-width **Guided debrief** button heads
  them, with **Export report** among them.
- **Phase results:** a table with one column per phase and one row per measure (hours, first
  releases, value points, spend, human/agent/rework hours, available value at phase end, the two
  longest waits). A phase not yet started shows dashes.
- **Capacity:** actual hours and percentages for the current week, humans and agents separately,
  including idle and overhead. Also available per worker in Team.
- **Competency use:** reached from Insights → Capacity, Delivery health, or a worker's actual
  capacity.
  - Week-to-date and project-to-date windows.
  - Three exclusive bands (primary, other ≥70% reference, <70% reference), a weighted reference
    coefficient, and per-activity/per-employee tables (an **Inspect** button per employee). The
    method note is collapsed under "How this is measured".
  - The below-threshold review prompt is advisory, never a blocker.
- Final quality and escaped defects stay hidden until the deadline.

## Guided debrief

At the deadline a five-step dialog opens by itself over Insights. It covers the workshop's results
and discussion block (36–45 min, [08_WORKSHOP.md](08_WORKSHOP.md)). It closes like any information
dialog; **Guided debrief** in Insights opens it again at step 1. It opens once per run: stepping on
after the deadline does not reopen it.

- **Layout:** eyebrow "GUIDED DEBRIEF · STEP n OF 5", the step title, a row of step tabs (any step
  can be opened directly), then the step's discussion prompt and its data. **Back** and **Next**
  stay in view at the bottom while the step scrolls.
- **Steps:**

  | Step | Prompt | Shows |
  | --- | --- | --- |
  | 1 Outcome | Final: compare value, cost, escaped defects, rework, timeline | Eight metrics (value, released, spend, value per $10k, lead time, final quality, escaped and critical defects, rework) and the delivery trajectory |
  | 2 Waiting work | Phase 1: where does work wait? | The longest wait per phase, then feature-hours waiting by kind and phase (handoffs excluded), human utilization and idle hours |
  | 3 AI by phase | Phase 2: which work benefits from AI? | First releases per 40h per phase; value, human delivery hours, agent work, rework, spend and the team's decisions (working style, agents, process, team) per phase; defects by production method |
  | 4 Review & supervision | Phase 3: does the bottleneck shift to people? | Share of paid human hours spent on verification, release approval and supervision per phase; hours by activity per phase; detected defects, automated-check finds, approvals, process spend; competency use for the whole project |
  | 5 Reflect | What would you change? | Three closing questions, **Export report**, **Close debrief** |

- **Defects by production method** (step 3): introduced, fixed before release, escaped, still in
  unreleased work, and the share fixed, per method (human only, AI-assisted, AI-generated,
  autonomous agent). A caption says it is a simulated outcome of the run's choices, not evidence
  about AI in general, and that each method did a different amount of the work (the engine does
  not record work per method).
- **Data:** `debrief_model.ts` builds every number from what the engine already records (phase
  telemetry, the capacity history grouped by phase, decisions, defects). The export carries the
  same object as `debrief`.
- **No ranking:** step 1 notes that there is no single winner.

## Milestone recaps

At ticks 120 and 240 the clock stops and a short look back at the phase that just ended shows
before the next phase's announcement. It is the workshop's milestone pause (12–15 and 21–24 min,
[08_WORKSHOP.md](08_WORKSHOP.md)): reflect, then the announcement introduces the new phase.

- **Layout:** eyebrow "END OF PHASE n · WEEK w", title "Human-led delivery: a look back" (phase 1)
  or "AI-assisted delivery: a look back" (phase 2), the phase's discussion prompt, four metrics
  for the project so far (delivered value, released, spend against budget, detected defects),
  then two of the guided debrief's phase sections, with one column per phase played so far:

  | Recap | Prompt | Sections |
  | --- | --- | --- |
  | Phase 1 (tick 120) | Where did work wait? Could better process beat more people? | Delivery; where work waited |
  | Phase 2 (tick 240) | Which work benefited from AI, and what happened to reviews and defects? | Delivery; review and supervision |

- **Nothing early:** only what the team can already see. Undetected defects, escaped defects and
  final quality stay hidden until the deadline, and the recap says so.
- **Closing:** like an announcement (no ×; Esc and a click outside do nothing). **Continue:
  what's next** stays in view at the bottom and opens the announcement.
- **Data:** the same `debriefModel` and section functions as the guided debrief (`recap.ts`
  reuses `deliverySection`, `waitsSection` and `oversightSection` from `debrief.ts`). The recap is
  not exported separately: the export at the deadline carries every phase.

## Dialogs

- Up to 760 CSS px wide. The content scrolls inside the dialog while the editor's Cancel/Save
  footer stays in view; a shadow at the top or bottom edge shows there is more to scroll. A main
  action that ends the content (Activate, Confirm, …) stays pinned at the bottom.
- **Closing:** a × in the top-right corner. There is no Close button at the bottom.
  - **Information dialogs** (details, reports, the guided debrief, confirmations): ×, Esc or a
    click outside closes them.
  - **Forms** (any dialog with an input: hiring, employee and agent editors, agent activation): ×
    or Esc acts as Cancel; a click outside does nothing, so a stray click on a shared laptop never
    loses choices.
  - **Announcements and milestone recaps** (Process in week 2, the phase recaps, AI assistance,
    agents): no ×; Esc and a click outside do nothing. Only their button (**Open Process**,
    **Continue: what's next**, **Continue to team**) moves on.
- The employee editor's working-style choices (execution, reviewer, review method) sit side by
  side.

## Layout acceptance

- **Tested sizes:** 1920×1080 and 1366×768 (Chromium, Firefox, WebKit).
- Long details or configurations may still scroll inside their panel or dialog; never claim zero
  scrolling.
- Tested by hand on the workshop laptops. Every control and dialog link at each stage of a run is
  covered by the automated interaction regression (`test_regression.py`). Keyboard accessibility
  is still pending.

## Approved interaction and visual requirements

- Desk positions stay stable, and vacant and occupied states are recognizable.
- Modal editors keep draft values until apply or cancel. Destructive removal requires confirmation.
- Show agent exceptions separately from artifact review.
- Do not claim full accessibility conformance.

## Future production direction (not implemented)

- **Art:** a premium miniature enterprise seen from a fixed isometric camera, with warm wood/slate
  human workspaces and restrained blue AI infrastructure. Roles and states must be legible at small
  scale; no real portal UI is needed.
- **Projector (read-only):** must be legible from the back of the room. Ecosystem, live performance and comparative landscape views. Stable
  unit colors, common-tick data, large labels (proposed 24 px at 1080p), table alternatives,
  explicit stale indicators, and no latent quality before the final reveal.
- **Asset brief:**
  - modular office shell and desk/chair/monitor kit;
  - human role kit and loops, and agent rack kit;
  - campus buildings, state icons, and restrained task-transfer effects.

  Proposed: glTF/GLB, 30 FPS on a midrange laptop, functional UI <1 MB compressed, optional 3D
  <5 MB compressed. These targets are unvalidated.
