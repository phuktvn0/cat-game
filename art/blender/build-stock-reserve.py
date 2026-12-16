"""Original secured reserve crate for the warehouse journal."""
from pathlib import Path
from math import pi
from mathutils import Vector
import bpy
import sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(2.5,-5.7,3.8)
sc.camera.rotation_euler=(Vector((0,0,.56))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.0
sc.render.resolution_x=280
sc.render.resolution_y=250
sc.cycles.samples=24
D.box("Stock bin",(0,0,.48),(1.29,.84,.86),"wood",.14)
D.box("Sealed lid",(0,0,.92),(1.30,.86,.17),"teal",.085)
D.box("Lid strap",(0,-.46,.75),(.26,.084,.44),"brass",.027)
D.box("Seal",(0,-.51,.64),(.36,.11,.29),"coral",.058)
D.tube("Keyhole",(0,-.58,.66),.061,.019,"ink",(pi/2,0,0),.006)
out=ROOT.parents[1]/"public"/"art"/"operations"/"stock-reserve.png"
sc.render.filepath="//../../public/art/operations/stock-reserve.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Stock-Reserve.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
