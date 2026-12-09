"""The structures as solid shapes, one picture to each way they can face. Run by Blender through paint.py.

    blender -b --factory-startup -P render.py -- <folder> <name>...

Each picture has the middle of the near edge of the footprint at the same pixel: across the middle, four rows up
from the bottom. A file says where on it the ground the footprint covers lies, for the shadow.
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
from models import MODELS, T  # noqa: E402

LIGHT = Vector((0.0, -1.0, 0.0))
FACINGS = (("s", 0.0), ("n", 180.0), ("w", -90.0), ("e", 90.0))
ELEVATION = 24
FOOT = 4
materials, parts = {}, []


def linear(code):
    values = [int(code[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in values) + (1.0,)


def material(tones):
    """Flat tones chosen by how far a surface faces the light, which stays to the upper left of the viewer."""
    tones = tuple(tones)

    if tones in materials:
        return materials[tones]

    made = bpy.data.materials.new("surface")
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
    elements[1].position, elements[1].color = 0.50, linear(tones[1])
    elements.new(0.74).color = linear(tones[2])
    elements.new(0.90).color = linear(tones[3])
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
        polygon.use_smooth = False

    mesh.materials.append(material(tones))
    thing = bpy.data.objects.new("part", mesh)
    bpy.context.scene.collection.objects.link(thing)
    parts.append(thing)


class Builder:
    """Builds in the thing's own terms and turns it for the way it faces."""

    def __init__(self, turn):
        self.turn = Matrix.Rotation(math.radians(turn), 4, "Z")

    def at(self, p):
        return self.turn @ Vector(p)

    def box(self, centre, size, tones, tilt=0.0, spin=0.0):
        local = Matrix.Rotation(math.radians(spin), 4, "Z") @ Matrix.Rotation(math.radians(tilt), 4, "X")
        matrix = self.turn @ Matrix.Translation(Vector(centre)) @ local @ Matrix.Diagonal((*(s / 2 for s in size), 1.0))
        place(lambda shape: bmesh.ops.create_cube(shape, size=2.0, matrix=matrix), tones)

    def rbox(self, centre, size, euler, tones):
        """A box turned by angles about x, y and z in turn."""
        angles = tuple(math.radians(a) for a in euler)
        matrix = (
            self.turn
            @ Matrix.Translation(Vector(centre))
            @ Matrix.Rotation(angles[2], 4, "Z")
            @ Matrix.Rotation(angles[1], 4, "Y")
            @ Matrix.Rotation(angles[0], 4, "X")
            @ Matrix.Diagonal((*(v / 2 for v in size), 1.0))
        )
        place(lambda shape: bmesh.ops.create_cube(shape, size=2.0, matrix=matrix), tones)

    def cyl(self, a, b, radius, tones, segments=10, top=None):
        p, q = self.at(a), self.at(b)
        along = q - p
        rotation = along.to_track_quat("Z", "Y").to_matrix().to_4x4()
        matrix = Matrix.Translation((p + q) / 2) @ rotation
        place(
            lambda shape: bmesh.ops.create_cone(
                shape, cap_ends=True, segments=segments, radius1=radius, radius2=radius if top is None else top,
                depth=along.length, matrix=matrix,
            ),
            tones,
        )

    def cone(self, base, height, top, bottom, tones, segments=12):
        """A frustum standing on a spot: `bottom` radius at the foot and `top` radius at its head."""
        centre = self.at((base[0], base[1], base[2] + height / 2))
        matrix = Matrix.Translation(centre)
        place(
            lambda shape: bmesh.ops.create_cone(
                shape, cap_ends=True, segments=segments, radius1=bottom, radius2=top, depth=height, matrix=matrix
            ),
            tones,
        )

    def thatch(self, centre, base, top, rows, tones, salt=0):
        """A roof of straw, cone-shaped, laid in rows of thick bundles each hanging past the one above: the rows show
        as bands and the edge is a little ragged. `base` and `top` are (radius, height)."""
        (r0, z0), (r1, z1) = base, top
        run = math.hypot(r0 - r1, z0 - z1)
        # The way down the slope, outwards and downwards.
        dr, dz = (r0 - r1) / run, (z0 - z1) / run

        for row in range(rows):
            part = row / max(1, rows - 1)
            radius = r0 + (r1 - r0) * part * 0.9
            height = z0 + (z1 - z0) * part * 0.9
            count = max(6, int(2 * math.pi * radius / 4.2))
            # A row is one tone and the next another, so that the bands show.
            band = tones[0] if row % 2 == 0 else tones[1]

            for i in range(count):
                luck = ((math.sin((salt + row * 131 + i * 17) * 12.9898) * 43758.5453) % 1.0)
                turn = (i + (row % 2) * 0.5) / count * 2 * math.pi
                length = (7.4 + luck * 1.4) if row == 0 else 6.8
                start = (radius - dr * 1.4, height - dz * 1.4)
                end = (start[0] + dr * length, start[1] + dz * length)
                c, s = math.cos(turn), math.sin(turn)
                p = (centre[0] + c * start[0], centre[1] + s * start[0], centre[2] + start[1])
                q = (centre[0] + c * end[0], centre[1] + s * end[0], centre[2] + end[1])
                self.cyl(p, q, 2.3, tones[2] if luck > 0.9 else band, 6, top=1.4)

    def shingles(self, eave, width, length, rise, tones, rows=7, gable=None):
        """A gable roof of single shingles: rows laid up each slope, each shingle a little different in colour and
        set, and each row a little proud of the one below."""
        x, y, z = eave
        tilt = math.degrees(math.atan2(rise, width / 2))
        slope = math.hypot(width / 2, rise)
        row = slope / rows
        wide = 4.2

        for side in (-1, 1):
            # A solid roof under the shingles, so that nothing shows between them.
            for r in range(rows):
                along = (r + 0.5) * row
                cx = x + side * (width / 2 - along * math.cos(math.radians(tilt)))
                cz = z + along * math.sin(math.radians(tilt)) + 0.4
                self._slab((cx, y, cz), (row + 1.8, length + 0.6, 2.2), side * tilt, tones[1])

            for r in range(rows):
                along = (r + 0.5) * row
                cx = x + side * (width / 2 - along * math.cos(math.radians(tilt)))
                cz = z + along * math.sin(math.radians(tilt)) + 1.0
                count = int(length / wide) + 1

                for i in range(count):
                    seed = (r * 53 + i * 29 + (7 if side > 0 else 0)) * 0.37
                    luck = (math.sin(seed * 12.9898) * 43758.5453) % 1.0
                    off = (i + (r % 2) * 0.5) * wide - length / 2 + wide / 2
                    # Row ends are cut where the roof ends.
                    if abs(off) > length / 2 + 0.5:
                        continue
                    # Mostly one colour, with a darker one and a paler one here and there.
                    tone = tones[0] if luck < 0.55 else tones[1] if luck < 0.8 else tones[2]
                    self._slab(
                        (cx, y + off, cz + r * 0.25),
                        (row + 1.5, wide - 0.35, 1.5),
                        side * (tilt + 5.0 + (luck - 0.5) * 4.0), tone,
                    )

        filling = gable or tones[0]
        self._triangle(x, y - length / 2 + 2.4, z - 0.5, width - 5.0, rise - 2.4, filling)
        self._triangle(x, y + length / 2 - 3.2, z - 0.5, width - 5.0, rise - 2.4, filling)
        self.box((x, y, z + rise + 0.8), (2.6, length + 1.0, 2.0), tones[0])

    def ball(self, centre, rx, rz, tones):
        matrix = Matrix.Translation(self.at(centre)) @ Matrix.Diagonal((rx, rx, rz, 1.0))
        place(lambda shape: bmesh.ops.create_icosphere(shape, subdivisions=2, radius=1.0, matrix=matrix), tones)

    def gable(self, eave, width, length, rise, tones, second, rows=5):
        """A roof with its ridge running away from the viewer, as rows of shingles lying down both slopes."""
        x, y, z = eave
        slope = math.hypot(width / 2, rise)
        tilt = math.degrees(math.atan2(rise, width / 2))
        row = slope / rows

        for side in (-1, 1):
            for i in range(rows):
                along = (i + 0.5) * row
                cx = x + side * (width / 2 - along * math.cos(math.radians(tilt)))
                cz = z + along * math.sin(math.radians(tilt)) + 1.2
                tones_now = tones if i % 2 == 0 else second
                # Each row is a thin slab tilted to the slope.
                self._slab((cx, y, cz), (row + 1.8, length, 2.8), side * tilt, tones_now)

        # The gable ends, filled in so that the roof is solid, and the ridge capped.
        self._triangle(x, y - length / 2 + 0.6, z, width - 3.0, rise - 1.2, second)
        self._triangle(x, y + length / 2 - 1.4, z, width - 3.0, rise - 1.2, second)
        self.box((x, y, z + rise + 1.0), (2.2, length + 1.0, 2.2), second)

    def _slab(self, centre, size, angle, tones):
        """A box turned about the line it runs along, which runs away from the viewer."""
        matrix = (
            self.turn
            @ Matrix.Translation(Vector(centre))
            @ Matrix.Rotation(math.radians(angle), 4, "Y")
            @ Matrix.Diagonal((size[0] / 2, size[1] / 2, size[2] / 2, 1.0))
        )
        place(lambda shape: bmesh.ops.create_cube(shape, size=2.0, matrix=matrix), tones)

    def _triangle(self, x, y, z, width, rise, tones):
        a, b, c = self.at((x - width / 2, y, z)), self.at((x + width / 2, y, z)), self.at((x, y, z + rise))

        def make(shape):
            thin = self.at((0, 1.6, 0)) - self.at((0, 0, 0))
            verts = [shape.verts.new(v) for v in (a, b, c, a + thin, b + thin, c + thin)]
            shape.faces.new((verts[0], verts[1], verts[2]))
            shape.faces.new((verts[5], verts[4], verts[3]))

            for i, j in ((0, 1), (1, 2), (2, 0)):
                shape.faces.new((verts[i], verts[j], verts[j + 3], verts[i + 3]))

        place(make, tones)

    def gable_end(self, x, y, z, span, rise, tones):
        """A triangle of wall, filling the end of a roof whose ridge runs along x. `span` is across it, along y."""
        a, b2, c = self.at((x, y - span / 2, z)), self.at((x, y + span / 2, z)), self.at((x, y, z + rise))

        def make(shape):
            thin = self.at((1.6, 0, 0)) - self.at((0, 0, 0))
            verts = [shape.verts.new(v) for v in (a, b2, c, a + thin, b2 + thin, c + thin)]
            shape.faces.new((verts[0], verts[1], verts[2]))
            shape.faces.new((verts[5], verts[4], verts[3]))

            for i, j in ((0, 1), (1, 2), (2, 0)):
                shape.faces.new((verts[i], verts[j], verts[j + 3], verts[i + 3]))

        place(make, tones)

    def dormer_roof(self, centre, length, span, rise, tones):
        """A little roof with its ridge along y, over a dormer: two planes and a triangle of tile at the front."""
        cx, cy, z = centre
        half = span / 2
        slope = math.hypot(half, rise)
        tilt = math.degrees(math.atan2(rise, half))

        for side in (-1, 1):
            self.rbox((cx + side * half / 2, cy, z + rise / 2 + 0.4), (slope, length, 1.4), (0, side * tilt, 0), tones)

        self.box((cx, cy, z + rise + 0.8), (2.0, length + 0.4, 1.8), tones)

    def board(self, z, turn, length, tones):
        """A signboard with a pointed end, fixed to the post and pointing a way that turns with the thing."""
        direction = Vector((math.cos(turn), math.sin(turn), 0.0))
        side = Vector((-direction.y, direction.x, 0.0))
        start, end = Vector((0, 0, z)), Vector((0, 0, z)) + direction * length

        def make(shape):
            corners = [
                start + side * 2.6, end + side * 2.6, end + direction * 3.4, end - side * 2.6, start - side * 2.6,
            ]
            # The way it points is the same however the post is turned, so that it reads from every side.
            low = [c - Vector((0, 0, 1.0)) for c in corners]
            high = [c + Vector((0, 0, 1.0)) for c in corners]
            top = [shape.verts.new(v) for v in high]
            bottom = [shape.verts.new(v) for v in low]
            shape.faces.new(top)
            shape.faces.new(bottom[::-1])

            for i in range(5):
                j = (i + 1) % 5
                shape.faces.new((top[i], top[j], bottom[j], bottom[i]))

        place(make, tones)


