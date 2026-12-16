"""Run from the game's root after npm ci. CAT_CHROMIUM may pin Chromium."""
import os, socket, subprocess, tempfile, time
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

S = "window.game.scene.getScene('GameScene')"
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    PORT = sock.getsockname()[1]
BASE = f"http://127.0.0.1:{PORT}/"

def run(browser,touch):
    ctx=browser.new_context(viewport={"width":390,"height":844} if touch else {"width":1280,"height":800},
                            has_touch=touch,is_mobile=touch,device_scale_factor=1)
    ctx.route("**/*",lambda route:route.continue_() if route.request.url.startswith((BASE,"blob:","data:")) else route.abort())
    page=ctx.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    def code(snippet):
        return page.evaluate("()=>{ const s="+S+",g=s.roomGrid; "+snippet+"}")
    def wait(snippet):
        page.wait_for_function("()=>{ const s="+S+",g=s.roomGrid; return "+snippet+";}",timeout=16000)
    def hit(x,y):
        b=page.locator("canvas").first.bounding_box()
        xx,yy=b["x"]+b["width"]*x/540,b["y"]+b["height"]*y/960
        (page.touchscreen.tap if touch else page.mouse.click)(xx,yy)
    def setup(n,layout):
        page.evaluate("""({n,layout})=>{
          const s=window.game.scene.getScene('GameScene'),g=s.roomGrid;
          g.saved.inbound=layout;
          s.state.staff.inbound=n;
          s.state.roomSlots={...s.state.roomSlots,in_gate:1,in_rack:1,in_scale:1};
          s.state.stages.inbound.manualCooldown=0;
          s.state.stages.inbound.hasManager=false;
          s.state.customerQueue=s.state.customerQueue.slice(0,1);
          s.state.nextCustomerSpawnSec=120;
          s.custSpawnGap=0;
          for(const r of s.customerRigs){r.id=null;r.served=false;r.leaving=false;r.container.setVisible(false);}
          s.dressing.refresh(s.state);
        }""",{"n":n,"layout":layout})
    def manual():
        p=code("const b=s.beacons.inbound.manualBtn,m=b.getWorldTransformMatrix();return [m.tx,m.ty+1.5*m.d];")
        hit(*p)
    try:
        page.goto(BASE,wait_until="domcontentloaded")
        page.wait_for_function(f"window.game?.scene?.getScene('GameScene')?.roomGrid?.nav && !document.querySelector('#launch-status')",timeout=45000)
        hit(445,765)
        wait("s.getActiveTutorialTarget()?.stepKey==='s1'")
        page.wait_for_timeout(400)
        hit(466,118)
        wait("s.state.tutorial.dismissed")
        page.wait_for_timeout(600)
        if code("return !!s.featureGuideOverlay?.visible;"): hit(270,610)
        wait("s.activeModal==='none' && !s.isGuideBlocking()")
        layout=[{"id":"counter0","x":2,"y":3,"r":2}]
        setup(1,layout)
        assert code("return g.nav.desks.length===0 && g.receiveStatus()==='blocked';")
        before=code("return [s.state.bufferIn,s.state.customerQueue[0].id,s.state.stats.customersServed||0];")
        manual()
        assert code("return [s.state.bufferIn,s.state.customerQueue[0].id,s.state.stats.customersServed||0];")==before
        code("s.state.stages.inbound.hasManager=true;")
        page.wait_for_timeout(600)
        assert code("return [s.state.bufferIn,s.state.customerQueue[0].id,s.state.stats.customersServed||0];")==before
        setup(2,layout)
        assert code("return g.nav.desks.map(d=>d.id);")==["counter1"]
        wait("s.customerRigs.some(r=>r.id===s.state.customerQueue[0].id && r.navPath?.length>2)")
        entry=code("return s.state.customerQueue[0].id;")
        ingress=code("const r=s.customerRigs.find(r=>r.id===s.state.customerQueue[0].id);return r.navPath;")
        assert len(ingress)>3 and ingress[0]=={"x":1,"y":7} and ingress[-1]=={"x":5,"y":3},ingress
        wait("g.receiveStatus()==='' && s.customerRigs.some(r=>r.navDesk==='counter1' && r.id===s.state.customerQueue[0].id)")
        manual()
        wait("(s.state.stats.customersServed||0)>0")
        wait(f"s.customerRigs.some(r=>r.id==='{entry}' && r.leaving && r.navTarget?.startsWith('out:'))")
        wait(f"!s.customerRigs.some(r=>r.id==='{entry}')")
        assert code("return s.state.bufferIn;")>before[0]
        assert not errors,errors
        print("PASS", "touch" if touch else "mouse", "blocked all / manager blocked / second desk / front tile / handoff / exit",flush=True)
    finally: ctx.close()

with tempfile.TemporaryDirectory(prefix="cat-route-") as tmp:
    server=subprocess.Popen(["node","server/index.js"],env=os.environ | {"PORT":str(PORT),"DB_PATH":tmp+"/qa.sqlite"},stdout=subprocess.DEVNULL)
    try:
        for i in range(80):
            try:
                with urlopen(BASE+"api/time",timeout=1) as r:
                    assert r.status==200
                    break
            except OSError:
                if i==79 or server.poll() is not None: raise
                time.sleep(.15)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get("CAT_CHROMIUM"),
                args=["--no-sandbox","--disable-dev-shm-usage","--disable-webgl"])
            run(browser,False)
            run(browser,True)
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)
