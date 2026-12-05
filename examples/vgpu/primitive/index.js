import { draw, frameLoop, geometry, init, sampler, surface } from "vgpu";
import { cone, cylinder, disk, dodecahedron, group, octahedron, perspective, plane, sphere, torus, viewMatrices } from "vgpu/scene";
import { prepareShader } from "@vgpu/wgsl/prepare";

// Renderers take prepared shaders: prepareShader() reflects the WGSL once, up front.
const primitiveShader = prepareShader(`
struct Camera {
    viewProjection : mat4x4<f32>,
};
struct Model {
    model : mat4x4<f32>,
};
@group(0) @binding(0) var<uniform> camera : Camera;
@group(0) @binding(1) var<uniform> model : Model;
@group(0) @binding(2) var diffuse : texture_2d<f32>;
@group(0) @binding(3) var diffuseSampler : sampler;

struct VertexOutput {
    @builtin(position) position : vec4<f32>,
    @location(0) uv : vec2<f32>,
};

// The mesh recipes of vgpu/scene fix their shader locations: position 0, normal 1, uv 2.
@vertex
fn vs_main(@location(0) position : vec3<f32>, @location(2) uv : vec2<f32>) -> VertexOutput {
    var output : VertexOutput;
    output.position = camera.viewProjection * model.model * vec4<f32>(position, 1.0);
    output.uv = uv;
    return output;
}

@fragment
fn fs_main(input : VertexOutput) -> @location(0) vec4<f32> {
    return textureSample(diffuse, diffuseSampler, input.uv);
}
`, "primitive.wgsl");

// Decodes an image and uploads it into a texture vgpu can bind by name.
async function createTextureFromImage(gpu, url) {
    const response = await fetch(url);
    const bitmap = await createImageBitmap(await response.blob());

    const texture = gpu.device.createTexture({
        kind: "2d",
        size: [bitmap.width, bitmap.height],
        format: "rgba8unorm",
        usage: ["texture_binding", "copy_dst", "render_attachment"]
    });
    gpu.gpu.queue.copyExternalImageToTexture(
        { source: bitmap },
        { texture: texture.gpu },
        [bitmap.width, bitmap.height]
    );
    return texture;
}

// box() ships position and normal only, so the cube uses its own vertex data.
// The attribute locations match what the recipes use, so one shader covers both.
const cubePositions = new Float32Array([
    // Front face
    -0.5, -0.5,  0.5,   0.5, -0.5,  0.5,   0.5,  0.5,  0.5,  -0.5,  0.5,  0.5,
    // Back face
     0.5, -0.5, -0.5,  -0.5, -0.5, -0.5,  -0.5,  0.5, -0.5,   0.5,  0.5, -0.5,
    // Top face
    -0.5,  0.5,  0.5,   0.5,  0.5,  0.5,   0.5,  0.5, -0.5,  -0.5,  0.5, -0.5,
    // Bottom face
    -0.5, -0.5, -0.5,   0.5, -0.5, -0.5,   0.5, -0.5,  0.5,  -0.5, -0.5,  0.5,
    // Right face
     0.5, -0.5,  0.5,   0.5, -0.5, -0.5,   0.5,  0.5, -0.5,   0.5,  0.5,  0.5,
    // Left face
    -0.5, -0.5, -0.5,  -0.5, -0.5,  0.5,  -0.5,  0.5,  0.5,  -0.5,  0.5, -0.5
]);

const cubeUvs = new Float32Array([
    0.0, 1.0,  1.0, 1.0,  1.0, 0.0,  0.0, 0.0,  // Front
    0.0, 1.0,  1.0, 1.0,  1.0, 0.0,  0.0, 0.0,  // Back
    0.0, 1.0,  1.0, 1.0,  1.0, 0.0,  0.0, 0.0,  // Top
    0.0, 1.0,  1.0, 1.0,  1.0, 0.0,  0.0, 0.0,  // Bottom
    0.0, 1.0,  1.0, 1.0,  1.0, 0.0,  0.0, 0.0,  // Right
    0.0, 1.0,  1.0, 1.0,  1.0, 0.0,  0.0, 0.0   // Left
]);

