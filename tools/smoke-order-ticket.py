"""Round 15: pin a real customer order on the Journal button, one tab at a time."""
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
                code("z.prologueOverlay.setVisible(false);Object.assign(s.tutorial,{welcomed:true,dismissed:true});z.goToHall(9,true);")
                ui=page.locator("#journal-open")
                dialog=page.locator("#journal")
                ticket=dialog.locator(".order-ticket")
                button=ticket.locator('[data-action="pin-order"]')
                def click(el):
                    (el.tap if mobile else el.click)()
                click(ui); click(dialog.locator('[data-tab="2"]'))
                expect(button).to_be_disabled()
                expect(ticket.locator("[data-ticket-status]")).to_contain_text("Chưa có đơn")
                page.wait_for_function("document.querySelector('.order-ticket img').naturalWidth===290")
                if not mobile: page.screenshot(path=str(out/"15A-Chua-co-don-de-ghim.jpg"),type="jpeg",quality=89)
                assert code("return !!window.__V46_BRIDGE__.acceptOrder(0);")
                expect(button).to_be_enabled()
                click(button)
                expect(button).to_have_text("Bỏ ghim")
                expect(ui).to_contain_text("Đơn ·")
                click(dialog.locator("[data-close]"))
                if mobile: page.screenshot(path=str(out/"15B-Da-ghim-don-tren-man-choi.jpg"),type="jpeg",quality=89)
                code("s.activeOrder.progress=s.activeOrder.targetParcels-1.5;")
                expect(ui).to_have_text("Đơn · Xong",timeout=7000)
                before=code("return [s.cash,s.stats.ordersCompleted,s.activeOrder.completed];")
                click(ui)
                expect(ticket.locator("[data-ticket-status]")).to_contain_text("Đã xong")
                click(button)
                expect(ui).to_contain_text("Sổ tay kho")
                click(button)
                expect(ui).to_have_text("Đơn · Xong")
                click(dialog.locator('[data-tab="0"]'))
                click(dialog.locator("[data-close]"))
                click(ui)
                expect(ticket).to_be_visible()
                assert code("return [s.cash,s.stats.ordersCompleted,s.activeOrder.completed];")==before
                code("s.activeOrder=null;window.__V46_BRIDGE__.acceptOrder(1);")
                expect(ui).to_contain_text("Sổ tay kho")
                expect(button).to_have_text("Ghim lên màn chơi")
                expect(button).to_be_enabled()
                assert not errs,errs
                print("PASS", "touch" if mobile else "desktop", "pin, real completion, reopen, stale order unpin and no payout",flush=True)
                context.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
