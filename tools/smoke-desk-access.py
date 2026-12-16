"""Run from the game's root after npm ci. CAT_CHROMIUM may pin Chromium."""
import os, socket, subprocess, tempfile, time, struct
from urllib.request import urlopen
from pathlib import Path
from playwright.sync_api import sync_playwright

S = "window.game.scene.getScene('GameScene')"
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    PORT = sock.getsockname()[1]
BASE = f"http://127.0.0.1:{PORT}/"
EVIDENCE = Path(os.environ["CAT_ROUTE_EVIDENCE_DIR"]) if os.environ.get("CAT_ROUTE_EVIDENCE_DIR") else None
if EVIDENCE: EVIDENCE.mkdir(parents=True,exist_ok=True)
PHOTO = Path(os.environ["CAT_PHOTO_EVIDENCE_DIR"]) if os.environ.get("CAT_PHOTO_EVIDENCE_DIR") else None
if PHOTO: PHOTO.mkdir(parents=True,exist_ok=True)
HISTORY=Path(os.environ["CAT_LAYOUT_HISTORY_DIR"]) if os.environ.get("CAT_LAYOUT_HISTORY_DIR") else None
if HISTORY: HISTORY.mkdir(parents=True,exist_ok=True)

STAMP=Path(os.environ["CAT_STAMP_EVIDENCE_DIR"]) if os.environ.get("CAT_STAMP_EVIDENCE_DIR") else None
if STAMP: STAMP.mkdir(parents=True,exist_ok=True)

DEFAULT=Path(os.environ["CAT_DEFAULT_EVIDENCE_DIR"]) if os.environ.get("CAT_DEFAULT_EVIDENCE_DIR") else None
if DEFAULT: DEFAULT.mkdir(parents=True,exist_ok=True)

FUTURE=Path(os.environ["CAT_FUTURE_EVIDENCE_DIR"]) if os.environ.get("CAT_FUTURE_EVIDENCE_DIR") else None
if FUTURE: FUTURE.mkdir(parents=True,exist_ok=True)

COMPARE=Path(os.environ["CAT_COMPARE_EVIDENCE_DIR"]) if os.environ.get("CAT_COMPARE_EVIDENCE_DIR") else None
if COMPARE: COMPARE.mkdir(parents=True,exist_ok=True)

XFER=Path(os.environ["CAT_XFER_EVIDENCE_DIR"]) if os.environ.get("CAT_XFER_EVIDENCE_DIR") else None
if XFER: XFER.mkdir(parents=True,exist_ok=True)

SHORT=Path(os.environ["CAT_SHORT_EVIDENCE_DIR"]) if os.environ.get("CAT_SHORT_EVIDENCE_DIR") else None
if SHORT: SHORT.mkdir(parents=True,exist_ok=True)

