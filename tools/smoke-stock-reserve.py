"""Reserve rules with an actual auto and manual departure in the game."""
import os,socket,subprocess,tempfile,time
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect
with socket.socket() as sock:
    sock.bind(("127.0.0.1",0)); port=sock.getsockname()[1]
base=f"http://127.0.0.1:{port}/"
out=Path(os.environ.get("CAT_EVIDENCE_DIR","evidence")); out.mkdir(exist_ok=True,parents=True)
with tempfile.TemporaryDirectory() as tmp:
    srv=subprocess.Popen(["node","server/index.js"],stdout=subprocess.DEVNULL,
                          env=os.environ|{"PORT":str(port),"DB_PATH":tmp+"/cat.sqlite"})
    try:
        for attempt in range(90):
            try:
                with urlopen(base+"api/time",timeout=1) as f:
                    assert f.status==200
                    break
            except OSError:
                if attempt==89 or srv.poll() is not None: raise
                time.sleep(.15)
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.environ.get("CAT_CHROMIUM"),
                         args=["--no-sandbox","--disable-dev-shm-usage","--disable-webgl"])
            for mobile in [False,True]:
                ctx=browser.new_context(viewport={"width":390,"height":844} if mobile else {"width":760,"height":1000},
                     has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
                ctx.route("**/*",lambda r:r.continue_() if r.request.url.startswith((base,"data:","blob:")) else r.abort())
                try:
                    q=ctx.new_page(); errors=[]
                    q.on("pageerror",lambda e:errors.append(str(e)))
                    def state(js):
                        return q.evaluate("""() => {const z=game.scene.getScene('GameScene'),s=z.state,t=s.trucks[0];"""+js+"}")
                    def fire(f):
                        (f.tap if mobile else f.click)()
                    def wait(js):
                        q.wait_for_function("""() => {const s=window.__V46_BRIDGE__?.getState();return s && ("""+js+");}",timeout=12000)
                    opener=q.locator("#journal-open")
                    policy=q.locator('[data-action="stock-reserve"]')
                    action=q.locator('[data-action="stock-ship"]')
                    board=q.locator(".dispatch-board")
                    close=q.locator("#journal [data-close]")
                    q.goto(base,wait_until="domcontentloaded")
                    q.wait_for_function("window.__V46_BRIDGE__ && !document.querySelector('#launch-status')",timeout=45000)
                    state("z.prologueOverlay.setVisible(false);Object.assign(s.tutorial,{welcomed:true,dismissed:true});z.goToHall(7,true);")
                    fire(opener)
                    expect(policy).to_be_disabled()
                    expect(action).to_be_disabled()
                    fire(close)
                    state("s.stages.dispatch.hasManager=true;t.cargo=0;s.bufferOut=0;")
                    fire(opener)
                    expect(policy).to_have_text("Dự trữ: Tắt")
                    fire(policy)
                    expect(board.locator("[data-reserve-status]")).to_contain_text("2 kiện")
                    fire(policy)
                    expect(board.locator("[data-reserve-status]")).to_contain_text("4 kiện")
                    q.wait_for_function("document.querySelector('.stock-reserve img').naturalWidth===280")
                    state("s.bufferOut=4;t.timer=3;t.cargo=0;")
                    wait("s.trucks[0].timer>3.3")
                    assert state("return [s.bufferOut,t.cargo,t.phase];")==[4,0,"loading"]
                    expect(action).to_be_enabled()
                    if mobile:
                        action.scroll_into_view_if_needed()
                        q.screenshot(path=str(out/"13A-Tu-dong-khong-rut-du-tru.jpg"),type="jpeg",quality=88)
                    # With one parcel already aboard, the previous cutoff continues
                    # to use available surplus, rather than getting stuck on the reserve.
                    state("t.timer=2.17;t.cargo=1;")
                    wait("s.trucks[0].phase==='outbound'")
                    assert state("return [s.bufferOut,t.cargo];")==[4,1]
                    wait("s.totalDelivered===1 && s.trucks[0].phase==='loading'")
                    expect(action).to_be_enabled()
                    fire(action)
                    wait("s.trucks[0].phase==='outbound'")
                    assert state("return [s.bufferOut,t.cargo];")==[0,4]
                    if not mobile:
                        expect(board.locator("[data-truck-phase=outbound]")).to_be_visible()
                        action.scroll_into_view_if_needed()
                        q.screenshot(path=str(out/"13B-Xuat-tay-dung-lo-du-tru.jpg"),type="jpeg",quality=88)
                    wait("s.totalDelivered===5 && s.trucks[0].phase==='loading'")
                    state("s.bufferOut=7;t.timer=0;t.cargo=0;")
                    wait("s.bufferOut===4 && s.trucks[0].phase==='outbound'")
                    assert abs(state("return t.cargo;")-3)<1e-6
                    wait("s.totalDelivered===8")
                    assert state("return s.bufferOut;")==4
                    q.reload(wait_until="domcontentloaded")
                    q.wait_for_function("window.__V46_BRIDGE__ && !document.querySelector('#launch-status')",timeout=45000)
                    fire(opener)
                    expect(policy).to_have_text("Dự trữ: Một xe")
                    fire(policy)
                    expect(policy).to_have_text("Dự trữ: Tắt")
                    assert not errors,errors
                    print("PASS", "touch" if mobile else "desktop", "reserve boundaries, partial cutoff, manual override and reload", flush=True)
                finally: ctx.close()
            browser.close()
    finally:
        srv.terminate(); srv.wait(timeout=8)
