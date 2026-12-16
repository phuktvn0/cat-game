"""Export dynamic actors in the engine's exact RGBA sprite dimensions, not grid dimensions."""
import io, json, base64
from pathlib import Path
from PIL import Image
import numpy as np
from pack import smooth
ROOT=Path(__file__).resolve().parents[2]
source=(ROOT/'public/js/assets-bundle.js').read_text()
entries=json.loads(source.split('const entries=',1)[1].split('; const loaded=',1)[0])
files={k:v for k,v in entries.items() if k.startswith(('assets/props/eq-','assets/props/veh-','assets/halls/box-','assets/halls/veh-'))}
assert len(files)==28
for key,entry in files.items():
    model=Path(key).stem
    with Image.open(io.BytesIO(base64.b64decode(entry[1]))) as old:
        w,h=old.size
    destination=ROOT/'public/assets/blender-redesign'/Path(key).parent.name/(model+'.webp')
    destination.parent.mkdir(parents=True,exist_ok=True)
    with Image.open(ROOT/'art-work/transport-renders'/(model+'.png')) as im:
        x1,y1,x2,y2=im.getbbox()
        assert 0<x1<x2<im.width and 0<y1<y2<im.height,(model,im.getbbox())
        data=np.asarray(im.convert('RGBA'),dtype=np.float32)
    data[:,:,:3]=smooth(data[:,:,:3],data[:,:,3:]/255)
    fg=Image.fromarray(data.clip(0,255).astype('uint8')).crop((x1,y1,x2,y2))
    # Match the original sprite's foot and centre. Preserve the camera aspect; never stretch a vehicle.
    fg.thumbnail((w,h),Image.Resampling.LANCZOS)
    out=Image.new('RGBA',(w,h))
    out.paste(fg,((w-fg.width)//2,h-fg.height))
    out.save(destination,format='WEBP',quality=93,method=5,exact=True)
    assert out.getchannel('A').getextrema()==(0,255)
    print(model,(w,h),fg.size)
