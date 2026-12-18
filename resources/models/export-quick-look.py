"""Export the interactive Quick Look asset from the web card.

Run from the repository root with Blender 5.1 and Apple's USD tools on PATH:
    blender -b --factory-startup --python-exit-code 1 -P resources/models/export-quick-look.py -- sleigh
Omit the variant to export the tree.
"""

import ast
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from textwrap import indent

import bpy
from mathutils import Vector

VARIANTS = {
    'tree': ('tree-popup-card-compressed', 'tree-popup-card', 'card-cover', ('coverBack',)),
    'sleigh': (
        'santa-sleigh', 'santa-sleigh', 'sleigh-cover',
        ('Printed_outer_cover', 'Printed_periwinkle_endpaper'),
    ),
}
FPS = 24
FIRST_FRAME = 1
LAST_FRAME = 61
HOLD_FRAMES = 6
CLIP_FRAMES = LAST_FRAME - FIRST_FRAME
OPEN_END = HOLD_FRAMES + CLIP_FRAMES
CLOSE_START = OPEN_END + 12
CLOSE_END = CLOSE_START + CLIP_FRAMES
CARD_PATH = '/ChristmasCard/Scenes/Scene/Content'
SCENE_METADATA = f'''    defaultPrim = "ChristmasCard"
    startTimeCode = 0
    endTimeCode = {CLOSE_END}
    timeCodesPerSecond = {FPS}
    framesPerSecond = {FPS}
    metersPerUnit = 1
    upAxis = "Y"
    autoPlay = false
    playbackMode = "none"'''


def flatten_vertex_colors():
    """Quick Look ignores vertex colors: give each flat-colored face a material of its own color."""
    flat = {}
    for mesh in {obj.data for obj in bpy.data.objects if obj.type == 'MESH'}:
        colors = mesh.color_attributes.active_color
        if colors is None:
            continue
        for polygon in mesh.polygons:
            source = mesh.materials[polygon.material_index]
            base = next(
                node for node in source.node_tree.nodes if node.type == 'BSDF_PRINCIPLED'
            ).inputs['Base Color']
            if not base.links or base.links[0].from_node.type != 'VERTEX_COLOR':
                continue
            face = {tuple(round(c, 4) for c in colors.data[i].color[:3]) for i in polygon.loop_indices}
            if len(face) != 1:
                raise ValueError(f'{mesh.name} has a face with more than one vertex color')
            key = (source.name, face.pop())
            if key not in flat:
                material = source.copy()
                material.name = f'{source.name} {len(flat)}'
                tree = material.node_tree
                bsdf = next(node for node in tree.nodes if node.type == 'BSDF_PRINCIPLED')
                tree.links.remove(bsdf.inputs['Base Color'].links[0])
                bsdf.inputs['Base Color'].default_value = (*key[1], 1)
                flat[key] = material
            if flat[key].name not in mesh.materials:
                mesh.materials.append(flat[key])
            polygon.material_index = mesh.materials.find(flat[key].name)
        # The USD export binds a single-material mesh to its first slot, so drop the replaced ones.
        used = {polygon.material_index for polygon in mesh.polygons}
        for index in reversed(range(len(mesh.materials))):
            if index not in used:
                mesh.materials.pop(index=index)


