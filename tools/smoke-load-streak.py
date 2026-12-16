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
FLOW=Path(os.environ["CAT_FLOW_EVIDENCE_DIR"]) if os.environ.get("CAT_FLOW_EVIDENCE_DIR") else None
if FLOW: FLOW.mkdir(exist_ok=True,parents=True)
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
                    stats=page.locator('#journal [data-tab="4"]')
                    floor=page.locator('#journal [data-tab="0"]')
                    chart=page.locator(".throughput-chart")
                    if True:
                        trigger(stats)
                        streak=page.locator(".load-streak")
                        start=streak.locator('[data-action="toggle-streak"]')
                        expect(streak).to_have_attribute("data-streak-current","off")
                        page.wait_for_function("document.querySelector('.load-streak img').naturalWidth===280")
                        if not mobile: page.screenshot(path=str(out/"27A-Chua-bat-thu-thach.jpg"),type="jpeg",quality=89)
                        trigger(start)
                        expect(streak).to_have_attribute("data-streak-current","0")
                        expect(chart.locator("[data-flow-total]")).to_have_attribute("data-flow-total","0")
                        expect(chart.locator("li")).to_have_count(6)
                        page.wait_for_function("document.querySelector('.throughput-chart img').naturalWidth===340")
                        trigger(floor)
                    trigger(board.locator("summary"))
                    expect(board.locator("[data-empty-receipts]")).to_be_visible()
                    expect(board.locator("[data-truck-phase=loading]")).to_be_visible()
                    if not mobile:
                        board.scroll_into_view_if_needed()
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
                    assert page.evaluate("game.scene.getScene('GameScene').activeModal")=='none', "Journal interaction leaked to canvas"
                    before=page.evaluate("""()=>{const s=window.__V46_BRIDGE__.getState();return [s.cash,s.totalDelivered];}""")
                    xy=page.evaluate("""()=>{
                      const z=game.scene.getScene('GameScene');
                      const m=z.beacons.dispatch.manualBtn.getWorldTransformMatrix();
                      return [m.tx,m.ty+1.5*m.d];
                    }""")
                    b=page.locator("canvas").first.bounding_box()
                    (page.touchscreen.tap if mobile else page.mouse.click)(b["x"]+xy[0]*b["width"]/540,b["y"]+xy[1]*b["height"]/960)
                    try:
                        page.wait_for_function("window.__V46_BRIDGE__.getState().trucks[0].phase==='outbound'",timeout=4000)
                    except Exception:
                        page.screenshot(path=str(out/"02-debug-pointer.jpg"),type="jpeg",quality=85)
                        print(page.evaluate("""()=>{const z=game.scene.getScene('GameScene');return [z.currentHall,z.activeModal,z.isGuideBlocking(),z.lastManualTapAt,z.state.bufferOut,z.beacons.dispatch.manualBtn.visible]}"""),xy,flush=True)
                        raise
                    trigger(op)
                    expect(board.locator("[data-truck-phase=outbound]")).to_be_visible()
                    if not mobile:
                        board.scroll_into_view_if_needed()
                    expect(board.locator("[data-receipt]")).to_have_count(1,timeout=10000)
                    actual=page.evaluate("""()=>{
                      const s=window.__V46_BRIDGE__.getState();
                      return [s.cash,s.totalDelivered,...CatDispatchBoard.history(s)];
                    }""")
                    assert actual[0]-before[0]==actual[2]["cash"] and actual[1]-before[1]==actual[2]["cargo"],actual
                    assert actual[2]["full"] and actual[2]["cargo"]==4,actual
                    expect(board.locator("[data-receipt]")).to_contain_text("+$"+str(actual[2]["cash"]))
                    if mobile:
                        board.scroll_into_view_if_needed()
                    if FLOW:
                        trigger(stats)
                        expect(chart.locator("[data-flow-total]")).to_have_attribute("data-flow-total","4")
                        expect(chart.locator("li").last).to_have_attribute("data-flow-count","4")
                        page.evaluate("window.__V46_BRIDGE__.getState().simTimeSec+=61")
                        expect(chart.locator("[data-flow-empty]")).to_be_visible()
                    trigger(stats)
                    expect(streak).to_have_attribute("data-streak-current","1")
                    page.evaluate("""()=>{
                      const s=window.__V46_BRIDGE__.getState();
                      CatDispatchBoard.record(s,[{truckId:2,cargo:1,cash:5,ftl:false}]);
                    }""")
                    expect(streak).to_have_attribute("data-streak-current","0")
                    expect(streak).to_have_attribute("data-streak-best","1")
                    page.evaluate("""()=>{
                      const s=window.__V46_BRIDGE__.getState();
                      CatDispatchBoard.record(s,Array.from({length:3},()=>({truckId:3,cargo:4,cash:23,ftl:true})));
                    }""")
                    expect(streak.locator("[data-streak-status]")).to_contain_text("Đạt")
                    if mobile:
                        start.scroll_into_view_if_needed()
                        page.screenshot(path=str(out/"27B-Dat-chuoi-ba-xe-day.jpg"),type="jpeg",quality=89)
                    assert page.evaluate("window.__V46_BRIDGE__.getState().cash")==actual[0]
                    trigger(start);expect(streak).to_have_attribute("data-streak-current","off")
                    page.reload(wait_until="domcontentloaded")
                    page.wait_for_function("window.__V46_BRIDGE__ && !document.querySelector('#launch-status')",timeout=45000)
                    trigger(op)
                    trigger(board.locator("summary"))
                    expect(board.locator("[data-receipt]")).to_have_count(1)
                    assert page.evaluate("CatDispatchBoard.history(window.__V46_BRIDGE__.getState())")==actual[2:]
                    trigger(stats)
                    expect(streak).to_have_attribute("data-streak-current","off")
                    if FLOW:
                        trigger(stats)
                        expect(chart.locator("[data-flow-total]")).to_have_attribute("data-flow-total","0")
                    assert not errs, errs
                    print("PASS", "touch" if mobile else "desktop", actual[2], "streak increments, partial resets, best three, no bonus",flush=True)
                finally: ctx.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
