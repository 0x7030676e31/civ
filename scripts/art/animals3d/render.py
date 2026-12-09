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
import anomalies  # noqa: E402
from species import DUTY, GRAZE, OFFSET, SLEEP, SPECIES, WALK  # noqa: E402

CREAM = ("a8866c", "cda982", "eed5aa", "f8e8c6")
HOOF = ("2c1b24", "3d2833", "553940", "6a4a4c")
ANTLER = ("8a6852", "a88260", "e2c393", "f6e0b4")
DARK = ("241420", "241420", "241420", "241420")
BONE = ("8a7a78", "bcae9c", "e4d8bc", "f4ecd4")
MOSS = ("2f4a32", "47713c", "679447", "8cb457")
PINE = ("1f3a34", "2c5442", "3f7050", "5a8c5c")
LEAF = ("2c4a2e", "436b35", "5f8c3e", "84ac4c")
BARK = ("33242a", "4e3730", "6a4c3a", "846248")
CAP = ("6e2a34", "a83c40", "d05a4c", "e8806a")
FLAME = ("e0662c", "f48a34", "fcb840", "fff09a")
HEART = ("fce070", "fff0a0", "fff8c8", "ffffff")
POD = ("c8782c", "eca838", "fcd45c", "fff4a8")
BEAK = ("a0601c", "d08c28", "f0b438", "fcd464")


def ease(keys, at):
    """A smooth way through evenly spaced values that comes round again."""
    place = at * len(keys)
    i = int(place) % len(keys)
    part = place - int(place)

    return keys[i] + (keys[(i + 1) % len(keys)] - keys[i]) * part * part * (3 - 2 * part)


