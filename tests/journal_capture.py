"""Capture only a fresh synthetic reading session; never attach to an existing browser."""
import argparse
import functools
import http.server
import json
import os
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

BODY = """## 先记下此刻
风停在山脊上。我们带着纸笔，等星星一颗颗亮起来。这是用于版式比较的合成手记，不是真实观测记录。

> 如果要记录一个夜晚，可以先从抬头看见的第一颗星开始。

### 把微光写成公式
$$
L = \\frac{1}{n} \\sum_{i=1}^{n}(x_i-\\bar{x})^2
$$

```python
def sky_note(samples):
    return sum(samples) / len(samples)
```
"""
NOTE = dict(id="journal-sky", title="山脊上的星光观测手记", category="生活日常", date="2026-12-18",
            summary="带上纸笔，把星星的位置、夜色的变化和一点点好奇心写在同一页。", tags=["星空", "手账"],
            body=BODY + "\n## 附录：长行\n$$\n" + "+".join("x_{%d}" % i for i in range(56)) + "\n$$\n\n```text\n" +
            "observation_column_" * 25 + "\n```\n" + ("\n夜色慢慢沉下来，我们翻到下一页。\n" * 28), local=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

def capture(dist, out):
    out.mkdir(parents=True, exist_ok=True)
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(dist))) as server:
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        url = f"http://127.0.0.1:{server.server_port}/"
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_EXECUTABLE") or None)
                results = {"browser": browser.version, "home_resources": {}}
                for size, w, h in [("desktop", 1280, 900), ("narrow", 320, 800)]:
                    context = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
                    # Public-layout fixture supplied only in this isolated test response.
                    # Do not populate the private notebook to manufacture a public article.
                    def fixture(route):
                        response = route.fetch()
                        sample = {k: v for k, v in NOTE.items() if k != "local"}
                        js = response.text().replace("const categories=", "initial.unshift(" + json.dumps(sample, ensure_ascii=False) + ");\nconst categories=", 1)
                        route.fulfill(response=response, body=js)
                    context.route("**/app.js", fixture)
                    page = context.new_page()
                    page.goto(url, wait_until="networkidle")
                    results["home_resources"][size] = page.evaluate("""() => [...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].map(e=>({
                        path:new URL(e.name).pathname, status:e.responseStatus, bodyBytes:e.encodedBodySize, transferBytes:e.transferSize
                    }))""")
                    def shot(stage):
                        page.evaluate("document.fonts.ready")
                        page.wait_for_timeout(250)
                        page.screenshot(path=out / f"{size}-{stage}.png")
                    shot("home")
                    page.locator('[data-nav=articles]').click()
                    card = page.locator('#posts [href="#post/journal-sky"]')
                    card.focus()
                    page.keyboard.press("Enter")
                    page.locator(".article-title").wait_for()
                    shot("article")
                    page.locator(".back").first.click()
                    page.locator("#posts").wait_for()
                    shot("return")
                    context.close()
                browser.close()
                (out / "home-resources.json").write_text(json.dumps(results, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
        finally:
            server.shutdown()
            worker.join()

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dist", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args()
    capture(args.dist.resolve(), args.out.resolve())
