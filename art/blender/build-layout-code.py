"""Hand-built little layout card and transfer arrows."""
from pathlib import Path
from mathutils import Vector
import bpy
import sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("sorting",1)
sc=bpy.context.scene
sc.camera.location=(1.5,-5.5,5)
sc.camera.rotation_euler=(Vector((0,0,.37))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.24
sc.render.resolution_x=280;sc.render.resolution_y=245
sc.cycles.samples=24
D.box("Wooden holder",(0,0,.08),(1.66,1.29,.16),"oak",.085)
D.box("Paper plan",(-.29,0,.2),(1.0,1.14,.09),"cream",.058)
for i in range(5):
    for j in range(4):
        if (i+j)%3!=0: D.box("Code mark",(-.67+j*.22,-.4+i*.18,.255),(.14,.11,.025),"teal",.018)
D.beam("Transfer shaft",(.38,-.35,.28),(.38,.35,.28),.060,"coral")
for x in [.19,.57]: D.beam("Arrow head",(.38,.36,.28),(x,.17,.28),.052,"coral")
out=ROOT.parents[1]/"public"/"art"/"operations"/"layout-code.png"
sc.render.filepath="//../../public/art/operations/layout-code.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Layout-Code.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
