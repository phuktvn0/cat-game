"""Build and render the original buffer monitoring beacon."""
from pathlib import Path
from mathutils import Vector
import sys
import bpy
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import depot as D
D.begin("sorting", 1)
sc = bpy.context.scene
sc.camera.location = (3,-6,4)
sc.camera.rotation_euler = (Vector((0,0,.73))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale = 2.6
sc.render.resolution_x = 340
sc.render.resolution_y = 290
sc.cycles.samples = 24
D.box("Pallet plinth",(0,0,.1),(1.6,1.0,.18),"oak",.08)
D.parcel(-.42,-.1,.2,.62,"honey")
D.box("Signal housing",(.36,.07,.83),(.56,.5,1.28),"teal",.095)
D.box("Go lamp",(.36,-.2,.5),(.38,.11,.24),"mint",.07)
D.box("Wait lamp",(.36,-.2,.83),(.38,.11,.24),"gold",.07)
D.box("Full lamp",(.36,-.2,1.17),(.38,.11,.24),"coral",.07)
out=ROOT.parents[1]/"public"/"art"/"operations"/"buffer-beacon.png"
sc.render.filepath="//../../public/art/operations/buffer-beacon.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Buffer-Beacon.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
