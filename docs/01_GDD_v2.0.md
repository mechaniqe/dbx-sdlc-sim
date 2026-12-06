# Game Design Document

## Current revision — v0.10.3 (supersedes conflicting earlier text)

Implemented competency-use feedback; regular/backup scheduling remains experimental. The player continues selecting responsibilities by checkbox. No artificial penalty for cross-functionality.


## Current revision — v0.10 (supersedes earlier conflicting statements)

Implemented v0.10: baseline execution work increased 70% to expose operational trade-offs; timeline, budget, governance, feature values, roles and AI factors unchanged. Insights foreground delivered value, releases, cost efficiency, lead time and human utilization. No forced AI victory. Provisional until playtested.


The AI-powered SDLC | Document v2.0 | Prototype v0.9.1

Status: Current prototype baseline; future requirements explicitly identified.

## Vision
A 45-minute facilitated enterprise delivery simulation. Participants act as delivery leads of independent units in one fictional enterprise, delivering the same Enterprise Document Portal with equal starting conditions. No external client, revenue or profit mechanic. Learning: distinguish process automation, human augmentation and autonomous execution; diagnose capacity, competency, dependencies, quality and governance bottlenecks; compare cost and delivery rather than assume AI wins.

## Experience loop
Prepare the workforce and process investment plans; launch; observe live work; inspect blockers; modify workforce responsibilities, authorizations and process investments; unlock AI assistance, then autonomous agents; compare final outcomes. The current standalone player has local controls and pauses at milestones. Shared clock and competition are future features.

| Phase | Tick range | Capabilities |
|---|---|---|
| Human-led SDLC | 0–119 | People, manual work, conventional process improvements |
| AI-assisted SDLC | 120–239 | Individual AI execution and verification settings |
| Agentic SDLC | 240–479 | Specialized autonomous agents and supervision |

480 hourly ticks, 40 hours/week, 12 simulated weeks, 3 seconds/tick (24 minutes of uninterrupted simulated play). Starting budget $145,000. Ten required features enter in waves of 4/3/3.

## Workforce
Eight human workstations; professions PM, BA, Technical Lead, Developer, QA. Eight separate agent slots. No dedicated architect or DevOps profession; architecture and deployment are compatible duties. Primary responsibility is initially selected; compatible responsibilities can be enabled or disabled using checkboxes; execution and verification can be grouped or separated. A dedicated PM is optional. Management, knowledge and supervision are continuous services. Roles have different salary, productivity and review competency (see config). Hire, reconfigure, remove and restart using UI; one active assignment per worker per tick. Responsibilities are eligibility flags; capacity distribution is demand-driven, not a percentage target.

## Project
Five activities: BA → Architecture → Development → QA → Release. Each includes execution and technical verification unless permitted review skipping applies. High-risk releases require separate independent human approval after preparation and verification. BA can begin when its wave unlocks, even if other features are unfinished. Subsequent stages depend on completion of the corresponding prerequisite stage. A dependency regression pauses affected current work; completed dependent stages are not retroactively invalidated.

## Governance
Release approver authorization is optional, default off, available to Lead, Developer and QA. No Deployment allocation necessary. Authorization is separate from technical verification, takes real worker capacity, and prohibits approval by the deployment producer. PM/BA and autonomous agents cannot authorize high-risk releases. Low/medium-risk features use standard technical controls and may skip formal review where policy permits. QA execution is required by design. Do not conflate this simulated policy with universal industry mandates.

## Process maturity
Five conventional improvements available from phase 1: requirements templates, CI, automated testing, CD, workflow automation. Queue investments; qualified humans implement and maintain using working capacity; setup and recurring fees draw budget. CD requires operational CI. Benefits reduce relevant future effort and/or flag a subset of defects. Maintenance overdue or funding failure can suspend benefits. Shared knowledge is also managed in Process and needs maintenance. No active decommissioning. Automation does not remove human release authorization.

## AI and agents
Individual execution methods human, assisted, generated; verification method human, assisted, AI-only or skip where permitted, with ownership self/peer/agent subject to phase and eligibility. Compute costs, context quality, review effort and correlation risks matter. Agents specialize by activity and function, require context and human exception handling; execution agents have an unverified-output limit. Agents do not occupy human desks. Conventional automation and AI are distinct, complementary mechanisms.

## Success and feedback
Delivery count/value, spending, utilization, rework, detected and escaped defects, quality and approvals. Latent defects can escape and lead to production incidents. No universal composite score; workshop comparisons should reveal tradeoffs. Current metrics expose some latent-derived measures locally; future public display must filter them. Prototype coefficients are provisional.

## Interface
Team (people and agents), Project (pipeline), Process (organizational improvements), Insights (results). Isometric office with accessible desk-grid alternative. Adaptive fixed-viewport shell; contextual desktop panels and mobile dialogs. See UI/UX spec.

## Scope boundary
Current deliverable is the standalone v0.9.1 HTML. Server-authoritative multiplayer, projector views, production 3D art, final facilitator tooling and full playtesting remain planned. Original GDD provides additional target vision; this consolidated baseline supersedes its conflicting gameplay assumptions.

## Approved experience requirements
Participants choose resources and policies, not individual tasks. No manual workflow editor. Talent pools are equivalent and independent across units; return workers to the pool rather than firing them. Past expenditure remains spent. The office is a metaphor for delivery capacity, not a representation of the actual portal.

## Acceptance and boundaries
A participant must be able to launch with an eligible analysis worker, inspect any blocked activity, and reconfigure a team without restarting. AI must not grant unassigned competencies. Show tradeoffs rather than guarantee AI superiority. See SDD for rules, Balance for parameters, UI/UX for presentation, and Roadmap for outstanding work.

## Source and precedence
Consolidated from the v0.9.1 documentation pack, historical v1.0 GDD/SDD/TDD and UI/UX handoff, and v0.9.1 release notes. Current code and configuration govern implemented behavior; the current specifications govern approved design intent. Numerical values are provisional. Historical material is retained for traceability, not as an active specification.


## v0.9.6 dynamic office implementation amendment

The office is now a state-driven visual representation of the workforce: relaxed, working and blocked seated poses; activity lights; compact role/status/progress labels; active rack LEDs; release confirmation when uniquely attributable. These are presentation signals only, not additional game rules.


## v0.9.7 hybrid workspace amendment

Team shows one hybrid workspace with human and agent zones; agents unlock at phase 3. Separate capacity and governance rules are unchanged.


## v0.10.2 revision

Competency labels derived from the existing role coefficients are visible during hiring and responsibility selection. No responsibility percentage sliders. Actual capacity shares are analytical outputs.


## v0.10.8 revision — current implementation

The delivery unit has eight human workstations and a maximum of four autonomous agents. Onboarding prefills a random editable name; a dice button rerolls it.
