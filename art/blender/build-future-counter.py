"""Original violet preview counter for the next hire overlay."""
from pathlib import Path
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("inbound",1)
sc=bpy.context.scene
sc.camera.location=(2.5,-5.5,4.4)
sc.camera.rotation_euler=(Vector((0,0,.45))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.30
sc.render.resolution_x=260; sc.render.resolution_y=220
sc.cycles.samples=24
D.box("Blueprint tile",(0,0,.095),(1.48,1.2,.15),"lav",.095)
for x in [-.43,.43]: D.box("Counter leg",(x,0,.42),(.19,.62,.56),"indigo",.055)
D.box("Countertop",(0,0,.74),(1.24,.69,.15),"cream",.085)
D.parcel(.28,-.06,.83,.38,"lav")
for x in [-.5,0,.5]: D.box("Grid marker",(x,-.48,.18),(.10,.09,.027),"white",.018)
out=ROOT.parents[1]/"public"/"art"/"operations"/"future-counter.png"
sc.render.filepath="//../../public/art/operations/future-counter.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Future-Counter.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
