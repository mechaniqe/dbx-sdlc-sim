"""Agent supervision UX (v0.10.9; takeover and withdrawal v0.10.10): coverage on activation,
request states, agent editor, assigning supervision through the validated employee editor,
separate deactivation that withdraws requests, cap."""

from browser_helpers import OUT, VIEWPORTS, game_html, launch, past_process_announcement, past_recap
from playwright.sync_api import sync_playwright

TEAM = """() => {
  const team = [['pm', {pm: 1, ba: 1}], ['ba', {ba: 1}], ['tech_lead', {arch: 1, deploy: 1}],
                ['dev', {dev: 1}], ['qa', {qa: 1}]];
  for (const [role, allocations] of team) {
    const id = 'H' + ++__sdlc.serial;
    if (!__sdlc.lab.command({op: 'hire', id, role, allocations})) throw Error('hire ' + role);
    __sdlc.slots[__sdlc.slots.indexOf(null)] = id;
  }
  __sdlc.render();
}"""

with sync_playwright() as p:
    b = launch(p)
    for w, h in VIEWPORTS:
        page = b.new_page(viewport={'width': w, 'height': h})
        page.set_default_timeout(3500)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        page.evaluate(TEAM)
        past_process_announcement(page)
        page.evaluate('__sdlc.advance(120)')
        past_recap(page)
        page.click('#ack')
        page.evaluate('__sdlc.advance(120)')
        past_recap(page)
        page.click('#ack')
        assert page.evaluate('__sdlc.phase()') == 3

        # Activation shows supervision coverage derived from config, per specialization.
        page.locator('#scene .server-slot').first.locator('.rack-tag').click()
        page.select_option('#agentStage', 'ba')
        cov = page.locator('#agentCoverage .coverage')
        assert cov.get_attribute('data-coverage') == 'warn'
        assert 'No qualified supervisor' in cov.inner_text()
        ids = page.evaluate(
            "[...document.querySelectorAll('#agentCoverage [data-supervisor]')]"
            '.map(e=>__sdlc.worker(e.dataset.supervisor).role).sort()'
        )
        assert ids == ['ba', 'pm', 'qa'], ids
        page.select_option('#agentStage', 'arch')
        ids = page.evaluate(
            "[...document.querySelectorAll('#agentCoverage [data-supervisor]')]"
            '.map(e=>__sdlc.worker(e.dataset.supervisor).role).sort()'
        )
        assert ids == ['dev', 'tech_lead'], ids
        page.select_option('#agentStage', 'ba')
        page.click('#activate')
        agent = page.evaluate('__sdlc.agents()[0].id')

        # Modern agent editor: review policy only, no deactivation inside it.
        page.evaluate(f"__sdlc.inspect('{agent}')")
        page.click('text=Configure agent')
        assert page.locator('#agentTabs').is_visible()
        assert page.locator('#content button', has_text='Deactivate').count() == 0
        assert page.locator('#saveAgent').is_disabled()
        page.locator('input[name=owner][value=peer]').check()
        assert page.locator('input[name=method]').count() == 3
        page.locator('input[name=method][value=human]').check()
        page.click('#saveAgent')
        assert page.evaluate(f"JSON.stringify(__sdlc.worker('{agent}').review.ba)") == (
            '{"owner":"peer","method":"human"}'
        )

        # Playtest reproduction: three wave-3 features wait, no qualified supervisor. Only the
        # agent executes Analysis here (the BA verifies), so nobody can take the work over.
        if page.locator('dialog').is_visible():
            page.click('#close')
        page.evaluate(
            "__sdlc.lab.command({op:'set_allocations',worker:__sdlc.humans().find(w=>w.role==='pm').id,"
            "allocations:{pm:1}});__sdlc.lab.command({op:'set_allocations',"
            "worker:__sdlc.humans().find(w=>w.role==='ba').id,allocations:{ba_review:1}});__sdlc.render()"
        )
        page.evaluate('__sdlc.advance(8)')
        blocked = page.evaluate(
            "__sdlc.supervisionRequests(__sdlc.lab).map(r=>r.id+':'+r.state+':'+r.agent).sort().join(',')"
        )
        assert blocked == f'approvals:none:{agent},reporting:none:{agent},search:none:{agent}', (
            blocked
        )
        text = page.evaluate("__sdlc.explain(__sdlc.lab.features.find(f=>f.id==='search'))")
        assert 'no qualified supervisor' in text and 'Business Analyst · desk 2' in text, text
        assert 'take the task over' not in text, text
        assert page.locator('#scene .server-slot').first.get_attribute('data-state') == 'context'
        page.evaluate(f"__sdlc.inspect('{agent}')")
        assert page.locator('.agent-request[data-state=none]').count() == 3
        page.screenshot(path=f'{OUT}/sdlc_supervision_blocked_{w}.png')

        # Assign supervision via the employee editor (validation unchanged).
        ba = page.evaluate("__sdlc.humans().find(w=>w.role==='ba').id")
        page.click(f'[data-supervisor={ba}] button')
        assert page.locator('#employeeTabs').is_visible()
        focus = page.locator('.editor-focus[data-duty-row=supervision]')
        assert focus.is_visible()
        focus.locator('input[data-duty=supervision]').check()
        page.click('#saveEmployee')
        assert page.evaluate(f"__sdlc.worker('{ba}').allocations.supervision") == 1
        if page.locator('dialog').is_visible():
            page.click('#close')

        page.evaluate('__sdlc.advance(1)')
        states = page.evaluate('__sdlc.supervisionRequests(__sdlc.lab).map(r=>r.state)')
        assert 'resolving' in states, states
        assert 'being resolved by Business Analyst · desk 2' in page.evaluate(
            "__sdlc.explain(__sdlc.lab.features.find(f=>__sdlc.supervisionRequests(__sdlc.lab).find(r=>r.id===f.id&&r.state==='resolving')))"
        )
        page.evaluate(
            "for(let i=0;i<60&&['search','approvals','reporting']"
            '.some(id=>__sdlc.lab.features.find(f=>f.id===id).stage===0);i++)__sdlc.advance(1)'
        )
        assert page.evaluate(
            "['search','approvals','reporting'].every(id=>__sdlc.lab.features.find(f=>f.id===id).stage>0)"
        ), 'progress did not resume after supervision'

        # Covered stage: activation preview turns green.
        page.click('#scene .server-slot >> nth=1')
        page.select_option('#agentStage', 'ba')
        assert page.locator('#agentCoverage .coverage').get_attribute('data-coverage') == 'ok'
        page.click('#close')

        # No fifth agent.
        page.evaluate(
            "for(const s of ['dev','qa','arch'])"
            "if(!__sdlc.lab.command({op:'activate_agent',id:'A'+(++__sdlc.serial),stage:s,function:'execution'}))"
            'throw Error(s);__sdlc.render()'
        )
        assert page.evaluate('__sdlc.agents().length') == 4
        assert page.locator('#addAgent').is_disabled()
        assert not page.evaluate(
            "__sdlc.lab.command({op:'activate_agent',id:'A99',stage:'dev',function:'execution'})"
        )

        # Deactivation is a separate, confirmed action.
        page.evaluate(f"__sdlc.inspect('{agent}')")
        page.click('.staff-menu summary')
        page.click('text=Deactivate agent')
        assert page.get_by_role('heading', name='Deactivate').is_visible()
        page.click('#confirmRelease')
        # Applied at once, even while paused (playtest: it used to wait for the next hour).
        assert not page.evaluate(f"__sdlc.worker('{agent}')")
        assert page.evaluate('__sdlc.agents().length') == 3
        page.screenshot(path=f'{OUT}/sdlc_supervision_resolved_{w}.png')
        assert not errors, errors
        page.close()
    print('PASS supervision coverage, request states, agent editor, assignment, cap, deactivation')
    b.close()
