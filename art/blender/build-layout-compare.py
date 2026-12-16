"""Original dual-window blueprint comparison emblem."""
from pathlib import Path
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("inbound",1)
sc=bpy.context.scene
sc.camera.location=(1.8,-5.9,4.7)
sc.camera.rotation_euler=(Vector((0,0,.35))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.2
sc.render.resolution_x=270; sc.render.resolution_y=240
sc.cycles.samples=24
D.box("Dual frame",(0,0,.19),(1.72,1.2,.29),"oak",.13)
for x,c in [(-.40,"teal"),(.40,"lav")]:
    D.box("Plan inset",(x,0,.37),(.69,1.03,.087),c,.073)
    D.parcel(x,.15 if x<0 else -.18,.43,.41,"honey")
D.box("Divider",(0,0,.42),(.068,1.09,.065),"cream",.028)
out=ROOT.parents[1]/"public"/"art"/"operations"/"layout-compare.png"
sc.render.filepath="//../../public/art/operations/layout-compare.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Layout-Compare.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
