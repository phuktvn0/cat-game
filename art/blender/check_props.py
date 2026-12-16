"""Check the authored file, not the importer: blender -b art/blender/Parcel-Furniture.blend -P art/blender/check_props.py"""
from math import pi
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
import bpy
from pathlib import Path
root=Path(__file__).resolve().parents[2]
scenes=bpy.data.scenes
assert len(scenes)==127,len(scenes)
assert not any(i.source=='FILE' and i.filepath for i in bpy.data.images)
for scene in scenes:
    bpy.context.window.scene=scene
    t,=[ob for ob in scene.objects if ob.type=='EMPTY']
    assert t['texture_key']==scene.name and t['cells'] in (1,2)
    assert scene.render.resolution_x==scene.render.resolution_y==256
    assert scene.render.film_transparent and scene.camera.data.type=='ORTHO'
    for frame in range(4):
        scene.frame_set(frame+1)
        bpy.context.view_layer.update()
        deps=bpy.context.evaluated_depsgraph_get()
        assert abs(t.evaluated_get(deps).rotation_euler.z - frame*pi/2)<1e-5
        p=world_to_camera_view(scene,scene.camera.evaluated_get(deps),Vector((0,0,0)))
        assert abs(p.x-.5)<1e-5 and abs(p.y-.25)<1e-5,(scene.name,frame,tuple(p))
        w,h=(1,t['cells']) if frame%2 else (t['cells'],1)
        points=[ob.matrix_world @ v.co for ob in deps.objects if ob.type=="MESH" for v in ob.data.vertices]
        assert abs(min(p.z for p in points))<1e-5,scene.name
        assert max(abs(p.x) for p in points)<w/2-.02 and max(abs(p.y) for p in points)<h/2-.02,(scene.name,frame)
        assert (root/'public/art/blender-props'/f'{scene.name}-{frame}.webp').is_file()
    scene.frame_set(1)
print('Verified',len(scenes),'scenes,',len(bpy.data.objects),'objects,',len(bpy.data.meshes),'meshes,',len(bpy.data.materials),'materials. Every view remains clear of neighbours.')
