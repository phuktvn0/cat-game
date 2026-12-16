"""Validate the saved Blender document, independently from the generator."""
import bpy,os
assert len(bpy.data.scenes)==31, len(bpy.data.scenes)
assert bpy.context.scene.name=='INBOUND • 1',bpy.context.scene.name
for s in bpy.data.scenes:
 assert s.render.resolution_x==760 and s.render.resolution_y==744 and s.render.film_transparent
 assert s.camera and s.camera.data.type=='ORTHO' and len(s.objects)>50
 assert s.render.filepath.startswith('//renders/hall-') and s.render.filepath.endswith('.png')
 print(s.name,len(s.objects),s.render.filepath)
assert not [s for s in bpy.data.images if s.source=='FILE' and s.filepath]
print('OK: 31 editable Blender scenes,',len(bpy.data.objects),'objects,',len(bpy.data.meshes),'mesh sources and',len(bpy.data.materials),'materials.')
