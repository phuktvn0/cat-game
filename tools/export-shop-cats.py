"""Export both Blender poses with a shared crop and pixel anchor."""
import sys
from pathlib import Path
from PIL import Image, ImageChops
source=Path(sys.argv[1])
target=Path(__file__).resolve().parents[1]/"public/assets/shop-crew"
target.mkdir(parents=True,exist_ok=True)
names=("shop-white-idle","shop-white-carry")
poses=[]
a=None
for name in names:
    with Image.open(source/f"{name}.png") as im:
        pose=im.convert("RGBA")
    assert pose.size==(262,380)
    poses.append(pose)
    alpha=pose.getchannel("A").point(lambda p: 255 if p>9 else 0)
    a=alpha if a is None else ImageChops.lighter(a,alpha)
box=a.getbbox()
assert box and box[0]>0 and box[1]>0 and box[2]<262 and box[3]<380,box
f=min(127/(box[2]-box[0]),186/(box[3]-box[1]))
size=tuple(round(x*f) for x in (box[2]-box[0],box[3]-box[1]))
for name,im in zip(names,poses):
    canvas=Image.new("RGBA",(131,190))
    canvas.alpha_composite(im.crop(box).resize(size,Image.Resampling.LANCZOS),((131-size[0])//2,190-size[1]-2))
    dest=target/f"{name}.webp"
    canvas.save(dest,"WEBP",quality=92,method=6,exact=True)
    with Image.open(dest) as check:
        assert check.mode=="RGBA" and check.size==(131,190)
        assert check.getchannel("A").getextrema()==(0,255)
    print(name,dest.stat().st_size,"bytes; shared registration",box)
