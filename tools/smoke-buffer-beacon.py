"""Round 07: test live buffer beacon in Sổ tay kho, one tab at a time."""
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
                card=page.locator(".buffer-beacon")
                receiving=card.locator("[data-buffer=sort]")
                shipping=card.locator("[data-buffer=ship]")
                page.wait_for_function("document.querySelector('.buffer-beacon img').naturalWidth===340")
                def fill(a,b):
                    page.evaluate("""([a,b])=>{
                      const bridge=window.__V46_BRIDGE__, state=bridge.getState(), g=bridge.getMetrics();
                      state.stages.inbound.hasManager=false;
                      state.stages.sorting.hasManager=false;
                      state.stages.dispatch.hasManager=false;
                      state.bufferIn=g.bufferInCap*a;state.bufferOut=g.bufferOutCap*b;
                    }""",(a,b))
                fill(0,.79)
                expect(shipping.locator("progress")).to_have_attribute("value","0.79")
                expect(shipping).to_have_attribute("data-level","normal")
                fill(.8,0)
                expect(receiving).to_have_attribute("data-level","near")
                expect(card.locator("small")).to_contain_text("Ưu tiên phân loại")
                fill(1,1.1)
                expect(receiving).to_have_attribute("data-level","full")
                expect(shipping).to_have_attribute("data-level","full")
                expect(shipping.locator("progress")).to_have_attribute("value","1")
                expect(card.locator("small")).to_contain_text("Ưu tiên chất hàng")
                card.scroll_into_view_if_needed()
                if mobile: page.screenshot(path=str(out/"07A-Kho-day-mobile.jpg"),type="jpeg",quality=89)
                summary=page.locator(".dispatch-board summary")
                summary.focus()
                fill(0,0)
                expect(receiving).to_have_attribute("data-level","normal")
                expect(shipping.locator("progress")).to_have_attribute("value","0")
                assert summary.evaluate("(el)=>el===document.activeElement")
                card.scroll_into_view_if_needed()
                if not mobile: page.screenshot(path=str(out/"07B-Kho-da-thong.jpg"),type="jpeg",quality=89)
                expect(page.locator("#journal")).to_be_visible()
                page.keyboard.press("Escape")
                expect(page.locator("#journal")).not_to_be_visible()
                assert not errs, errs
                print("PASS", "touch" if mobile else "desktop", "buffer levels, focus and live recovery",flush=True)
                context.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
