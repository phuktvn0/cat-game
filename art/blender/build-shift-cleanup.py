"""An original end-of-shift depot clock and checklist."""
from pathlib import Path
from math import pi
from mathutils import Vector
import bpy,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
D.begin("dispatch",1)
sc=bpy.context.scene
sc.camera.location=(2,-5.6,4.5)
sc.camera.rotation_euler=(Vector((0,0,.57))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.35
sc.render.resolution_x=280;sc.render.resolution_y=245;sc.cycles.samples=24
D.box("Wooden foot",(0,0,.12),(1.61,1.08,.22),"oak",.085)
D.box("Shift board",(-.26,.10,.62),(.77,.17,.96),"teal",.091)
D.box("Checklist card",(-.26,-.01,.63),(.63,.051,.75),"cream",.047)
for i, z in enumerate([.85,.64,.43]):
    D.box("Check entry",(-.21,-.046,z),(.34,.021,.053),"blue",.014)
    D.tube("Check dot",(-.47,-.046,z),.041,.02,"coral",(pi/2,0,0),.006)
D.tube("Clock shell",(.43,.11,.57),.35,.14,"gold",(pi/2,0,0),.048)
D.tube("Clock face",(.43,.02,.57),.276,.032,"cream",(pi/2,0,0),.012)
D.beam("Minute hand",(.43,-.006,.57),(.43,-.006,.76),.027,"teal")
D.beam("Hour hand",(.43,-.006,.57),(.56,-.006,.53),.025,"coral")
out=ROOT.parents[1]/"public"/"art"/"operations"/"shift-cleanup.png"
sc.render.filepath="//../../public/art/operations/shift-cleanup.png"
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Shift-Cleanup.blend"),compress=True)
sc.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
