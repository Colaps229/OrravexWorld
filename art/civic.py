# Blender 4.3: blender -b -P art/amenities.py
import bpy, math
from mathutils import Vector
from math import pi, sin, cos
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'; s.cycles.samples=24; s.cycles.use_denoising=True
s.render.film_transparent=True; s.render.resolution_x=768; s.render.resolution_y=768; s.render.resolution_percentage=100
s.view_settings.view_transform='AgX'
s.world=bpy.data.worlds.new('Sky'); s.world.color=(.35,.4,.48)
a=math.radians(64); up=Vector((0,sin(a),cos(a))); view=Vector((0,-cos(a),sin(a)))
bpy.ops.object.camera_add(location=view*35,rotation=(pi/2-a,0,0)); s.camera=bpy.context.object; s.camera.data.type='ORTHO'; s.camera.data.ortho_scale=12
for v,p,col in [((-4,-5,8),4,(1,.85,.65)),((3,4,6),2,(.7,.85,1))]:
 bpy.ops.object.light_add(type='SUN',rotation=(-Vector(v)).to_track_quat('-Z','Y').to_euler()); bpy.context.object.data.energy=p; bpy.context.object.data.color=col; bpy.context.object.data.angle=.22
mats={}; origin=Vector((0,0,0))
def mat(col):
 if col in mats:return mats[col]
 m=bpy.data.materials.new(col);m.use_nodes=True;t=m.node_tree;bs=t.nodes.get('Principled BSDF');rgb=[(int(col[i:i+2],16)/255)**2.2 for i in (0,2,4)];bs.inputs['Roughness'].default_value=.65
 noise=t.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=18;noise.inputs['Detail'].default_value=3
 ramp=t.nodes.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].color=(*[q*.72 for q in rgb],1);ramp.color_ramp.elements[1].color=(*[q*1.15 for q in rgb],1);t.links.new(noise.outputs[0],ramp.inputs[0]);t.links.new(ramp.outputs[0],bs.inputs['Base Color'])
 bump=t.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.17;bump.inputs['Distance'].default_value=.035;t.links.new(noise.outputs[0],bump.inputs['Height']);t.links.new(bump.outputs[0],bs.inputs['Normal']);mats[col]=m;return m
def box(x,y,z,w,d,h,col,r=.08):
 bpy.ops.mesh.primitive_cube_add(size=1,location=origin+Vector((x,y,z)));o=bpy.context.object;o.dimensions=(w,d,h);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);b=o.modifiers.new('Soft edges','BEVEL');b.width=min(r,min(w,d,h)*.45);b.segments=3;o.modifiers.new('Normals','WEIGHTED_NORMAL');o.data.materials.append(mat(col))
def ball(x,y,z,w,d,h,col):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,location=origin+Vector((x,y,z)));o=bpy.context.object;o.scale=(w,d,h);o.data.materials.append(mat(col));
 for f in o.data.polygons:f.use_smooth=True
wood='87583a';edge='42392d';metal='71848b';dark='303e45';gold='c59850'

def tube(pts,r,col):
 cu=bpy.data.curves.new('Trim','CURVE');cu.dimensions='3D';cu.bevel_depth=r;cu.bevel_resolution=3
 sp=cu.splines.new('POLY');sp.points.add(len(pts)-1)
 for q,p in zip(sp.points,pts):q.co=(*(origin+Vector(p)),1)
 o=bpy.data.objects.new('Trim',cu);bpy.context.collection.objects.link(o);o.data.materials.append(mat(col))

for i in range(4):
 origin=Vector(((i%2-.5)*6,0,0))+up*((.5-i//2)*6-.35)
 if i==0:
  box(0,0,.08,4,3.7,.16,'796344',.3);box(0,0,.18,3.55,3.25,.12,'3d7076',.25)
  for x in [-1.85,1.85]:
   for y in [-1.35,0,1.35]:box(x,y,.39,.18,.22,.7,wood)
  for x,y in [(-.8,-.6),(.7,.4),(-.5,1)]:
   tube([(x-.45,y,.25),(x,y-.06,.25),(x+.45,y,.25)],.025,'87aaa6')
 elif i==1:
  for x in [-1.65,1.65]:
   box(x,0,.17,.23,4,.3,metal)
   for y in [-1.6,1.6]:ball(x,y,.36,.12,.12,.08,gold)
  for j in range(7):box(0,(j-3)*.53,.29,3.3,.5,.32,['87583a','986747'][j%2])
 elif i==2:
  box(0,0,.18,2.4,1.9,.32,edge)
  for x in [-.85,.85]:box(x,0,1.65,.26,.32,3.1,wood)
  box(0,0,3.1,2.25,.4,.3,wood)
  tube([(0,0,3),(0,0,2.45)],.075,metal)
  ball(0,0,2.13,.4,.4,.5,gold)
  bpy.ops.mesh.primitive_cone_add(vertices=32,radius1=.67,radius2=.32,depth=.64,location=origin+Vector((0,0,1.76)));bpy.context.object.data.materials.append(mat(gold))
  ball(0,0,1.36,.16,.16,.18,edge)
 elif i==3:
  box(0,0,.17,1.9,1.9,.3,dark)
  box(.4,0,1.7,.32,.32,3.2,metal);box(0,0,3.05,1.3,.28,.22,metal)
  box(-.5,0,2.5,.8,.8,.16,dark);box(-.5,0,1.35,.8,.8,.16,dark)
  ball(-.5,0,1.94,.32,.32,.5,'c9503d')
  for x in [-.85,-.15]:
   for y in [-.35,.35]:box(x,y,1.95,.06,.06,1.12,metal,.02)
s.render.filepath=str(Path('assets/civic.png').resolve())
bpy.ops.render.render(write_still=True)