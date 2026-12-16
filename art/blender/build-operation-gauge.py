"""Illustration for the production forecast. Blender 4.3+.
Run: blender -b --factory-startup -t 4 --python-exit-code 1 -P art/blender/build-operation-gauge.py
"""
from pathlib import Path
from math import pi
from mathutils import Vector
import sys
import bpy
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import depot as D
D.begin("sorting", 1)
scene = bpy.context.scene
scene.camera.location = (4, -7, 4.2)
scene.camera.rotation_euler = (Vector((0, 0, .72)) - scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.ortho_scale = 3.7
scene.render.resolution_x = 400
scene.render.resolution_y = 320
scene.render.resolution_percentage = 100
scene.cycles.samples = 24
D.box('Plinth', (0, 0, .12), (2.6, 1.37, .23), 'night', .098)
D.box('Control body', (0, .28, .81), (2.4, .63, 1.33), 'teal', .108)
D.box('Readout bezel', (0, -.06, 1.0), (2.16, .11, .85), 'ink', .065)
for index, (color, height) in enumerate([('azure', .24), ('gold', .57), ('leaf', .4)]):
    x = (index - 1) * .57
    D.box('Lane rail', (x, -.127, 1), (.32, .04, .65), 'slate', .03)
    D.box('Measured stack', (x, -.157, .674 + height / 2), (.24, .04, height), color, .025)
    D.tube('Signal', (x, -.068, .43), .071, .074, color, (pi/2, 0, 0))
for x in [-.78, .78]:
    D.box('Desk foot', (x, -.41, .264), (.29, .33, .1), 'slate', .03)
D.parcel(.65, -.49, .25, .57, 'honey')
D.parcel(.06, -.52, .25, .43, 'kraft')
D.tube('Dial', (-.79, -.36, .32), .20, .15, 'cream')
out = ROOT.parents[1] / 'public' / 'art' / 'operations'
out.mkdir(parents=True, exist_ok=True)
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.film_transparent = True
scene.render.filepath = str(out / 'forecast-gauge.png')
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'Operation-Gauge.blend'), compress=True)
bpy.ops.render.render(write_still=True)
