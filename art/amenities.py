# Blender 4.3: blender -b -P art/amenities.py
import bpy, math
from mathutils import Vector
from math import pi, sin, cos
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'; s.cycles.samples=32; s.cycles.use_denoising=True
s.render.film_transparent=True; s.render.resolution_x=768; s.render.resolution_y=768; s.render.resolution_percentage=100
s.view_settings.view_transform='AgX'
s.world=bpy.data.worlds.new('Sky'); s.world.color=(.35,.4,.48)
a=math.radians(64); up=Vector((0,sin(a),cos(a))); view=Vector((0,-cos(a),sin(a)))
bpy.ops.object.camera_add(location=view*35,rotation=(pi/2-a,0,0)); s.camera=bpy.context.object; s.camera.data.type='ORTHO'; s.camera.data.ortho_scale=18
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
for i in range(9):
 origin=Vector(((i%3-1)*6,0,0))+up*((1-i//3)*6-.35)
 if i==0:
  for row in range(3):
   for j in range(4):
    x=(j-1.5)*.94+(row%2)*.2; y=(row-1)*.18; z=.28+row*.43
    box(x,y,z,.92,1.5,.47,['ae9667','bca575','a78e62'][(j+row)%3],.2);box(x,y-.75,z,.12,.08,.18,edge,.03)
 elif i==1:
  box(0,0,.15,3.8,3.6,.3,edge);box(0,0,.34,3.5,3.3,.16,'567453');box(0,0,.85,.22,.22,1.1,metal);box(0,0,1.4,2.1,.2,.2,gold)
 elif i==2:
  for x in [-1.5,1.5]:
   for y in [-1.5,1.5]:box(x,y,.65,.3,.3,1.3,wood)
  box(0,0,1.35,3.8,3.8,.28,wood)
  for x in range(8):
   for y in range(8):box((x-3.5)*.42,(y-3.5)*.42,1.52,.42,.42,.05,'c9b78d' if (x+y)%2 else '60432c',.01)
  for x in range(8):ball((x-3.5)*.42,1.45,1.73,.13,.13,.22,'ddd2b5');ball((x-3.5)*.42,-1.45,1.73,.13,.13,.22,dark)
 elif i==3:
  box(0,0,.2,3.7,1.8,.3,dark);box(0,0,1.3,3.8,.6,2.1,dark);box(0,-.33,1.4,3.4,.08,1.7,'31586a');box(0,-.38,2.13,3.1,.04,.05,'84aeb2');ball(1.6,-.4,.5,.09,.06,.09,'72c59a')
 elif i==4:
  for j in range(12):ball(1.65*cos(j*pi/6),1.65*sin(j*pi/6),.24,.55,.47,.32,'777a70')
  for y in [-.5,.5]:box(0,y,.35,2.2,.38,.35,wood)
  for x in [-.5,0,.5]:ball(x,0,.75,.32,.32,.7,'d98532')
 elif i==5:
  box(0,0,.16,1.7,1.7,.3,dark);box(0,0,1.25,.37,.37,2.2,wood);box(0,0,2.2,.85,.85,.6,metal);ball(0,0,2.65,.32,.32,.6,'e69a42')
 elif i==6:
  box(0,0,.15,2,2,.3,dark);box(0,0,1.2,.15,.15,2,metal);ball(0,0,2.1,1.2,1.2,.38,'d0b97e');ball(0,0,2.35,.75,.75,.25,'f3db9d')
 else:
  box(0,0,.25,3.8,1.6,.4,dark);box(0,0,1.2,3.7,1.4,1.8,metal,.2);box(0,-.72,1.25,3.25,.12,1.35,dark)
  for j in range(8):box(-1.4+j*.4,-.8,1.22,.13,.12,1.02,'a56342' if i==7 else '4e9cbb',.05)
  ball(1.4,-.84,1.9,.13,.07,.13,'80caa2')

def tube(points,r,col):
 cu=bpy.data.curves.new('Detail','CURVE');cu.dimensions='3D';cu.bevel_depth=r;cu.bevel_resolution=3
 sp=cu.splines.new('POLY');sp.points.add(len(points)-1)
 for q,pt in zip(sp.points,points): q.co=(*(origin+Vector(pt)),1)
 ob=bpy.data.objects.new('Detail',cu);bpy.context.collection.objects.link(ob);ob.data.materials.append(mat(col))
for i in range(9):
 origin=Vector(((i%3-1)*6,0,0))+up*((1-i//3)*6-.35)
 if i==0:
  for row in range(3):
   for j in range(4):
    x=(j-1.5)*.94+(row%2)*.2;y=(row-1)*.18;z=.28+row*.43
    tube([(x-.34,y-.76,z),(x,y-.78,z+.04),(x+.34,y-.76,z)],.018,'796447')
    for k in range(4):box(x-.27+k*.18,y-.79,z,.055,.035,.035,'d2b98b',.01)
 elif i==1:
  for x,y in [(-.7,-.85),(.8,.7)]:
   tube([(x+.42*cos(t),y+.48*sin(t),.48) for t in [pi*.18+j*pi*1.64/24 for j in range(25)]],.10,'9baba9')
 elif i==2:
  for x in [-1.7,1.7]:box(x,0,1.51,.055,3.5,.04,gold,.01)
  for y in [-1.7,1.7]:box(0,y,1.51,3.5,.055,.04,gold,.01)
 elif i==3:
  for j in range(3):box(-.7+j*.55,-.385,1.65,.35,.025,.6,['376e84','4d8997','65a1a8'][j],.01)
 elif i==4:
  ball(0,0,.52,.95,.8,.13,'663b24')
  for x,z in [(-.5,1),(0,1.25),(.5,1.05)]:
   ball(x,0,z,.25,.25,.62,'e88930');ball(x,-.12,z-.18,.18,.17,.34,'f8c45c')
 elif i==5:
  for z in [.55,1.65,2.12]:box(0,0,z,.52,.52,.12,gold,.035)
 elif i==6:
  for j in range(8):
   t=j*pi/4;tube([(r*cos(t),r*sin(t),2.12) for r in [.25,.55,.85]],.025,gold)
 elif i in [7,8]:
  for x in [-1.65,1.65]:
   for z in [.48,1.95]:ball(x,-.77,z,.08,.04,.08,'a9b6b5')
  for j in range(3):box(-.75+j*.5,-.81,.53,.25,.06,.1,'c4b795',.02)

s.render.filepath=str(Path('assets/amenities.png').resolve())
bpy.ops.render.render(write_still=True)
