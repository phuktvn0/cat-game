"""Independent pointer and save regression (npm ci, Playwright and Chromium required)."""
import os, socket, tempfile, subprocess, time
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

with socket.socket() as sock:
    sock.bind(("127.0.0.1",0));PORT=sock.getsockname()[1]
BASE=f"http://127.0.0.1:{PORT}/"
tmp=tempfile.TemporaryDirectory(prefix="cataudit-")
server=subprocess.Popen(["node","server/index.js"],env=os.environ|{"PORT":str(PORT),"DB_PATH":tmp.name+"/qa.sqlite"},stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)

S="game.scene.getScene('GameScene')"
JS_STATE="""() => {
 const s=game.scene.getScene('GameScene'), z=s.state;
 return {view:s.currentHall,active:s.activeModal, guide:s.getActiveTutorialTarget()?.stepKey, story:s.prologueOverlay.visible, bufferIn:z.bufferIn, bufferOut:z.bufferOut, trips:z.trucks, cash:z.cash, delivered:z.totalDelivered, tutorial:z.tutorial, fault: s.storageNotice};
}"""

def assets(page, classic):
    page.wait_for_function(f"window.game?.scene?.getScene('GameScene')?.textures?.exists('hall-drone_hub-3')",timeout=20000)
    # The first streamed hall can exist before the equipment at the end of the same queue.
    page.wait_for_function(f"""() => {{
      const scene={S};
      return Object.keys(window.CAT_GAME_BLENDER_ART).every(path =>
        scene.textures.exists(path.split('/').at(-1).split('.')[0]));
    }}""",timeout=45000)
    result=page.evaluate("""async ({classic}) => {
      const s=game.scene.getScene('GameScene');
      function img(key){
        if(!s.textures.exists(key)) return null;
        const texture=s.textures.get(key).getSourceImage();
        return {src: texture.currentSrc || texture.src, width: texture.naturalWidth || texture.width, height: texture.naturalHeight || texture.height};
      }
      const digest=async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(i=>i.toString(16).padStart(2,'0')).join('');
      const pixels=async (im,w,h) => {
        const c=document.createElement('canvas'); c.width=w;c.height=h;
        const ctx=c.getContext('2d');ctx.drawImage(im,0,0);
        return digest(ctx.getImageData(0,0,w,h).data);
      };
      const bundle=await (await fetch('js/assets-bundle.js')).text();
      const originals=JSON.parse(bundle.split('const entries=')[1].split('; const loaded=')[0]);
      const tests=await Promise.all(Object.entries(window.CAT_GAME_BLENDER_ART).map(async ([key,path])=>{
        const response=await fetch(path);
        const blob=await response.blob(), bitmap=new Image();
        const checkURL=URL.createObjectURL(blob); bitmap.src=checkURL; await bitmap.decode();
        const [w,h]=[bitmap.naturalWidth,bitmap.naturalHeight];
        const textureKey=key.split('/').at(-1).split('.')[0];
        let actual=img(textureKey), expected = new URL(path,location.href).href;
        const actualPixels=actual? await pixels(s.textures.get(textureKey).getSourceImage(),w,h) : '';
        const oldBytes=Uint8Array.from(atob(originals[key][1]),c=>c.charCodeAt(0));
        const oldURL=URL.createObjectURL(new Blob([oldBytes],{type:originals[key][0]}));
        const oldImage=new Image(); oldImage.src=oldURL; await oldImage.decode();
        const isNew=actualPixels===await pixels(bitmap,w,h);
        const isOriginal=actualPixels===await pixels(oldImage,w,h);
        URL.revokeObjectURL(checkURL); URL.revokeObjectURL(oldURL);
        return {key, http:response.status, type:response.headers.get('content-type'), dim:[w,h],
          src:actual?.src, loaded: !actual ? null : classic ? isOriginal && !isNew : isNew && !isOriginal, actualDim:actual&&[actual.width,actual.height]};
      }));
      return {tests, unaffected:{'cust-regular':img('cust-regular'), 'guide-avatar':img('guide-avatar')},
        alias:['cat-inbound-idle','cat-inbound-carry','cat-sort-idle','cat-dispatch-idle'].map((k,i)=>[k,img(k)?.src===img([classic?'cat-carry':'shop-white-idle',classic?'cat-carry':'shop-white-carry','cat-gift','cat-cart'][i])?.src]),
        onscreen:Object.fromEntries(Object.entries(s.hallImgs).map(([k,v])=>[k,img(v.texture.key)]))};
    }""", {"classic":classic})
    assert result['tests'], 'manifest empty'
    bad=[x for x in result['tests'] if x['http']!=200 or x['type']!='image/webp' or x['loaded'] is not True or x['dim']!=x['actualDim']]
    assert not bad,bad
    assert all(x['src'].startswith('blob:') for x in result['unaffected'].values())
    assert all(x[1] for x in result['alias']),result['alias']
    print("Textures", "classic" if classic else "new", len(result['tests']),"default fallbacks",list(result['unaffected']),"inbound",result['onscreen']['inbound'],flush=True)

def click_xy(page,x,y,mobile=False):
    b=page.locator('canvas').bounding_box()
    if mobile: page.touchscreen.tap(b['x']+x*b['width']/540, b['y']+y*b['height']/960)
    else: page.mouse.click(b['x']+x*b['width']/540, b['y']+y*b['height']/960)

