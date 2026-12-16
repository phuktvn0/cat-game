"""Original amber dispatch key, built and rendered in Blender."""
from pathlib import Path
from math import pi
from mathutils import Vector
import bpy
import sys
DROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(DROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(.9,-4.7,5.3)
sc.camera.rotation_euler=(Vector((0,0,.28))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.2
sc.render.resolution_x=280; sc.render.resolution_y=245
sc.cycles.samples=24
D.box("Key tray",(0,0,.095),(1.6,1.25,.16),"oak",.10)
D.box("Fob",(-.38,0,.31),(.57,.65,.22),"teal",.105)
D.tube("Fob mark",(-.38,0,.433),.115,.044,"cream",b=.02)
D.box("Key shaft",(.25,0,.286),(.70,.24,.11),"gold",.044)
D.box("Key tooth",(.47,-.18,.28),(.15,.24,.11),"brass",.035)
D.box("Key tooth",(.21,-.12,.28),(.13,.16,.10),"gold",.026)
out=DROOT.parents[1]/"public"/"art"/"operations"/"truck-key.png"
sc.render.filepath="//../../public/art/operations/truck-key.png"
bpy.ops.wm.save_as_mainfile(filepath=str(DROOT/"Truck-Key.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
