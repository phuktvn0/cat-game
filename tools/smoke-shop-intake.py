"""Round 17: real shop arrival switch and continued flow, one tab at a time."""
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
                code("z.prologueOverlay.setVisible(false);Object.assign(s.tutorial,{welcomed:true,dismissed:false});z.goToHall(8,true);")
                ui=page.locator("#journal-open")
                dialog=page.locator("#journal")
                card=dialog.locator(".shop-sign")
                control=card.locator('[data-action="intake-pause"]')
                close=dialog.locator("[data-close]")
                def click(el): (el.tap if mobile else el.click)()
                click(ui)
                expect(control).to_be_disabled()
                click(close)
                code("""s.tutorial.dismissed=true;
                    for(let i=0;i<12&&z.featureGuideOverlay?.visible;i++) z.dismissFeatureGuide();""")
                click(ui)
                expect(control).to_be_enabled()
                click(control)
                expect(card).to_have_attribute("data-shop-paused","true")
                page.wait_for_function("document.querySelector('.shop-sign img').naturalWidth===280")
                if mobile:
                    control.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"17A-Tam-ngung-don-khach.jpg"),type="jpeg",quality=89)
                original=code("""s.nextCustomerSpawnSec=0;s.customerQueue=[];
                   s.bufferIn=3;s.bufferOut=4;
                   s.stages.inbound.hasManager=true;
                   s.stages.sorting.hasManager=true;s.stages.dispatch.hasManager=true;
                   return s.customersTurnedAway || 0;""")
                wait("s.bufferIn<2.9 && s.trucks[0].phase==='outbound'")
                wait("s.totalDelivered>=4")
                assert code("return s.customerQueue.length===0 && (s.customersTurnedAway||0)==="+str(original)+" && s.nextCustomerSpawnSec===0 && s.bufferIn<3;")
                code("s.stages.inbound.hasManager=false;")
                click(control)
                expect(card).to_have_attribute("data-shop-paused","false")
                wait("s.customerQueue.length>0")
                if not mobile:
                    control.scroll_into_view_if_needed()
                    page.screenshot(path=str(out/"17B-Da-mo-lai-cua-hang.jpg"),type="jpeg",quality=89)
                click(control)
                expected=code("return s.customerQueue.map(c=>c.id);")
                assert expected
                page.wait_for_timeout(420)
                assert code("return s.customerQueue.map(c=>c.id);")==expected
                code("s.stages.inbound.hasManager=true;s.inboundCarry=.98;")
                wait("s.customerQueue.length===0")
                page.reload(wait_until="domcontentloaded")
                page.wait_for_function("window.__V46_BRIDGE__ && !document.querySelector('#launch-status')",timeout=45000)
                click(ui)
                expect(card).to_have_attribute("data-shop-paused","false")
                assert not errs,errs
                print("PASS","touch" if mobile else "desktop","pause arrival, continue sort/ship, serve queued, reload opens",flush=True)
                context.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
