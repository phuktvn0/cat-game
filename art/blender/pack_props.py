"""Lossy colour, lossless alpha and constant ground coordinates. Requires Pillow, SciPy, NumPy."""
from pathlib import Path
from PIL import Image
import numpy as np
from pack import smooth
import hashlib, sys
ROOT=Path(__file__).resolve().parents[2]
out=ROOT/'public/art/blender-props'
out.mkdir(exist_ok=True,parents=True)
sources=ROOT/'art-work/prop-renders'
frames={}
for png in sorted(sources.glob('*.png')):
    dest=out/(png.stem+'.webp')
    if not dest.exists() or png.stat().st_mtime>dest.stat().st_mtime:
        data=np.asarray(Image.open(png).convert('RGBA'),dtype=np.float32)
        data[:,:,:3]=smooth(data[:,:,:3],data[:,:,3:]/255)
        img=Image.fromarray(data.clip(0,255).astype('uint8'))
        temp=dest.with_suffix('.part')
        img.save(temp,format='WEBP',quality=92,method=5,exact=True)
        temp.replace(dest)
    img=Image.open(dest)
    assert img.mode=='RGBA' and img.size==(256,256)
    x1,y1,x2,y2=img.getbbox()
    assert 0<x1<x2<256 and 0<y1<y2<256, (dest,img.getbbox())
    key,dr=dest.stem.rsplit('-',1)
    frames.setdefault(key,set()).add(hashlib.sha256(img.tobytes()).hexdigest())
print('Packed',len(frames),'models.')
if '--partial' not in sys.argv:
    assert len(frames)==127,len(frames)
    assert all(len(v)==4 for v in frames.values()),[k for k,v in frames.items() if len(v)!=4]
