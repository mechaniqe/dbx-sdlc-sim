# Workshop & Facilitator Guide

**Status:** the session plan below is usable with the standalone build. The session server,
facilitator console and projector views exist, but the game doesn't follow the server clock yet
(see [07_MULTIPLAYER.md](07_MULTIPLAYER.md)); until it does they run with fake teams only.

## Audience and setup

The audience is enterprise delivery leaders and technology/business decision-makers. About six or
seven teams take part; each team plays together on one laptop provided by the organizers (no
participant devices, no join codes). All units work in one fictional enterprise, with equal
starting conditions. Teams can accept a generated unit name, reroll it, or type their own, so no
brainstorming is needed.

## 45-minute session

The active run is 24 minutes: 480 ticks × 3 s, split into 6, 6 and 12 minutes for the three phases.

| Time | Activity |
| --- | --- |
| 0–6 min | Framing and onboarding |
| 6–12 | Human-led delivery |
| 12–15 | Pause: reflect, introduce AI assistance |
| 15–21 | AI-assisted delivery |
| 21–24 | Pause: introduce agents |
| 24–36 | Agentic delivery |
| 36–45 | Results and discussion: the guided debrief |

Each milestone pause opens with a recap of the phase that just ended (its discussion prompt, the
delivery so far, and where work waited or what review and supervision cost); its button then
shows the announcement for the next phase. Within human-led delivery the build also pauses at the start of week 2 (about 2 minutes after launch at 1×) to open
the Process tab with its own announcement; resuming is the team's call. After each AI
announcement only the Team tab is open until the team makes an AI choice or presses Done.

The facilitator manages preparation and milestone pauses. In the standalone build each participant
pauses locally at milestones: a fallback, not a synchronized session.

## Discussion prompts

The guided debrief shows each prompt next to the run's own data: the final comparison first, then
one step per phase (see "What the build provides today").

- **Phase 1:** where does work wait? Can better process beat more people?
- **Phase 2:** which work benefits from AI, and what happens to reviews and defects?
- **Phase 3:** does more execution capacity shift the bottleneck to human context, supervision and
  authorization?
- **Final:** compare delivered value, cost, escaped defects, rework and timeline.
  - Avoid naming a single winner, and avoid empirical claims.
  - Phase performance is descriptive only, because scope changes at the milestones.

## What the build provides today

- Phase results and operational diagnostics, so business value, lead time, cost and quality can be
  compared.
- No leaderboard ranking.
- **Milestone recaps** at the two pauses: the prompt for the phase that just ended, next to the
  team's own numbers for it (the same tables the debrief shows later), before the announcement.
  Nothing hidden is revealed: undetected defects and final quality wait for the deadline.
- **Guided debrief** (about 9 minutes, five steps of roughly 2 minutes): it opens on every laptop at
  the deadline and walks each team through its own run.
  1. **Outcome:** final value, cost, quality, escaped defects, rework and the delivery trajectory.
  2. **Waiting work:** where work waited in each phase, and how busy people were.
  3. **AI by phase:** delivery pace, human and agent work, rework, spend and the team's decisions
     per phase, plus defects by production method.
  4. **Review and supervision:** what share of paid human time went to verification, release
     approval and agent supervision in each phase.
  5. **Reflect:** what would you change? Then export.

  Steps can be opened in any order from the tabs at the top, so the facilitator can call out a
  step ("everyone open step 3"). Closing it leaves Insights open; **Guided debrief** there opens
  it again.
- **Export:** a JSON file per team with the full run and the debrief's numbers. Each team
  exports on its own laptop; there is no collection across laptops yet.
- The defects-by-method table carries a caveat: it is a simulated outcome of the team's choices,
  not evidence about AI in general. Say so out loud if a team reads it as a finding.

## Projector and facilitator tools

The projector page (`/projector` on the session server, [server/README.md](../server/README.md))
is read-only and sized for 1920×1080 (it scales down to 1366×768). Open it from the console's
**Open projector** link on the machine driving the projector; the link carries the projector's
own token, which can't control the clock. Teams always appear in join order with a fixed colour:
no ranking, no winner. Every view compares teams at the same hour (the slowest team keeping up);
a team behind the clock is marked as catching up.

- **Projector views:**
  - *Ecosystem:* each delivery unit's people by role, AI agents by stage and function, and the
    process automation it runs.
  - *Live performance:* delivered value over the session (phases marked) and a table at the
    common hour: delivered value, features released, releases in the last week (throughput),
    spending, value per $10k, production incidents and observed reliability.
  - *Competitive landscape:* delivered value against spending, each team labelled with its
    observed reliability (releases without a production incident). No latent metrics.
  - *Final reveal:* observed reliability next to the simulated final quality, with escaped,
    critical and never-detected defects. Available only once the session finished.
- **Facilitator controls** (console): create session, start/pause/resume/finish, switch the
  projector's view, final reveal (asks for confirmation; can't be undone), a new projector link
  (the old one stops working), and **Download results** (JSON: every team's full metrics,
  phases, team and decisions; Markdown: a readable summary). The milestones unlock with the
  clock; there is no separate unlock control.

## Facilitation checklist

- **Before:**
  - Pin the build and config.
  - Rehearse milestone timing.
  - Prepare each laptop: charged, the build opened from local disk (no network needed), browser
    full screen (F11). At 1920×1080 with 100% display scaling the game enlarges itself for the
    group; at 125% or more, Windows already does.
  - Check the projector.
  - Assign a technical operator separate from the speaker where possible.
- **During:**
  - Explain the equal starting resources.
  - Distinguish automation from AI.
  - Pause at milestones.
  - Invite diagnosis rather than optimization tips.
- **After:**
  - Reveal the final simulated quality (console: Final reveal).
  - Ask teams what they would change.
  - Download the results before starting another session: a new session discards everything
    (the console warns first).

## Recovery plan

- **With multiplayer (planned):** pause globally, restore connectivity, and resume at the same
  committed tick.
- **If recovery fails, or with the standalone build:** use the standalone prototype or clearly
  labeled example outcomes. Never present example results as live audience outcomes.
