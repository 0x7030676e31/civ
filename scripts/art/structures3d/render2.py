"""The structures of `models2.py`, rendered so that they can be painted. Run by Blender through paint2.py.

    blender -b --factory-startup -P render2.py -- <folder> <name>...

Each way a thing can face is rendered twice. The first picture holds, in red, which material a pixel is, in green how
lit it is, and in blue where along its surface it lies; the second, in red, where up or down its surface. Surfaces are
laid out from their own plane, so that what is painted on them follows them.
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
import render as base  # noqa: E402
from models2 import MODELS  # noqa: E402

ELEVATION = 30
T = 16
registry = {}
passes = []


def encoded(tones):
    """A material that says what it is and where on its surface each pixel lies, in place of a colour."""
    tones = tuple(tones)

    if tones in registry:
        return registry[tones][1]

    ident = len(registry) + 1
    made = bpy.data.materials.new(f"surface{ident}")
    made.use_nodes = True
    nodes, links = made.node_tree.nodes, made.node_tree.links
    nodes.clear()
    geometry = nodes.new("ShaderNodeNewGeometry")

    def vector(operation, *sources):
        node = nodes.new("ShaderNodeVectorMath")
        node.operation = operation

        for i, source in enumerate(sources):
            if isinstance(source, tuple):
                node.inputs[i].default_value = source
            else:
                links.new(source, node.inputs[i])

        return node

    def maths(operation, *sources):
        node = nodes.new("ShaderNodeMath")
        node.operation = operation

        for i, source in enumerate(sources):
            if isinstance(source, (int, float)):
                node.inputs[i].default_value = source
            else:
                links.new(source, node.inputs[i])

        return node

    normal, position = geometry.outputs["Normal"], geometry.outputs["Position"]
    sideways = vector("CROSS_PRODUCT", normal, (0.0, 0.0, 1.0))
    # Flat tops have no sideways of their own: they are laid out along x.
    flat_top = maths("LESS_THAN", vector("LENGTH", sideways.outputs["Vector"]).outputs["Value"], 0.05)
    spare = vector("SCALE", (1.0, 0.0, 0.0))
    links.new(flat_top.outputs["Value"], spare.inputs[3])
    along = vector("ADD", vector("NORMALIZE", sideways.outputs["Vector"]).outputs["Vector"], spare.outputs["Vector"])
    down = vector("CROSS_PRODUCT", normal, along.outputs["Vector"])
    ring = tones[2]

    if ring:
        # Round things are laid out round: so far round the middle, at a radius.
        split = nodes.new("ShaderNodeSeparateXYZ")
        links.new(position, split.inputs[0])
        turn = maths("ARCTAN2", split.outputs["Y"], split.outputs["X"])
        across = maths("MULTIPLY", turn.outputs["Value"], float(ring))
    else:
        across = vector("DOT_PRODUCT", position, along.outputs["Vector"])

    u = maths("DIVIDE", maths("WRAP", across.outputs["Value"], 256.0, 0.0).outputs["Value"], 255.0)
    v = maths("DIVIDE", maths("WRAP", vector("DOT_PRODUCT", position, down.outputs["Vector"]).outputs["Value"], 256.0, 0.0).outputs["Value"], 255.0)
    light = vector("DOT_PRODUCT", normal, (0.0, -1.0, 0.0))
    light.name = "light"
    remap = nodes.new("ShaderNodeMapRange")
    remap.inputs[1].default_value, remap.inputs[2].default_value = -1.0, 1.0
    links.new(light.outputs["Value"], remap.inputs[0])

    first = nodes.new("ShaderNodeCombineXYZ")
    first.inputs[0].default_value = ident / 255.0
    links.new(remap.outputs[0], first.inputs[1])
    links.new(u.outputs["Value"], first.inputs[2])
    second = nodes.new("ShaderNodeCombineXYZ")
    links.new(v.outputs["Value"], second.inputs[0])
    shine = [nodes.new("ShaderNodeEmission") for _ in range(2)]
    links.new(first.outputs["Vector"], shine[0].inputs[0])
    links.new(second.outputs["Vector"], shine[1].inputs[0])
    choose = nodes.new("ShaderNodeValue")
    choose.name = "pass"
    mix = nodes.new("ShaderNodeMixShader")
    links.new(choose.outputs[0], mix.inputs[0])
    links.new(shine[0].outputs[0], mix.inputs[1])
    links.new(shine[1].outputs[0], mix.inputs[2])
    out = nodes.new("ShaderNodeOutputMaterial")
    links.new(mix.outputs[0], out.inputs[0])
    registry[tones] = (ident, made)
    passes.append(choose)

    return made


def place(make, tones):
    mesh = bpy.data.meshes.new("part")
    shape = bmesh.new()
    make(shape)
    bmesh.ops.recalc_face_normals(shape, faces=shape.faces[:])
    shape.to_mesh(mesh)
    shape.free()

    for polygon in mesh.polygons:
        polygon.use_smooth = False

    mesh.materials.append(encoded(tones))
    thing = bpy.data.objects.new("part", mesh)
    bpy.context.scene.collection.objects.link(thing)
    base.parts.append(thing)


base.place = place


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
    # What is written must reach the file as it is.
    scene.view_settings.view_transform = "Raw"
    tip = math.radians(ELEVATION)
    back = Vector((0.0, -math.cos(tip), math.sin(tip)))
    eye.rotation_euler = (-back).to_track_quat("-Z", "Y").to_euler()
    up = eye.rotation_euler.to_matrix() @ Vector((0.0, 1.0, 0.0))
    # The light is to the upper left of the viewer, whichever way the thing is turned.
    light = (eye.rotation_euler.to_matrix() @ Vector((-0.45, 0.72, 0.52))).normalized()
    grounds = {}

    for name in arguments[1:]:
        build, front, side, dims_front, dims_side, (width, height) = MODELS[name]
        camera.ortho_scale = max(width, height)
        scene.render.resolution_x, scene.render.resolution_y = width, height

        for letter, turn in base.FACINGS:
            sideways = letter in "we"
            tiles = side if sideways else front
            across, deep = tiles[0] * T, tiles[1] * T
            near = Vector((0.0, -deep / 2, 0.0))
            eye.location = near + up * (height / 2 - base.FOOT) + back * 300
            base.clear()
            base.LIGHT[:] = light
            build(base.Builder(turn), *(dims_side if sideways else dims_front))

            for tones, (_, made) in registry.items():
                made.node_tree.nodes["light"].inputs[1].default_value = light

            bpy.context.view_layer.update()

            for which in (0, 1):
                for choose in passes:
                    choose.outputs[0].default_value = which

                scene.render.filepath = str(folder / f"{name}-{letter}-{which}.png")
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
    (folder / "materials.json").write_text(
        json.dumps([{"id": ident, "kind": tones[0], "tones": tones[1]} for tones, (ident, _) in registry.items()])
    )


main()
