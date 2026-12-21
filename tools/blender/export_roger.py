"""
Exports the Character Creator "Roger" character as a browser-friendly, skinned glb.

  Blender -b --disable-autoexec "Roger Blender.blend" -P tools/blender/export_roger.py -- <out.glb>

The .blend uses Reallusion's custom shader groups, which glTF cannot carry, so every material is rebuilt as a
plain Principled BSDF from the textures packed in the file (diffuse, normal, opacity), downsized for the web.
The armature is put back in its rest pose so the game can pose the bones itself.
"""
import os
import sys

import bpy
import numpy as np

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else os.path.join(os.path.dirname(bpy.data.filepath), "roger.glb")

arm = bpy.data.objects["Roger"]

# ---- strip the studio scene (lights, camera, floor) and meshes the game never sees ----
DROP = {"Plane", "Camera", "Empty", "Area", "Area.001", "Area.002", "Area.003", "CC_Base_EyeOcclusion", "CC_Base_TearLine"}
for n in DROP:
    o = bpy.data.objects.get(n)
    if o:
        bpy.data.objects.remove(o, do_unlink=True)

# ---- rest pose, no baked motion or face morphs ----
arm.animation_data_clear()
arm.data.pose_position = "REST"
for pb in arm.pose.bones:
    pb.location = (0, 0, 0)
    pb.rotation_quaternion = (1, 0, 0, 0)
    pb.rotation_euler = (0, 0, 0)
    pb.scale = (1, 1, 1)

meshes = [o for o in bpy.data.objects if o.type == "MESH"]
for o in meshes:
    if o.data.shape_keys:
        o.animation_data_clear()
        o.shape_key_clear()
    for m in list(o.modifiers):
        if m.type != "ARMATURE":
            o.modifiers.remove(m)

# ---- materials ----
def socket_image(mat, *sockets):
    if not mat or not mat.use_nodes:
        return None
    for n in mat.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image:
            for o in n.outputs:
                for l in o.links:
                    if l.to_socket.name in sockets:
                        return n.image
    return None


def pixels(img, size):
    c = img.copy()
    c.scale(size, size)
    a = np.empty(size * size * 4, dtype=np.float32)
    c.pixels.foreach_get(a)
    bpy.data.images.remove(c)
    return a


TMP = os.path.join(os.path.dirname(out), "roger_tex")
os.makedirs(TMP, exist_ok=True)


def new_image(name, arr, size, fmt, color=True):
    # write the pixels to a real file and load that back: generated images lose their buffer when packed
    im = bpy.data.images.new(name + "_gen", size, size, alpha=True)
    im.pixels.foreach_set(arr)
    im.update()
    ext = "png" if fmt == "PNG" else "jpg"
    im.filepath_raw = os.path.join(TMP, f"{name}.{ext}")
    im.file_format = fmt
    im.save()
    bpy.data.images.remove(im)
    im = bpy.data.images.load(os.path.join(TMP, f"{name}.{ext}"))
    im.colorspace_settings.name = "sRGB" if color else "Non-Color"
    im.pack()
    return im


LUM = np.array([0.30, 0.59, 0.11], dtype=np.float32)


def grey_hair(rgb):
    """Salt-and-pepper: drain most of the warm brown and lift it, so the hair and beard read as greying."""
    lum = (rgb @ LUM)[:, None]
    return np.clip(rgb * 0.30 + lum * 0.70 * 1.12, 0, 1)


def green_eyes(rgb):
    """Re-colour only the saturated (iris) pixels, keeping their light/dark pattern: brown becomes a steel blue-grey."""
    sat = rgb.max(1) - rgb.min(1)
    lum = (rgb @ LUM)[:, None]
    iris = np.clip(lum * np.array([0.85, 1.2, 1.5], dtype=np.float32), 0, 1)
    return np.where((sat > 0.14)[:, None], iris, rgb)


def pale_skin(rgb):
    return np.clip(rgb * np.array([0.975, 0.965, 1.0], dtype=np.float32), 0, 1)


