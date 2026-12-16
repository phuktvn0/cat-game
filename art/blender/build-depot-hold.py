"""Miniature original depot barrier and loading block."""
from pathlib import Path
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(2.6,-6.2,4.6)
sc.camera.rotation_euler=(Vector((0,0,.61))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.7
sc.render.resolution_x=288
sc.render.resolution_y=250
sc.cycles.samples=24
D.box("Ribbed base",(0,0,.08),(1.93,1.04,.14),"oak",.06)
for x in [-.76,.76]:
    D.box("Painted stand",(x,.08,.59),(.16,.29,1.0),"teal",.04)
    D.box("Square foot",(x,.08,.19),(.37,.46,.11),"steel",.02)
D.box("Stop bar",(0,-.075,.83),(1.76,.14,.28),"coral",.065)
for x in [-.6,0,.6]:
    D.box("Cream reflector",(x,-.157,.83),(.16,.024,.18),"cream",.02)
D.parcel(.35,-.40,.20,.48,"honey")
out=ROOT.parents[1]/"public"/"art"/"operations"/"depot-hold.png"
sc.render.filepath="//../../public/art/operations/depot-hold.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Depot-Hold.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
