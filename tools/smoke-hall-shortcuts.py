"""Round 14: test Journal jumps for touch and desktop, one tab at a time."""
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
                code("z.prologueOverlay.setVisible(false);Object.assign(s.tutorial,{welcomed:true,dismissed:false});z.goToHall(9,true);")
                ui=page.locator("#journal-open")
                def click(el):
                    (el.tap if mobile else el.click)()
                dialog=page.locator("#journal")
                close=dialog.locator("[data-close]")
                shortcut=dialog.locator(".hall-shortcuts")
                def target(name):
                    return shortcut.locator('[data-action="hall-'+name+'"]')
                click(ui)
                for stage in ["inbound","sorting","dispatch"]: expect(target(stage)).to_be_disabled()
                assert code("return window.__V46_BRIDGE__.journalJump('dispatch');") is False
                assert code("return z.currentHall;")==9
                page.wait_for_function("document.querySelector('.hall-shortcuts img').naturalWidth===280")
                if mobile: page.screenshot(path=str(out/"14A-Lo-tat-khoa-khi-huong-dan.jpg"),type="jpeg",quality=89)
                click(close)
                code("""s.tutorial.dismissed=true;
                    for(let i=0;i<12&&z.featureGuideOverlay?.visible;i++) z.dismissFeatureGuide();
                    s.bufferOut=3;s.bufferIn=2;""")
                baseline=code("return [s.cash,s.bufferIn,s.bufferOut,s.totalDelivered];")
                click(ui)
                expect(target("dispatch")).to_contain_text("Ưu tiên")
                for name,index in [("dispatch",7),("sorting",8),("inbound",9)]:
                    assert target(name).is_visible()
                    click(target(name))
                    expect(dialog).not_to_be_visible()
                    assert code("return z.currentHall;")==index
                    assert code("return z.activeModal;")=="none"
                    assert code("return [s.cash,s.bufferIn,s.bufferOut,s.totalDelivered];")==baseline
                    page.wait_for_timeout(500)
                    if not mobile and index==7:
                        page.screenshot(path=str(out/"14B-Toi-Bai-Xe-tu-So-tay.jpg"),type="jpeg",quality=89)
                    click(ui)
                assert code("return window.__V46_BRIDGE__.journalJump('airport');") is False
                assert not errs,errs
                print("PASS", "touch" if mobile else "desktop", "tutorial gate, all three halls, zero spend or unexpected taps",flush=True)
                context.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
