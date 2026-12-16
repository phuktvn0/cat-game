"""Original table sheets and a downward marker."""
from pathlib import Path
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(1.3,-5.9,5.2)
sc.camera.rotation_euler=(Vector((0,0,.39))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.24
sc.render.resolution_x=280; sc.render.resolution_y=240
sc.cycles.samples=24
D.box("Wood seat",(0,0,.09),(1.66,1.37,.16),"oak",.095)
for i in range(3): D.box("Report sheet",(-.26+.03*i,.02,.19+.045*i),(.93,1.15,.05),"cream",.055)
for i in range(5):
    for j in range(3): D.box("Table entry",(-.51+j*.22,-.38+i*.176,.324),(.16,.063,.012),"teal",.01)
D.box("Green arrow stem",(.48,.14,.38),(.12,.47,.19),"teal",.03)
D.beam("Arrow wing",(.25,-.07,.44),(.48,-.28,.44),.064,"teal")
D.beam("Arrow wing",(.71,-.07,.44),(.48,-.28,.44),.064,"teal")
out=ROOT.parents[1]/"public"/"art"/"operations"/"csv-stack.png"
sc.render.filepath="//../../public/art/operations/csv-stack.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"CSV-Stack.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
