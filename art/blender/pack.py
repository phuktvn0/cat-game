"""Package Blender transparent PNGs for Phaser; needs numpy, scipy, Pillow with WebP."""
from pathlib import Path
from PIL import Image
import numpy as np, scipy.ndimage as ndi,sys
ROOT=Path(__file__).resolve().parent
def smooth(rgb,a):
 # Alpha-aware, variance-weighted local linear regression for low-sample CPU renders.
 def filt(x):return ndi.uniform_filter(x,size=(7,7,1),mode='nearest')
 y=rgb.mean(axis=2,keepdims=True)
 den=filt(a).clip(.0001,1)
 m=filt(rgb*a)/den
 v=(filt(y*y*a)/den-m.mean(axis=2,keepdims=True)**2).clip(0)
 k=np.clip((v-95)/(v+140),0,1)
 ki=filt(k*a)/den
 mi=filt(m*(1-k)*a)/den
 return mi+ki*rgb
def pack(p):
 a=np.asarray(Image.open(p).convert('RGBA'),dtype=np.float32)
 x=a[:,:,:3];mask=a[:,:,3:]/255.
 # Preserve the silhouette instead of blurring over empty space.
 a[:,:,:3]=smooth(x,mask)
 tmp=ROOT/'exports'/(p.stem+'.part')
 Image.fromarray(a.clip(0,255).astype('uint8')).save(tmp,format='WEBP',quality=91,method=5,exact=True)
 tmp.replace(tmp.with_suffix('.webp'))
 print(p.stem,Image.open(tmp.with_suffix('.webp')).getbbox(),flush=True)
if __name__=='__main__':
 (ROOT/'exports').mkdir(exist_ok=True)
 for p in [Path(x) for x in sys.argv[1:]] or sorted((ROOT/'renders').glob('hall*.png')):pack(p)
