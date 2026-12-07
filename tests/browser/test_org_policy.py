"""Organization policy (v0.11): the Process tab shows one execution method and review policy per
activity and edits them; employees follow it unless they set their own working style for an
activity, and can return to it."""

from browser_helpers import OUT, VIEWPORTS, game_html, launch, past_process_announcement, past_recap
from playwright.sync_api import sync_playwright

TEAM = """() => {
  const team = [['pm', {pm: 1}], ['ba', {ba: 1}], ['tech_lead', {arch: 1, deploy: 1}],
                ['dev', {dev: 1}], ['qa', {qa: 1}], ['dev', {dev: 1}]];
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
        side = page.locator('#desktopProcess')

        # Phase 1: the policy is in Process; only human execution and review are offered.
        page.click('[data-tab=process]')
        page.locator('#processRows button', has_text='Organization policy').click()
        assert 'Organization policy' in side.locator('h2').inner_text()
        assert side.locator('tbody tr').count() == 5  # one per stage in the config
        assert 'AI methods open with the AI assistance phase' in side.inner_text()
        side.get_by_role('button', name='Edit organization policy').click()
        assert page.locator('select[data-org=exec][data-stage=dev] option').count() == 1
        assert (
            page.locator('select[data-org=owner][data-stage=dev] option[value=agent]').count() == 0
        )
        page.select_option('select[data-org=owner][data-stage=ba]', 'peer')
        page.click('#saveOrgPolicy')
        assert page.evaluate('__sdlc.lab.org.review.ba.owner') == 'peer'

        # Phase 2: AI execution and review for everyone at once.
        page.evaluate('__sdlc.advance(120)')
        past_recap(page)
        page.click('#ack')
        page.get_by_role('button', name='Done', exact=True).click()
        page.click('[data-tab=process]')
        page.locator('#processRows button', has_text='Organization policy').click()
        side.get_by_role('button', name='Edit organization policy').click()
        page.select_option('select[data-org=exec][data-stage=dev]', 'assisted')
        assert (
            '−28% effort'
            in page.locator('select[data-org=exec][data-stage=dev] + .option-note').inner_text()
        )
        page.select_option('select[data-org=method][data-stage=qa]', 'assisted')
        page.select_option('select[data-org=owner][data-stage=arch]', 'skip')
        assert page.locator('select[data-org=method][data-stage=arch]').count() == 0
        page.screenshot(path=f'{OUT}/sdlc_org_policy_editor_{w}.png')
        page.click('#saveOrgPolicy')
        org = page.evaluate('__sdlc.lab.org')
        assert org['exec'] == {'dev': 'assisted'}, org
        assert org['review']['qa'] == {'owner': 'self', 'method': 'assisted'}, org
        assert org['review']['arch']['method'] == 'skip', org
        devs = page.evaluate(
            "__sdlc.humans().filter(w => w.role === 'dev').map(w => __sdlc.lab.execMethod(w, 'dev'))"
        )
        assert devs == ['assisted', 'assisted'], devs
        assert 'AI-assisted' in side.locator('tbody tr', has_text='Development').inner_text()

        # An employee follows the policy until they get their own working style, and can go back.
        page.evaluate("__sdlc.configureWorker('H4')")
        page.locator('[data-editor-tab=style]').click()
        assert 'Organization policy · AI-assisted' in page.locator('[data-expand=dev]').inner_text()
        page.locator('[data-expand=dev]').click()
        assert page.locator('input[data-follow=dev]').is_checked()
        assert page.locator('input[name=exec-dev]').count() == 0
        page.locator('input[data-follow=dev]').uncheck()
        assert page.locator(
            'input[name=exec-dev][value=assisted]'
        ).is_checked()  # starts from the policy
        page.locator('input[name=exec-dev][value=generated]').check()
        page.click('#saveEmployee')
        assert page.evaluate("__sdlc.worker('H4').exec.dev") == 'generated'
        page.click('[data-tab=process]')
        assert (
            '1 own setting'
            in page.locator('#processRows button', has_text='Organization policy').inner_text()
        )
        assert '1 own setting' in side.locator('tbody tr', has_text='Development').inner_text()

        page.evaluate("__sdlc.configureWorker('H4')")
        page.locator('[data-editor-tab=style]').click()
        page.locator('[data-expand=dev]').click()
        assert not page.locator('input[data-follow=dev]').is_checked()
        page.locator('input[data-follow=dev]').check()
        page.click('#saveEmployee')
        assert page.evaluate(
            "__sdlc.worker('H4').exec.dev === undefined && __sdlc.worker('H4').review.dev === undefined"
        )
        assert page.evaluate("__sdlc.lab.execMethod(__sdlc.worker('H4'), 'dev')") == 'assisted'

        assert not errors, errors
        print('PASS org policy', w, h, flush=True)
        page.close()
    b.close()
