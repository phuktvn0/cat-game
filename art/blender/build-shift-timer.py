"""Draw the original batching icon with Blender via -b --factory-startup -P."""
from pathlib import Path
from math import pi
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(2.7,-6,4.2)
sc.camera.rotation_euler=(Vector((0,0,.83))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.74
sc.render.resolution_x=340
sc.render.resolution_y=300
sc.cycles.samples=24
D.box('Timer cradle',(0,0,.09),(1.6,1.12,.17),'oak',.08)
D.box('Mint timer body',(0,.15,.79),(1.25,.66,1.26),'teal',.135)
D.tube('Timer rim',(0,-.21,.87),.49,.14,'gold',(pi/2,0,0),.045)
D.tube('Clock face',(0,-.296,.87),.404,.03,'cream',(pi/2,0,0),.008)
for u,v in [(0,.32),(.32,0),(0,-.32),(-.32,0)]:
    D.tube('Hour mark',(u,-.326,.87+v),.035,.02,'teal',(pi/2,0,0),.005)
D.beam('Short pointer',(0,-.34,.87),(.18,-.34,.98),.035,'coral')
D.beam('Long pointer',(0,-.34,.87),(0,-.34,1.17),.027,'forest')
D.tube('Dial crown',(0,.12,1.46),.16,.11,'steel')
D.parcel(.55,-.48,.18,.53,'honey')
out=ROOT.parents[1]/'public'/'art'/'operations'/'shift-timer.png'
sc.render.filepath='//../../public/art/operations/shift-timer.png'
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Shift-Timer.blend'),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
