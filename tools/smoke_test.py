"""Smoke test for the NMA skin site (Playwright + Chromium).

Run from the project root:
    python3 -m http.server 8765 &          # serve the site
    pip install playwright && playwright install chromium
    python3 tools/smoke_test.py            # or: BASE=https://... python3 tools/smoke_test.py

Checks: no horizontal overflow at 375px and 320px, all questionnaires end to end
(quick face, detailed face, quick upgraded to detailed, body), result top shows type + pores + sensitivity line with details collapsed,
no console errors, no third-party requests. Screenshots go to tools/shots/.
"""
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:8765/index.html")
HOST = urlparse(BASE).netloc
SHOTS = os.path.join(os.path.dirname(__file__), "shots")
os.makedirs(SHOTS, exist_ok=True)
fails = []


def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond:
        fails.append(msg)


def run_quiz(pg, kind, pick):
    """Answer every question of #face or #body with option index pick(step). Returns steps taken."""
    pg.goto(f"{BASE}#{kind}")
    pg.wait_for_timeout(400)
    for step in range(40):
        if "-result" in pg.url:
            return step
        if pg.locator("[data-act=optyes]").count():          # body: optional arms/feet section
            pg.click("[data-act=optyes]")
            pg.wait_for_timeout(200)
            continue
        opts = pg.locator("#qform label.opt")
        opts.nth(min(pick(step), opts.count() - 1)).click()
        pg.click("#qform button[type=submit]")
        pg.wait_for_timeout(200)
    return -1


with sync_playwright() as p:
    browser = p.chromium.launch()
    for width in (375, 320):
        pg = browser.new_page(viewport={"width": width, "height": 740}, device_scale_factor=2)
        errors, external = [], []
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("request", lambda r: external.append(r.url) if urlparse(r.url).netloc not in (HOST, "") and not r.url.startswith("data:") else None)

        for view in ("home", "quick", "face", "body", "tissue", "camera"):
            pg.goto(f"{BASE}#{view}")
            pg.wait_for_timeout(300)
            check(pg.evaluate("document.documentElement.scrollWidth") <= width, f"{width}px #{view}: no horizontal overflow")
        check(pg.url.endswith("#home"), "old #camera link redirects to #home")

        pg.evaluate("localStorage.clear()")
        pg.reload()
        steps = run_quiz(pg, "face", lambda i: 1)
        check(steps == 16, f"{width}px detailed face questionnaire: 16 questions (got {steps})")
        check(pg.locator(".rb h2").count() >= 1 and pg.locator(".rb2 h2").count() >= 1, "face result: type and pores on top")
        check(pg.locator(".quick li").count() == 4, "face result: sensitivity, acne, pigmentation, lines")
        check(not pg.evaluate("document.querySelector('details.more').open"), "face result: details collapsed")
        pg.screenshot(path=f"{SHOTS}/face-result-{width}.png")

        pg.evaluate("localStorage.clear()")
        pg.reload()
        steps = run_quiz(pg, "quick", lambda i: 1)
        check(steps == 5, f"{width}px quick face questionnaire: 5 questions (got {steps})")
        check(pg.locator(".quick li").count() == 2 and pg.locator(".rb2").count() == 0, "quick result: type + sensitivity + acne, no pores")
        pg.screenshot(path=f"{SHOTS}/quick-result-{width}.png")
        pg.click("[data-act=upgrade]")
        pg.wait_for_timeout(300)
        steps = run_quiz(pg, "face", lambda i: 1)
        check(steps == 11, f"{width}px upgrade quick -> detailed: 11 remaining questions (got {steps})")

        pg.evaluate("localStorage.clear()")
        pg.reload()
        steps = run_quiz(pg, "body", lambda i: 2)
        check(steps > 0, f"{width}px body questionnaire completes ({steps} steps)")
        check(pg.locator(".quick li").count() == 1, "body result: sensitivity line")
        pg.screenshot(path=f"{SHOTS}/body-result-{width}.png")

        check(not errors, f"{width}px: no console errors {errors[:3]}")
        check(not external, f"{width}px: no third-party requests {external[:3]}")
        pg.close()
    browser.close()

print(f"\n{len(fails)} failure(s)")
raise SystemExit(1 if fails else 0)
