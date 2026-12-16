"""Round 21: choose and dispatch a particular truck, one tab at a time."""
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
                    z.goToHall(7,true);s.staff.bays=2;s.stages.dispatch.hasManager=false;s.bufferOut=0;
                    for(let i=0;i<12 && z.featureGuideOverlay?.visible;i++) z.dismissFeatureGuide();
                """)
                page.wait_for_function("window.__V46_BRIDGE__.getState().trucks.length===2")
                ui=page.locator("#journal-open")
                dialog=page.locator("#journal")
                board=dialog.locator(".dispatch-board")
                close=dialog.locator("[data-close]")
                ship1=board.locator('[data-action="truck-go-1"]')
                ship2=board.locator('[data-action="truck-go-2"]')
                hold2=board.locator('[data-action="depot-2"]')
                def click(el): (el.tap if mobile else el.click)()
                click(ui)
                expect(ship1).to_be_disabled()
                expect(ship2).to_be_disabled()
                page.wait_for_function("document.querySelector('.truck-key img').naturalWidth===280")
                code("s.bufferOut=5;")
                expect(ship2).to_be_enabled()
                click(hold2)
                expect(ship2).to_be_disabled()
                assert code("return window.__V46_BRIDGE__.journalDispatchTruck(2).dispatched;") is False
                assert code("return s.bufferOut;")==5
                if mobile:
                    ship2.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"21A-Xe-dang-giu-khong-xuat.jpg"),type="jpeg",quality=89)
                click(hold2)
                expect(ship2).to_be_enabled()
                expect(ship2.locator("..").locator("[data-truck-quote]")).to_have_text("4 kiện · $23")
                # An existing accepted freight order cannot be cancelled by this shortcut.
                code("""s.freightDesk={hold:{kind:'rush',area:s.areaIndex,cargo:9,until:s.simTimeSec+15}};
                  """)
                expect(ship2).to_be_disabled()
                assert code("return window.__V46_BRIDGE__.journalDispatchTruck(2).dispatched;") is False
                assert code("return !!s.freightDesk.hold;")
                code("s.freightDesk.hold=null;")
                expect(ship2).to_be_enabled()
                before=code("return s.cash;")
                click(ship2)
                assert code("return [s.trucks[0].phase,s.trucks[1].phase,s.bufferOut];")==["loading","outbound",1]
                expect(ship2).to_be_disabled()
                assert code("return window.__V46_BRIDGE__.journalDispatchTruck(2).dispatched;") is False
                assert code("return window.__V46_BRIDGE__.journalDispatchTruck(100).dispatched;") is False
                expect(dialog.locator("output")).to_have_text("Đã xuất xe 2.")
                if not mobile:
                    ship2.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"21B-Chi-xe-hai-xuat-ben.jpg"),type="jpeg",quality=89)
                click(board.locator("summary"))
                expect(board.locator("[data-receipt]")).to_contain_text("Xe 2",timeout=10000)
                assert code("return s.cash;")-before==23
                assert code("return s.trucks[0].cargo;")==0
                assert not errs,errs
                print("PASS","touch" if mobile else "desktop","no parcel/held/freight blocks; truck 2 chosen, $23 receipt",flush=True)
                context.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
