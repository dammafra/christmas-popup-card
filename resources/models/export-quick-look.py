"""Export the interactive Quick Look asset from the web card.

Run from the repository root with Blender 5.1 and Apple's USD tools on PATH:
    blender -b --factory-startup --python-exit-code 1 -P resources/models/export-quick-look.py
"""

import ast
import json
import re
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from textwrap import indent

import bpy
from mathutils import Vector

SOURCE = Path('public/models/tree-popup-card-compressed.glb').resolve()
DESTINATION = Path('public/models/tree-popup-card.usdz').resolve()
COVER_LAYER = Path('src/components/ar/card-cover.usdc').resolve()
COVER_ATLAS = Path('src/components/ar/tree-cover-atlas.json').resolve()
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


def export_animation(output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SOURCE), import_scene_extras=False)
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
PRIM_DEF = re.compile(r'^([ ]*)def (Xform|Mesh) "(\w+)"', re.MULTILINE)


def split_cover(stage):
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
    for count in counts:
        # The closed cover faces upward in Blender's Z-up coordinates.
        loops = range(offset, offset + count)
        side = exterior if all(normals[loop][2] > 0.99 for loop in loops) else interior
        side.append(loops)
        offset += count

    def cover_side(name, faces):
        loops = [loop for face in faces for loop in face]
        indices = sorted({vertices[loop] for loop in loops})
        remap = {index: new_index for new_index, index in enumerate(indices)}
        used_points = [points[index] for index in indices]
        extent = [
            tuple(limit(point[axis] for point in used_points) for axis in range(3))
            for limit in (min, max)
        ]
        values = (
            [len(face) for face in faces],
            [remap[vertices[loop]] for loop in loops],
            [normals[loop] for loop in loops],
            [uv_indices[loop] for loop in loops],
            used_points,
            extent,
        )
        result = mesh
        for (attribute_name, attribute), value in zip(attributes, values, strict=True):
            result = result.replace(attribute[0], f'{attribute_name} = {value}')
        result = result.replace(
            'rel material:binding = </Model/_materials/coverBack>',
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


def add_front_material(stage):
    material = re.search(
        r'(?m)^( +)def Material "coverBack"\n.*?^\1\}\n', stage, re.DOTALL
    )
    if material is None:
        raise ValueError('Missing cover material')
    front = material[0].replace('coverBack', 'coverFront')
    return stage[:material.end()] + '\n' + front + stage[material.end():]


def export_cover_layer(work):
    crop = json.loads(COVER_ATLAS.read_text())
    width, height = crop['width'], crop['height']
    sx, sy = crop['atlasWidth'] / width, crop['atlasHeight'] / height
    tx = -crop['x'] / width
    ty = (crop['y'] + height - crop['atlasHeight']) / height
    material = f'{CARD_PATH}/Model/_materials/coverFront'
    source = work / 'personalized.usda'
    source.write_text(f'''#usda 1.0
(
{SCENE_METADATA}
    subLayers = [@./tree-popup-card.usdc@]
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
    shutil.copyfile(work / 'personalized.usdc', COVER_LAYER)


def build_package(work):
    animation = work / 'card-animation.usda'
    card = add_front_material(split_cover(animation.read_text()))
    animation.write_text(add_input_targets(TRANSFORM_SAMPLES.sub(animate_card, card)))
    exterior, interior = [], []
    for name, path in mesh_paths(card):
        (exterior if name == 'CoverExterior' else interior).append(path)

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
    subprocess.run(['usdcat', 'flattened.usda', '-o', 'tree-popup-card.usdc'], cwd=work, check=True)
    subprocess.run(
        ['usdzip', '--recurse', 'tree-popup-card.usdz', 'tree-popup-card.usdc', 'textures'],
        cwd=work, check=True,
    )
    subprocess.run(['usdchecker', '--arkit', '--strict', 'tree-popup-card.usdz'], cwd=work, check=True)
    DESTINATION.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(work / 'tree-popup-card.usdz', DESTINATION)
    export_cover_layer(work)


if __name__ == '__main__':
    with TemporaryDirectory(prefix='card-quick-look-') as tmp:
        work = Path(tmp)
        export_animation(work)
        build_package(work)
