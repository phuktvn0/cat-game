"""Round 23: auto departure cap with real vehicle states, one tab at a time."""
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
                def code(js):
                    return page.evaluate("()=>{const z=game.scene.getScene('GameScene'),s=z.state;"+js+"}")
                code("""z.prologueOverlay.setVisible(false);Object.assign(s.tutorial,{welcomed:true,dismissed:true});
                    z.goToHall(7,true);s.staff.bays=3;s.stages.dispatch.hasManager=false;s.bufferOut=0;
                    for(let i=0;i<12 && z.featureGuideOverlay?.visible;i++) z.dismissFeatureGuide();""")
                page.wait_for_function("window.__V46_BRIDGE__.getState().trucks.length===3")
                ui=page.locator("#journal-open"); dialog=page.locator("#journal"); board=dialog.locator(".dispatch-board")
                quota=board.locator('[data-action="road-limit"]'); close=dialog.locator("[data-close]")
                def click(el): (el.tap if mobile else el.click)()
                def wait(js): page.wait_for_function("()=>{const s=window.__V46_BRIDGE__.getState();return "+js+";}",timeout=12000)
                click(ui)
                expect(quota).to_be_disabled()
                click(close); code("s.stages.dispatch.hasManager=true;"); click(ui)
                expect(quota).to_have_text("Tự xuất: Không giới hạn")
                click(quota)
                expect(quota).to_have_text("Tự xuất: 1")
                page.wait_for_function("document.querySelector('.road-quota img').naturalWidth===280")
                code("for(const t of s.trucks){t.cargo=t.capacity;t.timer=0;}")
                wait("s.trucks[0].phase==='outbound'")
                assert code("return s.trucks.map(t=>t.phase);")==["outbound","loading","loading"]
                wait("s.trucks[0].phase==='returning'")
                assert code("return s.trucks[1].phase;")=="loading"
                expect(board.locator("[data-road-status]")).to_contain_text("Tạm hết chỗ")
                if mobile:
                    quota.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"23A-Luot-cho-khi-xe-dang-ve.jpg"),type="jpeg",quality=89)
                wait("s.trucks[1].phase==='outbound'")
                assert code("return s.trucks[0].phase;")=="loading"
                click(quota); expect(quota).to_have_text("Tự xuất: 2")
                wait("CatDispatchBoard.onRoad(s)===2")
                if not mobile:
                    quota.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"23B-Muc-hai-xe-dong-thoi.jpg"),type="jpeg",quality=89)
                assert code("return window.__V46_BRIDGE__.journalDispatchTruck(100).dispatched;") is False
                click(quota);click(quota)
                expect(quota).to_have_text("Tự xuất: 1")
                assert code("return CatDispatchBoard.onRoad(s);")==2
                # Release quota applies to automatic departures only.
                code("s.trucks[0].cargo=s.trucks[0].capacity;")
                third=board.locator('[data-action="truck-go-1"]')
                expect(third).to_be_enabled()
                click(third)
                assert code("return s.trucks[0].phase;")=="outbound"
                page.reload(wait_until="domcontentloaded")
                page.wait_for_function("window.__V46_BRIDGE__ && !document.querySelector('#launch-status')",timeout=45000)
                click(ui)
                expect(quota).to_have_text("Tự xuất: 1")
                assert not errs,errs
                print("PASS","touch" if mobile else "desktop","gate, returning slot, raise/lower without recall, manual path, saved",flush=True)
                context.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
