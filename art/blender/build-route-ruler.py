"""Original curved route and a miniature carpenter ruler."""
from pathlib import Path
from mathutils import Vector
import sys,bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("inbound",1)
sc=bpy.context.scene
sc.camera.location=(1.2,-5,5.5)
sc.camera.rotation_euler=(Vector((0,0,.28))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.16
sc.render.resolution_x=280;sc.render.resolution_y=245
sc.cycles.samples=24
D.box("Map board",(0,0,.09),(1.58,1.28,.16),"oak",.10)
D.box("Map page",(0,0,.196),(1.32,1.03,.042),"cream",.04)
D.box("Ruler",(.43,.015,.255),(.20,.87,.079),"gold",.042)
for i, y in enumerate([-.31,-.17,-.03,.11,.25]):
    D.box("Tick",(.40,y,.306),(.10 if i%2==0 else .06,.021,.015),"ink",.008)
for x,y in [(-.49,-.35),(-.29,-.35),(-.08,-.35),(-.08,-.15),(-.08,.05),(.13,.05),(.13,.26)]:
    D.tube("Route waypoint",(x,y,.246),.067,.052,"teal",b=.01)
out=ROOT.parents[1]/"public"/"art"/"operations"/"route-ruler.png"
sc.render.filepath="//../../public/art/operations/route-ruler.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Route-Ruler.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