def state(page): return page.evaluate(JS_STATE)

def click_button(page,stage,mobile,off=(0,0)):
    xy=page.evaluate("""stage=> {
      const s=game.scene.getScene('GameScene');
      const b=s.beacons[stage].manualBtn; const m=b.getWorldTransformMatrix();
      return [m.tx,m.ty+1.5*m.d];
    }""",stage)
    click_xy(page,xy[0]+off[0], xy[1]+off[1],mobile)

def ready(page,url):
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function(f"window.game?.scene?.getScene('GameScene')?.prologueOverlay && !!window.__V46_BRIDGE__",timeout=30000)
    page.wait_for_function("!document.querySelector('#launch-status')",timeout=30000)

def floor_up(page,mobile,target):
    if mobile:
        b=page.locator('canvas').bounding_box()
        p=lambda x,y:{'x':b['x']+b['width']*x/540,'y':b['y']+b['height']*y/960}
        client=page.context.new_cdp_session(page)
        client.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[p(230,425)]})
        for y in [445,485,530,570]:
            client.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[p(230,y)]})
        client.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        client.detach()
    else:
        b=page.locator('canvas').bounding_box()
        page.mouse.move(b['x']+b['width']*.5, b['y']+b['height']*.43)
        page.mouse.wheel(0,-140)
    page.wait_for_function(f"{S}.currentHall === {target}",timeout=5000)
    page.wait_for_timeout(480)

try:
    for i in range(60):
        try:
            with urlopen(BASE+'api/time',timeout=2) as f: assert f.status==200
            break
        except OSError:
            if server.poll() is not None: raise RuntimeError(server.stderr.read().decode())
            if i==59: raise
            time.sleep(.15)
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.environ.get("CAT_CHROMIUM"),args=['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for mobile in (False, True):
            title='mobile' if mobile else 'desktop'
            c=b.new_context(viewport={'width':390 if mobile else 1280,'height':844 if mobile else 760},has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
            c.route('**/*', lambda r: r.continue_() if r.request.url.startswith((BASE,'blob:','data:')) else r.abort())
            q=c.new_page(); errors=[]
            q.on('pageerror',lambda er: errors.append(str(er)))
            ready(q,BASE)
            assert state(q)['story'],state(q)
            assets(q,False)
            click_xy(q,445,765,mobile)
            q.wait_for_function(f"{S}.getActiveTutorialTarget()?.stepKey==='s1'",timeout=5000)
            before=state(q)
            click_button(q,'inbound',mobile,(-155,0))
            q.wait_for_timeout(220)
            wrong=state(q)
            assert (wrong['bufferIn'], wrong['guide'])==(before['bufferIn'],'s1'),(before,wrong)
            click_button(q,'inbound',mobile)
            q.wait_for_function(f"{S}.state.bufferIn>{before['bufferIn']}",timeout=5000)
            right=state(q)
            print(title,'wrong click left',wrong['bufferIn'],'right received',right['bufferIn'],flush=True)
            for _ in range(18):
                if state(q)['guide']!='s1': break
                q.wait_for_function(f"{S}.state.stages.inbound.manualCooldown <= 0", timeout=5000)
                click_button(q,'inbound',mobile)
                q.wait_for_timeout(140)
            print(title,'after receive batch',state(q),flush=True)
            q.wait_for_function(f"{S}.getActiveTutorialTarget()?.stepKey==='s2_swipe'",timeout=4500)
            floor_up(q,mobile,8)
            click_button(q,'sorting',mobile)
            q.wait_for_function(f"{S}.getActiveTutorialTarget()?.stepKey==='s3_swipe'",timeout=4500)
            floor_up(q,mobile,7)
            before_dispatch=state(q)
            click_button(q,'dispatch',mobile)
            q.wait_for_function(f"{S}.state.tutorial.manualDispatch",timeout=4500)
            shipped=state(q)
            assert shipped['bufferOut']<before_dispatch['bufferOut'],(shipped,before_dispatch)
            q.wait_for_function(f"{S}.state.totalDelivered > 0",timeout=12000)
            earned=state(q)
            assert earned['cash']>before_dispatch['cash'],(earned,before_dispatch)
            print(title,'delivered',earned['delivered'],'cash',earned['cash'],flush=True)
            old=q.evaluate("""() => JSON.parse(localStorage.getItem('logistics_empire_save_v1'))""")
            assert old['totalDelivered']==earned['delivered'],(old['totalDelivered'],earned['delivered'])
            ready(q,BASE+'?art=classic')
            assets(q,True)
            res=state(q)
            for k in ('cash','delivered','bufferOut','bufferIn'):
                assert res[k]==earned[k],(k,res[k],earned[k])
            assert res['tutorial']==earned['tutorial'],(res['tutorial'],earned['tutorial'])
            ready(q,BASE)
            assets(q,False)
            assert state(q)['delivered']==earned['delivered']
            assert not errors, errors
            print(title,'PASS; browser errors',errors,flush=True)
            c.close()
        b.close()
except Exception:
    try: print(title, 'last state',state(q), 'errors',errors, flush=True)
    except: pass
    raise
finally:
    server.terminate()
    server.wait(timeout=5)
    print(server.stderr.read().decode()[-500:])
    tmp.cleanup()
