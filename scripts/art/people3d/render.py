"""The villagers as solid shapes, one layer at a time: body, clothes, hair, hat and tool. Run by Blender through paint.py.

    blender -b --factory-startup -P render.py -- <folder> [layer ...]

A pixel holds no colour. Its red says which material it is and how lit (material * 4 + shade + 1), and its green how
near it is to the eye. The game puts the layers together by nearness and colours them, so what somebody wears can be
changed without rendering anything again.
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
from layout import ANIMATIONS, CELL, GRIPPED, GRIPS, GROUND, HELD, LAYERS, VIEWS  # noqa: E402

# The materials, in the order `civ-render` colours them.
SKIN, HAIR, CLOTH, ACCENT, TROUSERS, LEATHER, WOOD, METAL, STRAW, FLUX, PALE = range(11)

LIGHT = Vector((0.0, -1.0, 0.0))
materials, parts = {}, []


def material(kind):
    """The material's number by how far a surface faces the light, and beside it how near the surface is."""
    if kind in materials:
        return materials[kind]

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
    code = lambda shade: ((kind * 4 + shade + 1) / 255, 0.0, 0.0, 1.0)
    elements[0].position, elements[0].color = 0.0, code(0)
    elements[1].position, elements[1].color = 0.52, code(1)
    elements.new(0.78).color = code(2)
    elements.new(0.93).color = code(3)
    split = nodes.new("ShaderNodeSeparateXYZ")
    # Depth runs away from the eye along y: the nearer, the greater the green.
    near = nodes.new("ShaderNodeMapRange")
    near.inputs[1].default_value, near.inputs[2].default_value = 40.0, -40.0
    near.inputs[3].default_value, near.inputs[4].default_value = 0.0, 1.0
    red = nodes.new("ShaderNodeSeparateColor")
    both = nodes.new("ShaderNodeCombineColor")
    glow = nodes.new("ShaderNodeEmission")
    out = nodes.new("ShaderNodeOutputMaterial")
    links.new(geometry.outputs["Normal"], dot.inputs[0])
    links.new(dot.outputs["Value"], remap.inputs[0])
    links.new(remap.outputs[0], ramp.inputs[0])
    links.new(ramp.outputs[0], red.inputs[0])
    links.new(geometry.outputs["Position"], split.inputs[0])
    links.new(split.outputs["Y"], near.inputs[0])
    links.new(red.outputs[0], both.inputs[0])
    links.new(near.outputs[0], both.inputs[1])
    links.new(both.outputs[0], glow.inputs[0])
    links.new(glow.outputs[0], out.inputs[0])
    materials[kind] = made

    return made


def place(make, kind):
    mesh = bpy.data.meshes.new("part")
    shape = bmesh.new()
    make(shape)
    shape.to_mesh(mesh)
    shape.free()

    for polygon in mesh.polygons:
        polygon.use_smooth = True

    mesh.materials.append(material(kind))
    thing = bpy.data.objects.new("part", mesh)
    bpy.context.scene.collection.objects.link(thing)
    parts.append(thing)


def clear():
    for thing in parts:
        mesh = thing.data
        bpy.data.objects.remove(thing, do_unlink=True)
        bpy.data.meshes.remove(mesh)

    parts.clear()


