"""Interaction regression (release validation, docs/06_QA.md): at each stage of a run (before
launch, week 2, AI assistance, agents, after the deadline) every open tab is crawled. Every
visible control in the tab is clicked, and so is every detail link and editor tab inside the
dialog it opens; then the dialog is dismissed with Esc. After each click:

- no page error and no "undefined"/"NaN" text in the tab or the dialog;
- a dialog fits the viewport, has a heading, and Esc closes it (forms act as Cancel);
- the page does not scroll sideways;
- looking at something never changes the simulation (tick, decisions, team, policies, process).

At the AI milestones the phase recap and the announcement are checked the same way (Esc must
leave them open). At the deadline the guided debrief opens by itself: each of its steps is checked like a dialog
(heading, viewport, text), then Esc closes it; the Insights tab's Guided debrief button is crawled
like any other control.

Controls that change the game on a single click (plan cancellation, knowledge base, Done,
export) are left to the targeted tests; the confirm buttons inside dialogs are never pressed.
Also covered: play/pause, speed and Step hour; Assign from an agent's inspector returns to the
agent; restart from the agent phase
(launch team back, agents and organization policy gone, tabs locked again); export and new run
after the deadline.
"""

import json

from browser_helpers import OUT, VIEWPORTS, game_html, launch, past_process_announcement, past_recap
from playwright.sync_api import sync_playwright

# Single-click actions that change the game (each has its own targeted test).
MUTATING = {'enableKnowledge', 'cancelProcess', 'exportRun', 'endFocus'}
PER_ACTION = 8  # repeated rows (waiting features, issues, ...): a few of each are enough
TAB_VIEWS = {
    'office': '#officeView',
    'project': '#projectView',
    'process': '#processView',
    'insights': '#insightsView',
}

# Marks visible, enabled controls inside root and returns a stable key for each.
SCAN = """([root, mutating, extra]) => {
  const vis = e => {
    const r = e.getBoundingClientRect();
    return r.width >= 1 && r.height >= 1 &&
      e.checkVisibility({contentVisibilityAuto: true, visibilityProperty: true});
  };
  const out = [];
  const sel = 'button, [data-action], [role=button], summary' + (extra ? ', ' + extra : '');
  for (const e of document.querySelector(root).querySelectorAll(sel)) {
    if (e.disabled || !vis(e)) continue;
    if (mutating.includes(e.dataset.action)) continue;
    if (e.closest('#employeeFooter')) continue;          // Save / Cancel
    if (e.matches('.primary') && !e.dataset.action) continue;  // a dialog's confirm button
    if (e.matches('[data-follow], input, select')) continue;
    const data = Object.entries(e.dataset).filter(([k]) => k !== 'crawl').sort();
    const text = (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 50);
    out.push(JSON.stringify([e.tagName, e.id, data, text]));
  }
  return out;
}"""
# Puts data-crawl on the control with this key (keys come from SCAN).
MARK = """([root, key, extra]) => {
  document.querySelectorAll('[data-crawl]').forEach(e => e.removeAttribute('data-crawl'));
  const sel = 'button, [data-action], [role=button], summary' + (extra ? ', ' + extra : '');
  for (const e of document.querySelector(root).querySelectorAll(sel)) {
    const data = Object.entries(e.dataset).filter(([k]) => k !== 'crawl').sort();
    const text = (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 50);
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || !e.checkVisibility({visibilityProperty: true})) continue;
    if (JSON.stringify([e.tagName, e.id, data, text]) === key && !e.disabled) {
      e.setAttribute('data-crawl', '1');
      return true;
    }
  }
  return false;
}"""
STATE = """() => { const l = __sdlc.lab; return JSON.stringify({
  tick: l.tick, decisions: l.telemetry.decisions.length, slots: __sdlc.slots,
  workers: l.workers.map(w => [w.id, w.allocations, w.exec, w.review, w.releaseApprover]),
  process: l.process, org: l.org, knowledge: l.knowledge.enabled }); }"""
EDITOR_TABS = '[data-editor-tab], [data-agent-tab], [data-expand]'


