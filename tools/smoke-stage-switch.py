"""Round 28: stage-level automation switch and real manual action, one tab at a time."""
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
                code("z.prologueOverlay.setVisible(false);Object.assign(s.tutorial,{welcomed:true,dismissed:true});z.goToHall(8,true);")
                ui=page.locator("#journal-open"); dialog=page.locator("#journal")
                card=dialog.locator(".stage-switcher")
                button=card.locator('[data-action="manager-stage-sorting"]')
                row=card.locator('[data-switch="sorting"]')
                close=dialog.locator("[data-close]")
                def click(el): (el.tap if mobile else el.click)()
                click(ui)
                expect(button).to_be_disabled()
                if not mobile:
                    button.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"28A-Chua-thue-nen-khoa.jpg"),type="jpeg",quality=89)
                click(close)
                code("""for(let i=0;i<12&&z.featureGuideOverlay?.visible;i++) z.dismissFeatureGuide();
                  s.stages.sorting.hasManager=true;s.bufferIn=0;s.bufferOut=0;""")
                click(ui)
                expect(button).to_be_enabled()
                page.wait_for_function("document.querySelector('.stage-switcher img').naturalWidth===280")
                click(button)
                expect(row).to_have_attribute("data-paused","true")
                if mobile:
                    button.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"28B-Dung-quan-ly-phan-loai.jpg"),type="jpeg",quality=89)
                code("""s.bufferIn=7;s.bufferOut=0;
                  s.trucks[0].phase='outbound';s.trucks[0].timer=2.5;s.trucks[0].cargo=4;""")
                wait("s.totalDelivered===4")
                assert code("return [s.bufferIn,s.bufferOut,s.stages.sorting.hasManager];")==[7,0,True]
                click(close)
                page.wait_for_timeout(450)
                assert code("return z.beacons.sorting.manualBtn.visible;")
                xy=code("const t=z.beacons.sorting.manualBtn.getWorldTransformMatrix();return [t.tx,t.ty+1.5*t.d];")
                box=page.locator("canvas").first.bounding_box()
                (page.touchscreen.tap if mobile else page.mouse.click)(box["x"]+xy[0]*box["width"]/540,box["y"]+xy[1]*box["height"]/960)
                wait("s.bufferIn<7 && s.bufferOut>0")
                after=code("return s.bufferIn;")
                page.wait_for_timeout(350)
                assert code("return s.bufferIn;")==after
                click(ui);click(button)
                expect(row).to_have_attribute("data-paused","false")
                wait("s.bufferIn<"+str(after))
                click(button)
                expect(row).to_have_attribute("data-paused","true")
                recv=card.locator('[data-action="manager-stage-inbound"]')
                dispatch=card.locator('[data-action="manager-stage-dispatch"]')
                click(close)
                code("""s.stages.inbound.hasManager=true;s.stages.dispatch.hasManager=true;
                    s.nextCustomerSpawnSec=0;s.customerQueue=[];s.bufferOut=0;""")
                page.wait_for_timeout(480)
                code("for(let i=0;i<12&&z.featureGuideOverlay?.visible;i++) z.dismissFeatureGuide();")
                click(ui)
                expect(recv).to_be_enabled()
                click(recv);click(dispatch)
                expect(card.locator('[data-switch="inbound"]')).to_have_attribute("data-paused","true")
                expect(card.locator('[data-switch="dispatch"]')).to_have_attribute("data-paused","true")
                code("""s.bufferIn=0;s.bufferOut=0;s.nextCustomerSpawnSec=0;
                    const t=s.trucks[0];t.phase='loading';t.timer=0;t.cargo=t.capacity;""")
                wait("s.customerQueue.length>0")
                page.wait_for_timeout(300)
                assert code("return [s.bufferIn,s.trucks[0].phase,s.trucks[0].cargo];")==[0,"loading",4]
                click(dispatch);wait("s.trucks[0].phase==='outbound'")
                click(recv)
                expect(card.locator('[data-switch="inbound"]')).to_have_attribute("data-paused","false")
                page.reload(wait_until="domcontentloaded")
                page.wait_for_function("window.__V46_BRIDGE__ && !document.querySelector('#launch-status')",timeout=45000)
                click(ui)
                expect(row).to_have_attribute("data-paused","false")
                assert code("return s.stages.sorting.hasManager;")
                assert not errs, errs
                print("PASS","touch" if mobile else "desktop","not hired gate, paused manager, manual sorting, existing truck and reload",flush=True)
                context.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