def export_animation(output, source):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source), import_scene_extras=False)
    scene = bpy.context.scene
    scene.render.fps = FPS
    objects = list(scene.objects)

    for obj in objects:
        animation = obj.animation_data
        if animation:
            animation.action = None
            for track in animation.nla_tracks:
                track.mute = track.name != 'open'

    scene.frame_start = FIRST_FRAME
    scene.frame_end = LAST_FRAME
    scene.frame_set(LAST_FRAME)
    meshes = [obj for obj in objects if obj.type == 'MESH']
    bounds = [obj.matrix_world @ Vector(vertex) for obj in meshes for vertex in obj.bound_box]
    minimum = Vector(tuple(min(point[axis] for point in bounds) for axis in range(3)))
    maximum = Vector(tuple(max(point[axis] for point in bounds) for axis in range(3)))
    size = maximum - minimum
    scale = 0.21 / max(size.x, size.y)
    origin = (minimum + maximum) / 2
    origin.z = minimum.z
    root = bpy.data.objects.new('Card', None)
    scene.collection.objects.link(root)
    for obj in objects:
        if obj.parent is None:
            obj.parent = root
    root.scale = (scale,) * 3
    root.location = -scale * origin
    scene.frame_set(FIRST_FRAME)
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1

    jpeg_images = {}
    for material in bpy.data.materials:
        if not material.node_tree:
            continue
        for node in material.node_tree.nodes:
            if node.type == 'TEX_IMAGE' and node.image:
                image = node.image
                if image not in jpeg_images:
                    converted = str(output / f'{image.name}.jpg')
                    image.file_format = 'JPEG'
                    image.save(filepath=converted, quality=90)
                    jpeg = bpy.data.images.load(converted, check_existing=True)
                    jpeg.colorspace_settings.name = image.colorspace_settings.name
                    jpeg_images[image] = jpeg
                node.image = jpeg_images[image]
            if node.type == 'BSDF_PRINCIPLED' and material.name.startswith('tree'):
                node.inputs['Emission Color'].default_value = (1, 0.68, 0, 1)
                node.inputs['Emission Strength'].default_value = 1
    flatten_vertex_colors()

    bpy.ops.wm.usd_export(
        filepath=str(output / 'card-animation.usda'),
        export_animation=True, export_custom_properties=False,
        export_armatures=False, export_shapekeys=False, export_mesh_colors=False,
        convert_world_material=False, convert_orientation=True,
        root_prim_path='/Model',
    )


TRANSFORM_SAMPLES = re.compile(
    r'(?m)^( +)(\w+) (xformOp:\w+)\.timeSamples = \{\n(.*?)^\1\}',
    re.DOTALL,
)
SAMPLE_LINE = re.compile(r'^\s*(\d+): (.*),$')


def animate_card(match):
    spacing, value_type, name, samples = match.groups()
    keys = [
        (int(sample[1]) - FIRST_FRAME, sample[2])
        for line in samples.splitlines()
        if (sample := SAMPLE_LINE.fullmatch(line))
    ]
    if not keys:
        raise ValueError(f'No keyframes found for {name}')
    closed_pose = keys[0][1]
    default = f'{spacing}{value_type} {name} = {closed_pose}'
    if len(keys) == 1:
        return default

    timeline = [(0, closed_pose)]
    timeline.extend((HOLD_FRAMES + frame, pose) for frame, pose in keys)
    timeline.extend((CLOSE_END - frame, pose) for frame, pose in reversed(keys))
    samples = '\n'.join(f'{spacing}    {frame}: {pose},' for frame, pose in timeline)
    return f'{default}\n{spacing}{value_type} {name}.timeSamples = {{\n{samples}\n{spacing}}}'


FRONT_MESH = re.compile(
    r'(?m)^( +)def Mesh "coverFront" \(\n.*?^\1\}\n',
    re.DOTALL,
)
PRIM_DEF = re.compile(r'^([ ]*)def (Xform|Mesh) "([^"]+)"', re.MULTILINE)
MATERIAL_SUBSET = re.compile(r'(?m)\n\n( +)def GeomSubset "[^"]+" \(\n.*?^\1\}', re.DOTALL)
FACE_INDICES = re.compile(r'(?<=int\[\] indices = )\[[^\n]+\]')


