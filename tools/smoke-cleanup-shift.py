"""Round 30: clear-out shift waits for the last truck, one tab at a time."""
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
                def wait(js,timeout=10000):
                    page.wait_for_function("()=>{const s=window.__V46_BRIDGE__.getState();return "+js+";}",timeout=timeout)
                code("""z.prologueOverlay.setVisible(false);Object.assign(s.tutorial,{welcomed:true,dismissed:true});
                  s.customerQueue=[];s.nextCustomerSpawnSec=999;s.bufferOut=0;s.bufferIn=0;
                  s.stages.dispatch.hasManager=true;z.goToHall(7,true);
                  for(let i=0;i<12&&z.featureGuideOverlay?.visible;i++)z.dismissFeatureGuide();""")
                ui=page.locator("#journal-open")
                dialog=page.locator("#journal")
                card=dialog.locator(".cleanup-shift")
                control=card.locator('[data-action="cleanup-shift"]')
                openIntake=dialog.locator('[data-action="intake-pause"]')
                ship=dialog.locator('[data-action="stock-ship"]')
                def click(el): (el.tap if mobile else el.click)()
                click(ui)
                expect(control).to_be_disabled()
                page.wait_for_function("document.querySelector('.cleanup-shift img').naturalWidth===280")
                code("s.bufferOut=4;s.dispatchReserve='full';")
                expect(control).to_be_enabled()
                click(control)
                expect(card).to_have_attribute("data-cleanup","running")
                expect(openIntake).to_be_disabled()
                expect(card.locator("[data-cleanup-hint]")).to_contain_text("Đang còn hàng dự trữ")
                code("s.nextCustomerSpawnSec=0;")
                page.wait_for_timeout(350)
                assert code("return [s.customerQueue.length,s.bufferOut,s.trucks[0].phase];")==[0,4,"loading"]
                if mobile:
                    control.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"30A-Ca-don-dang-cho-hang-du-tru.jpg"),type="jpeg",quality=89)
                expect(ship).to_be_enabled()
                click(ship)
                wait("s.trucks[0].phase==='returning'")
                expect(card).to_have_attribute("data-cleanup","running")
                assert code("return s.customerQueue.length;")==0
                wait("s.trucks[0].phase==='loading' && s.customerQueue.length>0")
                expect(card).to_have_attribute("data-cleanup","done")
                expect(card.locator("[data-cleanup-state]")).to_have_text("Đã dọn xong và tự mở cửa.")
                assert code("return [s.totalDelivered,s.cash,s.bufferOut];")==[4,43,0]
                if not mobile:
                    control.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"30B-Ca-don-xong-tu-mo.jpg"),type="jpeg",quality=89)
                code("s.bufferOut=3;")
                click(control);expect(card).to_have_attribute("data-cleanup","running")
                click(control);expect(card).to_have_attribute("data-cleanup","ready")
                assert code("return s.bufferOut;")==3
                expect(openIntake).to_be_enabled()
                assert not errs,errs
                print("PASS","touch" if mobile else "desktop","empty gate, reserve block, truck returns, new arrivals, cancel without loss",flush=True)
                context.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
