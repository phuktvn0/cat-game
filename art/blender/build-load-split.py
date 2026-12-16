"""Original parcel sizing trays for manual shipment selection."""
from pathlib import Path
from mathutils import Vector
import bpy,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(2,-5.1,4.8)
sc.camera.rotation_euler=(Vector((0,0,.40))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.28
sc.render.resolution_x=280;sc.render.resolution_y=245;sc.cycles.samples=24
D.box("Packing table",(0,0,.12),(1.65,1.21,.2),"oak",.07)
for x,c in [(-.38,"teal"),(.38,"gold")]:
    D.box("Sizing tray",(x,0,.24),(.65,1.0,.132),c,.074)
D.parcel(-.38,0,.315,.5,"honey")
for y in [-.22,.22]: D.parcel(.38,y,.315,.40,"honey")
out=ROOT.parents[1]/"public"/"art"/"operations"/"load-split.png"
sc.render.filepath="//../../public/art/operations/load-split.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Load-Split.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
