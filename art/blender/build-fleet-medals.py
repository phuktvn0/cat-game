"""Original three loading crates with a star badge, drawn in Blender."""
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
sc.camera.location=(1.4,-6,4)
sc.camera.rotation_euler=(Vector((0,0,.58))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.8
sc.render.resolution_x=320
sc.render.resolution_y=280
sc.cycles.samples=24
D.box("Dock", (0,0,.08),(2.05,1.06,.14),"oak",.07)
for x,h,c in [(-.66,.68,"teal"),(0,.98,"honey"),(.66,.47,"blue")]:
    D.box("Numbered cargo crate",(x,0,.13+h/2),(.6,.69,h),c,.08)
    D.box("Shipping label",(x,-.35,.29+h/3),(.25,.035,.13),"cream",.026)
D.tube("Award badge",(0,-.20,1.22),.18,.095,"gold",(pi/2,0,0),.025)
D.tube("Award inset",(0,-.25,1.22),.10,.018,"cream",(pi/2,0,0),.012)
out=ROOT.parents[1]/"public"/"art"/"operations"/"fleet-medals.png"
sc.render.filepath="//../../public/art/operations/fleet-medals.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Fleet-Medals.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
