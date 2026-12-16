"""Original wooden step chart with miniature shipping parcels."""
from pathlib import Path
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(2,-6,4.6)
sc.camera.rotation_euler=(Vector((0,0,.63))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.9
sc.render.resolution_x=340; sc.render.resolution_y=288
sc.cycles.samples=24
D.box("Packing bench",(0,0,.08),(2.24,1.05,.12),"oak",.07)
for x,h,c in [(-.78,.30,"teal"),(-.26,.69,"mint"),(.26,.49,"blue"),(.78,1.12,"coral")]:
    D.box("Cargo count bar",(x,.05,.13+h/2),(.42,.55,h),c,.06)
    D.box("Band",(x,-.23,.18+h*.58),(.06,.019,h*.62),"cream",.012)
D.parcel(-.60,-.40,.12,.31,"honey")
out=ROOT.parents[1]/"public"/"art"/"operations"/"throughput-meter.png"
sc.render.filepath="//../../public/art/operations/throughput-meter.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Throughput-Meter.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
