# Game Design Document

Describes build v0.12.2. Design intent; for exact behavior, code and
`src/config/balance_config.json` are authoritative (see [README](README.md) for precedence).

## Vision

A 45-minute facilitated enterprise delivery simulation. Participants act as delivery leads of
independent units in one fictional enterprise, all delivering the same Enterprise Document Portal
from equal starting conditions. There is no external client, revenue or profit mechanic.

Learning goals:

- Distinguish process automation, human augmentation (AI assistance) and autonomous execution
  (agents).
- Diagnose capacity, competency, dependency, quality and governance bottlenecks.
- Compare cost and delivery outcomes rather than assume AI wins.

The game must show trade-offs. It must never guarantee or force AI superiority. All coefficients
are provisional until human playtests are done.

## Experience loop

Prepare the workforce and process investment plans → launch → observe live work → inspect
blockers → adjust responsibilities, authorizations and process investments → unlock AI assistance,
then autonomous agents → compare final outcomes. The standalone build has local controls and pauses
at milestones. A shared clock and competition between units are future (multiplayer) features.

| Phase | Ticks | Capabilities |
| --- | --- | --- |
| Human-led SDLC | 0–119 | People, manual work, conventional process improvements |
| AI-assisted SDLC | 120–239 | Individual AI execution and verification settings |
| Agentic SDLC | 240–479 | Specialized autonomous agents and their supervision |

480 hourly ticks (40 h/week, 12 simulated weeks) at 3 seconds per tick = 24 minutes of active play.
Starting budget $145,000. Ten required features arrive in waves of 4/3/3 at ticks 0/120/240.

## Workforce

- **Humans:** up to eight workstations. Professions: Project Manager, Business Analyst,
  Technical Lead, Developer, QA Engineer. There is no dedicated architect or DevOps profession:
  architecture and deployment are duties of compatible roles.
- **Responsibilities:** each hire starts with a primary responsibility. Compatible responsibilities
  are enabled or disabled with checkboxes, and execution and verification can be enabled separately.
  Responsibilities are eligibility flags, not percentage targets: capacity is distributed by demand.
  The UI shows competency labels derived from role coefficients (Expert, Proficient, Competent,
  Basic, Limited). There is no artificial penalty for being cross-functional.
- A dedicated PM is optional. Coordination (management), shared-knowledge maintenance and agent
  supervision are continuous **services**, not ranked skills.
- Roles differ in salary, productivity, accuracy and review competency (see config).
- Players hire, reconfigure, remove and restart through the UI. A worker does one active duty per
  tick.
- **Autonomous agents:** up to four active, available from phase 3. Agents specialize by activity
  and function. They do not occupy human desks.

## Project

Five activities per feature: **BA → Architecture → Development → QA → Release**. Each has an
execution part and a technical verification part; verification may be skipped where policy permits
(low/medium risk). High-risk releases additionally need an independent human approval after
preparation and verification.

BA can start as soon as a feature's wave unlocks, even if other features are unfinished. Later
stages wait for the corresponding prerequisite stage. A regression in a dependency pauses the
affected current work, but completed dependent stages are not retroactively invalidated.

## Governance

- Release approver authorization is optional, default off, and available to Technical Lead,
  Developer and QA. No Deployment responsibility is needed to hold it.
- Authorization is separate from technical verification and uses real worker capacity. The
  producer of a deployment cannot approve it. PM/BA and agents cannot authorize high-risk releases.
- Low/medium-risk features use standard technical controls and may skip formal review where policy
  permits. QA execution is always required.
- This is a simulated policy, not a claim about universal industry mandates.

## Process maturity

Five conventional improvements are available from phase 1: requirements templates, continuous
integration, automated testing, continuous delivery and workflow automation.

- The player queues an investment. Qualified humans implement and then maintain it using their
  working capacity, and setup and recurring fees are drawn from the budget.
- CD requires operational CI.
- Benefits reduce relevant future effort and/or detect a subset of defects. Overdue maintenance or
  funding failure suspends the benefit. There is no active decommissioning.
- Shared knowledge is also managed in Process and needs maintenance.
- Automation never removes human release authorization.

## AI and agents

- **AI assistance (phase 2+):** an organization policy per activity, which each worker can
  override for an activity:
  - Execution methods: human, assisted or generated.
  - Verification methods: human, assisted, AI-only, or skip where permitted.
  - Review ownership: self, peer or agent, subject to phase and eligibility.
- Compute cost, context quality, review effort and correlated errors (self-review, AI reviewing AI)
  all matter.
- **Agents (phase 3):** specialized by activity and function.
  - They need adequate context, and humans must handle their clarification and exception requests
    (supervision). Supervision is separate from artifact review. Without it the agent waits, and
    a free qualified person can take the task over instead.
  - Execution agents have a limit on unverified output.
- Conventional automation and AI are distinct, complementary mechanisms. AI never grants a
  competency that wasn't assigned.

## Success and feedback

Delivered features and value, spending, utilization, lead time, rework, detected and escaped
defects, quality and approvals. Latent defects can escape and cause production incidents, so
available value can decline. There is no universal composite score: comparisons should reveal
trade-offs. At the deadline a guided debrief takes the team through these measures phase by phase,
one discussion prompt per step ([04_UI_UX.md](04_UI_UX.md)).

Latent defects and final quality stay hidden from in-game reports until the final evaluation. The
standalone build is not a security boundary for this; a future public display must filter it on
the server.

## Interface

Four tabs: **Team** (people and agents), **Project** (pipeline), **Process** (organizational
improvements) and **Insights** (results). An integrated isometric office has an accessible desk-grid
alternative. The tabs open in steps: Team alone before launch, Project and Insights at launch,
Process in week 2 with its own announcement; each AI phase starts with a recap of the phase just
ended, then its announcement, then only Team open until the
players have made an AI choice or press Done. The shell is a fixed laptop viewport (1920×1080 target) with contextual side
panels and dialogs. Onboarding pre-fills an editable random unit name that a dice button rerolls. Details are
in [04_UI_UX.md](04_UI_UX.md).

## Approved experience requirements

- Participants choose resources and policies, not individual tasks. There is no manual workflow
  editor.
- Talent pools are equivalent and independent across units. Removed workers return to the pool;
  they are not fired.
- Past expenditure stays spent.
- The office is a metaphor for delivery capacity, not a depiction of the portal being built.

## Acceptance

A participant must be able to:

- launch with an eligible analysis worker;
- inspect any blocked activity and see why it is blocked;
- reconfigure the team without restarting.

## Scope

**Delivered:** the standalone single-player HTML build.

**Planned:** server-authoritative multiplayer, projector views, production art, facilitator tooling
and full playtesting. See [09_ROADMAP.md](09_ROADMAP.md).

The original v1.0 GDD (not in this repository) contains additional target vision. This document
supersedes its conflicting gameplay assumptions.
