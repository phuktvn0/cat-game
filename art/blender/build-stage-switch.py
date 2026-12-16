"""Three original stage switches on a workbench panel."""
from pathlib import Path
from mathutils import Vector
import bpy,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("sorting",1)
sc=bpy.context.scene
sc.camera.location=(1.4,-4.4,5.2)
sc.camera.rotation_euler=(Vector((0,0,.33))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.3
sc.render.resolution_x=280;sc.render.resolution_y=245;sc.cycles.samples=24
D.box("Panel base",(0,0,.10),(1.75,1.22,.19),"oak",.095)
for x,y,c in [(-.50,.17,"teal"),(0,-.18,"coral"),(.50,.17,"teal")]:
    D.box("Switch rim",(x,0,.23),(.39,.88,.09),"cream",.058)
    D.box("Switch channel",(x,0,.296),(.20,.61,.06),"slate",.048)
    D.box("Switch lever",(x,y,.375),(.28,.29,.18),c,.054)
out=ROOT.parents[1]/"public"/"art"/"operations"/"stage-switch.png"
sc.render.filepath="//../../public/art/operations/stage-switch.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Stage-Switch.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
