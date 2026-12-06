# Workshop & Facilitator Guide

**Status:** the session plan below is usable with the standalone build. Synchronized multiplayer,
projector views and facilitator tooling are planned, not implemented (see
[07_MULTIPLAYER.md](07_MULTIPLAYER.md)).

## Audience and setup

The audience is enterprise delivery leaders and technology/business decision-makers. All units
work in one fictional enterprise, with equal starting conditions. Participants can accept a
generated unit name, reroll it, or type their own, so no brainstorming is needed.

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
| 36–45 | Results and discussion |

The facilitator manages preparation and milestone pauses. In the standalone build each participant
pauses locally at milestones: a fallback, not a synchronized session.

## Discussion prompts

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
- The end-of-session report is a prototype with JSON export, not the full guided debrief.

## Projector and facilitator tools (planned)

- **Projector views:**
  - *Ecosystem:* delivery units and their workforce/agent infrastructure.
  - *Live performance:* common-tick delivery, throughput, spending and observed reliability.
  - *Competitive landscape:* value vs. cost vs. observed quality, with no unmarked latent metrics.
  - *Final reveal:* may show the simulated hidden defects explicitly.
- **Facilitator controls:** create session, join QR code, start/pause/resume, unlock phases,
  switch display, export, final reveal.

## Facilitation checklist

- **Before:**
  - Pin the build and config.
  - Rehearse joining and milestone timing.
  - Check the projector, venue Wi-Fi and mobile data.
  - Pre-open the standalone fallback.
  - Assign a technical operator separate from the speaker where possible.
- **During:**
  - Explain the equal starting resources.
  - Distinguish automation from AI.
  - Pause at milestones.
  - Invite diagnosis rather than optimization tips.
- **After:**
  - Reveal the final simulated quality.
  - Ask teams what they would change.

## Recovery plan

- **With multiplayer (planned):** pause globally, restore connectivity, and resume at the same
  committed tick.
- **If recovery fails, or with the standalone build:** use the standalone prototype or clearly
  labeled example outcomes. Never present example results as live audience outcomes.
