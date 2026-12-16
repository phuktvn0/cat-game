"""Layered receipt sorting trays."""
from pathlib import Path
from mathutils import Vector
import bpy,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(2,-5.4,4.4)
sc.camera.rotation_euler=(Vector((0,0,.53))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.34
sc.render.resolution_x=280;sc.render.resolution_y=240;sc.cycles.samples=24
D.box("Sorting base",(0,0,.09),(1.62,1.17,.17),"oak",.08)
for x,h,c in [(-.4,.26,"teal"),(.4,.48,"coral")]:
    D.box("Tray",(x,0,h),(.72,.87,.19),c,.08)
    for m in range(2):
        D.box("Receipt",(x+m*.04,0,h+.135+m*.042),(.52,.66,.045),"cream",.025)
    for y in [-.20,.01,.20]:
        D.box("Printed line",(x+.03,y,h+.206),(.31,.048,.021),"blue",.011)
out=ROOT.parents[1]/"public"/"art"/"operations"/"receipt-sieve.png"
sc.render.filepath="//../../public/art/operations/receipt-sieve.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Receipt-Sieve.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