class Crawler:
    def __init__(self, page, w, h, errors):
        self.page, self.w, self.h, self.errors = page, w, h, errors
        self.clicks = 0
        self.log = []
        self.dialogs = 0

    def fail(self, where, msg):
        raise AssertionError(f'{self.w}x{self.h} {where}: {msg}')

    def check_page(self, where):
        p = self.page
        if self.errors:
            self.fail(where, self.errors)
        if p.evaluate('document.documentElement.scrollWidth > innerWidth + 1'):
            self.fail(where, 'page scrolls sideways')

    def check_text(self, selector, where):
        text = self.page.locator(selector).inner_text()
        for bad in ('undefined', 'NaN', '[object Object]'):
            if bad in text:
                i = text.index(bad)
                self.fail(where, f'{bad!r} in {selector}: …{text[max(0, i - 60) : i + 30]}…')

    def check_dialog(self, where):
        p = self.page
        box = p.evaluate(
            '(() => { const r = __sdlc.dialog.getBoundingClientRect();'
            ' return [r.left, r.top, r.right, r.bottom]; })()'
        )
        if box[0] < -1 or box[1] < -1 or box[2] > self.w + 1 or box[3] > self.h + 1:
            self.fail(where, f'dialog outside the viewport {box}')
        if not p.locator('#content h2').count() or not p.locator('#content h2').first.inner_text():
            self.fail(where, 'dialog without a heading')
        self.check_text('#modal', where)
        self.dialogs += 1

    def click(self, root, key, extra, where):
        p = self.page
        if not p.evaluate(MARK, [root, key, extra]):
            return False  # gone after an earlier click re-rendered the panel
        p.locator('[data-crawl]').click(timeout=2500)
        self.clicks += 1
        self.log.append(where)
        return True

    def close_dialog(self, where):
        p = self.page
        if not p.locator('dialog[open]').count():
            return
        p.keyboard.press('Escape')
        if p.locator('dialog[open]').count():
            self.fail(
                where,
                'Esc did not close the dialog: ' + p.locator('#content h2').first.inner_text(),
            )

    def crawl_dialog(self, where, reopen):
        """The detail links and editor tabs inside an open dialog, each once (a link that moves
        on to another dialog is followed one level: the original is then opened again)."""
        p = self.page
        self.check_dialog(where)
        title = p.locator('#content h2').first.inner_text()
        done, counts = set(), {}
        for _ in range(40):
            if (
                not p.locator('dialog[open]').count()
                or p.locator('#content h2').first.inner_text() != title
            ):
                self.close_dialog(where)
                if not reopen() or not p.locator('dialog[open]').count():
                    break
            todo = [
                k
                for k in p.evaluate(SCAN, ['#modal', list(MUTATING), EDITOR_TABS])
                if k not in done
                and json.loads(k)[1] != 'close'
                and counts.get(self.kind(k), 0) < PER_ACTION
            ]
            if not todo:
                break
            key = todo[0]
            done.add(key)
            counts[self.kind(key)] = counts.get(self.kind(key), 0) + 1
            here = f'{where} › {title} › {json.loads(key)[3] or self.kind(key)}'
            if self.click('#modal', key, EDITOR_TABS, here):
                self.check_page(here)
                if p.locator('dialog[open]').count():
                    self.check_dialog(here)

    def walk_debrief(self, state):
        """The guided debrief, open at the deadline: every step through its tabs, each checked
        like a dialog, and every detail toggle inside it; then Esc closes it."""
        p = self.page
        if not p.locator('#content .debrief-steps').count():
            self.fail(state, 'the guided debrief did not open at the deadline')
        steps = p.locator('#content .debrief-steps button').count()
        for i in range(steps):
            p.locator('#content .debrief-steps button').nth(i).click()
            where = f'{state} › debrief › {p.locator("#content h2").first.inner_text()}'
            self.clicks += 1
            self.log.append(where)
            self.check_page(where)
            self.check_dialog(where)
            for summary in p.locator('#content summary').all():
                summary.click()
                self.clicks += 1
                self.check_dialog(where)
        self.close_dialog(f'{state} › debrief')
        return steps

    def crawl_tab(self, state, tab, snapshot):
        p = self.page
        root = TAB_VIEWS[tab]
        done, counts, before, revealed = set(), {}, None, []
        while True:
            self.select_tab(tab)
            scan = p.evaluate(SCAN, [root, list(MUTATING), ''])
            todo = [k for k in scan if k not in done and counts.get(self.kind(k), 0) < PER_ACTION]
            if not todo:
                break
            # Depth first: what a click revealed (an inspector's or side panel's buttons) is
            # visited before anything that was already there.
            if before is not None:
                revealed = [k for k in scan if k not in before] + revealed
            before = set(scan)
            key = next((k for k in revealed if k in todo), todo[0])
            done.add(key)
            counts[self.kind(key)] = counts.get(self.kind(key), 0) + 1
            where = f'{state}/{tab} › {json.loads(key)[3] or json.loads(key)[2]}'
            if not self.click(root, key, '', where):
                continue
            self.check_page(where)
            if p.locator('dialog[open]').count():
                self.crawl_dialog(
                    where,
                    lambda k=key, at=where: self.select_tab(tab) or self.click(root, k, '', at),
                )
                self.close_dialog(where)
            self.check_page(where)
            self.check_text(root, where)
            if p.evaluate(STATE) != snapshot:
                self.fail(where, 'viewing changed the simulation state')

    @staticmethod
    def kind(key):
        k = json.loads(key)
        return dict(k[2]).get('action') or k[1] or k[3]

    def select_tab(self, tab):
        p = self.page
        if not p.locator(TAB_VIEWS[tab]).is_visible():
            p.click(f'[data-tab={tab}]')
        assert p.locator(TAB_VIEWS[tab]).is_visible(), tab

    def crawl(self, state):
        p = self.page
        assert not p.locator('dialog[open]').count(), state
        snapshot = p.evaluate(STATE)
        tabs = [
            t
            for t in TAB_VIEWS
            if p.locator(f'[data-tab={t}]').get_attribute('aria-disabled') != 'true'
        ]
        for tab in tabs:
            self.crawl_tab(state, tab, snapshot)
        self.select_tab('office')
        return tabs


