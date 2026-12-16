"""A curved undo arrow on a wooden tile, rendered in Blender 4.3+."""
from pathlib import Path
from math import sin,cos,pi
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("inbound",1)
sc=bpy.context.scene
sc.camera.location=(.15,-1.6,6)
sc.camera.rotation_euler=(Vector((0,0,.12))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=1.63
sc.render.resolution_x=240; sc.render.resolution_y=240
sc.cycles.samples=24
D.box("Wooden tile",(0,0,.10),(1.36,1.36,.20),"honey",.22)
D.box("Enamel face",(0,0,.204),(1.19,1.19,.095),"cream",.19)
arc=[(.34*cos(t*pi/180),-.07+.34*sin(t*pi/180),.295) for t in range(-42,146,8)]
for a,b in zip(arc,arc[1:]): D.beam("Ink curve",a,b,.047,"teal")
for k,p in enumerate([(-.34,.045,.295),(-.345,.43,.295)]): D.beam("Arrow "+str(k),arc[-1],p,.051,"teal")
out=ROOT.parents[1]/'public'/'art'/'operations'/'layout-undo.png'
sc.render.filepath='//../../public/art/operations/layout-undo.png'
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Layout-Undo.blend'),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
