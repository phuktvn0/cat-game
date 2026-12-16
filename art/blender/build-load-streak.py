"""A three-parcel streak trophy."""
from pathlib import Path
from mathutils import Vector
import bpy,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(1.9,-6.2,4.3)
sc.camera.rotation_euler=(Vector((0,0,.53))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.4
sc.render.resolution_x=280;sc.render.resolution_y=245;sc.cycles.samples=24
D.box("Trophy base",(0,0,.10),(1.82,1.02,.19),"oak",.08)
for x,h,c in [(-.52,.2,"mint"),(0,.60,"gold"),(.52,.32,"teal")]:
    D.box("Riser",(x,0,.20+h/2),(.48,.52,h),c,.06)
    D.parcel(x,0,.20+h,.44,"honey")
D.box("Plaque",(0,-.53,.15),(.53,.076,.13),"cream",.028)
out=ROOT.parents[1]/"public"/"art"/"operations"/"load-streak.png"
sc.render.filepath="//../../public/art/operations/load-streak.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Load-Streak.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