def ack(page):
    past_recap(page)
    page.click('#ack')


def tool(page, button):
    if not page.locator('#tools').is_visible():
        page.click('#settings')
    page.click(button)


def close_tools(page):
    if page.locator('#tools').is_visible() and not page.locator('dialog[open]').count():
        page.click('#settings')


def to_phase(page, tick, crawler=None):
    """Advance to an AI milestone, continue past the recap and the announcement to the team and
    finish the setup. With a crawler, the recap and the announcement are checked like dialogs,
    and Esc must leave each of them open (only its Continue button moves on)."""
    page.evaluate(f'__sdlc.advance({tick} - __sdlc.lab.tick)')
    assert page.evaluate('__sdlc.lab.tick') == tick
    if crawler:
        for button in ('#recapNext', '#ack'):
            where = f'milestone {tick} › {page.locator("#content h2").first.inner_text()}'
            crawler.check_page(where)
            crawler.check_dialog(where)
            page.keyboard.press('Escape')
            if not page.locator(button).is_visible():
                crawler.fail(where, 'Esc closed a dialog that waits for its Continue button')
            page.click(button)
    else:
        ack(page)
    page.get_by_role('button', name='Done', exact=True).click()


report = {}
with sync_playwright() as p:
    b = launch(p)
    for w, h in VIEWPORTS:
        page = b.new_page(viewport={'width': w, 'height': h})
        page.set_default_timeout(4000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        tool(page, '#preset')
        close_tools(page)
        crawler = Crawler(page, w, h, errors)
        visited = {}

        # 1. Before launch: Team only, starter team hired.
        visited['setup'] = crawler.crawl('setup')
        assert visited['setup'] == ['office'], visited

        # 2. Week 2: Process open, one improvement in setup and the knowledge base on.
        past_process_announcement(page)
        page.evaluate(
            "__sdlc.lab.command({op:'queue_process',id:'ci'});"
            "__sdlc.lab.command({op:'enable_knowledge'}); __sdlc.advance(6)"
        )
        # Controls: pause and play at the fastest speed, Step hour.
        page.click('#settings')
        page.select_option('#speed', '100')
        close_tools(page)
        t0 = page.evaluate('__sdlc.lab.tick')
        page.click('#play')
        page.wait_for_function(f'__sdlc.lab.tick >= {t0 + 2}')
        page.click('#play')
        t1 = page.evaluate('__sdlc.lab.tick')
        page.wait_for_timeout(400)
        assert page.evaluate('__sdlc.lab.tick') == t1, 'pause stops the clock'
        tool(page, '#step')
        assert page.evaluate('__sdlc.lab.tick') == t1 + 1
        close_tools(page)
        visited['week2'] = crawler.crawl('week2')
        assert visited['week2'] == list(TAB_VIEWS), visited

        # 3. AI assistance, with an organization policy and one own setting.
        to_phase(page, 120, crawler)
        page.evaluate(
            "__sdlc.lab.command({op:'set_org_execution_method',stage:'dev',method:'assisted'});"
            "__sdlc.lab.command({op:'set_org_review_policy',stage:'qa',owner:'peer',method:'assisted'});"
            "__sdlc.lab.command({op:'set_execution_method',worker:__sdlc.humans().find(w=>w.role==='dev').id,"
            "stage:'dev',method:'generated'}); __sdlc.advance(8)"
        )
        visited['ai'] = crawler.crawl('ai')

        # 4. Agents: one activated through the rack, supervision requests under way.
        to_phase(page, 240, crawler)
        page.locator('#scene .server-slot').first.click()
        page.select_option('#agentStage', 'ba')
        page.click('#activate')
        page.evaluate('__sdlc.advance(12)')
        assert page.evaluate('__sdlc.agents().length') == 1
        visited['agents'] = crawler.crawl('agents')
        # Assigning a supervisor from the agent's inspector returns to the agent, not the person.
        agent = page.evaluate('__sdlc.agents()[0].id')
        page.evaluate(f"__sdlc.inspect('{agent}')")
        side = page.locator('#desktopWorker')
        side.locator('[data-action=openSupervisorConfig]').first.click()
        assert page.locator('#saveEmployee').is_visible()
        page.keyboard.press('Escape')
        assert side.get_attribute('data-worker') == agent
        side.locator('[data-action=openSupervisorConfig]').first.click()
        page.click('#cancelEmployee')
        assert side.get_attribute('data-worker') == agent
        page.screenshot(path=f'{OUT}/sdlc_regression_agents_{w}.png')

        # Restart from the agent phase: the launch team, no agents, no policy, tabs locked.
        launch_team = page.evaluate('__sdlc.humans().map(w => w.id + ":" + w.role).sort().join()')
        tool(page, '#restart')
        page.click('#confirmRestart')
        close_tools(page)
        assert page.evaluate('__sdlc.lab.tick') == 0
        assert page.evaluate('__sdlc.agents().length') == 0
        assert page.evaluate('JSON.stringify(__sdlc.lab.org)') == '{"exec":{},"review":{}}'
        assert (
            page.evaluate('__sdlc.humans().map(w => w.id + ":" + w.role).sort().join()')
            == launch_team
        )
        assert page.locator('nav [aria-disabled=true]').count() == 3
        crawler.check_page('restart')

        # 5. After the deadline: all tabs, final report, export, new run.
        past_process_announcement(page)
        to_phase(page, 120)
        to_phase(page, 240)
        page.evaluate('__sdlc.advance(480)')
        assert page.evaluate('__sdlc.end()')
        assert crawler.walk_debrief('end') == 5
        visited['end'] = crawler.crawl('end')
        assert visited['end'] == list(TAB_VIEWS), visited
        page.click('[data-tab=insights]')
        with page.expect_download() as download:
            page.locator('button', has_text='Export').first.click()
        assert download.value.suggested_filename == 'sdlc-final-report.json'
        tool(page, '#new')
        page.click('#confirmRestart')
        assert page.locator('#intro').is_visible()
        page.click('#join')
        assert (
            page.evaluate('__sdlc.lab.tick') == 0 and page.evaluate('__sdlc.humans().length') == 0
        )

        assert not errors, errors
        report[f'{w}x{h}'] = {
            'clicks': crawler.clicks,
            'dialogs': crawler.dialogs,
            'tabs': visited,
            'clicked': crawler.log,
        }
        print(
            f'PASS regression {w} {h}: {crawler.clicks} clicks, {crawler.dialogs} dialog views',
            flush=True,
        )
        page.close()
    b.close()
(OUT / 'regression_summary.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
