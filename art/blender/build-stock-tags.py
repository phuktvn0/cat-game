"""Three original enameled sorting tags."""
from pathlib import Path
from mathutils import Vector
import sys,bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("sorting",1)
sc=bpy.context.scene
sc.camera.location=(2.1,-5.3,5.1)
sc.camera.rotation_euler=(Vector((0,0,.3))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.1
sc.render.resolution_x=280;sc.render.resolution_y=245
sc.cycles.samples=24
D.box("Tag rail",(0,.26,.10),(1.58,1.0,.18),"oak",.08)
for x,c,k in [(-.48,"coral",.15),(0,"teal",0),(.48,"lav",-.15)]:
    D.box("Enamel tag",(x,-.12,.23),(.39,.75,.12),c,.081,r=(0,0,k))
    D.tube("Eyelet",(x,.12,.31),.058,.041,"cream",b=.009)
    D.box("Label dash",(x,-.22,.303),(.23,.061,.017),"cream",.011)
out=ROOT.parents[1]/"public"/"art"/"operations"/"stock-tags.png"
sc.render.filepath="//../../public/art/operations/stock-tags.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Stock-Tags.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
