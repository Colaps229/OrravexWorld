# Blender 4.3: blender -b --python art/electrical.py
# Outputs electrical.png and electrical.blend in the working directory.
from pathlib import Path
import bpy,bmesh,random,math,os
from mathutils import Vector as V
from math import sin,cos,pi
from random import uniform as u,choice
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.samples=8
s.cycles.max_bounces=2
s.cycles.use_denoising=True
s.render.film_transparent=True
s.render.resolution_x=1536
s.render.resolution_y=1792
s.render.resolution_percentage=100
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.world=bpy.data.worlds.new('Sky')
s.world.color=(.47,.59,.8)
angle=math.radians(62)
up=V((0,sin(angle),cos(angle)))
view=V((0,-cos(angle),sin(angle)))
bpy.ops.object.camera_add(location=view*60,rotation=(pi/2-angle,0,0))
s.camera=bpy.context.object
s.camera.data.type='ORTHO'
s.camera.data.ortho_scale=42
for v,power,color in [((-5,-4,8),4.2,(1,.86,.63)),((3,4,5),2.3,(.8,.91,1))]:
 bpy.ops.object.light_add(type='SUN',rotation=(-V(v)).to_track_quat('-Z','Y').to_euler())
 sun=bpy.context.object.data
 sun.energy=power
 sun.angle=.19
 sun.color=color
s.render.resolution_x=s.render.resolution_y=900
s.camera.data.ortho_scale=18
s.cycles.samples=14
random.seed(18)
mats={}
def material(color):
 if color in mats:return mats[color]
 m=bpy.data.materials.new(color)
 m.use_nodes=True
 tree=m.node_tree
 shader=tree.nodes.get('Principled BSDF')
 rgb=[(int(color[i:i+2],16)/255)**2.2 for i in (0,2,4)]
 wood=color in woods
 tex=tree.nodes.new('ShaderNodeTexNoise')
 tex.inputs['Scale'].default_value=4 if wood else 15
 tex.inputs['Detail'].default_value=4
 tex.inputs['Distortion'].default_value=1.2 if wood else .3
 coord=tree.nodes.new('ShaderNodeTexCoord')
 mapping=tree.nodes.new('ShaderNodeMapping')
 mapping.inputs['Scale'].default_value=(.35,3,1) if wood else (1,1,1)
 tree.links.new(coord.outputs['Generated'],mapping.inputs['Vector'])
 tree.links.new(mapping.outputs[0],tex.inputs[0])
 ramp=tree.nodes.new('ShaderNodeValToRGB')
 for el,v,pos in zip(ramp.color_ramp.elements,[.85,1.08],[.31,.69]):
  el.position=pos;el.color=(*[q*v for q in rgb],1)
 tree.links.new(tex.outputs[0],ramp.inputs[0])
 tree.links.new(ramp.outputs[0],shader.inputs[0])
 bump=tree.nodes.new('ShaderNodeBump')
 bump.inputs['Strength'].default_value=.08
 bump.inputs['Distance'].default_value=.044
 tree.links.new(tex.outputs[0],bump.inputs['Height'])
 tree.links.new(bump.outputs[0],shader.inputs['Normal'])
 if color in ['708896','384858','efbf58']:shader.inputs['Metallic'].default_value=.45
 mats[color]=m
 return m
def box(x,y,z,w,d,h,col,r=.06,rot=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=origin+V((x,y,z)))
 o=bpy.context.object;o.dimensions=(w,d,h)
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 o.rotation_euler.z=rot
 mod=o.modifiers.new('Rounded','BEVEL');mod.width=min(r,min(w,d,h)*.48);mod.segments=4
 o.modifiers.new('Normals','WEIGHTED_NORMAL')
 o.data.materials.append(material(col))
def ball(x,y,z,w,d,h,col):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,location=origin+V((x,y,z)))
 o=bpy.context.object;o.scale=(w,d,h)
 for f in o.data.polygons:f.use_smooth=True
 o.data.materials.append(material(col))
 return o
woods=['774527','a15b2d','bb773c','92502a','d28c50']
s.render.resolution_x=1200;s.render.resolution_y=900
s.camera.data.ortho_scale=24
s.cycles.samples=28
metal='708896';dark='384858';gold='efbf58';rubber='202b34';ivory='c2c8b6'
def bolt(x,y,z):ball(x,y,z,.065,.065,.045,metal)
def vent(x,y,z,w,d):
 box(x,y,z,w,d,.09,rubber)
 for j in range(7):box(x-w*.43+j*w*.143,y,z+.07,.055,d*.9,.06,metal,.015)
def panel(x,y,z,w,d,col=dark):
 box(x,y,z,w,d,.25,metal)
 box(x,y,z+.15,w-.16,d-.16,.12,col)
 for xx in [x-w/2+.15,x+w/2-.15]:
  for yy in [y-d/2+.15,y+d/2-.15]:bolt(xx,yy,z+.24)
