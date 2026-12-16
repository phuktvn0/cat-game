"""Original target podium for the journal parcel goals."""
from pathlib import Path
from mathutils import Vector
import bpy
import sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(2.4,-5.7,3.7)
sc.camera.rotation_euler=(Vector((0,0,.72))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.32
sc.render.resolution_x=280; sc.render.resolution_y=250
sc.cycles.samples=24
D.box("Podium plinth",(0,0,.11),(1.57,1.0,.20),"oak",.09)
D.tube("Podium drum",(0,0,.35),.54,.33,"gold",b=.053)
D.parcel(0,.04,.55,.88,"honey")
for x in [-.55,.55]: D.box("Ribbon",(x,.09,.93),(.14,.17,.57),"teal",.038)
D.box("Gold result plate",(0,-.49,.34),(.55,.084,.16),"cream",.035)
out=ROOT.parents[1]/"public"/"art"/"operations"/"parcel-goal.png"
sc.render.filepath="//../../public/art/operations/parcel-goal.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Parcel-Goal.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
