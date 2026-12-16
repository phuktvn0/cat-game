"""Exercise the real receiving button; optionally save engine screenshots."""
import os, socket, subprocess, tempfile, time
from urllib.request import urlopen
from pathlib import Path
from playwright.sync_api import sync_playwright
S="window.game.scene.getScene('GameScene')"
with socket.socket() as sock:
    sock.bind(("127.0.0.1",0)); port=sock.getsockname()[1]
base=f"http://127.0.0.1:{port}/"
evidence=Path(os.environ["CAT_EVIDENCE_DIR"]) if os.environ.get("CAT_EVIDENCE_DIR") else None
if evidence: evidence.mkdir(exist_ok=True,parents=True)

def run(browser,mobile,classic):
    ctx=browser.new_context(viewport={"width":390,"height":844} if mobile else {"width":680,"height":1060},
        device_scale_factor=2 if not mobile else 1,is_mobile=mobile,has_touch=mobile)
    ctx.route("**/*",lambda route:route.continue_() if route.request.url.startswith((base,"blob:","data:")) else route.abort())
    page=ctx.new_page()
    errs=[]
    page.on("pageerror",lambda e:errs.append(str(e)))
    scene=page.locator("canvas").first
    tapper=page.touchscreen.tap if mobile else page.mouse.click
    def hit(x,y):
        b=scene.bounding_box()
        tapper(b["x"]+x*b["width"]/540,b["y"]+y*b["height"]/960)
    try:
        page.goto(base+("?art=classic" if classic else ""),wait_until="domcontentloaded")
        page.wait_for_function(f"window.game?.scene?.getScene('GameScene')?.prologueOverlay?.visible && !document.querySelector('#launch-status')",timeout=45000)
        hit(445,765)
        page.wait_for_function(f"{S}.getActiveTutorialTarget()?.stepKey==='s1'")
        page.wait_for_timeout(450)
        result=page.evaluate(f"""()=>{{
          const s={S},t=s.textures,image=k=>t.get(k).getSourceImage();
          return {{
            shopNew:t.exists('shop-white-idle') && t.exists('shop-white-carry'),
            idleMatches:image('cat-inbound-idle')===image(t.exists('shop-white-idle')?'shop-white-idle':'cat-carry'),
            carryMatches:image('cat-inbound-carry')===image(t.exists('shop-white-carry')?'shop-white-carry':'cat-carry'),
            clerk:s.dressing.stations.inbound[0].cat.texture.key,
            sorter:s.dressing.stations.sorting[0].cat.texture.key,
            guestMatches:image('cust-cat-1')===image('cust-regular'),
          }};
        }}""")
        assert result==dict(shopNew=not classic,idleMatches=True,carryMatches=True,clerk="cat-scan" if classic else "shop-white-idle",sorter="cat-gift",guestMatches=True),result
        state=page.evaluate(f"()=>{{const s={S},b=s.beacons.inbound.manualBtn,m=b.getWorldTransformMatrix();return {{pos:[m.tx,m.ty+1.5*m.d],before:s.state.bufferIn}};}}")
        hit(*state["pos"])
        page.wait_for_function(f"{S}.workerRigs.inbound.sprite.texture.key==='cat-inbound-carry'")
        assert page.evaluate(f"{S}.state.bufferIn")>state["before"]
        page.wait_for_function(f"{S}.workerRigs.inbound.sprite.texture.key==='cat-inbound-idle'")
        if not classic:
            # Isolated simulated profile: check all five desks and alternate carriers.
            details=page.evaluate(f"""()=>{{
              const s={S},d=s.dressing;
              s.state.staff.inbound=5;
              s.state.tutorial.dismissed=true;
              s.state.tutorial.welcomed=true;
              d.refresh(s.state);
              s.goToHall(9,true);
              return {{
                desks:d.stations.inbound.filter(i=>i.cat.visible).map(i=>i.cat.texture.key),
                shuttles:d.shuttles.inbound.filter(i=>i.root.visible).map(i=>i.cat.texture.key),
                extraCats:s.extraWorkers.inbound.map(i=>i.sprite.texture.key),
                sort:d.stations.sorting.filter(i=>i.cat.visible).map(i=>i.cat.texture.key),
              }};
            }}""")
            assert details["desks"]==["shop-white-idle"]*5 and details["sort"]==["cat-gift"],details
            assert details["shuttles"] and all(k.startswith("shop-white-") for k in details["shuttles"]),details
            assert details["extraCats"] and all(k=="shop-white-carry" for k in details["extraCats"]),details
            if evidence and not mobile:
                page.wait_for_timeout(350)
                if page.evaluate(f"{S}.featureGuideOverlay?.visible"):
                    page.evaluate(f"{S}.dismissFeatureGuide()")
                page.wait_for_function(f"!{S}.featureGuideOverlay?.visible && !{S}.decorCelebration.isOpen")
                scene.screenshot(path=str(evidence/"01-Meo-trang-tai-Cua-Hang.jpg"),type="jpeg",quality=95)
                # Photograph the carry pose under normal lighting, not the
                # dimmed in-game tutorial. Keep this test guest isolated.
                page.evaluate(f"{S}.state.customerQueue=[]; {S}.state.nextCustomerSpawnSec=30; {S}.state.stages.inbound.manualCooldown=0;")
                button=page.evaluate(f"()=>{{const b={S}.beacons.inbound.manualBtn,m=b.getWorldTransformMatrix();return [m.tx,m.ty+1.5*m.d];}}")
                hit(*button)
                page.wait_for_function(f"{S}.workerRigs.inbound.sprite.texture.key==='cat-inbound-carry'")
                scene.screenshot(path=str(evidence/"02-Meo-trang-be-kien.jpg"),type="jpeg",quality=95)

        assert not errs,errs
        print("PASS","classic" if classic else "Blender","touch" if mobile else "mouse",result,flush=True)
    finally: ctx.close()

with tempfile.TemporaryDirectory(prefix="cat-white-") as tmp:
    server=subprocess.Popen(["node","server/index.js"],env=os.environ|{"PORT":str(port),"DB_PATH":tmp+"/qa.sqlite"},stdout=subprocess.DEVNULL)
    try:
        for i in range(90):
            try:
                with urlopen(base+"api/time",timeout=1) as r:
                    assert r.status==200
                    break
            except OSError:
                if i==89 or server.poll() is not None: raise
                time.sleep(.15)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get("CAT_CHROMIUM"),
              args=["--no-sandbox","--disable-dev-shm-usage","--disable-webgl"])
            for mobile,classic in [(False,False),(True,False),(False,True)]:
                run(browser,mobile,classic)
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)
