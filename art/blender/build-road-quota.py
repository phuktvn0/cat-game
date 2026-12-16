"""Twin dispatch lanes with a barrier for the road quota control."""
from pathlib import Path
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(2.35,-5.7,4.8)
sc.camera.rotation_euler=(Vector((0,0,.38))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.38
sc.render.resolution_x=280;sc.render.resolution_y=245
sc.cycles.samples=24
D.box("Twin lanes",(0,0,.11),(1.9,1.3,.20),"road",.08)
for y in [-.42,-.06,.30]: D.box("Lane marks",(0,y,.225),(.07,.22,.024),"cream",.012)
D.box("Stop arm",(-.47,0,.68),(.74,.14,.19),"coral",.035)
D.box("Open arm",(.52,.05,.78),(.73,.14,.18),"mint",.037,r=(0,-.48,0))
for x in [-.86,.86]: D.box("Arm bases",(x,0,.39),(.15,.27,.35),"teal",.04)
D.parcel(.42,-.40,.23,.47,"gold")
out=ROOT.parents[1]/"public"/"art"/"operations"/"road-quota.png"
sc.render.filepath="//../../public/art/operations/road-quota.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Road-Quota.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
