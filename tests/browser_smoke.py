"""Real browser smoke checks; uses isolated contexts and synthetic local data only."""
import functools
import http.server
import json
import os
from pathlib import Path
import threading
import unittest

from playwright.sync_api import sync_playwright, expect

DIST = Path(os.environ.get('BLOG_DIST', Path(__file__).resolve().parents[1] / 'dist')).resolve()


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


class BlogSmoke(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(DIST)))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.addClassCleanup(cls.server.server_close)
        cls.addClassCleanup(cls.server.shutdown)
        cls.url = f'http://127.0.0.1:{cls.server.server_port}/'
        cls.pw = sync_playwright().start()
        cls.addClassCleanup(cls.pw.stop)
        options = {'executable_path': os.environ['CHROMIUM_EXECUTABLE']} if os.getenv('CHROMIUM_EXECUTABLE') else {}
        cls.browser = cls.pw.chromium.launch(**options)
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        self.context = self.browser.new_context(viewport={'width': 320, 'height': 700})
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.page.set_default_timeout(5000)
        self.errors = []
        self.page.on('pageerror', lambda err: self.errors.append(str(err)))

    def tearDown(self):
        self.assertEqual(self.errors, [], 'Unexpected browser JavaScript errors')

    def open(self, fragment=''):
        self.page.goto(self.url + fragment)

    def note_record(self):
        # Independent native probe: never create schema or migrate a legacy value.
        return self.page.evaluate('''() => new Promise((resolve,reject)=>{
            const open=indexedDB.open('zx-drafts-tx-v1',1);let absent=false;
            open.onupgradeneeded=()=>{absent=true;open.transaction.abort()};
            open.onblocked=()=>reject(Error('blocked note probe'));
            open.onerror=()=>absent&&open.error.name==='AbortError'?resolve(null):reject(open.error);
            open.onsuccess=()=>{const db=open.result,tx=db.transaction('data','readonly'),row=tx.objectStore('data').get('raw');
              tx.oncomplete=()=>{db.close();resolve(row.result)};
              tx.onabort=()=>{db.close();reject(tx.error)};
            };
        })''')

    def fill_note(self, page, title):
        page.locator('#title').fill(title)
        page.locator('#body').fill('隔离测试正文 '+title)

    def test_two_tabs_preserve_independent_notes(self):
        self.open('#write')
        second = self.context.new_page()
        second.goto(self.url + '#write')
        self.fill_note(self.page, '测试甲')
        self.fill_note(second, '测试乙')
        self.page.locator('#editor button[type=submit]').click()
        self.page.wait_for_url('**/#post/**')
        second.locator('#editor button[type=submit]').click()
        second.wait_for_url('**/#post/**')
        raw = self.note_record()
        self.assertEqual({note['title'] for note in json.loads(raw)}, {'测试甲', '测试乙'})
        self.page.reload()
        expect(self.page.locator('.article-title')).to_be_visible()

    def test_corrupt_notes_preserved_after_save_attempt(self):
        self.open()
        self.page.evaluate("localStorage.setItem('zx-drafts', '{bad-json')")
        self.page.goto(self.url + '#write')
        self.page.reload()
        self.fill_note(self.page, '不得覆盖损坏值')
        self.page.on('dialog', lambda d: d.accept())
        self.page.locator('#editor button[type=submit]').click()
        expect(self.page.get_by_role('alert').filter(has_text='无法读取本地笔记')).to_be_visible()
        self.assertIsNone(self.note_record())
        self.assertEqual(self.page.evaluate("localStorage.getItem('zx-drafts')"), '{bad-json')
        self.page.goto(self.url + '#home')
        expect(self.page.locator('.hero')).to_be_visible()

    def test_malformed_hash_and_prototype_names(self):
        for fragment in ('#%', '#constructor', '#__proto__'):
            with self.subTest(fragment=fragment):
                self.open(fragment)
                expect(self.page.locator('.hero')).to_be_visible()

    def test_accessible_dialog_and_narrow_layout(self):
        self.open()
        self.page.locator('#wallSettings').click()
        expect(self.page.get_by_role('dialog', name='我的壁纸')).to_be_visible()
        self.assertLessEqual(self.page.evaluate('document.documentElement.scrollWidth'), self.page.evaluate('innerWidth'))
        self.page.keyboard.press('Escape')
        expect(self.page.locator('#wallDialog')).not_to_be_visible()
        self.page.locator('#theme').click()
        self.page.reload()
        self.assertEqual(self.page.locator('html').get_attribute('data-theme'), 'dark')

    def test_initial_image_requests_and_wallpaper_focus(self):
        images = []
        self.page.on('request', lambda req: images.append(req.url.rsplit('/', 1)[-1]) if req.url.endswith('.webp') else None)
        self.open()
        self.page.wait_for_timeout(500)
        self.assertEqual(set(images), {'manga.webp'})
        self.assertEqual(self.page.locator('#wallGrid .wall-item').count(), 0)
        self.page.locator('#wallSettings').click()
        expect(self.page.locator('.wall-option')).to_have_count(4)
        self.page.locator('#wallAuto').set_checked(True)
        self.page.locator('#wallInterval').select_option('10')
        # A label may include the image alt as well as the visible text; choose
        # by its stable tile text rather than requiring duplicate text.
        sky = self.page.locator('.wall-option').filter(has_text='樱花物语')
        sky.click()
        expect(sky).to_have_attribute('aria-pressed', 'true')
        sky.focus()
        self.page.wait_for_timeout(11000)  # one full real minimum rotation period
        expect(sky).to_have_attribute('aria-pressed', 'true')
        expect(sky).to_be_focused()
        self.page.locator('#wallClose').click()
        self.page.wait_for_function("JSON.parse(localStorage.getItem('zx-wall-state')).id === 'summer'", timeout=15000)
        self.page.locator('#wallSettings').click()
        expect(self.page.locator('.wall-option').filter(has_text='夏日海岸')).to_have_attribute('aria-pressed', 'true')

    def test_wallpaper_upload_reload_and_remove(self):
        self.open()
        self.page.locator('#wallSettings').click()
        self.page.locator('#wallUpload').set_input_files(str(DIST / 'wallpapers' / 'sakura.webp'))
        expect(self.page.locator('.wall-item').filter(has_text='sakura.webp')).to_be_visible()
        expect(self.page.locator('.wall-item').filter(has_text='sakura.webp').locator('.wall-option')).to_have_attribute('aria-pressed', 'true')
        self.page.reload()
        self.page.locator('#wallSettings').click()
        custom = self.page.locator('.wall-item').filter(has_text='sakura.webp')
        expect(custom).to_be_visible()
        expect(custom.locator('.wall-option')).to_have_attribute('aria-pressed', 'true')
        custom.locator('.remove-wall').click()
        expect(custom).not_to_be_visible()
        self.page.reload()
        self.page.locator('#wallSettings').click()
        expect(self.page.locator('.wall-item').filter(has_text='sakura.webp')).not_to_be_visible()


if __name__ == '__main__':
    unittest.main(verbosity=2)
