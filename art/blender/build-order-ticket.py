"""A miniature original ticket clipped to a service rail."""
from pathlib import Path
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("inbound",1)
sc=bpy.context.scene
sc.camera.location=(1.4,-5.3,4.2)
sc.camera.rotation_euler=(Vector((0,0,.64))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.3
sc.render.resolution_x=290; sc.render.resolution_y=245
sc.cycles.samples=24
D.box("Counter edge",(0,.22,.123),(1.70,.87,.18),"oak",.08)
D.box("Rail",(0,.13,1.09),(1.5,.20,.18),"steel",.04)
D.box("Ticket board",(0,.12,.66),(1.02,.13,.92),"teal",.07)
D.box("Paper",(0,.035,.65),(.83,.045,.75),"cream",.045)
for i,z in enumerate([.82,.67,.52,.38]):
    D.box("Ink bar",(.03,.003,z),(.54-.07*i,.013,.044),"blue",.008)
D.box("Clip",(0,.012,1.04),(.35,.15,.26),"coral",.05)
D.parcel(.52,-.25,.21,.39,"honey")
out=ROOT.parents[1]/"public"/"art"/"operations"/"order-ticket.png"
sc.render.filepath="//../../public/art/operations/order-ticket.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Order-Ticket.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
