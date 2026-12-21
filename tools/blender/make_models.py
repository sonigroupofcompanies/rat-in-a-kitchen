"""
Builds the 3D characters for Rat in a Kitchen in Blender and exports them as .glb.

Run (Blender 3.6+ / 4.x):
    blender -b -P tools/blender/make_models.py

Output: client/public/models/{rat,human,cat}.glb
The game loads these automatically; if they are missing it uses built-in low-poly models.

Conventions the game relies on:
  * the model faces +X in Blender (exported as +X in glTF), Z is up
  * the rat's fur material is named "Fur" so each rat can be tinted a different colour
  * limbs are separate objects named LegL/LegR/ArmL/ArmR (human), LegFL/LegFR/LegBL/LegBR + Tail (cat),
    FootFL/FootFR/FootBL/FootBR + Tail (rat), with their origin at the hip/shoulder — the game swings them
You can also open the generated files in Blender, sculpt/re-texture them and re-export
with the same names (File > Export > glTF 2.0, format .glb, +Y up).
"""
import math
import os

import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "client", "public", "models")
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, rgba, rough=0.8, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return m


def finish(o, m, smooth=True):
    o.data.materials.append(m)
    if smooth:
        bpy.ops.object.shade_smooth()
    return o


def sphere(loc, scale, m, seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=loc)
    o = bpy.context.active_object
    o.scale = scale
    return finish(o, m)


def cylinder(loc, r, depth, m, rot=(0, 0, 0), r2=None, verts=24):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=depth, location=loc, rotation=rot)
    return finish(bpy.context.active_object, m)


def cone(loc, r, depth, m, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=0, depth=depth, location=loc, rotation=rot)
    return finish(bpy.context.active_object, m)


def cube(loc, size, m):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.active_object
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    bpy.ops.object.modifier_add(type="BEVEL")
    o.modifiers["Bevel"].width = min(size) * 0.15
    o.modifiers["Bevel"].segments = 3
    return finish(o, m)


