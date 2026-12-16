"""Real desktop/mouse + mobile/touch drag smoke test. Run from repo root.
Requires npm ci and Python Playwright. Set CAT_CHROMIUM for local Chromium.
Uses temp SQLite and a fresh browser context; no external traffic or user save.
"""
import os
import socket
import subprocess
import tempfile
import time
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

SCENE = "game.scene.getScene('GameScene')"
EDITOR = SCENE + ".roomGrid"


def run_case(browser, base, touch):
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844} if touch else {"width": 1280, "height": 800},
        is_mobile=touch, has_touch=touch, device_scale_factor=1)
    ctx.route("**/*", lambda req: req.continue_() if req.request.url.startswith(
        (base, "data:", "blob:")) else req.abort())
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.set_default_timeout(12000)
    tap = page.touchscreen.tap if touch else page.mouse.click

    def open_game():
        page.goto(base, wait_until="domcontentloaded")
        page.wait_for_function("""window.game?.scene?.getScene('GameScene')?.roomGrid &&
          !!window.__V46_BRIDGE__ && !document.querySelector('#launch-status')""", timeout=45000)

    def press(name):
        el = page.locator("#cat-layout-" + name)
        el.tap() if touch else el.click()

    def state(expr):
        return page.evaluate(f"()=>{{const g={EDITOR},s=g.scene;return {expr};}}")

    def point(x, y):
        p = state(f"g.toScreen({x},{y})")
        return p["x"], p["y"]

    def drag(start, end):
        x0, y0 = start
        x1, y1 = end
        if touch:
            session = ctx.new_cdp_session(page)
            def send(key, points):
                session.send("Input.dispatchTouchEvent", {"type": key, "touchPoints": points})
            send("touchStart", [{"x": x0, "y": y0}])
            for step in range(1, 5):
                send("touchMove", [{"x": x0+(x1-x0)*step/4, "y": y0+(y1-y0)*step/4}])
            send("touchEnd", [])
            session.detach()
            # Leave a separate gesture window between a synthetic swipe and
            # the next tap; Chromium suppresses compatibility clicks mid-fling.
            page.wait_for_timeout(400)
        else:
            page.mouse.move(x0, y0)
            page.mouse.down()
            page.mouse.move(x1, y1, steps=5)
            page.mouse.up()

    try:
        open_game()
        assert state("s.prologueOverlay.visible")
        box = page.locator("canvas").first.bounding_box()
        def game_tap(x, y):
            tap(box["x"] + box["width"]*x/540, box["y"] + box["height"]*y/960)
        game_tap(445, 765)
        page.wait_for_function(SCENE + ".getActiveTutorialTarget()?.stepKey === 's1'")
        assert not page.locator("#cat-layout-open").is_visible()
        page.wait_for_timeout(400)
        game_tap(466, 118)
        page.wait_for_function(SCENE + ".state.tutorial.dismissed")
        page.wait_for_timeout(650)
        if state("s.featureGuideOverlay?.visible"):
            game_tap(270, 610)
        press("open")
        assert state("g.room") == "inbound"
        assert state("g.items[0].id") == "counter0"
        old = state("g.live.inbound[0]")
        key = "localStorage.getItem('cat-grid-v1:inbound')"
        assert state(key) is None
        # An occupied tile must reject a drag and Cancel must not carry bad
        # state into the next session or save even the previous valid draft.
        drag(point(3, 4), point(4, 2))
        assert state("!!g.invalid")
        assert page.locator("#cat-layout-save").is_disabled()
        press("cancel")
        assert state(key) is None and state("g.live.inbound[0]") == old
        press("open")
        assert state("g.items[0]") == old
        for _ in range(4):
            press("rotate")
        assert state("g.items[0]") == old
        press("rotate")
        drag(point(3, 4), point(5, 5))
        moved = state("g.items[0]")
        assert [moved[k] for k in ("x","y","r","w","h")] == [5, 5, 1, 1, 2], moved
        assert state(key) is None and state("g.live.inbound[0]") == old
        press("save")
        assert state("g.live.inbound[0]") == moved
        assert state("s.currentHall") == 9
        assert state("s.state.cash") == 20
        saved = state(key)
        assert saved and state("localStorage.getItem('cat-grid-v1:sorting')") is None
        open_game()
        page.wait_for_function(SCENE + ".dressing.stations.inbound[0].stand.texture.key === 'room-grid:st-counter-1-1'")
        assert state(key) == saved and state("g.live.inbound[0]") == moved
        assert not errors, errors
        print("PASS", "touch" if touch else "mouse", "occupied drag / cancel / 4 turns / move / apply / reload")
    finally:
        ctx.close()


def main():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    base = f"http://127.0.0.1:{port}/"
    with tempfile.TemporaryDirectory(prefix="cat-grid-smoke-") as tmp:
        server = subprocess.Popen(
            ["node", "server/index.js"], stdout=subprocess.DEVNULL,
            env=os.environ | {"PORT": str(port), "DB_PATH": os.path.join(tmp, "qa.sqlite")})
        try:
            for n in range(80):
                try:
                    with urlopen(base+"api/time", timeout=2) as response:
                        assert response.status == 200
                        break
                except OSError:
                    if n == 79 or server.poll() is not None:
                        raise
                    time.sleep(.15)
            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    executable_path=os.environ.get("CAT_CHROMIUM"),
                    args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-webgl"])
                for touch in (False, True):
                    run_case(browser, base, touch)
                browser.close()
        finally:
            server.terminate()
            server.wait(timeout=5)


if __name__ == "__main__":
    main()
