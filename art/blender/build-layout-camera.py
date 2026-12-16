"""A small original camera for layout photo export. Blender 4.3+."""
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
sc.camera.location=(2.8,-6.5,3.75)
sc.camera.rotation_euler=(Vector((0,0,.64))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.42
sc.render.resolution_x=300
sc.render.resolution_y=270
sc.cycles.samples=24
D.box('Camera body',(0,0,.59),(1.57,.78,1.04),'teal',.15)
D.box('Upper panel',(0,0,1.04),(1.44,.69,.31),'cream',.09)
D.box('Hand grip',(.61,-.31,.53),(.33,.32,.71),'darkteal',.092)
D.tube('Lens barrel',(-.14,-.49,.57),.43,.35,'night',(pi/2,0,0),.05)
D.tube('Gold lens rim',(-.14,-.691,.57),.37,.12,'gold',(pi/2,0,0),.034)
D.tube('Blue glass',(-.14,-.758,.57),.304,.038,'ocean',(pi/2,0,0),.01)
D.pill('Glass catchlight',(-.225,-.79,.69),(.094,.025,.069),'sky')
D.box('Flash',(.42,-.37,1.07),(.34,.09,.15),'ice',.035)
D.tube('Shutter',(.53,-.02,1.23),.158,.125,'coral')
out=ROOT.parents[1]/'public'/'art'/'operations'/'layout-camera.png'
sc.render.filepath='//../../public/art/operations/layout-camera.png'
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Layout-Camera.blend'),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