def run(browser,touch):
    ctx=browser.new_context(viewport={"width":390,"height":844} if touch else {"width":1280,"height":800},
                            has_touch=touch,is_mobile=touch,device_scale_factor=1,accept_downloads=True)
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
    tap=page.touchscreen.tap if touch else page.mouse.click
    def press(name):
        el=page.locator("#cat-layout-"+name)
        el.tap(timeout=5000) if touch else el.click(timeout=5000)
    def tile(x,y):
        xy=code(f"return g.toScreen({x},{y});")
        tap(xy["x"],xy["y"])
    def read_save():
        return code("return localStorage.getItem('cat-grid-v1:inbound');")
    def photo(room="inbound"):
        saved=read_save()
        button=page.locator("#cat-layout-photo")
        assert button.is_enabled()
        page.wait_for_function("document.querySelector('#cat-layout-photo img').naturalWidth===300")
        with page.expect_download() as response:
            press("photo")
        d=response.value
        assert d.failure() is None
        assert d.suggested_filename=="Cat-Logistics-"+room+".png"
        png=Path(d.path()).read_bytes()
        assert png[:8]==b"\x89PNG\r\n\x1a\n" and struct.unpack(">II",png[16:24])==(760,744)
        assert read_save()==saved
        assert "Ảnh PNG đã sẵn sàng" in page.locator("#cat-layout-status").inner_text()
        if PHOTO:
            if room=="inbound" and not touch:
                d.save_as(PHOTO/"05B-Anh-bo-tri-xuat-tu-game.png")
                page.screenshot(path=str(PHOTO/"05A-Da-xuat-PNG-trong-game.jpg"),type="jpeg",quality=88)
            elif room=="sorting" and touch:
                page.screenshot(path=str(PHOTO/"05C-Xuat-anh-Kho-Hang-mobile.jpg"),type="jpeg",quality=88)
        return png
    def assert_closed_path(desk,old):
        text=page.locator("#cat-layout-status")
        assert f"Bàn {desk}" in text.inner_text() and "khách không tới được" in text.inner_text(), text.inner_text()
        assert page.locator("#cat-layout-save").is_disabled()
        assert page.locator("#cat-layout-photo").is_disabled()
        assert page.locator("#cat-layout-tiles .bad").count()>=1
        assert code("return g.save();") is False, "direct save must also validate"
        assert read_save()==old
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
        code("""s.state.staff.inbound=2;
          s.firstLossLeft=999;s.state.customers=[];
          s.state.roomSlots={...s.state.roomSlots,in_gate:1,in_rack:1,in_scale:1};
          s.dressing.refresh(s.state);""")
        press("open")
        assert page.locator("#cat-layout-undo").is_disabled()
        assert page.locator("#cat-layout-redo").is_disabled()
        if SHORT:
            old=read_save()
            suggest=page.locator("#cat-layout-suggest")
            page.wait_for_function("document.querySelector('#cat-layout-suggest img').naturalWidth===280")
            page.locator("#cat-layout-list").select_option("in_scale")
            assert suggest.is_hidden()
            page.locator("#cat-layout-list").select_option("counter0")
            press("path-toggle");tile(2,3);press("rotate");press("rotate")
            assert code("return g.deskAccessIssues().length;")==1
            before=code("return JSON.stringify(g.items);")
            length=code("return g.undoSteps.length;")
            if touch: page.screenshot(path=str(SHORT/"24A-Ban-tac-loi-truoc-goi-y.jpg"),type="jpeg",quality=89)
            press("suggest")
            assert code("return g.deskAccessIssues().length;")==0
            assert code("return g.undoSteps.length;")==length+1
            assert "Đã gợi ý lối" in page.locator("#cat-layout-status").inner_text()
            assert page.locator('.cat-actual-route[data-desk="counter0"]').count()==1
            assert read_save()==old
            if not touch: page.screenshot(path=str(SHORT/"24B-Da-goi-y-loi-ngan-hon.jpg"),type="jpeg",quality=89)
            ready=code("return JSON.stringify(g.items);")
            assert ready!=before
            press("suggest")
            assert code("return JSON.stringify(g.items);")==ready
            assert "Không tìm được lối ngắn hơn" in page.locator("#cat-layout-status").inner_text()
            press("undo")
            assert code("return JSON.stringify(g.items);")==before
            assert read_save()==old
            press("path-toggle");press("cancel");press("open")
        if XFER:
            import json
            old_layout=read_save()
            pane=page.locator("#cat-layout-code-pane")
            txt=page.locator("#cat-layout-code-text")
            page.wait_for_function("document.querySelector('#cat-layout-code-open img').naturalWidth===280")
            press("code-open")
            initial=txt.input_value()
            unpack=json.loads(initial)
            assert unpack["v"]==1 and unpack["room"]=="inbound"
            press("code-select")
            assert txt.evaluate("(el)=>el.selectionEnd-el.selectionStart")==len(initial)
            txt.fill(initial.replace('"inbound"','"sorting"',1))
            press("code-import")
            assert pane.is_visible()
            assert "Mã không hợp lệ" in page.locator("#cat-layout-code-status").inner_text()
            if touch: page.screenshot(path=str(XFER/"22A-Tu-choi-ma-khac-phong.jpg"),type="jpeg",quality=89)
            assert read_save()==old_layout
            if touch: press("code-close")
            else: page.keyboard.press("Escape")
            assert pane.is_hidden()
            assert page.locator("#cat-layout-edit").is_visible()
            tile(2,3)
            assert code("return g.items[0].x;")==2
            press("code-open")
            assert txt.input_value()!=initial
            txt.fill(initial)
            press("code-import")
            assert pane.is_hidden()
            assert code("return [g.items[0].x,g.items[0].y,g.items[0].r];")==[3,4,0]
            assert read_save()==old_layout
            if not touch: page.screenshot(path=str(XFER/"22B-Da-nap-ma-khong-thay-ban-luu.jpg"),type="jpeg",quality=89)
            press("undo")
            assert code("return [g.items[0].x,g.items[0].y,g.items[0].r];")==[2,3,0]
            press("cancel");press("open")
        if FUTURE:
            future=page.locator("#cat-layout-future-toggle")
            status=page.locator("#cat-layout-future-status")
            assert future.get_attribute("aria-pressed")=="false"
            assert status.is_hidden()
            original=read_save()
            page.wait_for_function("document.querySelector('#cat-layout-future-toggle img').naturalWidth===260")
            press("future-toggle")
            assert page.locator('.cat-future-route[data-desk="counter2"]').count()==1
            assert "Bàn 3 dự kiến có lối" in status.inner_text()
            assert page.locator(".cat-actual-route").count()==0
            if not touch: page.screenshot(path=str(FUTURE/"16A-Lo-du-kien-ban-ke-tiep.jpg"),type="jpeg",quality=89)
            trial=code("""const d=g.nextDesk(), idx=g.items.indexOf(d), model=window.CatRoomGrid;
               try {
                 for(let r=0;r<4;r++)for(let y=1;y<9;y++)for(let x=1;x<9;x++){
                   const old=[...g.items];old[idx]=d;
                   const same=x===d.x&&y===d.y;
                   if (!same && old.some(it=>model.cells(it).some(c=>!c.role&&c.x===x&&c.y===y))) continue;
                   const ghost=model.slot(d.id,x,y,r);
                   g.items[idx]=ghost;
                   if (g.isValid(ghost)&&!g.deskAccessIssues().length&&g.futureNav().inaccessible.length) return {x,y,r,same,turns:(r-d.r+4)%4};
                 }
               } finally {g.items[idx]=d;}
               return null;""")
            assert trial
            page.locator("#cat-layout-list").select_option("counter2")
            if not trial["same"]: tile(trial["x"],trial["y"])
            for _ in range(trial["turns"]): press("rotate")
            assert code("return [g.nextDesk().x,g.nextDesk().y,g.nextDesk().r];")==[trial["x"],trial["y"],trial["r"]],trial
            assert status.get_attribute("data-blocked")=="true"
            assert "sẽ mất lối" in status.inner_text()
            assert page.locator("#cat-layout-save").is_enabled()
            assert read_save()==original
            if touch: page.screenshot(path=str(FUTURE/"16B-Canh-bao-tac-loi-tuong-lai.jpg"),type="jpeg",quality=89)
            press("cancel");press("open")
            assert future.get_attribute("aria-pressed")=="false"
            assert read_save()==original

        if DEFAULT:
            button=page.locator("#cat-layout-restore-default")
            assert button.is_disabled()
            page.wait_for_function("document.querySelector('#cat-layout-restore-default img').naturalWidth===240")
            assert code("return g.restoreDefault();") is False
            assert code("return g.undoSteps.length;")==0
            if touch: page.screenshot(path=str(DEFAULT/"12A-Da-mac-dinh-khong-can-doi.jpg"),type="jpeg",quality=89)
        toggle=page.locator("#cat-layout-path-toggle")
        assert toggle.get_attribute("aria-pressed")=="false"
        assert page.locator(".cat-actual-route").count()==0
        press("path-toggle")
        assert toggle.get_attribute("aria-pressed")=="true"
        assert code("""const n=g.draftNav(), svg=document.querySelectorAll('.cat-actual-route');
          return svg.length === 2 && [...svg].every(group => {
            const d=n.desks.find(d=>d.id===group.dataset.desk);
            const room=window.CatRoomGrid;
            const path=n.path(n.door,d.face);
            const points=path.map(t=>{const p=room.project(t.x,t.y);return p.x+','+p.y;}).join(' ');
            return points===group.querySelector('.route-track').getAttribute('points') &&
              group.dataset.steps===String(path.length-1);
          });""")
        assert page.evaluate("""async () => {
          const im=new Image();
          im.src=document.querySelector('.cat-route-entrance').getAttribute('href');
          await im.decode(); return im.naturalWidth===360;
        }""")
        if EVIDENCE and not touch: page.screenshot(path=str(EVIDENCE/"03A-Hai-ban-co-loi.jpg"),type="jpeg",quality=88)
        press("path-toggle")
        assert page.locator(".cat-actual-route").count()==0
        press("path-toggle")
        press("save")
        old=read_save()
        assert old
        press("open")
        pristine=photo() if os.environ.get("CAT_PHOTO_EVIDENCE_DIR") else None
        if STAMP:
            assert page.locator("#cat-layout-stamp-load").is_disabled()
            page.wait_for_function("document.querySelector('#cat-layout-stamp-save img').naturalWidth===260")
            press("stamp-save")
            assert page.locator("#cat-layout-stamp-load").is_enabled()
            original_stamp=code("return localStorage.getItem('cat-grid-stamp-v1:inbound');")
            assert original_stamp==old
            assert read_save()==old
        tile(2,3)
        press("rotate")
        press("rotate")
        assert code("return g.deskAccessIssues().map(d=>d.id);")==["counter0"]
        assert_closed_path(1,old)
        if COMPARE:
            page.wait_for_function("document.querySelector('#cat-layout-compare img').naturalWidth===270")
            before=code("return JSON.stringify([g.items,g.undoSteps,g.redoSteps]);")
            if touch: page.screenshot(path=str(COMPARE/"20A-Ban-nhap-dang-tac-loi.jpg"),type="jpeg",quality=89)
            press("compare")
            assert page.locator("#cat-layout-compare").get_attribute("aria-pressed")=="true"
            assert "Đang xem bố trí đang dùng" in page.locator("#cat-layout-status").inner_text()
            assert page.locator('[data-live-item="counter0"]').count()==1
            assert code("""const C=window.CatRoomGrid,p=C.center(g.live.inbound.find(it=>it.id==='counter0'));
              return +document.querySelector('[data-live-item="counter0"]').getAttribute('x')===p.x-64;""")
            for control in ["save","photo","rotate","undo","redo","stamp-save","restore-default"]:
                assert page.locator("#cat-layout-"+control).is_disabled()
            assert code("return g.save();") is False
            tile(4,5)
            page.keyboard.press("r")
            assert read_save()==old
            assert code("return JSON.stringify([g.items,g.undoSteps,g.redoSteps]);")==before
            if not touch: page.screenshot(path=str(COMPARE/"20B-Bo-tri-dang-dung-chi-xem.jpg"),type="jpeg",quality=89)
            press("compare")
            assert code("return JSON.stringify([g.items,g.undoSteps,g.redoSteps]);")==before
            assert page.locator('[data-live-item="counter0"]').count()==0
            assert_closed_path(1,old)
        if STAMP:
            assert page.locator("#cat-layout-stamp-save").is_disabled()
            assert code("return g.saveStamp();") is False
            assert code("return localStorage.getItem('cat-grid-stamp-v1:inbound');")==original_stamp
            if touch: page.screenshot(path=str(STAMP/"09A-Khong-luu-mau-tac-loi-mobile.jpg"),type="jpeg",quality=89)
        if HISTORY:
            assert page.locator("#cat-layout-undo").is_enabled()
            assert page.locator("#cat-layout-redo").is_disabled()
            if touch: page.screenshot(path=str(HISTORY/"06A-Bi-chan-truoc-hoan-tac-mobile.jpg"),type="jpeg",quality=89)
            if touch: press("undo")
            else: page.keyboard.press("Control+z")
            assert code("return g.deskAccessIssues().length;")==0
            assert page.locator("#cat-layout-save").is_enabled()
            if touch: page.screenshot(path=str(HISTORY/"06B-Hoan-tac-khoi-phuc-loi-mobile.jpg"),type="jpeg",quality=89)
            assert code("const d=g.items.find(i=>i.id==='counter0');return [d.x,d.y,d.r];")==[2,3,1]
            if touch: press("redo")
            else: page.keyboard.press("Control+y")
            assert_closed_path(1,old)
            press("undo")
            press("rotate")
            assert page.locator("#cat-layout-redo").is_disabled()
            assert_closed_path(1,old)
        assert page.locator(".cat-actual-route").count()==1
        assert page.locator('.blocked-route[data-desk="counter0"]').text_content()=="×1"
        if EVIDENCE and touch: page.screenshot(path=str(EVIDENCE/"03B-Ban-mot-tac-loi-mobile.jpg"),type="jpeg",quality=88)
        # The other blocked direction must also fail; rotating to the original
        # facing opens the route at the new position. Persist and reopen.
        press("rotate")
        assert_closed_path(1,old)
        press("rotate")
        assert code("return g.deskAccessIssues().length;")==0
        assert page.locator(".cat-actual-route").count()==2
        assert page.locator(".blocked-route").count()==0
        if EVIDENCE and touch: page.screenshot(path=str(EVIDENCE/"03C-Lo-trinh-da-mo-lai-mobile.jpg"),type="jpeg",quality=88)
        if pristine is not None:
            assert photo()!=pristine
            assert read_save()==old  # download changed nothing in persistence
        if STAMP:
            press("stamp-load")
            assert code("const d=g.items.find(i=>i.id==='counter0');return [d.x,d.y,d.r];")==[3,4,0]
            assert read_save()==old
            assert "Mẫu đã vào bản nháp" in page.locator("#cat-layout-status").inner_text()
            if not touch: page.screenshot(path=str(STAMP/"09B-Mau-nap-vao-ban-nhap.jpg"),type="jpeg",quality=89)
            press("undo")
            assert code("const d=g.items.find(i=>i.id==='counter0');return [d.x,d.y,d.r];")==[2,3,0]
            press("stamp-save")
            new_stamp=code("return localStorage.getItem('cat-grid-stamp-v1:inbound');")
            assert new_stamp!=original_stamp and read_save()==old
        press("save")
        changed=read_save()
        assert changed!=old
        press("open")
        assert code("const d=g.items.find(i=>i.id==='counter0');return [d.x,d.y,d.r];")==[2,3,0]
        if DEFAULT:
            assert button.is_enabled()
            stamp=code("return localStorage.getItem('cat-grid-stamp-v1:inbound');")
            press("restore-default")
            assert code("return g.isDefault(g.defaultDraft());") is True
            assert button.is_disabled()
            assert read_save()==changed
            assert "Đã nạp bố trí gốc" in page.locator("#cat-layout-status").inner_text()
            if not touch: page.screenshot(path=str(DEFAULT/"12B-Bo-tri-goc-trong-ban-nhap.jpg"),type="jpeg",quality=89)
            press("undo")
            assert code("return g.isDefault(g.defaultDraft());") is False
            assert button.is_enabled()
            press("restore-default");press("cancel")
            assert read_save()==changed
            press("open");press("restore-default");press("save")
            assert read_save()==old
            assert code("return localStorage.getItem('cat-grid-stamp-v1:inbound');")==stamp
            press("open")
            if STAMP:
                press("stamp-load")
                assert code("const d=g.items.find(i=>i.id==='counter0');return [d.x,d.y,d.r];")==[2,3,0]
                assert read_save()==old
        press("cancel")
        # Move an installed scale while both desks remain exactly where they were.
        page.evaluate("""(old)=>{
          const g=window.game.scene.getScene('GameScene').roomGrid;
          localStorage.setItem('cat-grid-v1:inbound',old);
          g.saved.inbound=JSON.parse(old);
          g.apply();
        }""",old)
        press("open")
        page.locator("#cat-layout-list").select_option("in_scale")
        tile(5,4)
        assert code("return g.deskAccessIssues().map(d=>d.id);")==["counter1"]
        assert_closed_path(2,old)
        press("cancel")
        assert read_save()==old
        if pristine is not None:
            code("s.goToHall(8,true);")
            wait("g.contextReady()")
            press("open")
            assert code("return g.room;")=="sorting"
            assert page.locator("#cat-layout-path-toggle").is_hidden()
            if FUTURE: assert page.locator("#cat-layout-future-toggle").is_hidden()
            assert photo("sorting")!=pristine
            if STAMP: assert page.locator("#cat-layout-stamp-load").is_disabled()
            press("cancel")
        if STAMP:
            assert changed==new_stamp
            page.reload(wait_until="domcontentloaded")
            page.wait_for_function(f"window.game?.scene?.getScene('GameScene')?.roomGrid?.nav && !document.querySelector('#launch-status')",timeout=45000)
            assert code("return localStorage.getItem('cat-grid-stamp-v1:inbound');")==new_stamp
            assert code("localStorage.setItem('cat-grid-stamp-v1:inbound','invalid');g.room='inbound';g.items=g.live.inbound.map(it=>({...it}));return g.readStamp();") is None
        assert not errors,errors
        print("PASS", "touch" if touch else "mouse", "blocked turned desk / restored route / placed & reopened / blocked by scale / no write",flush=True)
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
