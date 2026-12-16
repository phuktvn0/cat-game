"""Integration test, needs npm ci, Python Playwright and Chromium (CAT_CHROMIUM optional)."""
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
SCENE="window.game?.scene?.getScene('GameScene')"
PACK=ROOT/"public/js/blender-art-pack.js"
manifest=json.loads(PACK.read_text().split("Object.freeze(",1)[1].split(");",1)[0])

def run(url, output_dir, chromium):
    errors=[]
    for label, viewport in [("mobile",{"width":390,"height":844}),("desktop",{"width":1200,"height":860})]:
        page=chromium.new_page(viewport=viewport)
        # Isolate third-party advertising and any remote font resources.
        page.route("**/*",lambda req: req.continue_() if req.request.url.startswith((url,"blob:","data:")) else req.abort())
        page.on("pageerror",lambda err: errors.append(str(err)))
        for classic in (False, True):
            requested_assets={}
            def inspect_response(response):
                if "/blender-redesign/" in response.url:
                    requested_assets[response.url]=(response.status,response.headers.get("content-type",""))
            page.on("response",inspect_response)
            page.goto(url+("?art=classic" if classic else ""),wait_until="domcontentloaded")
            page.wait_for_function(SCENE+"?.textures?.exists('hall-sorting-3')",timeout=35000)
            if classic:
                assert not requested_assets, requested_assets
            else:
                page.wait_for_function(f"""() => {{
                  const t={SCENE}.textures;
                  return {json.dumps([Path(k).stem for k in manifest])}.every(key=>t.exists(key));
                }}""",timeout=35000)
                for origin,target in manifest.items():
                    assert requested_assets[url+target][0]==200,url+target
                    assert "image/webp" in requested_assets[url+target][1],requested_assets[url+target]
                # Compare the decoded image Phaser will draw with the file over HTTP.
                compared=page.evaluate(r"""async (pack) => {
                  function pixels(image) {
                    const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;
                    const ctx=c.getContext('2d');ctx.drawImage(image,0,0);
                    return ctx.getImageData(0,0,c.width,c.height).data;
                  }
                  const t=window.game.scene.getScene('GameScene').textures;
                  const tests=await Promise.all(Object.entries(pack).map(async ([key,path])=>{
                    const name=key.split('/').pop().replace(/\.webp$/,'');
                    const src=t.get(name).getSourceImage();
                    const direct=new Image();direct.src=path;await direct.decode();
                    const a=pixels(src), b=pixels(direct);
                    return a.length===b.length&&a.every((x,i)=>x===b[i]);
                  }));
                  return tests.every(Boolean);
                }""",manifest)
                assert compared,"A loaded texture did not match the new file."
            # Audit tier selection on live Phaser scene, using an isolated state and restoring it.
            tiers=page.evaluate("""()=>{
              const s=window.game.scene.getScene('GameScene');
              const keys=[];
              for(const hall of ['inbound','sorting','dispatch']){
                const stage=s.state.stages[hall], old=stage.level;
                for(const test of [9,10,29,30]){
                  stage.level=test;s.redrawWorldTierState(true);keys.push(s.hallImgs[hall].texture.key);
                }
                stage.level=old;
              }
              const order=['cat_lounge','fleet_garage','cold_chain','customs_hq','airport','drone_hub'];
              for (const hall of order) {
                const f=s.state.facilities[hall], old={level:f.level,unlocked:f.unlocked};
                f.unlocked=true;
                for(const test of [4,5,9,10]){f.level=test;s.redrawWorldTierState(true);keys.push(s.hallImgs[hall].texture.key);}
                Object.assign(f,old);
              }
              const power=s.state.powerLevel;
              for(const test of [4,5,9,10]){
                s.state.powerLevel=test;s.redrawWorldTierState(true);keys.push(s.hallImgs.power_plant.texture.key);
              }
              s.state.powerLevel=power;s.redrawWorldTierState(true);
              return keys;
            }""")
            exp=[f"hall-{room}-{tier}" for room in ("inbound","sorting","dispatch","cat_lounge","fleet_garage","cold_chain","customs_hq","airport","drone_hub","power_plant") for tier in (1,2,2,3)]
            assert tiers==exp,tiers
            if output_dir:
                page.evaluate("""() => {
                  const g=window.game.scene.getScene('GameScene');
                  if(g.prologueOverlay?.visible) g.finishPrologue();
                  g.state.tutorial.dismissed = true;
                  g.refreshAllUi();
                }""")
                page.wait_for_timeout(650)
                page.evaluate(f"() => {{ const s={SCENE}; if(s.featureGuideOverlay?.visible) s.dismissFeatureGuide(); }}")
                page.wait_for_timeout(150)
                page.screenshot(path=output_dir/f"{label}-{'classic' if classic else 'blender'}.png")
            page.remove_listener("response",inspect_response)
            print(f"PASS {label} {'classic' if classic else 'Blender'}: {len(requested_assets)} new files and 40 tier selections")
        page.close()
    assert not errors,errors

def main():
    target=os.environ.get("CAT_QA_ARTIFACTS")
    target=Path(target).resolve() if target else None
    if target: target.mkdir(parents=True,exist_ok=True)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0));port=sock.getsockname()[1]
    url=f"http://127.0.0.1:{port}/"
    with tempfile.TemporaryDirectory(prefix="cat-blender-qa-") as tmp:
        env=os.environ|{"PORT":str(port),"DB_PATH":str(Path(tmp)/"qa.sqlite")}
        server=subprocess.Popen(["node","server/index.js"],cwd=ROOT,env=env)
        try:
            for i in range(60):
                try:
                    with urlopen(url+"api/time",timeout=2) as res: assert json.load(res)["serverNow"]>0
                    break
                except OSError:
                    if i==59 or server.poll() is not None:raise
                    time.sleep(.15)
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.environ.get("CAT_CHROMIUM"),args=[
                    "--no-sandbox","--disable-dev-shm-usage","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
                run(url,target,browser)
        finally:
            server.terminate()
            server.wait(timeout=10)

if __name__=="__main__": main()