def split_cover(stage, cover_materials):
    """Separate the two sides of the front cover so Quick Look can target them."""
    cover = FRONT_MESH.search(stage)
    if cover is None:
        raise ValueError('Missing front cover mesh')

    mesh = cover[0]
    attributes = []
    for name in (
        'faceVertexCounts', 'faceVertexIndices', 'normals',
        'primvars:st:indices', 'points', 'extent',
    ):
        attribute = re.search(rf'{name} = (\[[^\n]+\])', mesh)
        if attribute is None:
            raise ValueError(f'Missing front cover attribute: {name}')
        attributes.append((name, attribute))

    counts, vertices, normals, uv_indices, points, _ = (
        ast.literal_eval(attribute[1]) for _, attribute in attributes
    )

    exterior, interior = [], []
    offset = 0
    for face_index, count in enumerate(counts):
        # The closed cover faces upward in Blender's Z-up coordinates.
        loops = range(offset, offset + count)
        side = exterior if all(normals[loop][2] > 0.99 for loop in loops) else interior
        side.append((face_index, loops))
        offset += count

    def cover_side(name, faces):
        loops = [loop for _, face in faces for loop in face]
        indices = sorted({vertices[loop] for loop in loops})
        remap = {index: new_index for new_index, index in enumerate(indices)}
        used_points = [points[index] for index in indices]
        extent = [
            tuple(limit(point[axis] for point in used_points) for axis in range(3))
            for limit in (min, max)
        ]
        values = (
            [len(face) for _, face in faces],
            [remap[vertices[loop]] for loop in loops],
            [normals[loop] for loop in loops],
            [uv_indices[loop] for loop in loops],
            used_points,
            extent,
        )
        result = mesh
        for (attribute_name, attribute), value in zip(attributes, values, strict=True):
            result = result.replace(attribute[0], f'{attribute_name} = {value}')
        face_indices = {previous: index for index, (previous, _) in enumerate(faces)}

        def filter_subset(match):
            indices = FACE_INDICES.search(match[0])
            remapped = [face_indices[index] for index in ast.literal_eval(indices[0])
                        if index in face_indices]
            return FACE_INDICES.sub(str(remapped), match[0]) if remapped else ''

        result = MATERIAL_SUBSET.sub(filter_subset, result)
        for material in cover_materials:
            result = result.replace(
                f'rel material:binding = </Model/_materials/{material}>',
                'rel material:binding = </Model/_materials/coverFront>',
            )
        return result.replace('def Mesh "coverFront"', f'def Mesh "{name}"', 1)

    if not exterior or not interior:
        raise ValueError('Could not separate the cover faces')
    return stage[:cover.start()] + cover_side('CoverExterior', exterior) + (
        '\n' + cover_side('CoverInterior', interior) + stage[cover.end():]
    )


def mesh_paths(stage):
    parents = []
    for match in PRIM_DEF.finditer(stage):
        spacing, kind, name = match.groups()
        depth = len(spacing)
        while parents and parents[-1][0] >= depth:
            parents.pop()
        parents.append((depth, name))
        if kind == 'Mesh':
            yield name, CARD_PATH + '/' + '/'.join(parent for _, parent in parents)


def add_input_targets(stage):
    mesh_opening = re.compile(
        r'(?m)^( +)def Mesh "[^"]+"[^\n]*\n(?:.*?^\1\)\n)?^\1\{\n',
        re.DOTALL,
    )

    def attach(match):
        component = '''def RealityKitComponent "InputTarget"
{
    uniform token info:id = "RealityKit.InputTarget"
    bool allowsIndirectInput = true
    bool allowsDirectInput = true
}
'''
        return match[0] + indent(component, match[1] + '    ') + '\n'

    return mesh_opening.sub(attach, stage)


def tap_behavior(name, targets, start):
    target_list = ', '.join(f'<{target}>' for target in targets)
    return f'''def Preliminary_Behavior "{name}"
{{
    rel triggers = [<Tap>]
    rel actions = [<Run>]
    uniform bool exclusive = true

    def Preliminary_Trigger "Tap"
    {{
        uniform token info:id = "TapGesture"
        rel affectedObjects = [{target_list}]
    }}

    def Preliminary_Action "Run"
    {{
        uniform token info:id = "Group"
        token type = "serial"
        int performCount = 1
        bool loops = false
        token multiplePerformOperation = "ignore"
        rel actions = [<Animate>]

        def Preliminary_Action "Animate"
        {{
            uniform token info:id = "StartAnimation"
            rel affectedObjects = [<{CARD_PATH}>]
            token multiplePerformOperation = "ignore"
            double start = {start / FPS}
            double duration = {CLIP_FRAMES / FPS}
            double animationSpeed = 1
            bool reversed = false
            bool reverses = false
        }}
    }}
}}'''


def add_front_material(stage, cover_material):
    material = re.search(
        rf'(?m)^( +)def Material "{cover_material}"\n.*?^\1\}}\n', stage, re.DOTALL
    )
    if material is None:
        raise ValueError('Missing cover material')
    front = material[0].replace(cover_material, 'coverFront')
    return stage[:material.end()] + '\n' + front + stage[material.end():]


