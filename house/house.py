"""Маленький домик для Blender.
Запуск: Blender -> Scripting -> открыть этот файл -> Run Script.
Или из терминала: blender --background --python house.py
"""
import bpy
import math
import os

# --- очистить сцену ---
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def mat(name, color, rough=0.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    return m


def box(name, loc, size, material):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(material)
    return o


wall = mat("Walls", (0.93, 0.85, 0.70))
roof = mat("Roof", (0.55, 0.12, 0.08))
wood = mat("Door", (0.35, 0.20, 0.10))
glass = mat("Glass", (0.55, 0.75, 0.95), 0.1)
frame = mat("Frame", (0.95, 0.95, 0.95))
grass = mat("Grass", (0.20, 0.45, 0.15), 0.9)
brick = mat("Chimney", (0.45, 0.25, 0.20))

W, D, H = 3.0, 2.5, 2.0  # ширина, глубина, высота стен

# --- земля и стены ---
bpy.ops.mesh.primitive_plane_add(size=20)
bpy.context.object.name = "Ground"
bpy.context.object.data.materials.append(grass)

box("Walls", (0, 0, H / 2), (W, D, H), wall)

# --- крыша (треугольная призма) ---
over = 0.25
rh = 1.2
hw, hd = W / 2 + over, D / 2 + over
verts = [
    (-hw, -hd, H), (hw, -hd, H), (hw, hd, H), (-hw, hd, H),
    (-hw, 0, H + rh), (hw, 0, H + rh),
]
faces = [(0, 1, 5, 4), (3, 4, 5, 2), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)]
me = bpy.data.meshes.new("Roof")
me.from_pydata(verts, [], faces)
me.update()
r = bpy.data.objects.new("Roof", me)
scene.collection.objects.link(r)
r.data.materials.append(roof)
sol = r.modifiers.new("Thickness", "SOLIDIFY")
sol.thickness = 0.08

# --- труба ---
box("Chimney", (0.8, 0.45, H + 0.9), (0.35, 0.35, 1.0), brick)

# --- дверь (передняя стена смотрит на -Y) ---
fy = -D / 2
box("Door", (0, fy - 0.02, 0.6), (0.6, 0.05, 1.2), wood)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.04, location=(0.2, fy - 0.06, 0.6))
bpy.context.object.name = "Knob"
bpy.context.object.data.materials.append(frame)

# --- окна ---
for x in (-0.95, 0.95):
    box("WindowFrame", (x, fy - 0.02, 1.2), (0.6, 0.04, 0.6), frame)
    box("Window", (x, fy - 0.04, 1.2), (0.5, 0.04, 0.5), glass)
    box("Mullion", (x, fy - 0.06, 1.2), (0.04, 0.02, 0.5), frame)
    box("Mullion", (x, fy - 0.06, 1.2), (0.5, 0.02, 0.04), frame)
# боковое окно
box("SideFrame", (W / 2 + 0.02, 0, 1.2), (0.04, 0.6, 0.6), frame)
box("SideWindow", (W / 2 + 0.04, 0, 1.2), (0.04, 0.5, 0.5), glass)

# --- свет и камера ---
bpy.ops.object.light_add(type="SUN", rotation=(math.radians(50), math.radians(15), math.radians(-30)))
bpy.context.object.data.energy = 4
scene.world = bpy.data.worlds.new("Sky")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.6, 0.78, 1.0, 1)
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.8

bpy.ops.object.camera_add(location=(6.5, -8.0, 4.2))
cam = bpy.context.object
target = bpy.data.objects.new("Target", None)
target.location = (0, 0, 1.3)
scene.collection.objects.link(target)
c = cam.constraints.new("TRACK_TO")
c.target = target
scene.camera = cam

# --- рендер (если запущено в фоне) ---
if bpy.app.background:
    out = os.path.dirname(os.path.abspath(__file__))
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.render.resolution_x, scene.render.resolution_y = 1280, 800
    scene.render.filepath = os.path.join(out, "house.png")
    bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, "house.blend"))
