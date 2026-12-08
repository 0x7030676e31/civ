"""The animals as solid shapes, rendered one pixel to a pixel in a few flat tones. Run by Blender through paint.py.

    blender -b --factory-startup -P render.py -- <folder> <species>...

Every pose is built from the same measurements, so a species keeps its look standing, walking, lying and dead. Beside
the frames a file says where on each the face and markings are, for paint.py to put on by hand, a pixel at a time.
"""

import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from species import DUTY, OFFSET, SPECIES, WALK  # noqa: E402

CREAM = ("a8866c", "cda982", "eed5aa", "f8e8c6")
HOOF = ("2c1b24", "3d2833", "553940", "6a4a4c")
ANTLER = ("8a6852", "a88260", "e2c393", "f6e0b4")
DARK = ("241420", "241420", "241420", "241420")
BONE = ("8a7a78", "bcae9c", "e4d8bc", "f4ecd4")

# Frames of each pose, in the order the sheet holds them, with the way each is looked at.
GRAZE = [0, 0, 0.5, 1, 0.9, 1, 0.5, 0]
BREATH = [0, 0, 0, 1, 1, 1]
POSES = (
    [("walk", i / WALK, 0) for i in range(WALK)]
    + [("graze", g, 0) for g in GRAZE]
    + [("sleep", b, 0) for b in BREATH]
    + [("dead", 0, 0), ("bones", 0, 0)]
    + [("walk", i / WALK, 90) for i in range(WALK)]
    + [("walk", i / WALK, -90) for i in range(WALK)]
)

LIGHT = Vector((0.0, -1.0, 0.0))
materials, parts = {}, []


