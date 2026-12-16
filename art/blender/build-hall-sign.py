"""Original three-way warehouse sign for journal shortcuts."""
from pathlib import Path
from mathutils import Vector
import bpy
import sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("inbound",1)
sc=bpy.context.scene
sc.camera.location=(2.3,-6.2,4.8)
sc.camera.rotation_euler=(Vector((0,0,.7))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.45
sc.render.resolution_x=280
sc.render.resolution_y=250
sc.cycles.samples=24
D.box("Sign base",(0,0,.08),(1.38,.84,.12),"oak",.08)
D.box("Sign post",(0,.13,.68),(.16,.16,1.35),"wood",.045)
for n,(z,c,dx) in enumerate([(.58,"coral",-.17),(.87,"gold",.12),(1.15,"teal",-.11)]):
    D.box("Warehouse sign", (dx,-.01,z),(1.14,.18,.24),c,.07)
    D.box("White label",(dx,-.105,z),(.60,.024,.057),"cream",.012)
D.parcel(.42,-.23,.12,.43,"honey")
out=ROOT.parents[1]/"public"/"art"/"operations"/"hall-sign.png"
sc.render.filepath="//../../public/art/operations/hall-sign.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Hall-Sign.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
