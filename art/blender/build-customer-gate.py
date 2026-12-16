"""Original marker for the customer entrance, in Blender 4.3+."""
from pathlib import Path
from math import pi
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("inbound",1)
sc=bpy.context.scene
sc.camera.location=(2.5,-6,4.1)
sc.camera.rotation_euler=(Vector((0,0,.72))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.65
sc.render.resolution_x=360
sc.render.resolution_y=300
sc.cycles.samples=24
D.box('Mint entrance mat',(0,0,.06),(1.83,1.2,.12),'teal',.07)
for x in [-.69,.69]:
    D.box('Pillar',(x,.29,.65),(.25,.26,1.20),'leaf',.07)
    D.box('Foot',(x,.29,.16),(.38,.44,.20),'forest',.055)
D.box('Gate crossbar',(0,.29,1.25),(1.72,.3,.30),'teal',.075)
D.box('Cream mark',(0,.12,1.25),(1.25,.07,.20),'cream',.04)
for x in [-.38,.0,.38]:
    D.tube('Aqua light',(x,.065,1.25),.050,.027,'azure',(pi/2,0,0),.006)
D.beam('Arrow stem',(0,-.48,.154),(0,.03,.154),.06,'cream')
for x in [-.18,.18]:
    D.beam('Arrow point',(0,.055,.154),(x,-.15,.154),.06,'cream')
out=ROOT.parents[1]/'public'/'art'/'operations'/'customer-gate.png'
sc.render.filepath='//../../public/art/operations/customer-gate.png'
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Customer-Entrance.blend'),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
