"""Check the independent Blender traffic kit and publish data."""
import bpy
from pathlib import Path
root=Path(__file__).resolve().parents[2]/'public/assets/blender-redesign'
assert len(bpy.data.scenes)==28
assert not any(i.source=='FILE' and i.filepath for i in bpy.data.images)
for scene in bpy.data.scenes:
    assert scene.camera.data.type=='ORTHO' and scene.render.film_transparent
    assert len(scene.objects)>=5
    assert len(list(root.glob('*/'+scene.name+'.webp')))==1,scene.name
print('Verified',len(bpy.data.scenes),'scenes,',len(bpy.data.objects),'objects,',len(bpy.data.meshes),'meshes,',len(bpy.data.materials),'materials.')
