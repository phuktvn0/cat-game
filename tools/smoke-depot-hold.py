"""Visit the real game, dispatch via canvas, then inspect the new runtime receipt UI."""
import os, socket, tempfile, subprocess, time
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

with socket.socket() as sock:
    sock.bind(("127.0.0.1",0))
    port=sock.getsockname()[1]
base=f"http://127.0.0.1:{port}/"
out=Path(os.environ.get("CAT_EVIDENCE_DIR","evidence"))
out.mkdir(exist_ok=True,parents=True)
with tempfile.TemporaryDirectory() as tmp:
    server=subprocess.Popen(["node","server/index.js"],stdout=subprocess.DEVNULL,
                           env=os.environ|{"PORT":str(port),"DB_PATH":tmp+"/cat.sqlite"})
    try:
        for n in range(90):
            try:
                with urlopen(base+"api/time",timeout=1) as f:
                    assert f.status==200
                    break
            except OSError:
                if n==89 or server.poll() is not None: raise
                time.sleep(.15)
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.environ.get("CAT_CHROMIUM"),
                args=["--no-sandbox","--disable-dev-shm-usage","--disable-webgl"])
            for mobile in [False,True]:
                ctx=browser.new_context(viewport={"width":390,"height":844} if mobile else {"width":760,"height":1000},
                     has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
                ctx.route("**/*",lambda r:r.continue_() if r.request.url.startswith((base,"data:","blob:")) else r.abort())
                try:
                    page=ctx.new_page()
                    errs=[]
                    page.on("pageerror",lambda e:errs.append(str(e)))
                    page.goto(base,wait_until="domcontentloaded")
                    page.wait_for_function("window.__V46_BRIDGE__ && !document.querySelector('#launch-status')",timeout=45000)
                    page.wait_for_function("!document.querySelector('#journal-open').disabled")
                    page.evaluate("""() => {
                      const z=game.scene.getScene('GameScene');
                      z.prologueOverlay.setVisible(false);
                      Object.assign(z.state.tutorial,{welcomed:true,dismissed:true});
                      z.state.bufferOut=z.state.trucks[0].capacity;
                      z.goToHall(7,true);
                    }""")
                    op=page.locator("#journal-open")
                    def trigger(locator):
                        (locator.tap if mobile else locator.click)()
                    board=page.locator("#journal .dispatch-board")
                    trigger(op)
                    trigger(board.locator("summary"))
                    expect(board.locator("[data-empty-receipts]")).to_be_visible()
                    expect(board.locator("[data-truck-phase=loading]")).to_be_visible()
                    if not mobile:
                        board.scroll_into_view_if_needed()
                    hold=board.locator('[data-action="depot-1"]')
                    trigger(hold)
                    expect(hold).to_have_text("Thả xe")
                    expect(board.get_by_text("Đang giữ tại bãi")).to_be_visible()
                    page.wait_for_function("document.querySelector('.depot-controls img').naturalWidth===288")
                    if mobile:
                        hold.scroll_into_view_if_needed()
                        page.screenshot(path=str(out/"11A-Xe-bi-giu-tai-bai.jpg"),type="jpeg",quality=89)
                    trigger(page.locator("#journal [data-close]"))
                    page.evaluate("""() => {
                      const z=game.scene.getScene('GameScene');
                      for(let i=0;i<12 && z.featureGuideOverlay?.visible;i++) z.dismissFeatureGuide();
                      z.goToHall(7,true);
                    }""")
                    page.wait_for_function("""() => {
                      const z=game.scene.getScene('GameScene');
                      return !z.isGuideBlocking() && z.time.now >= z.suppressTapUntil;
                    }""")
                    page.evaluate("window.scrollTo(0,0)")
                    page.wait_for_timeout(375)
                    modal=page.evaluate("game.scene.getScene('GameScene').activeModal")
                    assert modal=='none', f"Journal interaction leaked to canvas: {modal}"
                    before=page.evaluate("""()=>{const s=window.__V46_BRIDGE__.getState();return [s.cash,s.totalDelivered];}""")
                    xy=page.evaluate("""()=>{
                      const z=game.scene.getScene('GameScene');
                      const m=z.beacons.dispatch.manualBtn.getWorldTransformMatrix();
                      return [m.tx,m.ty+1.5*m.d];
                    }""")
                    b=page.locator("canvas").first.bounding_box()
                    def manual():
                        (page.touchscreen.tap if mobile else page.mouse.click)(b["x"]+xy[0]*b["width"]/540,b["y"]+xy[1]*b["height"]/960)
                    manual()
                    page.wait_for_timeout(250)
                    assert page.evaluate("""()=>{const s=window.__V46_BRIDGE__.getState();
                        return s.trucks[0].phase==='loading' && s.trucks[0].cargo===0 && s.bufferOut===4;
                    }""")
                    trigger(op); trigger(hold)
                    expect(hold).to_have_text("Giữ xe tại bãi")
                    trigger(page.locator("#journal [data-close]"))
                    page.wait_for_timeout(425)
                    manual()
                    try:
                        page.wait_for_function("window.__V46_BRIDGE__.getState().trucks[0].phase==='outbound'",timeout=4000)
                    except Exception:
                        page.screenshot(path=str(out/"02-debug-pointer.jpg"),type="jpeg",quality=85)
                        print(page.evaluate("""()=>{const z=game.scene.getScene('GameScene');return [z.currentHall,z.activeModal,z.isGuideBlocking(),z.lastManualTapAt,z.state.bufferOut,z.beacons.dispatch.manualBtn.visible]}"""),xy,flush=True)
                        raise
                    trigger(op)
                    expect(board.locator("[data-truck-phase=outbound]")).to_be_visible()
                    trigger(hold)
                    expect(board.get_by_text("Giữ khi về bãi")).to_be_visible()
                    if not mobile:
                        board.scroll_into_view_if_needed()
                    expect(board.locator("[data-receipt]")).to_have_count(1,timeout=10000)
                    expect(board.get_by_text("Đang giữ tại bãi")).to_be_visible(timeout=10000)
                    delta_baseline=page.evaluate("window.__V46_BRIDGE__.getState().totalDelivered")
                    # With two bays and an active manager, only the free truck takes the next load.
                    page.evaluate("""()=>{
                        const s=window.__V46_BRIDGE__.getState();
                        s.staff.bays=2;s.stages.dispatch.hasManager=true;
                        s.bufferOut=4;
                        s.trucks[0].cargo=2;
                    }""")
                    page.wait_for_function("""()=>{
                        const s=window.__V46_BRIDGE__.getState();
                        return s.trucks.length===2&&s.trucks[1].phase==='outbound';
                    }""",timeout=18000)
                    assert page.evaluate("""()=>{
                        const s=window.__V46_BRIDGE__.getState();
                        return s.trucks[0].phase==='loading'&&s.trucks[0].cargo===2;
                    }""")
                    if not mobile:
                        hold.scroll_into_view_if_needed()
                        expect(board.locator("[data-truck-phase=outbound]")).to_be_visible()
                        page.screenshot(path=str(out/"11B-Xe-mot-giu-xe-hai-giao.jpg"),type="jpeg",quality=89)
                    page.evaluate("window.__V46_BRIDGE__.getState().staff.bays=1")
                    assert delta_baseline==4
                    actual=page.evaluate("""()=>{
                      const s=window.__V46_BRIDGE__.getState();
                      return [s.cash,s.totalDelivered,...CatDispatchBoard.history(s)];
                    }""")
                    assert actual[0]-before[0]==actual[2]["cash"] and actual[1]-before[1]==actual[2]["cargo"],actual
                    assert actual[2]["full"] and actual[2]["cargo"]==4,actual
                    expect(board.locator("[data-receipt]")).to_contain_text("+$"+str(actual[2]["cash"]))
                    if mobile:
                        board.scroll_into_view_if_needed()
                    page.reload(wait_until="domcontentloaded")
                    page.wait_for_function("window.__V46_BRIDGE__ && !document.querySelector('#launch-status')",timeout=45000)
                    trigger(op)
                    trigger(board.locator("summary"))
                    expect(board.locator("[data-receipt]")).to_have_count(1)
                    assert page.evaluate("CatDispatchBoard.history(window.__V46_BRIDGE__.getState())")==actual[2:]
                    expect(hold).to_have_text("Giữ xe tại bãi")
                    trigger(hold)
                    # Fixture is a valid accepted rush order. The real engine chooses an eligible
                    # truck, consumes the staged parcels, and launches only after release.
                    page.evaluate("""()=>{
                      const s=window.__V46_BRIDGE__.getState();
                      s.stages.dispatch.hasManager=false;s.bufferOut=4;s.trucks[0].cargo=0;
                      s.freightDesk.hold={kind:'rush',area:s.areaIndex,cargo:2,cash:12,
                        duration:6,slot:0,until:s.simTimeSec+25,full:false};
                    }""")
                    page.wait_for_timeout(650)
                    assert page.evaluate("""()=>{
                      const s=window.__V46_BRIDGE__.getState();
                      return s.trucks[0].phase==='loading' && s.bufferOut===4 && !!s.freightDesk.hold;
                    }""")
                    trigger(hold)
                    page.wait_for_function("""()=>{
                      const s=window.__V46_BRIDGE__.getState();
                      return s.trucks[0].phase==='outbound' && s.trucks[0].cargo===2 && s.bufferOut===2 && !s.freightDesk.hold;
                    }""")
                    assert not errs, errs
                    print("PASS", "touch" if mobile else "desktop", actual[2], "held manual, pending hold on return, second truck runs, reload releases",flush=True)
                finally: ctx.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