class Pose:
    """Where the joints are at a moment. Points are (forward, to the figure's right, up), in pixels."""

    def __init__(self, animation, t, grip="empty", tool=None):
        turn = 2 * math.pi * t
        self.bob, self.lean, self.bend, self.blink = 0.0, 0.0, 0.0, False
        self.feet = [(0.0, -2.3, 0.0), (0.0, 2.3, 0.0)]
        self.hands = [(0.4, -5.4, 10.0), (0.4, 5.4, 10.0)]
        # How a tool lies in the right hand: its angle above level, and whether it is being drawn.
        self.angle, self.pull = math.pi / 2, None

        if animation == "walk":
            self.bob = 0.9 * abs(math.sin(turn))

            for side, phase in ((0, 0.0), (1, 0.5)):
                swing = turn + phase * 2 * math.pi
                self.feet[side] = (3.6 * math.cos(swing), self.feet[side][1], 2.2 * max(0.0, -math.sin(swing)))
                self.hands[side] = (-3.2 * math.cos(swing), self.hands[side][1], 10.4 + self.bob)

        if animation == "idle":
            self.bob = -0.35 * (1 - math.cos(turn))
            self.blink = 0.7 < t < 0.8
            self.hands = [(f, r, u + self.bob) for f, r, u in self.hands]

        if animation in ("walk", "idle"):
            if grip == "long":
                self.hands[1] = (2.4, 7.4, 11.6 + self.bob)
                self.angle = math.pi / 2 - (0.12 if tool == "rod" else 0.0)
            elif grip == "shoulder":
                # Over the shoulder.
                self.hands[1] = (2.6, 6.8, 12.4 + self.bob)
                self.angle = math.radians(140)
            elif grip == "basket":
                self.hands[0] = (1.6, -5.8, 11.0 + self.bob)
            elif grip == "bow":
                self.hands[1] = (1.4, 5.8, 11.0 + self.bob)

        if animation == "swing":
            s = ease([0.35, 0.1, 0.0, 0.35, 1.0, 1.0, 0.8, 0.55], t)
            self.lean, self.bob = -1.0 + 2.8 * s, -1.2 * s
            self.angle = math.radians(118 - 148 * s)
            hand = (1.0 + 5.6 * s, 2.0, 21.0 - 9.0 * s)
            self.hands = [(hand[0] - 0.6, -1.0, hand[2] - 0.6), hand]
            self.feet = [(-2.4, -2.6, 0.0), (2.6, 2.6, 0.0)]

        if animation == "gather":
            s = ease([0.0, 0.35, 0.8, 1.0, 0.85, 1.0, 0.55, 0.15], t)
            self.bend, self.lean, self.bob = s, 2.6 * s, -3.4 * s
            self.hands = [(2.0 + 1.5 * s, -5.6, 10.0 - 3.0 * s), (2.0 + 5.0 * s, 2.6, 11.0 - 7.5 * s)]
            self.feet = [(-1.8, -2.6, 0.0), (2.2, 2.6, 0.0)]

        if animation == "fish":
            wait = math.sin(turn)
            self.hands = [(4.2, 1.6, 11.8 + wait * 0.3), (4.8, 5.6, 13.0 + wait * 0.6)]
            self.angle = math.radians(34 + wait * 7)
            self.bob = -0.3 * (1 - math.cos(turn))

        if animation == "draw":
            s = ease([0.0, 0.3, 0.7, 1.0, 1.0, 1.0, 0.0, 0.0], t)
            self.pull = s
            self.hands = [(5.6 - 6.4 * s, -0.8, 17.4), (7.4, 1.6, 17.4)]
            self.lean = -0.6 * s
            self.feet = [(-2.6, -2.6, 0.0), (2.6, 2.6, 0.0)]

        if animation == "raise":
            s = ease([0.0, 0.2, 0.7, 1.0, 1.0, 0.9, 0.5, 0.1], t)
            self.hands = [(2.0 + s * 1.5, -5.6, 11.0 + s * 8.0), (3.6, 5.4, 13.0 + s * 4.5)]
            self.angle = math.pi / 2 - 0.18 * s
            self.bob = 0.6 * s

    def upper(self, point):
        """A point of the trunk or head, carried with the bob, the lean and the bend."""
        f, r, u = point
        height = max(0.0, u - 9.0) / 14.0

        return (f + self.lean * height + self.bend * 3.0 * height * height, r, u + self.bob - self.bend * 2.0 * height * height)


def ease(keys, at):
    """A smooth way through evenly spaced values that comes round again."""
    place_ = at * len(keys)
    i = int(place_) % len(keys)
    part = place_ - int(place_)

    return keys[i] + (keys[(i + 1) % len(keys)] - keys[i]) * part * part * (3 - 2 * part)


