"""Round 01: test real Sổ tay kho input and visible forecast, one tab at a time."""
import os, socket, tempfile, subprocess, time
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
base = f"http://127.0.0.1:{port}/"
out = Path(os.environ.get("CAT_EVIDENCE_DIR", "evidence"))
out.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    server = subprocess.Popen(["node", "server/index.js"], stdout=subprocess.DEVNULL,
                              env=os.environ | {"PORT": str(port), "DB_PATH": tmp + "/cat.sqlite"})
    try:
        for n in range(90):
            try:
                with urlopen(base+"api/time", timeout=1) as res:
                    assert res.status == 200
                    break
            except OSError:
                if n == 89 or server.poll() is not None: raise
                time.sleep(.15)
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.environ.get("CAT_CHROMIUM"),
                args=["--no-sandbox","--disable-dev-shm-usage","--disable-webgl"])
            for mobile in [False, True]:
                context = browser.new_context(viewport={"width":390,"height":844} if mobile else {"width":760,"height":1000},
                      has_touch=mobile, is_mobile=mobile, device_scale_factor=1)
                context.route("**/*", lambda r: r.continue_() if r.request.url.startswith((base,"blob:","data:")) else r.abort())
                page = context.new_page()
                errs = []
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(base, wait_until="domcontentloaded")
                page.wait_for_function("window.__V46_BRIDGE__ && !document.querySelector('#launch-status')",timeout=45000)
                page.wait_for_function("!document.querySelector('#journal-open').disabled")
                page.evaluate("""() => {
                  const s=window.game.scene.getScene('GameScene');
                  s.prologueOverlay.setVisible(false);
                  Object.assign(s.state.tutorial,{welcomed:true,dismissed:true});
                  s.goToHall(9,true);
                }""")
                ui = page.locator("#journal-open")
                (ui.tap if mobile else ui.click)()
                economy = page.locator("#journal button[data-tab='1']")
                (economy.tap if mobile else economy.click)()
                forecast = page.locator("#journal .forecast")
                expect(forecast.locator("section")).to_have_count(3)
                page.wait_for_function("document.querySelector('.forecast img').naturalWidth === 400")
                # Isolated profile with exactly $0: snapshot should remain bit-for-bit identical immediately after all three forecasts.
                state = page.evaluate("""() => {
                  const b=window.__V46_BRIDGE__, s=b.getState();
                  s.cash=0;
                  const copy=JSON.stringify(s), ids=['inbound','sorting','dispatch'];
                  const quotes=ids.map(id=>b.forecastStage(id));
                  return { quotes, identical:copy===JSON.stringify(s), invalid:b.forecastStage('__proto__'),
                    prices:ids.map(id=>b.upgradeCost(id)), rate:b.getMetrics().effectiveThroughput };
                }""")
                assert state["identical"] and state["invalid"] is None, state
                for q, price in zip(state["quotes"], state["prices"]):
                    assert q["current"]+1==q["next"] and q["gap"]==price==q["cost"] and not q["affordable"], q
                    assert q["before"]["throughput"]==state["rate"], q
                untouched = [q for q in state["quotes"] if q["before"]["throughput"]==q["after"]["throughput"]]
                assert untouched, state
                if mobile:
                    expect(forecast.locator("[data-forecast=inbound] small")).to_contain_text("Còn thiếu $35")
                    forecast.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"01B-Thieu-von-mobile.jpg"),type="jpeg",quality=87)
                else:
                    page.evaluate("window.__V46_BRIDGE__.getState().cash=100000")
                    expect(forecast.get_by_text("Đủ tiền",exact=False).first).to_be_visible()
                    forecast.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"01A-Nang-cap-thu-desktop.jpg"),type="jpeg",quality=90)
                expect(page.locator("#journal")).to_be_visible()
                page.keyboard.press("Escape")
                expect(page.locator("#journal")).not_to_be_visible()
                assert not errs, errs
                print("PASS", "touch" if mobile else "desktop", [q["cost"] for q in state["quotes"]],
                      "read only, original metrics, no gain visible on", len(untouched), "stage(s)", flush=True)
                context.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
