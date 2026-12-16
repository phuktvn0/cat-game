"""Original default grid icon with three parcel placement slots."""
from pathlib import Path
from mathutils import Vector
import sys
import bpy
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("sorting",1)
sc=bpy.context.scene
sc.camera.location=(1,-5,5)
sc.camera.rotation_euler=(Vector((0,0,.24))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.48
sc.render.resolution_x=240
sc.render.resolution_y=240
sc.cycles.samples=24
D.box("Template board",(0,0,.095),(1.62,1.54,.16),"oak",.12)
for x in [-.49,0,.49]:
    for y in [-.46,0,.46]:
        D.box("Placement cell",(x,y,.197),(.44,.41,.048),"cream",.052)
for x,y,color in [(-.49,.46,"teal"),(.49,0,"coral"),(0,-.46,"gold")]:
    D.parcel(x,y,.224,.35,color)
out=ROOT.parents[1]/"public"/"art"/"operations"/"default-grid.png"
sc.render.filepath="//../../public/art/operations/default-grid.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Default-Grid.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