class Figure:
    """Puts a figure's points before the eye: facing it, away from it, or to the right."""

    def __init__(self, view, pose):
        self.view, self.pose = view, pose

    def world(self, point):
        f, r, u = point
        x, depth = {"side": (f, -r), "down": (-r, -f), "up": (r, f)}[self.view]

        return Vector((x, depth, u))

    def capsule(self, a, b, ra, rb, kind):
        p, q = self.world(a), self.world(b)

        def make(shape):
            for centre, radius in ((p, ra), (q, rb)):
                bmesh.ops.create_icosphere(shape, subdivisions=3, radius=radius, matrix=Matrix.Translation(centre))

            hull = bmesh.ops.convex_hull(shape, input=shape.verts[:])
            inside = [g for g in hull["geom_interior"] if isinstance(g, bmesh.types.BMVert)]
            bmesh.ops.delete(shape, geom=inside, context="VERTS")

        place(make, kind)

    def ball(self, centre, forward, across, up, kind):
        wide, deep = (forward, across) if self.view == "side" else (across, forward)
        stretch = Matrix.Translation(self.world(centre)) @ Matrix.Diagonal((wide, deep, up, 1.0))
        place(lambda shape: bmesh.ops.create_icosphere(shape, subdivisions=3, radius=1.0, matrix=stretch), kind)

    # The upper body, carried with the pose.

    def high(self, centre, forward, across, up, kind):
        self.ball(self.pose.upper(centre), forward, across, up, kind)

    def rod(self, a, b, ra, rb, kind):
        self.capsule(self.pose.upper(a), self.pose.upper(b), ra, rb, kind)

    def shoulder(self, side):
        return self.pose.upper((0.0, side * 3.9, 15.6))

    def hand(self, i):
        return self.pose.hands[i]

    def elbow(self, i):
        side = (-1, 1)[i]
        a, b = self.shoulder(side), self.hand(i)

        return ((a[0] + b[0]) / 2 - 0.9, (a[1] + b[1]) / 2 + side * 0.9, (a[2] + b[2]) / 2 - 0.4)

    # The layers.

    def body(self):
        for i, side in enumerate((-1, 1)):
            foot = self.pose.feet[i]
            hip = (self.pose.lean * 0.2, side * 2.1, 9.2 + self.pose.bob)
            knee = ((hip[0] + foot[0]) / 2 + 0.7 + self.pose.bend, side * 2.3, (hip[2] + foot[2] + 1.4) / 2)
            self.capsule(hip, knee, 2.0, 1.7, TROUSERS)
            self.capsule(knee, (foot[0], foot[1], foot[2] + 2.2), 1.7, 1.55, TROUSERS)
            self.capsule((foot[0] - 0.2, foot[1], foot[2] + 1.7), (foot[0] + 1.3, foot[1], foot[2] + 1.3), 1.9, 1.45, LEATHER)
            self.ball(self.hand(i), 1.55, 1.55, 1.55, SKIN)

        self.high((0.3, 0, 22.4), 5.3, 5.8, 5.3, SKIN)
        self.high((5.5, 0, 21.6), 1.0, 1.1, 1.0, SKIN)
        self.rod((0, 0, 16.0), (0.2, 0, 18.2), 1.8, 1.8, SKIN)

    def sleeves(self, top, bottom):
        for i, side in enumerate((-1, 1)):
            elbow, hand = self.elbow(i), self.hand(i)
            wrist = tuple(elbow[k] + (hand[k] - elbow[k]) * 0.62 for k in range(3))
            self.capsule(self.shoulder(side), elbow, top, 1.6, CLOTH)
            self.capsule(elbow, wrist, 1.6, bottom, CLOTH)

    def tunic(self):
        self.rod((0, 0, 10.2), (0, 0, 15.6), 4.7, 3.9, CLOTH)
        self.high((0, 0, 11.3), 4.9, 4.9, 0.9, LEATHER)
        self.high((4.6, 0, 11.3), 0.9, 1.1, 1.1, METAL)
        self.high((1.6, 0, 16.9), 2.2, 2.6, 1.0, ACCENT)
        self.sleeves(1.9, 1.45)

    def robe(self):
        self.capsule((self.pose.lean * 0.2, 0, 4.4 + self.pose.bob * 0.5), self.pose.upper((0, 0, 15.6)), 5.4, 3.8, CLOTH)

        for i in range(8):
            a = i * math.pi / 4
            self.ball((math.cos(a) * 3.4, math.sin(a) * 3.4, 2.9), 2.0, 2.0, 1.2, ACCENT)

        self.rod((4.0, 0, 15.5), (4.9, 0, 6.0), 0.9, 1.0, ACCENT)
        self.sleeves(2.0, 2.4)

    def skull(self):
        self.high((-1.7, 0, 23.0), 5.1, 6.15, 5.5, HAIR)
        self.high((-0.6, 0, 24.9), 5.7, 6.2, 4.0, HAIR)

        for r, f, u in ((-3.2, 3.6, 26.6), (0.0, 3.9, 27.1), (3.0, 3.6, 26.5)):
            self.high((f, r, u), 2.0, 2.4, 1.7, HAIR)

        for side in (-1, 1):
            self.rod((0.6, side * 5.4, 25.0), (0.9, side * 5.5, 21.6), 1.4, 0.9, HAIR)

    def hair_short(self):
        self.skull()

    def hair_long(self):
        self.skull()
        self.rod((-3.8, 0, 22.0), (-4.8, 0, 16.4), 4.0, 2.4, HAIR)

        for side in (-1, 1):
            self.rod((0.2, side * 5.6, 23.0), (0.6, side * 5.4, 18.6), 1.4, 0.8, HAIR)

    def straw(self):
        self.high((0.0, 0, 27.0), 8.6, 9.2, 1.15, STRAW)
        self.high((-0.2, 0, 28.4), 4.9, 5.2, 3.2, STRAW)
        self.high((-0.2, 0, 28.2), 5.15, 5.45, 0.85, ACCENT)

    def hood(self):
        self.high((-2.4, 0, 23.4), 6.2, 7.0, 6.6, CLOTH)
        self.high((-0.4, 0, 27.0), 6.3, 6.6, 3.4, CLOTH)
        self.rod((-4.0, 0, 27.0), (-9.0, 0, 24.0), 3.0, 0.7, CLOTH)
        self.rod((0, 0, 15.8), (-1.0, 0, 17.4), 4.6, 4.4, CLOTH)

        for side in (-1, 1):
            self.rod((1.6, side * 5.9, 26.0), (2.0, side * 5.3, 18.4), 1.7, 1.2, CLOTH)

    def cap(self):
        self.high((-0.4, 0, 27.0), 6.2, 6.5, 3.1, ACCENT)
        self.high((4.8, 0, 26.4), 3.4, 4.2, 0.8, ACCENT)
        self.high((-0.4, 0, 30.0), 1.2, 1.2, 0.9, ACCENT)

    def band(self):
        self.high((0.0, 0, 26.0), 6.15, 6.55, 0.95, ACCENT)
        self.rod((-5.6, 2.0, 25.8), (-8.0, 3.0, 22.8), 0.9, 0.6, ACCENT)

    # Tools, held where the pose puts the right hand.

    def along(self, distance, aside=0.0):
        """A point along the tool from the right hand, `aside` of it across it."""
        f, r, u = self.hand(1)
        c, s = math.cos(self.pose.angle), math.sin(self.pose.angle)

        return (f + c * distance + s * aside, r + 0.6, u + s * distance - c * aside)

    def haft(self, back, out, radius=0.75):
        self.capsule(self.along(-back), self.along(out), radius, radius, WOOD)

    def axe(self):
        self.haft(2.5, 9.0)
        self.capsule(self.along(8.4, -0.4), self.along(8.4, 2.4), 1.2, 1.7, METAL)
        self.capsule(self.along(7.0, 2.9), self.along(9.8, 2.9), 0.8, 0.8, PALE)
        self.capsule(self.along(8.4), self.along(8.4, -1.8), 0.9, 0.7, METAL)

    def pick(self):
        self.haft(2.5, 9.0)

        for side in (-1, 1):
            self.capsule(self.along(9.0), self.along(8.2, side * 3.0), 1.2, 0.8, METAL)
            self.capsule(self.along(8.2, side * 3.0), self.along(6.4, side * 4.8), 0.8, 0.55, METAL)

    def hammer(self):
        self.haft(2.0, 7.5)
        self.capsule(self.along(8.4, -2.2), self.along(8.4, 2.6), 2.0, 2.0, METAL)

    def hoe(self):
        self.haft(4.0, 11.0, 0.65)
        self.capsule(self.along(11.0, -0.4), self.along(10.4, 3.4), 0.9, 1.3, METAL)

    def basket(self):
        f, r, u = self.hand(0)
        centre = (f + 0.6, r - 0.6, u - 3.0)
        self.capsule((centre[0], centre[1], centre[2] - 1.0), (centre[0], centre[1], centre[2] + 0.8), 2.4, 3.1, WOOD)
        self.ball((centre[0], centre[1], centre[2] + 1.1), 3.3, 3.3, 0.7, STRAW)

        for i, (df, dr) in enumerate(((-1.4, 0.4), (0.8, -0.8), (0.6, 1.3))):
            self.ball((centre[0] + df, centre[1] + dr, centre[2] + 2.0), 1.1, 1.1, 1.1, ACCENT)

        self.capsule((centre[0], centre[1] - 2.6, centre[2] + 1.0), (f, r, u + 0.6), 0.55, 0.55, WOOD)
        self.capsule((centre[0], centre[1] + 2.6, centre[2] + 1.0), (f, r, u + 0.6), 0.55, 0.55, WOOD)

    def fishing_rod(self):
        self.capsule(self.along(-2.0), self.along(9.0), 0.8, 0.7, WOOD)
        self.capsule(self.along(9.0), self.along(15.0), 0.7, 0.55, WOOD)
        tip = self.along(15.0)

        if self.pose.angle < 1.2:
            # The line runs out to where the water is.
            self.capsule(tip, (tip[0] + 2.0, tip[1], 0.6), 0.55, 0.55, PALE)
            self.ball((tip[0] + 2.0, tip[1], 0.8), 1.0, 1.0, 0.9, ACCENT)

    def bow(self):
        drawn = self.pose.pull is not None
        f, r, u = self.hand(1) if drawn else (self.hand(1)[0], self.hand(1)[1] + 0.6, self.hand(1)[2])
        curve = [(-2.6, 8.0), (-0.6, 5.4), (0.4, 2.0), (0.4, -2.0), (-0.6, -5.4), (-2.6, -8.0)]

        for a, b in zip(curve, curve[1:]):
            self.capsule((f + a[0], r, u + a[1]), (f + b[0], r, u + b[1]), 0.75, 0.75, WOOD)

        if drawn and self.pose.pull > 0.05:
            nock = self.hand(0)

            for end in (8.0, -8.0):
                self.capsule((f - 2.6, r, u + end), (nock[0], r, u), 0.5, 0.5, PALE)

            self.capsule((nock[0], r, u), (f + 3.0, r, u), 0.55, 0.55, PALE)
            self.capsule((f + 3.0, r, u), (f + 4.4, r, u), 1.0, 0.45, METAL)
        else:
            self.capsule((f - 2.6, r, u + 8.0), (f - 2.6, r, u - 8.0), 0.5, 0.5, PALE)

    def spear(self):
        self.haft(10.0, 14.0, 0.7)
        self.capsule(self.along(14.0), self.along(16.0), 1.6, 1.3, METAL)
        self.capsule(self.along(16.0), self.along(19.0), 1.3, 0.4, METAL)
        self.capsule(self.along(12.6, -1.4), self.along(12.6, 1.4), 0.7, 0.7, ACCENT)

    def staff(self):
        self.haft(10.0, 12.0, 0.85)

        for side in (-1, 1):
            self.capsule(self.along(11.4), self.along(14.4, side * 2.2), 0.8, 0.55, WOOD)

        self.ball(self.along(14.8), 1.9, 1.9, 2.2, FLUX)


