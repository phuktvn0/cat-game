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
        initial=read_save()
        tag=page.locator("#cat-layout-tag")
        assert tag.inner_text()=="Không nhãn"
        page.wait_for_function("document.querySelector('#cat-layout-tag img').naturalWidth===280")
        if not touch and EVIDENCE:
            page.screenshot(path=str(EVIDENCE/"25A-Bo-tri-khong-gan-nhan.jpg"),type="jpeg",quality=89)
        initial_items=code("return JSON.stringify(g.items);")
        press("tag")
        assert tag.inner_text()=="Ưu tiên"
        assert page.locator('.stock-tag-priority[data-stock-tag="counter0"]').count()==1
        press("tag"); assert tag.inner_text()=="Dự phòng"
        press("tag"); assert tag.inner_text()=="Cần dời"
        press("tag"); assert tag.inner_text()=="Không nhãn"
        press("undo"); assert tag.inner_text()=="Cần dời"
        press("redo"); assert tag.inner_text()=="Không nhãn"
        press("tag")
        page.locator("#cat-layout-list").select_option("counter1")
        assert tag.inner_text()=="Không nhãn"
        press("tag");press("tag")
        assert tag.inner_text()=="Dự phòng"
        assert page.locator('.stock-tag[data-stock-tag]').count()==2
        assert code("return JSON.stringify(g.items);")==initial_items
        assert read_save()==initial
        if touch and EVIDENCE:
            page.screenshot(path=str(EVIDENCE/"25B-Hai-ban-mang-nhan-rieng.jpg"),type="jpeg",quality=89)
        press("code-open")
        import json
        exported=json.loads(page.locator("#cat-layout-code-text").input_value())
        assert all("tag" not in it for it in exported["slots"])
        press("code-close")
        press("cancel");press("open")
        assert page.locator('.stock-tag[data-stock-tag]').count()==0
        assert read_save()==initial
        press("tag")
        press("save")
        packed=json.loads(read_save())
        assert packed[0]["tag"]=="priority"
        assert [[i["x"],i["y"],i["r"]] for i in packed]==[[i["x"],i["y"],i["r"]] for i in json.loads(initial_items)]
        press("open")
        assert page.locator('.stock-tag-priority[data-stock-tag="counter0"]').count()==1
        press("cancel")
        page.reload(wait_until="domcontentloaded")
        page.wait_for_function(f"window.game?.scene?.getScene('GameScene')?.roomGrid?.nav && !document.querySelector('#launch-status')",timeout=45000)
        assert json.loads(read_save())[0]["tag"]=="priority"
        assert not errors,errors
        print("PASS","touch" if touch else "mouse","tag cycle, independent desks, cancel, save, reload and export isolation",flush=True)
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
