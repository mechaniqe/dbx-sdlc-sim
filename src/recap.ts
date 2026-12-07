// Milestone recaps (v0.12): at the AI milestones (assistance and agent unlock ticks) a short look
// back at the phase that just ended shows before the next phase's announcement. It reuses the
// guided debrief's phase sections (debrief.ts) for the phases played so far, and shows only what
// the team can already see: no latent defects or final quality before the deadline.
import { registerActions } from './actions.ts';
import { $, lab, money, pct, phase, phaseAnnouncement, show, weekOf } from './app.ts';
import {
  PHASE_NAMES,
  deliverySection,
  metricGrid,
  oversightSection,
  prompt,
  waitsSection,
} from './debrief.ts';
import { debriefModel } from './debrief_model.ts';
import type { DebriefModel, DebriefPhase } from './debrief_model.ts';

// The phase prompts follow docs/08_WORKSHOP.md, as in the guided debrief.
const RECAPS: Record<
  number,
  { prompt: string; body: (d: DebriefModel, ps: DebriefPhase[]) => string }
> = {
  1: {
    prompt: 'Where did work wait? Could better process beat more people?',
    body: (d, ps) =>
      `<h3>Delivery</h3>${deliverySection(d, ps)}<h3>Where work waited</h3>${waitsSection(d, ps)}`,
  },
  2: {
    prompt: 'Which work benefited from AI, and what happened to reviews and defects?',
    body: (d, ps) =>
      `<h3>Delivery</h3>${deliverySection(d, ps)}<h3>Review and supervision</h3>${oversightSection(d, ps)}`,
  },
};

// The announcement to show once the team continues.
let next: (() => void) | null = null;

function recap(announce: () => void): void {
  const ended = phase() - 1,
    r = RECAPS[ended];
  if (!r) return announce();
  const d = debriefModel(lab),
    ps = d.phases.filter(p => p.phase <= ended),
    m = d.metrics;
  next = announce;
  show(
    `<div class="eyebrow">END OF PHASE ${ended} · WEEK ${weekOf(lab.tick) - 1}</div><h2>${PHASE_NAMES[ended - 1]} delivery: a look back</h2><div class="recap" data-phase="${ended}">${prompt(r.prompt)}${metricGrid(
      [
        ['Delivered value', pct(m.value)],
        ['Released', String(m.released)],
        ['Spent', money(m.spent), `${pct((100 * m.spent) / d.budget)} of ${money(d.budget)}`],
        ['Detected defects', String(m.detected)],
      ],
    )}${r.body(d, ps)}<p class="small">Undetected defects and final quality are revealed at the deadline. The guided debrief shows these tables again for the whole run.</p></div><div class="debrief-nav"><button class="primary" id="recapNext" data-action="recapNext">Continue: what's next</button></div>`,
    { locked: true },
  );
  $('content').scrollTop = 0;
}

registerActions({
  recapNext: () => {
    const n = next;
    next = null;
    n?.();
  },
});

export function setupRecap() {
  phaseAnnouncement.extend(recap);
}