def build(layer, view, pose):
    """One layer of one frame."""
    figure = Figure(view, pose)
    getattr(figure, "fishing_rod" if layer == "rod" else layer)()


def main():
    arguments = sys.argv[sys.argv.index("--") + 1 :]
    folder = Path(arguments[0])
    wanted = arguments[1:] or LAYERS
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
    # The numbers must reach the file as they are.
    scene.view_settings.view_transform = "Raw"
    camera.ortho_scale = max(CELL)
    scene.render.resolution_x, scene.render.resolution_y = CELL
    down = math.radians(12)
    middle = CELL[1] / 2 - (CELL[1] - GROUND)
    back = Vector((0.0, -math.cos(down), math.sin(down)))
    eye.location = Vector((0, 0, middle)) + back * 200
    eye.rotation_euler = (-back).to_track_quat("-Z", "Y").to_euler()
    LIGHT[:] = (eye.rotation_euler.to_matrix() @ Vector((-0.45, 0.72, 0.52))).normalized()
    eyes = {}

    for layer in wanted:
        tool = layer if layer in HELD else None
        # Body and clothes follow the hands, so there is a set of them for each way of holding something.
        grips = GRIPS if layer in GRIPPED else (HELD[tool][0] if tool else "empty",)

        for grip in grips:
            for view in VIEWS:
                column = 0

                for animation, count in ANIMATIONS:
                    # A tool is only seen walking, standing and at its own work; work looks the same whatever was
                    # carried to it.
                    unused = tool and animation not in ("walk", "idle", HELD[tool][1])
                    again = grip != grips[0] and animation not in ("walk", "idle")

                    for i in range(count):
                        pose = Pose(animation, i / count, grip, tool)

                        if not unused and not again:
                            clear()
                            build(layer, view, pose)
                            bpy.context.view_layer.update()
                            scene.render.filepath = str(folder / f"{layer}-{grip}-{view}-{column}.png")
                            bpy.ops.render.render(write_still=True)

                        if layer == "body":
                            figure = Figure(view, pose)
                            found = []

                            for side in {"down": (-1, 1), "side": (1,), "up": ()}[view]:
                                point = pose.upper((5.4, side * 2.3 if view == "down" else 2.6, 22.9))
                                x, y, _ = world_to_camera_view(scene, eye, figure.world(point))
                                found.append([x * CELL[0], (1 - y) * CELL[1]])

                            eyes[f"{grip}-{view}-{column}"] = {"eyes": found, "blink": pose.blink}

                        column += 1

    (folder / "eyes.json").write_text(json.dumps(eyes))


main()