def build(src, size=512, alpha=False, normal=0, rough=0.6, flat=None, tint=None):
    name = "W_" + src.name
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0.0
    if flat:
        bsdf.inputs["Base Color"].default_value = flat[:4]
        bsdf.inputs["Alpha"].default_value = flat[3]
        return m
    diff = socket_image(src, "Diffuse Map", "Cornea Diffuse Map")
    if diff:
        arr = pixels(diff, size)
        if tint:
            arr.reshape(-1, 4)[:, :3] = tint(arr.reshape(-1, 4)[:, :3])
        if alpha:
            op = socket_image(src, "Alpha Map")
            if op:
                arr[3::4] = pixels(op, size)[0::4]  # opacity is stored in the red channel
        arr_img = new_image(name + "_col", arr, size, "PNG" if alpha else "JPEG")
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = arr_img
        nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha:
            nt.links.new(t.outputs["Alpha"], bsdf.inputs["Alpha"])
    nrm = socket_image(src, "Normal Map")
    if nrm and normal:
        na = pixels(nrm, normal)
        na[3::4] = 1.0
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = new_image(name + "_nrm", na, normal, "JPEG", color=False)
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 0.8
        nt.links.new(t.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return m


# (name regex-free lookup) -> how to build
SPEC = {
    "Std_Skin_Head": dict(tint=pale_skin, size=2048, normal=1024, rough=0.5),
    "Std_Skin_Body": dict(tint=pale_skin, size=1024, normal=1024, rough=0.55),
    "Std_Skin_Arm": dict(tint=pale_skin, size=1024, normal=1024, rough=0.55),
    "Std_Skin_Leg": dict(tint=pale_skin, size=1024, normal=1024, rough=0.55),
    "Std_Nails": dict(size=512, rough=0.3),
    "Std_Eyelash": dict(size=1024, alpha=True, rough=0.6),
    "Std_Eye_L": dict(tint=green_eyes, size=512, rough=0.25),
    "Std_Eye_R": dict(tint=green_eyes, size=512, rough=0.25),
    "Std_Cornea_L": dict(flat=(1, 1, 1, 0.07), rough=0.0),
    "Std_Cornea_R": dict(flat=(1, 1, 1, 0.07), rough=0.0),
    "Std_Upper_Teeth": dict(size=512, rough=0.35),
    "Std_Lower_Teeth": dict(size=512, rough=0.35),
    "Std_Tongue": dict(size=512, rough=0.5),
    "Boxers": dict(size=1024, alpha=False, normal=0, rough=0.8),
    "Hair": dict(tint=grey_hair, size=1024, alpha=True, rough=0.55),
    "Scalp": dict(size=512, alpha=True, rough=0.8),
    "Beard": dict(tint=grey_hair, size=512, alpha=True, rough=0.6),
}
cache = {}
for o in meshes:
    for slot in o.material_slots:
        src = slot.material
        if not src:
            continue
        key = src.name
        base = key.split(".")[0]
        if base not in SPEC:
            print("no spec for", key)
            continue
        if key not in cache:
            cache[key] = build(src, **SPEC[base])
            cache[key].name = "R_" + key
        slot.material = cache[key]


# ---- our own look: pyjamas, slippers and round glasses, skinned to the same skeleton as the body ----
import bmesh
import math
from mathutils import Vector

body = bpy.data.objects["CC_Base_Body"]
boxers = bpy.data.objects.get("Boxers")
if boxers:
    meshes = [o for o in meshes if o != boxers]
    bpy.data.objects.remove(boxers, do_unlink=True)
MW = body.matrix_world
SC = MW.to_scale().x  # 0.01: the mesh is in centimetres


def plaid(size, base, band, line, weave=0.03, cells=4):
    """A tileable flannel plaid: wide soft bands crossing, with a thin contrasting pinstripe."""
    yy, xx = np.mgrid[0:size, 0:size]
    cell = size // cells
    u = (xx % cell) / cell
    v = (yy % cell) / cell
    col = np.ones((size, size, 3), dtype=np.float32) * np.array(base, dtype=np.float32)
    bx, by = (u < 0.34), (v < 0.34)
    col[bx] = np.array(band, dtype=np.float32)
    col[by] = np.array(band, dtype=np.float32)
    col[bx & by] = np.array(band, dtype=np.float32) * 0.72
    for m in (np.abs(u - 0.62) < 0.018, np.abs(v - 0.62) < 0.018):
        col[m] = np.array(line, dtype=np.float32)
    rng = np.random.default_rng(7)
    col *= (1.0 - weave + weave * 2 * rng.random((size, size, 1))).astype(np.float32)
    out = np.ones((size, size, 4), dtype=np.float32)
    out[..., :3] = np.clip(col, 0, 1)
    return out.reshape(-1)


def fuzz(size, base):
    rng = np.random.default_rng(3)
    n = rng.random((size, size, 1)).astype(np.float32)
    out = np.ones((size, size, 4), dtype=np.float32)
    out[..., :3] = np.clip(np.array(base, dtype=np.float32) * (0.7 + 0.6 * n), 0, 1)
    return out.reshape(-1)


def fabric(name, img, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = 0.0
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = img
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    return m


def flat_mat(name, rgba, rough=0.4, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = rgba
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


# sRGB values of the pyjama palette (teal flannel, mustard pinstripe, cream piping)
TEAL, DEEP, MUSTARD, CREAM = (0.10, 0.36, 0.40), (0.07, 0.25, 0.30), (0.86, 0.66, 0.22), (0.93, 0.89, 0.78)
plaid_img = new_image("pj_plaid", plaid(512, TEAL, DEEP, MUSTARD), 512, "JPEG")
M_PLAID = fabric("G_Plaid", plaid_img, 0.92)
M_TRIM = flat_mat("G_Trim", (0.78, 0.56, 0.15, 1), 0.85)
M_SLIP = fabric("G_Slipper", new_image("slipper_fuzz", fuzz(256, (0.52, 0.30, 0.22)), 256, "JPEG"), 1.0)


def garment(name, keep, inflate, trim, mats, tile=3.2, cuts=(), splits=(), smooth=2):
    """Copy the body faces that pass `keep`, push them out along the normals, UV them and weight them like the body."""
    ob = body.copy()
    ob.data = body.data.copy()
    ob.name = name
    body.users_collection[0].objects.link(ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    kill = [f for f in bm.faces if not keep(MW @ f.calc_center_median())]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    bm.verts.ensure_lookup_table()
    for v in [v for v in bm.verts if not v.link_faces]:
        bm.verts.remove(v)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * (inflate(MW @ v.co) / SC)
    if smooth:  # iron out the muscle ridges so the cloth hangs rather than clings
        bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        for _ in range(smooth - 1):
            bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    inv, inv3 = MW.inverted(), MW.inverted().to_3x3()

    def plane(co, no, clear):
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=inv @ Vector(co), plane_no=(inv3 @ Vector(no)).normalized(),
                               clear_inner=clear, clear_outer=False)
    for co, no in cuts:      # exact, straight edges: keep the side the normal points to
        plane(co, no, True)
    for co, no in splits:    # extra edge loops so the piping boundary is a clean line
        plane(co, no, False)
    for v in [v for v in bm.verts if not v.link_faces]:
        bm.verts.remove(v)
    bm.normal_update()
    uv = bm.loops.layers.uv.verify()
    trims = []
    for f in bm.faces:
        c = MW @ f.calc_center_median()
        trims.append(1 if trim(c) else 0)
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            p = MW @ l.vert.co
            a, b = ((p.y, p.z), (p.x, p.z), (p.x, p.y))[ax]
            l[uv].uv = (a * tile, b * tile)
        f.smooth = True
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.clear()
    for m in mats:
        ob.data.materials.append(m)
    for poly, t in zip(ob.data.polygons, trims):  # (clearing the slots above resets every face to slot 0)
        poly.material_index = t
    return ob


def shirt_keep(c):
    top = 1.405 + min(0.05, max(0.0, abs(c.x) - 0.06) * 0.9)
    return 0.86 < c.z < top and abs(c.x) < 0.67


def shirt_inflate(c):
    # a loose, boxy top: roomy over the belly and flaring at the hem, a little closer on the arms
    return (0.050 if (abs(c.x) < 0.25 and c.z < 1.30) else 0.034) + (0.018 if c.z < 1.0 else 0.0)


def shirt_trim(c):
    return (abs(c.x) < 0.11 and c.z > 1.36) or abs(c.x) > 0.60 or c.z < 0.93


UP, RIGHT, LEFT = (0, 0, 1), (1, 0, 0), (-1, 0, 0)
shirt = garment("PJ_Shirt", shirt_keep, shirt_inflate, shirt_trim, [M_PLAID, M_TRIM],
                cuts=[((0, 0, 0.90), UP), ((0.625, 0, 0), LEFT), ((-0.625, 0, 0), RIGHT)],
                splits=[((0, 0, 0.935), UP), ((0.60, 0, 0), RIGHT), ((-0.60, 0, 0), RIGHT)])
pants = garment("PJ_Pants", lambda c: -0.02 < c.z < 1.0 and abs(c.x) < 0.32,
                lambda c: 0.040 + 0.022 * min(1.0, c.z / 0.7), lambda c: c.z < 0.09, [M_PLAID, M_TRIM],
                cuts=[((0, 0, 0.02), UP), ((0, 0, 0.955), (0, 0, -1))], splits=[((0, 0, 0.09), UP)])
slippers = garment("PJ_Slippers", lambda c: c.z < 0.05 and abs(c.x) < 0.32, lambda c: 0.016, lambda c: False, [M_SLIP, M_SLIP],
                   tile=6, cuts=[((0, 0, 0.012), (0, 0, -1))], smooth=1)

# round wire glasses: two rims, a bridge and two temples, rigidly weighted to the head bone
mats_g = flat_mat("G_Frame", (0.07, 0.07, 0.08, 1), 0.3, 0.8)
parts = []
for sx in (-1, 1):
    bpy.ops.mesh.primitive_torus_add(major_radius=0.0265, minor_radius=0.0022, major_segments=40, minor_segments=8,
                                     location=(sx * 0.0315, -0.090, 1.627), rotation=(math.pi / 2, 0, 0))
    parts.append(bpy.context.active_object)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.0016, depth=0.105,
                                        location=(sx * 0.066, -0.040, 1.627), rotation=(math.pi / 2, 0, 0))
    parts.append(bpy.context.active_object)
bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.0016, depth=0.012, location=(0, -0.090, 1.635), rotation=(0, math.pi / 2, 0))
parts.append(bpy.context.active_object)
bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
glasses = bpy.context.active_object
glasses.name = "Glasses"
glasses.data.transform(MW.inverted() @ glasses.matrix_world)  # world -> the body's centimetre space, so it can share the body's transform
glasses.parent = body.parent
glasses.matrix_parent_inverse = body.matrix_parent_inverse.copy()
glasses.matrix_basis = body.matrix_basis.copy()
glasses.data.materials.clear()
glasses.data.materials.append(mats_g)
vg = glasses.vertex_groups.new(name="CC_Base_Head")
vg.add([v.index for v in glasses.data.vertices], 1.0, "REPLACE")
mod = glasses.modifiers.new("Armature", "ARMATURE")
mod.object = arm
for o in (shirt, pants, slippers, glasses):
    for m in o.modifiers:
        if m.type == "ARMATURE":
            m.object = arm
meshes += [shirt, pants, slippers, glasses]

# ---- export ----
bpy.ops.object.select_all(action="DESELECT")
for o in meshes + [arm]:
    o.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.export_scene.gltf(
    filepath=out, export_format="GLB", use_selection=True, export_apply=False, export_animations=False,
    export_morph=False, export_skins=True, export_image_format="AUTO", export_jpeg_quality=82,
    export_yup=True, export_cameras=False, export_lights=False, export_extras=False,
)
print("wrote", out, os.path.getsize(out) // 1024, "KB")