# Frames of each pose, in the order the sheet holds them, with the way each is looked at.
GRAZING = [ease([0, 0, 0.5, 1, 0.9, 1, 0.5, 0], i / GRAZE) for i in range(GRAZE)]
BREATHING = [0.5 - 0.5 * math.cos(2 * math.pi * i / SLEEP) for i in range(SLEEP)]
POSES = (
    [("walk", i / WALK, 0) for i in range(WALK)]
    + [("graze", g, 0) for g in GRAZING]
    + [("sleep", b, 0) for b in BREATHING]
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
        duty = m.get("duty", DUTY)
        p = (t - m.get("offsets", OFFSET)[leg]) % 1.0
        rest = root[0] + (-1.0 if hind else 0.5) + (1.6 if leg[0] == "f" else 0.0)
        travel = m["stride"] * duty

        if p < duty:
            return (rest + travel / 2 - travel * p / duty, m["ground"])

        s = (p - duty) / (1 - duty)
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

                if m.get("hop") and kind == "walk":
                    tip = (tip[0], tip[1] + min(bob, 0.0) * 0.8)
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

        if m.get("shaggy"):
            for x, y, rx, rz, ry in m["body"]:
                for i in range(7):
                    angle = i * 0.9 + x
                    spot = (x + math.cos(angle) * rx * 0.8, y + bob + drop + abs(math.sin(angle)) * rz * 0.7)
                    self.ball(spot, 2.6, 3.4, 2.6, coat, -ry * 0.75)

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

    def head(self, kind, centre, tilt, bob, drop, t):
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
        if m.get("muzzle"):
            reach, droop, r0, r1 = m["muzzle"]
            end = (hx + reach * (1 - tilt * 0.55), hy + droop + tilt * (reach * 0.8))
            self.capsule((hx + 1, hy + 0.8), end, r0, r1, face)
            under = ((hx + end[0]) / 2 + 0.4, (hy + end[1]) / 2 + r1 * 0.75)
            self.capsule(under, (end[0] - 0.2, end[1] + 0.8), r1 * 0.7, r1 * 0.7, m.get("chin", face))
            self.marks["nose"] = (end[0] + r1 * 0.8, end[1] - 0.3, 0.0)

        if m.get("trunk"):
            ground = m["ground"]
            sway = math.sin(t * 2 * math.pi) * 1.6 if kind == "walk" else 0.0
            middle = (hx + 9 - tilt * 3, min(hy + 13 + tilt * 6, ground - 3))
            tip = (hx + 8 + sway + tilt * 3, min(hy + 24 + tilt * 8, ground - 1.5))
            self.capsule((hx + 4, hy + 3), middle, 4.0, 2.6, coat)
            self.capsule(middle, tip, 2.6, 1.7, coat)
            self.ball((hx - 1, hy - 7), 6, 5, 6, coat)
            self.marks["nose"] = (tip[0], tip[1], 0.0)
        self.marks["eyes"] = [(hx + hr * 0.4, hy - hz * 0.15, side * hz) for side in (-1, 1)]
        ex, ey, er = m["ear"]
        self.marks["ear"] = (hx + ex * 0.55, hy + ey * 0.55, -hz * 1.3)

        for side in (-1, 1):
            self.capsule((hx - 1.6, hy - 1.4), (hx + ex, hy + ey), er, er * 0.45, face, side * hz * 0.7, side * hz * 1.45)

            if m.get("trunk"):
                # One long sweep down, forward and up again, thinning to the point.
                x0, y0 = hx + hr * 0.45, hy + 4.0
                arc = [(x0, y0), (x0 + 3, y0 + 6.5), (x0 + 7, y0 + 9.5), (x0 + 11, y0 + 9.0), (x0 + 13.5, y0 + 5.5), (x0 + 13.5, y0 + 2.0)]

                for i, (a, b) in enumerate(zip(arc, arc[1:])):
                    thick = 1.8 - i * 0.28
                    self.capsule(a, b, thick, thick - 0.28, ANTLER, side * hz * 0.55)
            elif m.get("tusks"):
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

        for tip in ((-1.5, -9.5, 4.2), (-5.6, -8.2, 4.8), (2.6, -5.6, 3.0)):
            self.tips.append((bx + tip[0] * size, by + tip[1] * size, side * tip[2] * size))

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

        skull = (min(shoulder + 9, m["size"][0] - 8), ground - 3.0)
        self.ball(skull, 3.0, 2.8, 2.8, BONE)
        self.capsule(skull, (skull[0] + 4.6, ground - 1.4), 1.8, 1.0, BONE)
        self.marks["socket"] = (skull[0] + 0.8, skull[1] - 0.4, -2.8)

        if m.get("antlers"):
            for side in (-1, 1):
                self.capsule((skull[0] - 1, skull[1] - 2), (skull[0] - 5, skull[1] - 6 - side), 0.7, 0.5, ANTLER, side * 2)
                self.capsule((skull[0] - 3, skull[1] - 4), (skull[0] - 1, skull[1] - 7 - side), 0.55, 0.45, ANTLER, side * 2)

    def back_at(self, x, bob, drop):
        """The height of the back at a place along it."""
        tops = [y - rz * math.sqrt(max(0.0, 1 - ((x - bx) / rx) ** 2)) for bx, y, rx, rz, _ in self.m["body"] if abs(x - bx) < rx]

        return (min(tops) if tops else self.m["body"][0][1]) + bob + drop

    def growth(self, t, bob, drop):
        """What chaos has grown on a great beast. All of it roots in the body and follows its shape."""
        kind = self.m.get("growth")
        body = self.m["body"]
        middle = body[0][0]
        wide = self.width()

        if kind in ("moss", "pines", "oak"):
            for i in range(11):
                x = middle - 13 + i * 2.7
                y = self.back_at(x, bob, drop)

                for depth, dip in ((-wide * 0.6, 3.0), (-wide * 0.25, 1.2), (wide * 0.3, 1.0)):
                    if kind == "moss" or i % 3 != 0:
                        self.ball((x, y + dip + (i % 3) * 0.6), 2.6, 1.5, 2.6, MOSS, depth)

        if kind == "moss":
            for i, (dx, size) in enumerate(((-11, 1.0), (-4, 1.3), (3, 0.9), (9, 1.1))):
                x = middle + dx
                y = self.back_at(x, bob, drop) + 0.5
                depth = -wide * 0.3 if i % 2 else -wide * 0.55

                for lean in (-1, 0, 1):
                    end = (x + lean * 3.4 * size, y - 5.0 * size + abs(lean) * 1.8)
                    self.capsule((x, y + 1), end, 0.9, 0.5, LEAF, depth)

                self.capsule((x + 3, y + 1), (x + 3, y - 2.4), 0.7, 0.7, BONE, depth)
                self.ball((x + 3, y - 3.0), 2.0, 1.3, 2.0, CAP, depth)

        if kind == "pines":
            for dx, tall in ((-10, 11.0), (-1, 16.0), (8, 13.0)):
                x = middle + dx
                y = self.back_at(x, bob, drop) + 2.0
                self.capsule((x, y + 2), (x, y - tall * 0.35), 1.8, 1.0, BARK)

                for tier in range(4):
                    level = y - tall * (0.22 + tier * 0.2)
                    spread = (4.8 - tier * 1.05) * (tall / 14)
                    self.capsule((x - spread, level + 1.2), (x, level - 1.8), 0.9, 1.2, PINE)
                    self.capsule((x + spread, level + 1.2), (x, level - 1.8), 0.9, 1.2, PINE)
                    self.ball((x, level), spread * 0.7, 1.7, spread * 0.7, PINE)

        if kind == "oak":
            x = middle
            y = self.back_at(x, bob, drop) + 3.0
            root = ("4e3830", "6e5040", "8e6c52", "a88666")

            # Roots that grip the flanks, and moss where they leave the trunk.
            for dx, down, bend in ((-13, 11, -3), (-6, 16, 1), (4, 17, -1), (12, 11, 3)):
                knee = (x + dx * 0.55 + bend, y + down * 0.35)
                self.capsule((x, y - 2), knee, 2.8, 1.6, root, -wide * 0.35, -wide * 0.9)
                self.capsule(knee, (x + dx, y + down), 1.6, 0.6, root, -wide * 0.9, -wide * 1.02)

            # A squat, leaning bole that forks low into crooked boughs.
            self.capsule((x, y + 2), (x - 1.5, y - 6), 5.4, 3.4, BARK)
            boughs = [
                [(x - 1.5, y - 5), (x - 9, y - 8), (x - 15, y - 7)],
                [(x - 1.5, y - 6), (x - 5, y - 13), (x - 3, y - 18)],
                [(x - 1, y - 6), (x + 6, y - 10), (x + 8, y - 16)],
                [(x, y - 5), (x + 9, y - 7), (x + 16, y - 9)],
            ]

            for bough in boughs:
                self.capsule(bough[0], bough[1], 2.4, 1.5, BARK)
                self.capsule(bough[1], bough[2], 1.5, 0.8, BARK)

            # Ragged clumps along the boughs, wide and low, with sky showing between.
            for dx, dy, rx, rz, depth in (
                (-16, -9, 5.5, 3.4, -2), (-10, -12, 4.5, 3.2, 2), (-5, -20, 6.0, 3.8, -1), (2, -22, 4.5, 3.2, 3),
                (8, -18, 6.0, 3.6, -2), (17, -11, 5.2, 3.2, -1), (12, -13, 3.8, 2.8, 3), (-1, -15, 3.6, 2.6, -4),
            ):
                self.ball((x + dx, y + dy), rx, rz, rx * 0.8, LEAF, depth)

                for i in range(5):
                    angle = i * 2.4 + dx
                    spot = (x + dx + math.cos(angle) * rx * 0.95, y + dy + math.sin(angle) * rz * 0.95)
                    self.ball(spot, 1.7, 1.4, 1.7, LEAF, depth - 1)

        flicker = math.sin(t * 4 * math.pi)

        if kind == "flames":
            for i, (x, y, depth) in enumerate(self.tips):
                high = 3.2 + math.sin(t * 6 * math.pi + i * 2.1) * 0.9
                self.ball((x, y - 1.2), 1.7, 1.8, 1.7, FLAME, depth)
                self.capsule((x, y - 1.4), (x + flicker * 0.7, y - 1.4 - high), 1.3, 0.35, FLAME, depth)
                self.ball((x, y - 0.8), 0.8, 1.0, 0.8, HEART, depth - 1.4 if depth < 0 else depth + 1.4)

        if kind == "pods":
            for i, (x, y, depth) in enumerate(self.tips):
                swing = math.sin(t * 2 * math.pi + i * 1.7) * 0.8
                end = (x + swing, y + 3.4)
                self.capsule((x, y), end, 0.45, 0.45, BARK, depth)
                self.ball((end[0], end[1] + 2.0), 1.7, 2.4, 1.7, POD, depth)

                for rib in (0.8, 2.6):
                    self.ball((end[0], end[1] + rib), 1.85, 0.35, 1.85, BARK, depth)

        if kind == "wisps":
            self.marks["wisps"] = [
                (x + math.sin(t * 2 * math.pi + i * 2.3) * 2.6, y - 2.5 + math.cos(t * 2 * math.pi + i * 1.7) * 2.0, depth)
                for i, (x, y, depth) in enumerate(self.tips)
            ]

    def water(self, kind, t):
        """The creatures of the water, and a bird: one shape each that flexes or flaps."""
        m = self.m
        coat = m["coat"]
        width, _ = m["size"]
        y = m["ground"]
        x = width / 2
        wave = math.sin(t * 2 * math.pi)
        pale = ("8ca0b0", "b4c4cc", "d8e4e6", "f0f8f8")

        if kind == "leap":
            # An arc: nose up on the way out, level at the top, nose down going back in.
            tilt = math.cos(t * math.pi) * 0.9
            ax, ay = math.cos(tilt), -math.sin(tilt)
            at = lambda along, out=0.0: (x + ax * along - ay * out, y + ay * along + ax * out)
            self.capsule(at(-3), at(2.5), 1.9, 2.5, coat)
            self.capsule(at(2.5), at(5.5), 2.5, 0.9, coat)
            self.capsule(at(-3), at(-5.5), 1.4, 0.5, coat)
            self.capsule(at(-5.5), at(-7.2, -2.4 - wave), 0.7, 0.5, coat)
            self.capsule(at(-5.5), at(-7.2, 2.4 - wave), 0.7, 0.5, coat)
            self.capsule(at(-1, 1.4), at(2.5, 1.5), 1.0, 0.8, pale)
            self.marks["eyes"] = [(*at(3.4, -0.6), -2.4)]
        elif kind in ("swim", "fin") and m["size"][0] < 60:
            bend = lambda along: math.sin(t * 2 * math.pi - along * 0.14) * max(0.0, (6 - along) * 0.12)

            if kind == "swim":
                self.capsule((x - 6, y + bend(-6)), (x + 6, y), 3.6, 4.6, coat)
                self.capsule((x + 6, y), (x + 17, y + 1), 4.6, 1.2, coat)
                self.capsule((x - 6, y + bend(-6)), (x - 17, y + bend(-17) * 1.6), 3.4, 1.0, coat)
                self.capsule((x - 17, y + bend(-17) * 1.6), (x - 22, y - 6 + bend(-20) * 2), 1.4, 0.4, coat)
                self.capsule((x - 17, y + bend(-17) * 1.6), (x - 21, y + 4 + bend(-20) * 2), 1.2, 0.4, coat)
                self.capsule((x - 1, y - 3), (x - 5, y - 10), 2.4, 0.4, coat)
                self.capsule((x + 3, y + 3), (x - 2, y + 8), 1.4, 0.4, coat)
            else:
                lean = wave * 0.8
                self.capsule((x + 1, y), (x - 3 + lean, y - 9), 3.2, 0.4, coat)
                self.capsule((x - 3, y), (x - 2 + lean, y - 5), 1.6, 0.8, coat)

                self.marks["foam"] = [(x + dx - wave, y + 1, -4.0) for dx in (7, 3, -6, -8, -10, -13, -18, -20)]
        elif kind in ("swim", "blow"):
            rise = math.sin(t * math.pi) if kind == "blow" else 1.0
            sink = 0.0 if kind == "swim" else (1 - rise) * 12 + 3
            beat = math.sin(t * 2 * math.pi) * 3.0 if kind == "swim" else math.sin(t * 2 * math.pi) * 1.0
            self.ball((x + 4, y + sink), 24, 10, 11, coat)
            self.ball((x + 18, y + 1 + sink), 14, 8, 9, coat)
            self.ball((x + 8, y + 6 + sink), 20, 5, 9, pale)
            self.capsule((x - 12, y + sink), (x - 30, y + beat + sink), 7.0, 2.2, coat)
            self.capsule((x - 30, y + beat + sink), (x - 39, y - 6 + beat * 1.6 + sink), 2.4, 0.6, coat)
            self.capsule((x - 30, y + beat + sink), (x - 38, y + 5 + beat * 1.6 + sink), 2.0, 0.6, coat)
            self.capsule((x + 10, y + 5 + sink), (x + 2, y + 12 + beat * 0.5 + sink), 3.0, 0.8, coat)
            self.marks["eyes"] = [(x + 24, y + sink - 3, -9.0)] if kind == "swim" else []

            if kind == "blow":
                reach = 26 * (0.4 + 0.6 * rise)
                self.marks["foam"] = [(x + 4 + dx, y + 1, -11.0) for dx in range(-int(reach), int(reach), 3)]

            if kind == "blow" and 0.25 < t < 0.8:
                high = math.sin((t - 0.25) / 0.55 * math.pi)
                top = y - 10 - high * 18

                for dx, dy, size in ((0, 0, 1.6), (-3.5, 2.5, 1.3), (3.5, 2.5, 1.3), (-6, 6, 0.9), (6, 6, 0.9), (0, 5, 1.0)):
                    self.ball((x + 14 + dx * high, top + dy), size, size, size, pale)

                self.capsule((x + 14, y - 8), (x + 14, top + 3), 0.9, 0.6, pale)
        else:
            flap = math.sin(t * 2 * math.pi)
            self.capsule((x - 2.5, y), (x + 2, y - 0.3), 1.4, 1.9, coat)
            self.ball((x + 3.4, y - 1.2), 1.7, 1.6, 1.6, coat)
            self.capsule((x + 4.6, y - 1.0), (x + 6.4, y - 0.6), 0.6, 0.35, BEAK)
            self.capsule((x - 2.5, y), (x - 5.8, y + 0.4), 1.0, 0.45, coat)

            for depth in (-1.2, 1.4):
                tip = (x - 2.5, y - flap * 6.0 - 0.5)
                self.capsule((x + 0.5, y - 1), tip, 1.3, 0.4, coat, depth, depth * 3.4)

            self.marks["eyes"] = [(x + 3.8, y - 1.5, -1.8)]

    def from_above(self, heading, t):
        """A swimmer seen from straight above, headed one of eight ways, its tail beating from side to side."""
        m = self.m
        size, coat = m["above"], m["coat"]
        x, y = m["size"][0] / 2, m["ground"]
        # Looking straight down the camera comes out turned half round, so the creature is turned to meet it.
        turn = heading * math.pi / 4 + math.pi
        ahead = (math.cos(turn), math.sin(turn))
        beat = math.sin(t * 2 * math.pi)

        def at(along, across):
            # Across swings more the farther back it is.
            back = max(0.0, -along - 1.0)
            across = across + math.sin(t * 2 * math.pi - back * 0.35) * back * 0.32
            along, across = along * size, across * size
            return (x + ahead[0] * along - ahead[1] * across, y, -(ahead[1] * along + ahead[0] * across))

        def limb(a, b, ra, rb):
            p, q = at(*a), at(*b)
            self.capsule((p[0], p[1]), (q[0], q[1]), ra * size, rb * size, coat, p[2], q[2])

        limb((0.5, 0), (4.0, 0), 2.3, 2.4)
        limb((4.0, 0), (7.0, 0), 2.4, 0.8)
        limb((0.5, 0), (-3.0, 0), 2.2, 1.3)
        limb((-3.0, 0), (-5.8, 0), 1.3, 0.5)
        limb((-5.8, 0), (-8.4, 2.4 + beat * 0.3), 0.7, 0.4)
        limb((-5.8, 0), (-8.4, -2.4 + beat * 0.3), 0.7, 0.4)

        for side in (-1, 1):
            limb((2.0, side * 1.6), (-0.6, side * (4.2 + beat * 0.4 * side)), 0.8, 0.35)

    def fowl(self, kind, t):
        """A chicken: two legs, a round body, and a head that darts as it walks and pecks."""
        m = self.m
        coat = m["coat"]
        ground = m["ground"]
        x, y, rx, rz, ry = m["body"][0]

        if kind == "bones":
            self.capsule((x - 4, ground - 1), (x + 3, ground - 1.4), 0.7, 0.7, BONE)

            for i in range(3):
                self.capsule((x - 3 + i * 2, ground - 1), (x - 3.6 + i * 2, ground - 4), 0.55, 0.45, BONE, -1.5)

            self.ball((x + 6, ground - 2), 2.0, 1.9, 1.9, BONE)
            self.capsule((x + 7, ground - 1.8), (x + 9, ground - 1), 0.8, 0.4, BEAK)
            self.marks["socket"] = (x + 6.4, ground - 2.4, -2.0)
            return

        drop = {"sleep": ground - y - rz + 0.3, "dead": ground - y - rz + 0.6}.get(kind, 0.0)
        bob = abs(math.sin(t * 2 * math.pi)) * -0.7 if kind == "walk" else 0.0
        breath = t if kind == "sleep" else 0.0

        for side, depth in ((0.0, -1.6), (0.5, 1.6)):
            if kind in ("walk", "graze"):
                p = (t + side) % 1.0 if kind == "walk" else 0.0
                step = (2.5 - 5 * p / 0.6) if p < 0.6 else (-2.5 + 5 * (p - 0.6) / 0.4)
                step = step if kind == "walk" else (0.6 if depth < 0 else -0.6)
                lift = math.sin(math.pi * (p - 0.6) / 0.4) * 2.0 if kind == "walk" and p >= 0.6 else 0.0
                foot = (x + step, ground - 0.5 - lift)
                self.capsule((x, y + rz - 1 + bob), foot, 0.75, 0.6, BEAK, depth)
                self.capsule(foot, (foot[0] + 1.8, foot[1]), 0.6, 0.45, BEAK, depth)
            elif kind == "dead":
                self.capsule((x + 1, y + drop), (x + 3 + depth, y + drop - 6.5), 0.75, 0.55, BEAK, depth - 3.5)

        self.ball((x, y + bob + drop - breath * 0.3), rx, rz + breath * 0.4, ry, coat)
        # Tail and wing.
        self.capsule((x - 3, y - 1 + bob + drop), (x - 7, y - 5 + bob + drop), 2.2, 0.9, coat)
        self.capsule((x - 3, y + bob + drop), (x + 1.5, y + 1.2 + bob + drop), 2.4, 1.4, coat, -ry * 0.75)
        peck = t if kind == "graze" else 0.0
        hx, hy = x + 5.0, y - 5.0 + bob + drop

        if kind == "walk":
            hx += math.sin(t * 4 * math.pi) * 0.9

        hx, hy = hx + peck * 1.8, hy + peck * (ground - 3.5 - hy)

        if kind == "sleep":
            hx, hy = x + 3.5, y - 2.5 + drop - breath * 0.3
        elif kind == "dead":
            hx, hy = x + 7.5, ground - 2.2

        self.capsule((x + 2.5, y - 1 + bob + drop), (hx - 0.4, hy + 0.8), 2.4, 1.8, coat)
        self.ball((hx, hy), 2.4, 2.4, 2.3, coat)
        self.capsule((hx + 1.8, hy + 0.2 + peck), (hx + 3.8, hy + 0.9 + peck * 1.4), 1.0, 0.4, BEAK)

        for dx, dy in ((-0.6, -2.4), (0.6, -2.8), (1.6, -2.2)):
            self.ball((hx + dx, hy + dy), 0.9, 1.0, 0.8, CAP)

        self.ball((hx + 1.6, hy + 2.2), 0.7, 1.1, 0.7, CAP, -1.4)
        self.marks["eyes"] = [(hx + 0.8, hy - 0.4, side * 2.4) for side in (-1, 1)]

    def build(self, kind, t):
        for thing in parts:
            # The shape goes with the thing, or thousands pile up and every frame is slower than the last.
            mesh = thing.data
            bpy.data.objects.remove(thing, do_unlink=True)
            bpy.data.meshes.remove(mesh)

        parts.clear()
        self.marks = {}
        self.tips = []
        m = self.m

        if m.get("fowl"):
            self.fowl(kind, t)
            return

        if m.get("heart"):
            anomalies.heart(self, m["heart"], t)
            return

        if m.get("sprout"):
            anomalies.sprout(self, m["sprout"], int(kind))
            return

        if m.get("above"):
            self.from_above(int(kind), t)
            return

        if m.get("water"):
            self.water(kind, t)
            return

        if kind == "bones":
            self.bones()
            return

        ground = m["ground"]
        lowest = max(y + rz for _, y, _, rz, _ in m["body"])
        drop = {"walk": 0.0, "graze": 0.0, "sleep": ground - lowest - 0.5, "dead": ground - lowest + 0.5}[kind]
        bob = math.sin(t * 4 * math.pi) * 0.7 if kind == "walk" else 0.0

        if m.get("hop") and kind == "walk":
            # In the air through the middle half of the cycle, as the rules move it.
            bob = -m["hop"] * math.sin(math.pi * min(1.0, max(0.0, (t - 0.25) / 0.5)))
        breath = t if kind == "sleep" else 0.0
        self.legs(kind, t, drop, bob)
        self.trunk(bob, drop, breath)
        hx, hy, hr, hz = m["head"]
        tilt = 0.0

        if kind == "walk":
            nod = math.sin(t * 4 * math.pi + 1.3)
            hx, hy = hx + nod * 0.35, hy + bob * 0.5 + nod * 0.7
        elif kind == "graze":
            reach = m["muzzle"][0] if m.get("muzzle") else 4.0
            low = (hx + 1.5, ground - hz - reach * 0.55) if not m.get("trunk") else (hx + 1.0, hy + 6.0)
            hx, hy, tilt = hx + (low[0] - hx) * t, hy + (low[1] - hy) * t, t
        elif kind == "sleep":
            front = m["body"][-1]
            hx, hy, tilt = front[0] + front[2] + 1.0, ground - hz - 2.5 - breath * 0.4, 0.25
        else:
            front = m["body"][-1]
            hx, hy, tilt = front[0] + front[2] + 3.0, ground - hz - 0.2, 0.15

        self.head(kind, (hx, hy), tilt, bob, drop, t)
        self.growth(t if kind == "walk" else 0.0, bob, drop)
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
        # From above, the creature lies level at the height the picture's middle shows.
        if measures.get("above"):
            middle = 0.0
        marks = []

        poses = POSES

        if measures.get("above"):
            poses = [(str(heading), i / 12, 0) for heading in range(8) for i in range(12)]

        if measures.get("poses"):
            poses = [
                (kind, i / max(1, count - (kind == "leap")), 0) for kind, count in measures["poses"] for i in range(count)
            ]

        for index, (kind, t, azimuth) in enumerate(poses):
            turn = math.radians(azimuth)
            tip = math.radians(90) if measures.get("above") else down
            back = Vector((math.sin(turn) * math.cos(tip), -math.cos(turn) * math.cos(tip), math.sin(tip)))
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