def export_cover_layer(work, name, cover_atlas, cover_layer):
    crop = json.loads(cover_atlas.read_text())
    width, height = crop['width'], crop['height']
    sx, sy = crop['atlasWidth'] / width, crop['atlasHeight'] / height
    tx = -crop['x'] / width
    ty = (crop['y'] + height - crop['atlasHeight']) / height
    material = f'{CARD_PATH}/Model/_materials/coverFront'
    source = work / 'personalized.usda'
    source.write_text(f'''#usda 1.0
(
{SCENE_METADATA}
    subLayers = [@./{name}.usdc@]
)

over "ChristmasCard"
{{
    over "Scenes"
    {{
        over "Scene"
        {{
            over "Content"
            {{
                over "Model"
                {{
                    over "_materials"
                    {{
                        over "coverFront"
                        {{
                            over "Image_Texture"
                            {{
                                asset inputs:file = @./textures/card_front.jpg@
                                float2 inputs:st.connect = <{material}/coverUV.outputs:result>
                            }}

                            def Shader "coverUV"
                            {{
                                uniform token info:id = "UsdTransform2d"
                                float2 inputs:in.connect = <{material}/uvmap.outputs:result>
                                float2 inputs:scale = ({sx}, {sy})
                                float2 inputs:translation = ({tx}, {ty})
                                float2 outputs:result
                            }}
                        }}
                    }}
                }}
            }}
        }}
    }}
}}
''')
    subprocess.run(['usdcat', source, '-o', work / 'personalized.usdc'], check=True)
    shutil.copyfile(work / 'personalized.usdc', cover_layer)


def build_package(work, name, cover_materials, destination):
    animation = work / 'card-animation.usda'
    card = add_front_material(split_cover(animation.read_text(), cover_materials), cover_materials[0])
    animation.write_text(add_input_targets(TRANSFORM_SAMPLES.sub(animate_card, card)))
    exterior, interior = [], []
    for mesh_name, path in mesh_paths(card):
        (exterior if mesh_name == 'CoverExterior' else interior).append(path)

    behaviors = '\n\n'.join((
        tap_behavior('Unfold', exterior, HOLD_FRAMES),
        tap_behavior('Fold', interior, CLOSE_START),
    ))
    scene = f'''#usda 1.0
(
{SCENE_METADATA}
)

def Xform "ChristmasCard"
{{
    def Scope "Scenes" (kind = "sceneLibrary")
    {{
        def Xform "Scene" (
            sceneName = "Christmas Card"
            prepend apiSchemas = ["Preliminary_AnchoringAPI"]
        )
        {{
            token preliminary:anchoring:type = "plane"
            token preliminary:planeAnchoring:alignment = "horizontal"

            def Xform "Content"
            {{
                def Xform "Model" (
                    prepend references = @card-animation.usda@</Model>
                ) {{}}

            }}

            def Scope "Behaviors"
            {{
{indent(behaviors, '                ')}
            }}
        }}
    }}
}}
'''
    (work / 'scene.usda').write_text(scene)
    subprocess.run(
        ['usdcat', '--flatten', '--skipSourceFileComment', 'scene.usda', '-o', 'flattened.usda'],
        cwd=work, check=True,
    )
    flattened = work / 'flattened.usda'
    # Flattening resolves texture references to absolute paths. Restore package paths.
    layer = flattened.read_text()
    for texture in (work / 'textures').iterdir():
        layer = layer.replace(f'@{texture.resolve()}@', f'@textures/{texture.name}@')
    flattened.write_text(layer)
    layer_name = f'{name}.usdc'
    package_name = f'{name}.usdz'
    subprocess.run(['usdcat', 'flattened.usda', '-o', layer_name], cwd=work, check=True)
    subprocess.run(
        ['usdzip', '--recurse', package_name, layer_name, 'textures'],
        cwd=work, check=True,
    )
    subprocess.run(['usdchecker', '--arkit', '--strict', package_name], cwd=work, check=True)
    shutil.copyfile(work / package_name, destination)


if __name__ == '__main__':
    variant = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'tree'
    source, name, cover_layer, cover_materials = VARIANTS[variant]
    models = Path('public/models').resolve()
    ar = Path('src/components/ar').resolve()
    with TemporaryDirectory(prefix='card-quick-look-') as tmp:
        work = Path(tmp)
        export_animation(work, models / f'{source}.glb')
        build_package(work, name, cover_materials, models / f'{name}.usdz')
        export_cover_layer(work, name, ar / f'{variant}-cover-atlas.json', ar / f'{cover_layer}.usdc')
