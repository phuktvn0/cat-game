"""Round 08: test sorting the fleet, no write and live focus, one tab at a time."""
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
                page.evaluate("window.__V46_BRIDGE__.getState().staff.bays=3")
                page.wait_for_function("window.__V46_BRIDGE__.getState().trucks.length===3")
                summary=page.locator(".dispatch-board summary")
                (summary.tap if mobile else summary.click)()
                card=page.locator(".fleet-comparison")
                rows=card.locator("li")
                expect(rows).to_have_count(3)
                expect(card.get_by_text("Chưa có chuyến")).to_have_count(3)
                page.wait_for_function("document.querySelector('.fleet-comparison img').naturalWidth===320")
                if not mobile:
                    card.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"08A-Xe-chua-co-chuyen.jpg"),type="jpeg",quality=89)
                page.evaluate("""()=>{
                  const s=window.__V46_BRIDGE__.getState();
                  CatDispatchBoard.record(s,[{truckId:1,cargo:12,cash:40},{truckId:2,cargo:5,cash:80}]);
                }""")
                def numbers():
                    return rows.evaluate_all("(li)=>li.map(e=>e.dataset.fleetNumber)")
                sort=card.locator("select")
                expect(rows.nth(0)).to_contain_text("$40")
                baseline=page.evaluate("JSON.stringify([window.__V46_BRIDGE__.getState().cash,window.__V46_BRIDGE__.getState().roadReceipts])")
                assert numbers()==["1","2","3"]
                sort.focus()
                sort.select_option("cash")
                assert numbers()==["2","1","3"]
                expect(rows.nth(0)).to_contain_text("$80")
                if mobile:
                    card.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"08B-Xep-theo-tien-thu-mobile.jpg"),type="jpeg",quality=89)
                sort.select_option("cargo")
                assert numbers()==["1","2","3"]
                assert page.evaluate("JSON.stringify([window.__V46_BRIDGE__.getState().cash,window.__V46_BRIDGE__.getState().roadReceipts])")==baseline
                page.evaluate("CatDispatchBoard.record(window.__V46_BRIDGE__.getState(),[{truckId:3,cargo:12,cash:0}])")
                expect(rows.nth(1)).to_have_attribute("data-fleet-number","3")
                assert sort.evaluate("(el)=>el===document.activeElement")
                assert numbers()==["1","3","2"]
                expect(page.locator("#journal")).to_be_visible()
                page.keyboard.press("Escape")
                expect(page.locator("#journal")).not_to_be_visible()
                assert not errs, errs
                print("PASS", "touch" if mobile else "desktop", "three sorts, stable ties, no write and focused live update",flush=True)
                context.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