def linear(code):
    values = [int(code[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in values) + (1.0,)


def material(tones):
    """Flat tones chosen by how far a surface faces the light, which stays to the upper left of the viewer."""
    tones = tuple(tones)

    if tones in materials:
        return materials[tones]

    made = bpy.data.materials.new("coat")
    made.use_nodes = True
    nodes, links = made.node_tree.nodes, made.node_tree.links
    nodes.clear()
    geometry = nodes.new("ShaderNodeNewGeometry")
    dot = nodes.new("ShaderNodeVectorMath")
    dot.name, dot.operation = "light", "DOT_PRODUCT"
    dot.inputs[1].default_value = LIGHT
    remap = nodes.new("ShaderNodeMapRange")
    remap.inputs[1].default_value, remap.inputs[2].default_value = -1.0, 1.0
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    elements = ramp.color_ramp.elements
    elements[0].position, elements[0].color = 0.0, linear(tones[0])
    elements[1].position, elements[1].color = 0.52, linear(tones[1])
    elements.new(0.78).color = linear(tones[2])
    elements.new(0.93).color = linear(tones[3])
    glow = nodes.new("ShaderNodeEmission")
    out = nodes.new("ShaderNodeOutputMaterial")
    links.new(geometry.outputs["Normal"], dot.inputs[0])
    links.new(dot.outputs["Value"], remap.inputs[0])
    links.new(remap.outputs[0], ramp.inputs[0])
    links.new(ramp.outputs[0], glow.inputs[0])
    links.new(glow.outputs[0], out.inputs[0])
    materials[tones] = made

    return made


def place(make, tones):
    mesh = bpy.data.meshes.new("part")
    shape = bmesh.new()
    make(shape)
    shape.to_mesh(mesh)
    shape.free()

    for polygon in mesh.polygons:
        polygon.use_smooth = True

    mesh.materials.append(material(tones))
    thing = bpy.data.objects.new("part", mesh)
    bpy.context.scene.collection.objects.link(thing)
    parts.append(thing)


class Animal:
    """x runs forward and y down, in pixels, with the ground at `ground`; depth runs away from the viewer."""

    def __init__(self, measures):
        self.m = measures
        self.marks = {}

    def at(self, x, y, depth=0.0):
        return Vector((x - self.m["size"][0] / 2, depth, self.m["ground"] - y))

    def capsule(self, a, b, ra, rb, tones, da=0.0, db=None):
        p, q = self.at(*a, da), self.at(*b, da if db is None else db)

        def make(shape):
            for centre, radius in ((p, ra), (q, rb)):
                bmesh.ops.create_icosphere(shape, subdivisions=3, radius=radius, matrix=Matrix.Translation(centre))

            hull = bmesh.ops.convex_hull(shape, input=shape.verts[:])
            inside = [g for g in hull["geom_interior"] if isinstance(g, bmesh.types.BMVert)]
            bmesh.ops.delete(shape, geom=inside, context="VERTS")

        place(make, tones)

    def ball(self, c, rx, rz, ry, tones, depth=0.0):
        centre = self.at(*c, depth)
        stretch = Matrix.Translation(centre) @ Matrix.Diagonal((rx, ry, rz, 1.0))
        place(lambda shape: bmesh.ops.create_icosphere(shape, subdivisions=3, radius=1.0, matrix=stretch), tones)

    def hoof(self, leg, t):
        """Where a hoof is at time t of the walk: planted and carried back, then swung forward."""
        m, hind = self.m, leg.endswith("h")
        root = m["hip"] if hind else m["shoulder"]
        p = (t - OFFSET[leg]) % 1.0
        rest = root[0] + (-1.0 if hind else 0.5) + (1.6 if leg[0] == "f" else 0.0)
        travel = m["stride"] * DUTY

        if p < DUTY:
            return (rest + travel / 2 - travel * p / DUTY, m["ground"])

        s = (p - DUTY) / (1 - DUTY)
        swung = rest - travel / 2 + travel * s * s * (3 - 2 * s)

        return (swung, m["ground"] - math.sin(math.pi * s) * m["lift"])

    @staticmethod
    def knee(root, tip, upper, lower, forward):
        dx, dy = tip[0] - root[0], tip[1] - root[1]
        length = math.hypot(dx, dy)
        d = max(1e-3, min(length, upper + lower - 1e-3))
        along = (upper * upper - lower * lower + d * d) / (2 * d)
        h = math.sqrt(max(0.0, upper * upper - along * along))
        ux, uy, side = dx / length, dy / length, 1 if forward else -1

        return (root[0] + ux * along + uy * h * side, root[1] + uy * along - ux * h * side)

    def width(self):
        return max(ball[4] for ball in self.m["body"])

    def standing_leg(self, leg, root, tip, tones):
        m, hind = self.m, leg.endswith("h")
        depth = (0.62 if leg[0] == "f" else -0.62) * self.width()
        thigh, shoulder, shin, foot = m["legs"]
        knee = self.knee(root, tip, *(m["hind"] if hind else m["fore"]), forward=not hind)
        ankle = (tip[0] + (knee[0] - tip[0]) * 0.18, tip[1] + (knee[1] - tip[1]) * 0.18)
        self.capsule((root[0], root[1] - 1), knee, thigh if hind else shoulder, shin, tones, depth * 0.8, depth)
        self.capsule(knee, ankle, shin, foot * 0.9, tones, depth)
        self.capsule(ankle, (tip[0] + 0.2, tip[1] - foot * 0.8), foot * 0.9, foot, HOOF, depth)

    def legs(self, kind, t, drop, bob):
        m = self.m
        coat = m["coat"]

        for leg in OFFSET:
            far, hind = leg[0] == "f", leg.endswith("h")
            tones = m.get("shank") or ((coat[0], coat[0], coat[1], coat[1]) if far else coat)
            root = m["hip"] if hind else m["shoulder"]
            root = (root[0] + (1.6 if far else 0.0), root[1] + bob + drop)
            ground = m["ground"]
            thigh, _, shin, foot = m["legs"]
            depth = (0.62 if far else -0.62) * self.width()

            if kind in ("walk", "graze"):
                tip = self.hoof(leg, t) if kind == "walk" else (root[0] + (-1.0 if hind else 0.5), ground)
                self.standing_leg(leg, root, tip, tones)
            elif kind == "sleep":
                # Folded under: the knee forward on the ground and the shank doubled back.
                knee = (root[0] + (5.0 if hind else 4.5), ground - shin - 0.5)
                self.capsule((root[0], root[1]), knee, thigh * 0.9, shin, tones, depth)
                self.capsule(knee, (knee[0] - 4.0, ground - foot), shin, foot, HOOF if far else tones, depth)
            else:
                # Stiff and clear of the body: the near pair out along the ground before it, the far pair stuck up
                # past its back.
                reach = sum(m["hind"] if hind else m["fore"])
                out = (-1.0 if far else 1.0) * -(self.width() + 1.2)
                height = max(rz for _, _, _, rz, _ in m["body"])
                tip = (
                    root[0] + reach * (0.6 if hind else 0.85),
                    ground - (height * 2.0 + (1.5 if hind else 0.0) if far else 0.6),
                )
                middle = ((root[0] + tip[0]) / 2 + (-1.2 if hind else 1.0), (root[1] + tip[1]) / 2 + (0.0 if far else 1.0))
                self.capsule((root[0], root[1]), middle, thigh * 0.8, shin, tones, out * 0.5, out)
                self.capsule(middle, tip, shin, foot * 0.9, tones, out)
                self.ball(tip, foot, foot, foot, HOOF, out)

    def trunk(self, bob, drop, breath):
        m = self.m
        coat = m["coat"]

        for x, y, rx, rz, ry in m["body"]:
            self.ball((x, y + bob + drop - breath * 0.4), rx, rz + breath * 0.5, ry, coat)

        for key in ("belly", "rump"):
            if m.get(key):
                x, y, rx, rz, ry = m[key]
                self.ball((x, y + bob + drop), rx, rz, ry, m.get("pale", CREAM))

        if m.get("saddle"):
            x, y, rx, rz, ry = m["body"][-1]
            self.ball((x - 6, y - rz * 0.35 + bob + drop), rx * 1.5, rz * 0.65, ry * 1.04, m["saddle"])

        if m.get("wool"):
            x, y, rx, rz, ry = m["body"][0]

            for i in range(26):
                turn = i * 2.399963
                k = (i + 0.5) / 26 * 2 - 1
                ring = math.sqrt(1 - k * k)
                spot = (x + math.cos(turn) * ring * rx * 0.86, y + bob + drop - k * rz * 0.84 - breath * 0.4)
                self.ball(spot, 2.9, 2.9, 2.9, coat, math.sin(turn) * ring * ry * 0.86)

        if m.get("mane"):
            front = m["body"][-1]

            for i in range(7):
                x = front[0] - 8 + i * 2.2
                top = front[1] - front[3] + bob + drop
                self.capsule((x, top + 1.5), (x - 1.2, top - 1.8), 1.1, 0.4, HOOF)

        length, droop, thick, pale = m["tail"]
        back = min(x - rx for x, _, rx, _, _ in m["body"])
        top = m["body"][0][1] - m["body"][0][3] * 0.4 + bob + drop
        self.capsule((back + 1.5, top), (back - length + 1.5, min(top + droop, m["ground"] - thick)), thick, thick * 0.65,
                     m.get("pale", CREAM) if pale else coat)

    def head(self, kind, centre, tilt, bob, drop):
        """The neck and head. `tilt` swings the muzzle down, 0 level and 1 to the ground."""
        m = self.m
        coat, face = m["coat"], m.get("face") or m["coat"]
        hx, hy = centre
        _, _, hr, hz = m["head"]
        front = m["body"][-1]
        base = (front[0] + 0.5, front[1] - 2 + bob + drop)
        self.capsule(base, (hx - 2, hy + 1.5), *m["neck"], coat)

        if m.get("bib"):
            self.capsule((front[0] + 3, front[1] + bob + drop), (hx - 0.4, hy + hr * 0.8), 1.8, 1.1, m.get("pale", CREAM))

        self.ball((hx, hy), hr, hz, hz, face)
        reach, droop, r0, r1 = m["muzzle"]
        end = (hx + reach * (1 - tilt * 0.55), hy + droop + tilt * (reach * 0.8))
        self.capsule((hx + 1, hy + 0.8), end, r0, r1, face)
        under = ((hx + end[0]) / 2 + 0.4, (hy + end[1]) / 2 + r1 * 0.75)
        self.capsule(under, (end[0] - 0.2, end[1] + 0.8), r1 * 0.7, r1 * 0.7, m.get("chin", face))
        self.marks["nose"] = (end[0] + r1 * 0.8, end[1] - 0.3, 0.0)
        self.marks["eyes"] = [(hx + hr * 0.4, hy - hz * 0.15, side * hz) for side in (-1, 1)]
        ex, ey, er = m["ear"]
        self.marks["ear"] = (hx + ex * 0.55, hy + ey * 0.55, -hz * 1.3)

        for side in (-1, 1):
            self.capsule((hx - 1.6, hy - 1.4), (hx + ex, hy + ey), er, er * 0.45, face, side * hz * 0.7, side * hz * 1.45)

            if m.get("tusks"):
                s = m["tusks"]
                root = (hx + hr * 0.6, hy + 3.4)
                bend = (root[0] + 3.4 * s, root[1] + 1.0 + 2.4 * s)
                self.capsule(root, bend, 0.7 * s, 0.6 * s, ANTLER, side * hz * 0.55)
                self.capsule(bend, (root[0] + 5.6 * s, root[1] - 0.4), 0.6 * s, 0.35, ANTLER, side * hz * 0.6)

            if m.get("antlers"):
                self.antler(side, (hx - 0.4, hy - hz + 0.8), m["antlers"])

    def antler(self, side, root, size):
        bx, by = root

        def tine(p, q, radius=0.65):
            self.capsule((bx + p[0] * size, by + p[1] * size), (bx + q[0] * size, by + q[1] * size), radius, radius * 0.85,
                         ANTLER, side * p[2] * size, side * q[2] * size)

        tine((0, 0, 1.4), (-2.5, -4.5, 3.2), 0.8)
        tine((-2.5, -4.5, 3.2), (-1.5, -9.5, 4.2))
        tine((-2.5, -4.8, 3.2), (-5.6, -8.2, 4.8))
        tine((-0.8, -2.5, 2.2), (2.6, -5.6, 3.0), 0.6)

    def bones(self):
        m = self.m
        ground = m["ground"]
        hip, shoulder = m["hip"][0], m["shoulder"][0]
        high = (m["body"][0][3]) * 0.9
        self.capsule((hip - 2, ground - 2.0), (shoulder + 2, ground - 2.4), 0.9, 0.9, BONE)

        for i in range(5):
            x = hip + 3 + i * (shoulder - hip - 4) / 4
            top = ground - 2 - high * (1 - abs(i - 2) * 0.16)

            for depth in (-3.0, 3.0):
                self.capsule((x, ground - 2), (x - 1.0, top), 0.7, 0.55, BONE, depth * 0.3, depth)
                self.capsule((x - 1.0, top), (x + 1.2, top - 0.8), 0.55, 0.45, BONE, depth)

        for x, away in ((hip, -1), (hip + 4, 1), (shoulder, -1), (shoulder - 3, 1)):
            self.capsule((x, ground - 1), (x + 6, ground - 0.8 - (1.8 if away > 0 else 0)), 0.8, 0.6, BONE, away * 3)

        skull = (shoulder + 9, ground - 3.0)
        self.ball(skull, 3.0, 2.8, 2.8, BONE)
        self.capsule(skull, (skull[0] + 4.6, ground - 1.4), 1.8, 1.0, BONE)
        self.marks["socket"] = (skull[0] + 0.8, skull[1] - 0.4, -2.8)

        if m.get("antlers"):
            for side in (-1, 1):
                self.capsule((skull[0] - 1, skull[1] - 2), (skull[0] - 5, skull[1] - 6 - side), 0.7, 0.5, ANTLER, side * 2)
                self.capsule((skull[0] - 3, skull[1] - 4), (skull[0] - 1, skull[1] - 7 - side), 0.55, 0.45, ANTLER, side * 2)

    def build(self, kind, t):
        for thing in parts:
            bpy.data.objects.remove(thing, do_unlink=True)

        parts.clear()
        self.marks = {}
        m = self.m

        if kind == "bones":
            self.bones()
            return

        ground = m["ground"]
        lowest = max(y + rz for _, y, _, rz, _ in m["body"])
        drop = {"walk": 0.0, "graze": 0.0, "sleep": ground - lowest - 0.5, "dead": ground - lowest + 0.5}[kind]
        bob = math.sin(t * 4 * math.pi) * 0.7 if kind == "walk" else 0.0
        breath = t if kind == "sleep" else 0.0
        self.legs(kind, t, drop, bob)
        self.trunk(bob, drop, breath)
        hx, hy, hr, hz = m["head"]
        tilt = 0.0

        if kind == "walk":
            nod = math.sin(t * 4 * math.pi + 1.3)
            hx, hy = hx + nod * 0.35, hy + bob * 0.5 + nod * 0.7
        elif kind == "graze":
            low = (hx + 1.5, ground - hz - m["muzzle"][0] * 0.55)
            hx, hy, tilt = hx + (low[0] - hx) * t, hy + (low[1] - hy) * t, t
        elif kind == "sleep":
            front = m["body"][-1]
            hx, hy, tilt = front[0] + front[2] + 1.0, ground - hz - 2.5 - breath * 0.4, 0.25
        else:
            front = m["body"][-1]
            hx, hy, tilt = front[0] + front[2] + 3.0, ground - hz - 0.2, 0.15

        self.head(kind, (hx, hy), tilt, bob, drop)
        body = m["body"][0]
        self.marks["spots"] = [
            (body[0] + dx, body[1] + dy + bob + drop, -body[4] * 0.98) for dx, dy in m.get("spots", [])
        ]


def main():
    arguments = sys.argv[sys.argv.index("--") + 1 :]
    folder = Path(arguments[0])
    folder.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene

    for thing in list(scene.objects):
        bpy.data.objects.remove(thing, do_unlink=True)

    camera = bpy.data.cameras.new("eye")
    camera.type = "ORTHO"
    eye = bpy.data.objects.new("eye", camera)
    scene.collection.objects.link(eye)
    scene.camera = eye
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.film_transparent = True
    scene.render.filter_size = 0.01
    scene.render.dither_intensity = 0.0
    scene.eevee.taa_render_samples = 1
    scene.view_settings.view_transform = "Standard"
    # Looking down a little, as the game does.
    down = math.radians(10)

    for name in arguments[1:]:
        measures = SPECIES[name]
        animal = Animal(measures)
        width, height = measures["size"]
        camera.ortho_scale = max(width, height)
        scene.render.resolution_x, scene.render.resolution_y = width, height
        middle = height / 2 - (height - measures["ground"])
        marks = []

        for index, (kind, t, azimuth) in enumerate(POSES):
            turn = math.radians(azimuth)
            back = Vector((math.sin(turn) * math.cos(down), -math.cos(turn) * math.cos(down), math.sin(down)))
            eye.location = Vector((0, 0, middle)) + back * 200
            eye.rotation_euler = (-back).to_track_quat("-Z", "Y").to_euler()
            LIGHT[:] = (eye.rotation_euler.to_matrix() @ Vector((-0.45, 0.72, 0.52))).normalized()

            for made in materials.values():
                made.node_tree.nodes["light"].inputs[1].default_value = LIGHT

            animal.build(kind, t)
            bpy.context.view_layer.update()

            def pixel(point):
                x, y, _ = world_to_camera_view(scene, eye, animal.at(*point))
                return [x * width, (1 - y) * height]

            found = {"pose": kind, "azimuth": azimuth}

            for key, value in animal.marks.items():
                found[key] = [pixel(p) for p in value] if isinstance(value, list) else pixel(value)

            marks.append(found)
            scene.render.filepath = str(folder / f"{name}-{index}.png")
            bpy.ops.render.render(write_still=True)

        (folder / f"{name}.json").write_text(json.dumps(marks))


main()
