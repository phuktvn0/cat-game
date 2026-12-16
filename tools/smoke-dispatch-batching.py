"""Real policy toggle and actual engine auto departure in an isolated game profile."""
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
                    policy=q.locator('[data-action="dispatch-batch"]')
                    board=q.locator(".dispatch-board")
                    panelclose=q.locator("#journal [data-close]")
                    q.goto(base,wait_until="domcontentloaded")
                    q.wait_for_function("window.__V46_BRIDGE__ && !document.querySelector('#launch-status')",timeout=45000)
                    state("z.prologueOverlay.setVisible(false);Object.assign(s.tutorial,{welcomed:true,dismissed:true});z.goToHall(7,true);")
                    fire(opener)
                    expect(policy).to_be_disabled()
                    if not mobile:
                        board.scroll_into_view_if_needed()
                        q.screenshot(path=str(out/"04A-Chua-thue-quan-ly.jpg"),type="jpeg",quality=87)
                    fire(panelclose)
                    state("s.stages.dispatch.hasManager=true;s.bufferOut=0;")
                    fire(opener)
                    expect(policy).to_have_text("Chờ gom hàng: Tắt")
                    expect(policy).to_be_enabled()
                    fire(policy)
                    expect(policy).to_have_text("Chờ gom hàng: Bật")
                    assert state("return JSON.parse(localStorage.getItem('logistics_empire_save_v1')).dispatchBatching;")
                    q.wait_for_function("document.querySelector('.dispatch-policy img').naturalWidth===340")
                    # A half-load remains at the bay despite passing the default cutoff.
                    state("s.bufferOut=0;t.phase='loading';t.cargo=2;t.timer=2.7;")
                    wait("s.trucks[0].timer > 3.05 && s.trucks[0].phase==='loading'")
                    expect(board.get_by_text("Chờ gom ·",exact=False)).to_be_visible()
                    if mobile:
                        board.scroll_into_view_if_needed()
                        q.screenshot(path=str(out/"04B-Dang-gom-chuyen-le-mobile.jpg"),type="jpeg",quality=88)
                    # Move only the fixture clock close to the end; the engine, not test code,
                    # makes the departure and settlement.
                    state("t.timer=7.95;")
                    wait("s.trucks[0].phase==='outbound'")
                    assert state("return [t.cargo,t.autoDeparture];")==[2,True]
                    wait("s.totalDelivered===2")
                    # Empty idle timer does not count towards a later batch; a full load takes off immediately.
                    state("t.phase='loading';t.cargo=0;t.timer=6;s.bufferOut=0;")
                    wait("s.trucks[0].timer===0 && s.trucks[0].cargo===0")
                    state("t.cargo=t.capacity;")
                    wait("s.trucks[0].phase==='outbound'")
                    assert state("return [t.cargo,t.autoDeparture];")==[4,True]
                    wait("s.totalDelivered===6")
                    q.reload(wait_until="domcontentloaded")
                    q.wait_for_function("window.__V46_BRIDGE__ && !document.querySelector('#launch-status')",timeout=45000)
                    fire(opener)
                    expect(policy).to_have_text("Chờ gom hàng: Bật")
                    fire(policy)
                    expect(policy).to_have_text("Chờ gom hàng: Tắt")
                    state("s.bufferOut=0;t.phase='loading';t.cargo=1;t.timer=2.22;")
                    wait("s.trucks[0].phase==='outbound'")
                    assert not errors,errors
                    print("PASS", "touch" if mobile else "desktop", "manager gate, toggle, 8s cutoff, full-load bypass, reload, original cutoff",flush=True)
                finally: ctx.close()
            browser.close()
    finally:
        srv.terminate(); srv.wait(timeout=8)
