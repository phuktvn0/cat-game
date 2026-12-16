"""A freestanding original service gate plaque for Cat Logistics."""
from pathlib import Path
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("inbound",1)
sc=bpy.context.scene
sc.camera.location=(1.9,-5.8,3.9)
sc.camera.rotation_euler=(Vector((0,0,.55))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.05
sc.render.resolution_x=280; sc.render.resolution_y=250
sc.cycles.samples=24
D.box("Plaque foot",(0,.05,.09),(1.44,.87,.16),"oak",.065)
for x in [-.49,.49]: D.box("Sign stand",(x,.06,.54),(.16,.22,.95),"teal",.042)
D.box("Plaque", (0,-.07,.79),(1.12,.18,.59),"cream",.10)
for x in [-.13,.13]: D.box("Pause bar",(x,-.172,.79),(.12,.032,.31),"coral",.024)
D.parcel(.5,-.32,.19,.37,"honey")
out=ROOT.parents[1]/"public"/"art"/"operations"/"shop-sign.png"
sc.render.filepath="//../../public/art/operations/shop-sign.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Shop-Sign.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