const cubeIndices = new Uint32Array([
     0,  1,  2,   0,  2,  3,  // Front
     4,  5,  6,   4,  6,  7,  // Back
     8,  9, 10,   8, 10, 11,  // Top
    12, 13, 14,  12, 14, 15,  // Bottom
    16, 17, 18,  16, 18, 19,  // Right
    20, 21, 22,  20, 22, 23   // Left
]);

const cubeGeometry = {
    buffers: [
        {
            attributes: { position: { format: "float32x3", location: 0 } },
            data: cubePositions
        },
        {
            attributes: { uv: { format: "float32x2", location: 2 } },
            data: cubeUvs
        }
    ],
    indices: cubeIndices
};

// Nine primitives laid out on a 3x3 grid.
// "tilt" is a fixed rotation applied under the spinning node.
const primitives = [
    { recipe: plane({ width: 1, height: 1 }), position: [-1.5,  1.5, 0], tilt: [Math.PI / 2, 0, 0] },
    { recipe: cubeGeometry, position: [0,  1.5, 0] },
    { recipe: sphere({ radius: 0.5, widthSegments: 24, heightSegments: 24 }), position: [1.5,  1.5, 0] },
    { recipe: disk({ radius: 0.5, segments: 24 }), position: [-1.5, 0, 0], tilt: [Math.PI / 2, 0, 0] },
    { recipe: cylinder({ radius: 0.5, height: 1, radialSegments: 32 }), position: [0, 0, 0] },
    { recipe: cone({ radius: 0.5, height: 1, radialSegments: 32 }), position: [1.5, 0, 0] },
    { recipe: torus({ radius: 0.35, tube: 0.15, radialSegments: 16, tubularSegments: 32 }), position: [-1.5, -1.5, 0], tilt: [Math.PI / 2, 0, 0] },
    { recipe: dodecahedron({ radius: 0.5 }), position: [0, -1.5, 0] },
    { recipe: octahedron({ radius: 0.5 }), position: [1.5, -1.5, 0] }
];

async function main() {
    const canvas = document.querySelector("#c");

    const gpu = await init();
    // The surface owns a depth buffer, so the scene is drawn straight onto the canvas.
    const canvasSurface = surface(gpu, canvas, { depth: true });

    // The camera is plain state: a lens, a world pose and the matrices derived from them.
    const lens = { fov: 45, near: 0.1, far: 100 };
    const eye = group({ position: [0, 0, 6] });
    eye.lookAt([0, 0, 0], [0, 1, 0]);
    const pose = { position: Float32Array.from(eye.worldPosition), quaternion: Float32Array.from(eye.quaternion) };
    const projection = new Float32Array(16);
    const camera = { view: new Float32Array(16), viewProjection: new Float32Array(16) };
    const updateCamera = (aspect) => {
        perspective(lens, aspect, projection);
        viewMatrices(pose, projection, camera);
    };
    updateCamera(canvasSurface.size[0] / canvasSurface.size[1]);

    const linear = sampler(gpu, { minFilter: "linear", magFilter: "linear" });
    const earth = await createTextureFromImage(gpu, "../../../assets/textures/earth.jpg");

    // One draw per primitive; they all share the same shader, so vgpu compiles one pipeline.
    const meshes = primitives.map((primitive) => {
        const tilt = primitive.tilt ? group({ rotation: primitive.tilt }) : null;
        const spin = group({ position: primitive.position, children: tilt ? [tilt] : [] });

        const object = draw(gpu, {
            shader: primitiveShader,
            geometry: geometry(gpu, primitive.recipe)
        });
        object.set({
            diffuse: earth,
            diffuseSampler: linear
        });

        return { object, spin, node: tilt ?? spin };
    });

    canvasSurface.onResize(({ width, height }) => {
        updateCamera(width / height);
    });

    let rad = 0.0;
    frameLoop(gpu, (frame) => {
        rad += Math.PI / 180;
        for (const mesh of meshes) {
            mesh.spin.set({ rotation: [0, rad, 0] });
            mesh.object.set({
                camera: { viewProjection: camera.viewProjection },
                model: { model: mesh.node.worldMatrix }
            });
        }

        frame.pass({ target: canvasSurface, clear: [0.0, 0.0, 0.0, 1.0], clearDepth: 1 }, (pass) => {
            for (const mesh of meshes) {
                pass.draw(mesh.object);
            }
        });
    });
}

main().catch((error) => {
    console.error(error);
});