for i in range(11):
 origin=V(((i%4-1.5)*6,0,0))+up*((1-i//4)*6-.48)
 if i==0:
  for x in [-1.65,1.65]:box(x,0,.3,.22,4.7,.5,metal)
  panel(0,0,.7,5.3,4.9,'1e374f')
  for x in range(6):
   for y in range(5):
    xx=(x-2.5)*.81;yy=(y-2)*.87
    box(xx,yy,.91,.74,.8,.07,['244e76','285881','2d5f89'][(x+y)%3],.035)
    for q in [-.2,0,.2]:box(xx+q,yy,.96,.012,.75,.015,'8dafa9',.003)
 elif i==1:
  panel(0,0,.25,4.7,4.5)
  box(-.45,.2,.92,3.3,3.6,1.35,'66725f',.22)
  vent(-.5,.5,1.67,2.4,2)
  box(-.45,-1.61,1.05,2.7,.22,1.3,rubber)
  box(-.45,-1.76,1.03,2.2,.13,.75,'a15b2d')
  for j in range(5):box(-1.28+j*.42,-1.86,1.03,.09,.1,.69,metal)
  box(1.65,.9,1.35,.45,.5,2.6,dark)
  box(1.65,.9,2.66,.75,.76,.17,metal)
  panel(1.5,-1,1.1,.75,1.1)
  ball(1.5,-1,1.3,.15,.2,.05,'7bb68b')
 elif i==2:
  panel(0,0,.22,4.8,4.2)
  for x in [-1.13,1.13]:
   box(x,0,.95,1.9,3.4,1.5,'506c63',.2)
   panel(x,0,1.71,1.96,3.46)
   for y in [-1.1,1.1]:
    box(x,y,1.9,.6,.48,.23,'b9553e' if y>0 else '3d454c')
    bolt(x,y,2.04)
   box(x,0,1.9,1.3,.65,.04,gold)
  box(0,-1.8,1.3,3.5,.23,.24,metal)
 elif i==3:
  ball(0,0,.3,2.4,2.4,.3,dark)
  ball(0,0,.55,2.1,2.1,.35,metal)
  for j in range(8):
   a=j*pi/4;bolt(1.8*cos(a),1.8*sin(a),.8)
  ball(0,0,.9,.82,.82,.9,ivory)
  for j in range(8):
   a=j*pi/4;box(1.1*cos(a),1.1*sin(a),.8,.7,.18,.17,dark,rot=a)
 elif i in [4,5]:
  panel(0,0,.3,4.5,4.3)
  box(0,0,1,4,3.7,1.3,'a5aaa3' if i==5 else '7b7c69',.2)
  if i==4:
   for j in range(9):
    x=(j-4)*.38;box(x,.2,1.8,.17,2.7,.55,dark)
    box(x,-.15,1.85,.045,1.8,.12,'ba6c35')
  else:
   ball(-.6,0,1.77,1.1,1.1,.14,rubber)
   for j in range(8):box(-.6,0,1.95,2,.07,.05,metal,rot=j*pi/8)
   ball(-.6,0,2,.25,.25,.08,metal)
   vent(1.1,.3,1.75,.7,2.4)
  panel(0,-1.6,1.77,3.4,.5)
  ball(1.3,-1.6,1.96,.11,.11,.045,'79c4a4')
 elif i==6:
  ball(0,0,.2,1.45,1.45,.2,dark)
  box(0,0,1.1,.22,.22,2,metal)
  ball(0,0,2.1,1.5,1.5,.45,'e9dbb0')
  ball(0,0,2.3,1.2,1.2,.35,'fff2c4')
  for j in range(6):
   a=j*pi/3;ball(1.38*cos(a),1.38*sin(a),2.1,.08,.08,.12,gold)
 elif i==7:
  panel(0,0,.3,4.5,4.5)
  for x in [-1.7,1.7]:
   for y in [-1.7,1.7]:bolt(x,y,.6)
  ball(0,0,.85,1.7,1.7,.65,'65756b')
  ball(0,0,1.3,.9,.9,.3,dark)
  for x in [-1.2,1.2]:vent(x,0,1.35,.4,1.6)
 elif i==8:
  box(0,.2,.25,3.7,2.2,.35,dark)
  box(0,.2,.7,.6,.6,1,metal)
  panel(0,0,1.1,5.1,3.6,rubber)
  box(-.15,.1,1.3,4.5,2.9,.08,'223d51')
  box(-.15,.9,1.35,4.1,.11,.03,'446574')
  ball(2.1,-1.52,1.32,.07,.07,.04,'7bb68b')
 elif i==9:
  for x in [-1.9,1.9]:
   for y in [-1.7,1.7]:box(x,y,.6,.4,.4,1.2,dark)
  panel(0,0,1.1,5.1,4.6)
  box(-.8,.6,1.65,2.8,2.1,.8,'567b73')
  for j in range(8):box(-.8,-.4+j*.21,2.1,2.4,.07,.07,metal)
  box(1.3,.4,2.1,.55,.6,1.6,metal)
  box(.8,.4,2.9,1.4,.6,.45,'567b73')
  box(.2,.4,2.5,.14,.14,.55,metal)
  panel(1.5,-1.3,1.5,1.3,.7)
  for x in [1.1,1.5,1.9]:ball(x,-1.3,1.7,.08,.08,.05,'b8ce95')
 elif i==10:
  panel(0,0,.4,4.7,4.5)
  for x in [-1.55,1.55]:
   box(x,0,.95,.3,3.8,1,metal)
  for y in [-1.35,-.45,.45,1.35]:
   box(0,y,1.45,3.8,.46,.3,'e7d4d9',.14)
   for x in [-1.85,1.85]:box(x,y,1.45,.2,.52,.4,metal)
s.render.filepath=str(Path('electrical.png').resolve())
bpy.ops.wm.save_as_mainfile(filepath=str(Path('electrical.blend').resolve()))
bpy.ops.render.render(write_still=True)