def tube(points, radius, m):
    """A smooth tube through `points` (used for tails)."""
    curve = bpy.data.curves.new("tail", type="CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 4
    curve.use_fill_caps = True
    spline = curve.splines.new("NURBS")
    spline.points.add(len(points) - 1)
    for p, co in zip(spline.points, points):
        p.co = (co[0], co[1], co[2], 1)
    spline.use_endpoint_u = True
    spline.order_u = 3
    obj = bpy.data.objects.new("Tail", curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(m)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    return obj


def joint(o, name, pivot):
    """Name a limb and move its origin to the hip/shoulder so the game can swing it."""
    o.name = name
    o.data.name = name
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.context.scene.cursor.location = pivot
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    bpy.context.scene.cursor.location = (0, 0, 0)
    return o


def attach(child, parent):
    """Parent child to parent without moving it (e.g. a hand to its arm)."""
    bpy.context.view_layer.update()
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()
    return child


def export(name):
    bpy.ops.object.select_all(action="SELECT")
    path = os.path.join(OUT, f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_vertex_color="ACTIVE")
    print("wrote", path)


# ---------------------------------------------------------------- rat
def paint_vertex_colors(obj, fn):
    """Bake a colour gradient into the mesh (exported as glTF COLOR_0)."""
    mesh = obj.data
    attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    for i, v in enumerate(mesh.vertices):
        co = obj.matrix_world @ v.co
        attr.data[i].color = (*fn(co), 1.0)
    mesh.color_attributes.active_color = attr


def smart_uv(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")


def make_rat():
    """A brown-rat shape: one smooth metaball body, tapered tail, long hind feet, whiskers."""
    reset()
    fur = mat("Fur", (0.8, 0.8, 0.8, 1), rough=0.9)        # white base: the game tints + adds fur
    skin = mat("Skin", (0.86, 0.62, 0.6, 1), rough=0.5)
    tailm = mat("TailSkin", (0.72, 0.58, 0.56, 1), rough=0.45)
    eye = mat("Eye", (0.01, 0.01, 0.012, 1), rough=0.03)
    nose = mat("Nose", (0.78, 0.42, 0.47, 1), rough=0.3)
    whisk = mat("Whisker", (0.85, 0.85, 0.82, 1), rough=0.4)

    # body: metaballs blend into one organic surface
    mb = bpy.data.metaballs.new("RatBody")
    mb.resolution = 0.018
    mb.render_resolution = 0.018
    mb.threshold = 0.5
    body = bpy.data.objects.new("RatBody", mb)
    bpy.context.collection.objects.link(body)

    def ell(co, r, sx, sy, sz):
        e = mb.elements.new()
        e.type = "ELLIPSOID"
        e.co = co
        e.radius = r
        e.size_x, e.size_y, e.size_z = sx, sy, sz
        return e

    ell((-0.20, 0, 0.17), 0.22, 1.25, 1.3, 1.05)   # big rounded haunches
    ell((-0.02, 0, 0.18), 0.2, 1.35, 1.2, 1.0)     # back
    ell((0.15, 0, 0.17), 0.15, 1.2, 1.1, 1.0)       # shoulders
    ell((0.30, 0, 0.19), 0.12, 1.25, 1.05, 0.95)      # head
    ell((0.43, 0, 0.17), 0.075, 1.5, 0.9, 0.8)     # muzzle
    ell((0.51, 0, 0.165), 0.04, 1.4, 0.75, 0.7)     # snout tip
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    bpy.ops.object.convert(target="MESH")
    rat = bpy.context.active_object
    rat.name = "RatBody"
    for o in list(bpy.data.objects):
        if o.type == "META":
            bpy.data.objects.remove(o)
    bpy.ops.object.shade_smooth()
    rat.data.materials.append(fur)

    def coat(co):
        # dorsal stripe darker, belly cream, muzzle slightly pink
        up = max(0.0, min(1.0, (co.z - 0.08) / 0.2))
        belly = 1.0 - up
        r = 0.55 + 0.42 * belly
        g = 0.53 + 0.38 * belly
        b = 0.50 + 0.32 * belly
        if co.x > 0.47:
            r, g, b = r * 1.05, g * 0.9, b * 0.9
        return (r, g, b)

    paint_vertex_colors(rat, coat)
    smart_uv(rat)

    # eyes (with a catch-light), nose, big rounded ears with a pink inside
    shine = mat("EyeShine", (1, 1, 1, 1), rough=0.0)
    inner_ear = mat("EarInside", (0.95, 0.62, 0.66, 1), rough=0.45)
    for s in (-1, 1):
        sphere((0.405, s * 0.07, 0.222), (0.026, 0.024, 0.024), eye, seg=16)
        sphere((0.424, s * 0.078, 0.232), (0.007, 0.007, 0.007), shine, seg=8)
        ear = sphere((0.275, s * 0.095, 0.325), (0.02, 0.085, 0.08), skin, seg=16)
        ear.rotation_euler = (s * math.radians(-25), math.radians(-15), s * math.radians(-30))
        ear_in = sphere((0.285, s * 0.095, 0.325), (0.012, 0.06, 0.058), inner_ear, seg=16)
        ear_in.rotation_euler = ear.rotation_euler.copy()
    sphere((0.553, 0, 0.17), (0.02, 0.022, 0.016), nose, seg=12)

    # incisors and a separate lower jaw, so the game can open and close the mouth when the rat bites
    tooth = mat("Tooth", (0.96, 0.9, 0.7, 1), rough=0.35)
    mouth = mat("MouthInside", (0.45, 0.12, 0.14, 1), rough=0.5)
    jawm = mat("Jaw", (0.88, 0.8, 0.72, 1), rough=0.7)
    for s in (-1, 1):
        cone((0.512, s * 0.009, 0.147), 0.0065, 0.032, tooth, rot=(0, math.radians(180), 0), verts=10)  # upper incisors, pointing down
    bpy.ops.object.select_all(action="DESELECT")
    jparts = [
        sphere((0.43, 0, 0.138), (0.07, 0.036, 0.026), jawm, seg=16),
        sphere((0.435, 0, 0.162), (0.05, 0.022, 0.008), mouth, seg=12),   # dark mouth interior, shows when open
    ]
    for s in (-1, 1):
        jparts.append(cone((0.505, s * 0.008, 0.166), 0.006, 0.028, tooth, verts=10))                  # lower incisors, pointing up
    bpy.ops.object.select_all(action="DESELECT")
    for o in jparts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = jparts[0]
    bpy.ops.object.join()
    joint(jparts[0], "Jaw", (0.34, 0, 0.16))

    # whiskers fanning out from the muzzle
    for s in (-1, 1):
        for k in range(5):
            ang = math.radians(15 + k * 11)
            bpy.ops.mesh.primitive_cylinder_add(vertices=4, radius=0.0018, depth=0.24,
                                                location=(0.48 + 0.11 * math.cos(ang) * 0.3, s * (0.035 + 0.11 * math.sin(ang)), 0.17 + (k - 2) * 0.008),
                                                rotation=(math.radians(90), 0, s * ang))
            finish(bpy.context.active_object, whisk, smooth=False)

    # feet: pads + toes, one object per foot, origin at the pad (the game animates these)
    def foot(name, x, y, length):
        bpy.ops.object.select_all(action="DESELECT")
        parts = [sphere((x, y, 0.015), (length, 0.026, 0.014), skin, seg=12)]
        for t in range(4):
            parts.append(sphere((x + length * 0.95, y + (t - 1.5) * 0.013, 0.012), (0.012, 0.006, 0.008), skin, seg=8))
        bpy.ops.object.select_all(action="DESELECT")
        for o in parts:
            o.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        bpy.ops.object.join()
        return joint(parts[0], name, (x, y, 0.015))

    for s in (-1, 1):
        side = "L" if s > 0 else "R"
        foot(f"FootF{side}", 0.17, s * 0.075, 0.032)   # small front paws
        foot(f"FootB{side}", -0.2, s * 0.105, 0.06)    # long hind feet

    # tail: as long as the body, tapering from thick to thin
    curve = bpy.data.curves.new("tail", type="CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 0.03
    curve.bevel_resolution = 4
    curve.use_fill_caps = True
    pts = [(-0.38, 0, 0.13, 1.0), (-0.55, 0.035, 0.07, 0.8), (-0.72, -0.03, 0.035, 0.6),
           (-0.9, 0.04, 0.022, 0.42), (-1.06, -0.01, 0.018, 0.25), (-1.2, 0.02, 0.016, 0.1)]
    spline = curve.splines.new("NURBS")
    spline.points.add(len(pts) - 1)
    for p, (x, y, z, rad) in zip(spline.points, pts):
        p.co = (x, y, z, 1)
        p.radius = rad
    spline.use_endpoint_u = True
    spline.order_u = 3
    tail = bpy.data.objects.new("Tail", curve)
    bpy.context.collection.objects.link(tail)
    tail.data.materials.append(tailm)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = tail
    tail.select_set(True)
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.shade_smooth()
    joint(tail, "Tail", (-0.38, 0, 0.13))
    export("rat")


# ---------------------------------------------------------------- human
def chain(points, step=0.35):
    """Expand a tapered polyline [(x, y, z, r), ...] into closely spaced balls so they fuse into one tube."""
    out = []
    for (x0, y0, z0, r0), (x1, y1, z1, r1) in zip(points, points[1:]):
        L = math.dist((x0, y0, z0), (x1, y1, z1))
        n = max(1, int(L / (min(r0, r1) * step)))
        for i in range(n):
            t = i / n
            out.append(((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t), r0 + (r1 - r0) * t, 1, 1, 1))
    x, y, z, r = points[-1]
    out.append(((x, y, z), r, 1, 1, 1))
    return out


def meta_part(name, elems, material, res=0.05, threshold=0.6):
    """Blend ellipsoids into one smooth organic mesh (each part is its own metaball family)."""
    mb = bpy.data.metaballs.new(name + "MB")
    mb.resolution = res
    mb.render_resolution = res
    mb.threshold = threshold
    obj = bpy.data.objects.new(name + "Meta", mb)
    bpy.context.collection.objects.link(obj)
    for co, r, sx, sy, sz in elems:
        e = mb.elements.new()
        e.type = "ELLIPSOID"
        e.co = co
        e.radius = r
        e.size_x, e.size_y, e.size_z = sx, sy, sz
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    m = bpy.context.active_object
    for o in list(bpy.data.objects):
        if o.type == "META":
            bpy.data.objects.remove(o)
    m.name = name
    m.data.name = name
    bpy.ops.object.shade_smooth()
    m.data.materials.append(material)
    smart_uv(m)
    return m


def make_human():
    """Adult in flannel pyjamas and slippers, ~6 units tall (8x a rat). Faces +X.
    Limbs and torso are dense chains of balls (see chain()) so each part is one solid, smooth shape."""
    reset()
    skin = mat("Skin", (0.93, 0.74, 0.62, 1), rough=0.55)
    pants = mat("Pyjama", (0.6, 0.66, 0.8, 1), rough=0.9)
    top = mat("PyjamaTop", (0.6, 0.66, 0.8, 1), rough=0.9)
    hair = mat("Hair", (0.23, 0.15, 0.1, 1), rough=0.8)
    slipper = mat("Slipper", (0.7, 0.3, 0.36, 1), rough=0.95)
    eye = mat("Eye", (0.05, 0.04, 0.04, 1), rough=0.1)

    for s in (-1, 1):
        side = "L" if s > 0 else "R"
        y = s * 0.33
        leg = meta_part(f"Leg{side}", chain([
            (0.0, y, 2.8, 0.36), (0.03, y, 2.2, 0.33), (0.05, y, 1.62, 0.26),
            (-0.02, y, 1.15, 0.28), (0.0, y, 0.6, 0.24), (0.0, y, 0.3, 0.24),
        ]), pants, res=0.05)
        joint(leg, f"Leg{side}", (0, y, 2.8))
        slip = meta_part(f"Slipper{side}", chain([
            (-0.1, y, 0.15, 0.16), (0.15, y, 0.14, 0.18), (0.42, y, 0.12, 0.14), (0.55, y, 0.1, 0.1),
        ]), slipper, res=0.035)
        attach(slip, leg)

        arm = meta_part(f"Arm{side}", chain([
            (0.0, s * 0.82, 4.62, 0.2), (0.0, s * 0.88, 4.2, 0.17), (0.02, s * 0.9, 3.75, 0.14),
            (0.05, s * 0.9, 3.35, 0.14), (0.06, s * 0.9, 3.05, 0.13),
        ]), top, res=0.04)
        joint(arm, f"Arm{side}", (0, s * 0.8, 4.8))
        hand = meta_part(f"Hand{side}", chain([
            (0.07, s * 0.9, 2.98, 0.1), (0.08, s * 0.9, 2.72, 0.085),
        ]) + [((0.15, s * 0.85, 2.88), 0.05, 1, 1, 1)]                                   # thumb
            + [((0.1, s * (0.9 + (k - 1.5) * 0.042), 2.6), 0.034, 1, 1, 1.7) for k in range(4)],  # four fingers
            skin, res=0.02)
        attach(hand, arm)

    # torso: four vertical chains side by side fuse into a broad, rounded body
    torso = []
    for yy in (-0.42, -0.14, 0.14, 0.42):
        torso += chain([
            (0.0, yy, 2.85, 0.4), (0.04, yy, 3.4, 0.38), (0.04, yy * 1.05, 4.05, 0.4), (0.0, yy * 1.18, 4.8, 0.34),
        ])
    torso = [(co, r, 1.55, 1, 1) for co, r, _, _, _ in torso]  # deeper chest/belly front-to-back
    meta_part("Torso", torso, top, res=0.06)

    meta_part("Head", chain([(0.0, 0, 4.82, 0.25), (0.02, 0, 5.12, 0.22)]) + [
        ((0.03, 0, 5.55), 0.4, 1.05, 1.18, 1.2),   # cranium
        ((0.15, 0, 5.3), 0.27, 1.0, 1.05, 0.85),   # jaw / chin
        ((0.4, 0, 5.47), 0.08, 1.0, 0.7, 1.3),     # nose
    ], skin, res=0.035)
    meta_part("Hair", [
        ((-0.06, 0, 5.8), 0.43, 1.05, 1.22, 0.72),
        ((-0.2, 0, 5.55), 0.38, 0.8, 1.18, 1.05),
        # just-woke-up tufts sticking out of the top and sides
        ((-0.02, 0.2, 6.08), 0.17, 0.8, 0.8, 1.5),
        ((-0.12, -0.22, 6.05), 0.16, 0.8, 0.8, 1.4),
        ((0.12, 0.02, 6.12), 0.14, 0.8, 0.8, 1.6),
        ((-0.3, 0.1, 5.98), 0.15, 0.8, 0.8, 1.3),
    ], hair, res=0.035)
    # face: eye whites + irises, brows, nose bridge, mouth
    sclera = mat("EyeWhite", (0.95, 0.93, 0.9, 1), rough=0.15)
    lips = mat("Lips", (0.72, 0.42, 0.42, 1), rough=0.45)
    for s in (-1, 1):
        sphere((0.355, s * 0.13, 5.63), (0.026, 0.042, 0.026), sclera, seg=16)      # eye white (almond)
        sphere((0.377, s * 0.13, 5.63), (0.01, 0.019, 0.019), eye, seg=12)         # iris / pupil
        brow = sphere((0.37, s * 0.135, 5.69), (0.018, 0.06, 0.013), hair, seg=10)  # eyebrow
        brow.rotation_euler = (s * math.radians(8), 0, 0)
        sphere((0.02, s * 0.27, 5.52), (0.06, 0.04, 0.11), skin, seg=12)          # ears (on the head)
    sphere((0.39, 0, 5.58), (0.04, 0.035, 0.09), skin, seg=12)                    # nose bridge
    sphere((0.43, 0, 5.46), (0.045, 0.06, 0.04), skin, seg=12)                    # nose tip / nostrils
    sphere((0.385, 0, 5.33), (0.02, 0.085, 0.014), lips, seg=12)                 # mouth
    export("human")


# ---------------------------------------------------------------- cat
def tabby(co):
    """Mackerel-tabby colouring: dark stripes on back/legs, pale belly and muzzle (white base, tinted in game)."""
    v = 1.0
    if co.z > 0.62 and math.sin(co.x * 24 + co.y * 6) > 0.45:
        v = 0.5
    if co.z < 0.62 and co.z > 0.12 and math.sin(co.z * 34) > 0.55:
        v = 0.6
    if co.z > 0.9 and co.x < 0.6:
        v *= 0.82  # darker spine
    if co.z < 0.6 and abs(co.y) < 0.12 and -0.5 < co.x < 0.45:
        v = 1.15   # belly
    if co.x > 0.82:
        v = 1.12   # muzzle
    v = min(1.0, v)
    return (v, v * 0.97, v * 0.93)


def make_cat():
    """Domestic tabby, ~1.4 long without tail. Faces +X. Joints: LegFL/LegFR/LegBL/LegBR (top of leg), Tail (root)."""
    reset()
    fur = mat("Fur", (0.9, 0.9, 0.9, 1), rough=0.95)
    pink = mat("Nose", (0.85, 0.5, 0.55, 1), rough=0.4)
    eye = mat("Eye", (0.65, 0.78, 0.25, 1), rough=0.05)
    pupil = mat("Pupil", (0.01, 0.01, 0.01, 1), rough=0.05)
    whisk = mat("Whisker", (0.92, 0.92, 0.9, 1), rough=0.4)
    catchlight = mat("EyeShine", (1, 1, 1, 1), rough=0.0)
    collar_m = mat("Collar", (0.75, 0.08, 0.1, 1), rough=0.5)
    bell_m = mat("Bell", (0.95, 0.75, 0.2, 1), rough=0.25, metal=0.9)

    body = meta_part("CatBody", chain([
        (-0.5, 0, 0.72, 0.27), (-0.2, 0, 0.73, 0.26), (0.12, 0, 0.75, 0.245), (0.38, 0, 0.8, 0.22),
    ]) + chain([(-0.35, 0, 0.6, 0.2), (0.15, 0, 0.62, 0.19)]), fur, res=0.03)  # belly fills the underside
    paint_vertex_colors(body, tabby)

    head = meta_part("CatHead", chain([(0.45, 0, 0.86, 0.14), (0.6, 0, 1.0, 0.13)]) + [
        ((0.72, 0, 1.05), 0.23, 1.0, 1.15, 0.92),   # skull
        ((0.88, 0, 0.98), 0.1, 1.0, 1.25, 0.8),    # muzzle
        ((0.8, 0, 0.93), 0.12, 1.0, 1.4, 0.7),     # cheeks / jaw
    ], fur, res=0.022)
    paint_vertex_colors(head, tabby)

    for s in (-1, 1):
        # ears: furry outer cone with a pink inside
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.075, radius2=0.008, depth=0.17,
                                        location=(0.69, s * 0.115, 1.27), rotation=(s * math.radians(-14), math.radians(-6), 0))
        finish(bpy.context.active_object, fur)
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.05, radius2=0.004, depth=0.12,
                                        location=(0.705, s * 0.115, 1.255), rotation=(s * math.radians(-14), math.radians(-6), 0))
        finish(bpy.context.active_object, pink)
        sphere((0.86, s * 0.08, 1.09), (0.042, 0.04, 0.04), eye, seg=16)
        sphere((0.894, s * 0.08, 1.09), (0.012, 0.008, 0.032), pupil, seg=10)   # slit pupils
        sphere((0.9, s * 0.092, 1.115), (0.008, 0.008, 0.008), catchlight, seg=8)
        for k in range(3):
            ang = math.radians(12 + k * 12)
            bpy.ops.mesh.primitive_cylinder_add(vertices=4, radius=0.003, depth=0.3,
                                                location=(0.93, s * (0.08 + 0.14 * math.sin(ang)), 0.97 + (k - 1) * 0.012),
                                                rotation=(math.radians(90), 0, s * ang))
            finish(bpy.context.active_object, whisk, smooth=False)
    sphere((0.975, 0, 1.0), (0.022, 0.03, 0.018), pink, seg=12)

    # a red collar with a little gold bell, so the house cat reads as somebody's pet
    bpy.ops.mesh.primitive_torus_add(major_radius=0.15, minor_radius=0.02, major_segments=32, minor_segments=10,
                                     location=(0.52, 0, 0.93), rotation=(0, math.radians(47), 0))
    finish(bpy.context.active_object, collar_m)
    sphere((0.62, 0, 0.82), (0.032, 0.032, 0.032), bell_m, seg=16)

    # legs: one smooth shape each, pivot at the top so the game can swing them
    for x, front in ((0.3, True), (-0.42, False)):
        for s in (-1, 1):
            y = s * 0.12
            name = f"Leg{'F' if front else 'B'}{'L' if s > 0 else 'R'}"
            if front:
                pts = [(x, y, 0.66, 0.115), (x + 0.02, y, 0.35, 0.088), (x + 0.03, y, 0.1, 0.074)]
            else:
                # hind leg: thigh, then the backward-bent hock, like a real cat
                pts = [(x, y, 0.68, 0.16), (x + 0.07, y, 0.42, 0.105), (x - 0.04, y, 0.2, 0.074), (x - 0.01, y, 0.08, 0.068)]
            paw = ((pts[-1][0] + 0.05, y, 0.05), 0.078, 1.4, 1.05, 0.6)
            leg = meta_part(name, chain(pts) + [paw], fur, res=0.022)
            paint_vertex_colors(leg, tabby)
            joint(leg, name, (x, y, pts[0][2]))

    # tail: long, tapering, curling upward
    curve = bpy.data.curves.new("tail", type="CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 0.055
    curve.bevel_resolution = 4
    curve.use_fill_caps = True
    pts = [(-0.62, 0, 0.78, 1.0), (-0.86, 0, 0.74, 0.9), (-1.02, 0.02, 0.88, 0.8),
           (-1.1, 0.05, 1.12, 0.68), (-1.04, 0.08, 1.36, 0.55), (-0.93, 0.1, 1.48, 0.4)]
    spline = curve.splines.new("NURBS")
    spline.points.add(len(pts) - 1)
    for p, (x, y, z, rad) in zip(spline.points, pts):
        p.co = (x, y, z, 1)
        p.radius = rad
    spline.use_endpoint_u = True
    spline.order_u = 3
    tail = bpy.data.objects.new("Tail", curve)
    bpy.context.collection.objects.link(tail)
    tail.data.materials.append(fur)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = tail
    tail.select_set(True)
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.shade_smooth()
    tail = bpy.context.active_object
    paint_vertex_colors(tail, lambda co: (0.55, 0.53, 0.5) if math.sin((co.x + co.z) * 20) > 0.3 else (1.0, 0.97, 0.93))
    joint(tail, "Tail", (-0.62, 0, 0.78))
    export("cat")


make_rat()
make_human()
make_cat()
print("Done. Models saved in", OUT)
