"""Original dispatch clipboard. Blender 4.3+: run in background with -P."""
from pathlib import Path
from mathutils import Vector
from math import pi
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(2.35,-5.4,4.7)
sc.camera.rotation_euler=(Vector((0,0,.87))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=3.7
sc.render.resolution_x=400
sc.render.resolution_y=320
sc.cycles.samples=24
D.box('Foot',(0,0,.13),(2.43,1.5,.25),'oak',.10)
D.box('Clip board',(0,.27,.96),(1.92,.22,1.61),'blue',.09)
D.box('Ticket',(0,.14,.94),(1.64,.062,1.3),'cream',.049)
D.box('Metal clip',(0,.07,1.69),(.58,.23,.19),'steel',.042)
D.box('Heading',(0,.079,1.38),(1.24,.044,.125),'teal',.025)
for i in range(3):
    z=1.11-i*.23
    D.box('Ticket line',(.18,.092,z),(.82,.033,.072),'honey',.02)
    D.box('Checked stamp',(-.5,.081,z),(.18,.037,.123),['leaf','gold','azure'][i],.028)
D.parcel(.78,-.43,.25,.59,'honey')
D.parcel(-.65,-.43,.25,.41,'kraft')
out=ROOT.parents[1]/'public'/'art'/'operations'/'dispatch-clipboard.png'
sc.render.filepath='//../../public/art/operations/dispatch-clipboard.png'
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Dispatch-Clipboard.blend'),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
