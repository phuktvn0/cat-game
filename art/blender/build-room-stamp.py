"""Model the original miniature stamp and scroll in Blender."""
from pathlib import Path
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("inbound",1)
sc=bpy.context.scene
sc.camera.location=(2.1,-5,5)
sc.camera.rotation_euler=(Vector((0,0,.42))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.36
sc.render.resolution_x=260; sc.render.resolution_y=260
sc.cycles.samples=24
D.box("Parchment",(-.23,0,.07),(1.50,1.20,.12),"cream",.06)
for dx in [.05,.36,.67]:
    D.box("Plan horizontal line",(-dx,.13,.14),(.04,.66,.014),"teal",.004)
for dy in [-.18,.12,.42]:
    D.box("Plan vertical line",(-.36,dy,.14),(.66,.04,.014),"teal",.004)
D.box("Rubber stamp",(.47,-.17,.18),(.76,.74,.24),"coral",.085)
D.box("Stamp lacquer",(.47,-.17,.33),(.72,.70,.18),"oak",.085)
D.tube("Handle",(.47,-.17,.62),.18,.45,"oak", b=.045)
D.tube("Gold knob",(.47,-.17,.86),.30,.16,"gold", b=.052)
out=ROOT.parents[1]/"public"/"art"/"operations"/"room-stamp.png"
sc.render.filepath="//../../public/art/operations/room-stamp.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Room-Stamp.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
