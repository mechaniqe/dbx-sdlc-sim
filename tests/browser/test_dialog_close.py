"""Closing dialogs (playtest item 12): × in the top-right corner, Esc and a click outside close
information dialogs; forms close only by ×, Esc or their buttons (× and Esc act as Cancel); an
milestone recap or announcement closes only by its Continue button."""

from browser_helpers import VIEWPORTS, game_html, launch, past_process_announcement
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = launch(p)
    for w, h in VIEWPORTS:
        page = b.new_page(viewport={'width': w, 'height': h})
        page.set_default_timeout(3000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(game_html())
        page.click('#join')
        is_open = lambda: page.evaluate('__sdlc.dialog.open')

        def outside():
            page.mouse.click(8, h // 2)

        # Information dialog: the × sits in the top-right corner; ×, Esc and outside all close.
        page.evaluate('__sdlc.restartDialog(true)')
        box, dlg = page.locator('#close').bounding_box(), page.locator('dialog').bounding_box()
        assert box['y'] - dlg['y'] < 30 and dlg['x'] + dlg['width'] - box['x'] - box['width'] < 40
        # It stays clear of the content's scrollbar, which runs along the dialog's right edge
        # (classic Windows scrollbars are up to 17px wide; headless browsers overlay theirs).
        content = page.locator('#content').bounding_box()
        assert box['x'] + box['width'] <= content['x'] + content['width'] - 17, (box, content)
        page.click('#close')
        assert not is_open()
        page.evaluate('__sdlc.restartDialog(true)')
        page.keyboard.press('Escape')
        assert not is_open()
        page.evaluate('__sdlc.restartDialog(true)')
        page.mouse.click(dlg['x'] + 30, dlg['y'] + dlg['height'] - 10)  # inside: stays open
        assert is_open()
        outside()
        assert not is_open()

        # Form: an outside click keeps it (and its choices); × acts as Cancel.
        page.evaluate(
            """()=>{__sdlc.lab.command({op:'hire',id:'H1',role:'dev',allocations:{dev:100}});__sdlc.slots[0]='H1';__sdlc.inspect('H1')}"""
        )
        page.locator('#desktopWorker').get_by_role('button', name='Configure employee').click()
        page.locator('[data-duty=qa]').check()
        outside()
        assert is_open() and page.locator('[data-duty=qa]').is_checked()
        page.click('#close')
        assert not is_open()
        assert page.evaluate("!__sdlc.worker('H1').allocations.qa")
        page.locator('#desktopWorker').get_by_role('button', name='Configure employee').click()
        page.keyboard.press('Escape')
        assert not is_open()

        # Recap and announcement: no ×, Esc and outside do nothing; Continue closes.
        past_process_announcement(page)
        page.evaluate('__sdlc.advance(120)')
        # The phase 1 recap comes first and closes the same way, onto the announcement.
        assert is_open() and page.locator('#recapNext').is_visible()
        assert not page.locator('#close').is_visible()
        page.keyboard.press('Escape')
        outside()
        assert is_open() and page.locator('#recapNext').is_visible()
        page.click('#recapNext')
        assert is_open() and page.locator('#ack').is_visible()
        assert not page.locator('#close').is_visible()
        page.keyboard.press('Escape')
        outside()
        assert is_open()
        page.click('#ack')
        assert not is_open()

        assert not errors, errors
        print('PASS dialog close', w, h, flush=True)
        page.close()
    b.close()