def clear():
    for thing in parts:
        mesh = thing.data
        bpy.data.objects.remove(thing, do_unlink=True)
        bpy.data.meshes.remove(mesh)

    parts.clear()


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
    tip = math.radians(ELEVATION)
    back = Vector((0.0, -math.cos(tip), math.sin(tip)))
    eye.rotation_euler = (-back).to_track_quat("-Z", "Y").to_euler()
    up = eye.rotation_euler.to_matrix() @ Vector((0.0, 1.0, 0.0))
    LIGHT[:] = (eye.rotation_euler.to_matrix() @ Vector((-0.45, 0.72, 0.52))).normalized()
    grounds = {}

    for name in arguments[1:]:
        build, front, side, dims_front, dims_side, (width, height) = MODELS[name]
        camera.ortho_scale = max(width, height)
        scene.render.resolution_x, scene.render.resolution_y = width, height

        for letter, turn in FACINGS:
            sideways = letter in "we"
            tiles = side if sideways else front
            across, deep = tiles[0] * T, tiles[1] * T
            # The middle of the near edge stands at a fixed pixel.
            near = Vector((0.0, -deep / 2, 0.0))
            eye.location = near + up * (height / 2 - FOOT) + back * 300

            for made in materials.values():
                made.node_tree.nodes["light"].inputs[1].default_value = LIGHT

            clear()
            size = dims_side if sideways else dims_front
            build(Builder(turn), *size)
            bpy.context.view_layer.update()
            scene.render.filepath = str(folder / f"{name}-{letter}.png")
            bpy.ops.render.render(write_still=True)

            def pixel(point):
                x, y, _ = world_to_camera_view(scene, eye, Vector(point))
                return [x * width, (1 - y) * height]

            grounds[f"{name}-{letter}"] = {
                "centre": pixel((0, 0, 0)),
                "across": across,
                "deep": deep,
                "reach_x": pixel((across / 2, 0, 0))[0] - pixel((0, 0, 0))[0],
                "reach_y": pixel((0, deep / 2, 0))[1] - pixel((0, 0, 0))[1],
            }

    (folder / "grounds.json").write_text(json.dumps(grounds))


if __name__ == "__main__":
    main()
