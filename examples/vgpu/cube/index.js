import { draw, frameLoop, geometry, init, surface } from "vgpu";
import { group, perspective, viewMatrices } from "vgpu/scene";
import { prepareShader } from "@vgpu/wgsl/prepare";

// Renderers take prepared shaders: prepareShader() reflects the WGSL once, up front.
const cubeShader = prepareShader(`
struct Camera {
    viewProjection : mat4x4<f32>,
};
struct Model {
    model : mat4x4<f32>,
};
@group(0) @binding(0) var<uniform> camera : Camera;
@group(0) @binding(1) var<uniform> model : Model;

struct VertexOutput {
    @builtin(position) position : vec4<f32>,
    @location(0) color : vec4<f32>,
};

@vertex
fn vs_main(@location(0) position : vec3<f32>, @location(1) color : vec4<f32>) -> VertexOutput {
    var output : VertexOutput;
    output.position = camera.viewProjection * model.model * vec4<f32>(position, 1.0);
    output.color = color;
    return output;
}

@fragment
fn fs_main(input : VertexOutput) -> @location(0) vec4<f32> {
    return input.color;
}
`, "cube.wgsl");

// 24 vertices (4 per face) with per-face colors
const positions = new Float32Array([
    // Front face (z=+0.5)
    -0.5, -0.5,  0.5,   0.5, -0.5,  0.5,   0.5,  0.5,  0.5,  -0.5,  0.5,  0.5,
    // Back face (z=-0.5)
     0.5, -0.5, -0.5,  -0.5, -0.5, -0.5,  -0.5,  0.5, -0.5,   0.5,  0.5, -0.5,
    // Top face (y=+0.5)
    -0.5,  0.5,  0.5,   0.5,  0.5,  0.5,   0.5,  0.5, -0.5,  -0.5,  0.5, -0.5,
    // Bottom face (y=-0.5)
    -0.5, -0.5, -0.5,   0.5, -0.5, -0.5,   0.5, -0.5,  0.5,  -0.5, -0.5,  0.5,
    // Right face (x=+0.5)
     0.5, -0.5,  0.5,   0.5, -0.5, -0.5,   0.5,  0.5, -0.5,   0.5,  0.5,  0.5,
    // Left face (x=-0.5)
    -0.5, -0.5, -0.5,  -0.5, -0.5,  0.5,  -0.5,  0.5,  0.5,  -0.5,  0.5, -0.5
]);

const colors = new Float32Array([
    1.0, 0.0, 0.0, 1.0,  1.0, 0.0, 0.0, 1.0,  1.0, 0.0, 0.0, 1.0,  1.0, 0.0, 0.0, 1.0,  // Front: Red
    1.0, 1.0, 0.0, 1.0,  1.0, 1.0, 0.0, 1.0,  1.0, 1.0, 0.0, 1.0,  1.0, 1.0, 0.0, 1.0,  // Back: Yellow
    0.0, 1.0, 0.0, 1.0,  0.0, 1.0, 0.0, 1.0,  0.0, 1.0, 0.0, 1.0,  0.0, 1.0, 0.0, 1.0,  // Top: Green
    1.0, 0.5, 0.5, 1.0,  1.0, 0.5, 0.5, 1.0,  1.0, 0.5, 0.5, 1.0,  1.0, 0.5, 0.5, 1.0,  // Bottom: Pink
    1.0, 0.0, 1.0, 1.0,  1.0, 0.0, 1.0, 1.0,  1.0, 0.0, 1.0, 1.0,  1.0, 0.0, 1.0, 1.0,  // Right: Magenta
    0.0, 0.0, 1.0, 1.0,  0.0, 0.0, 1.0, 1.0,  0.0, 0.0, 1.0, 1.0,  0.0, 0.0, 1.0, 1.0   // Left: Blue
]);

const indices = new Uint32Array([
     0,  1,  2,   0,  2,  3,  // Front
     4,  5,  6,   4,  6,  7,  // Back
     8,  9, 10,   8, 10, 11,  // Top
    12, 13, 14,  12, 14, 15,  // Bottom
    16, 17, 18,  16, 18, 19,  // Right
    20, 21, 22,  20, 22, 23   // Left
]);

async function main() {
    const canvas = document.querySelector("#c");

    const gpu = await init();
    // The surface owns a depth buffer, so the cube is drawn straight onto the canvas.
    const canvasSurface = surface(gpu, canvas, { depth: true });

    // The camera is plain state: a lens, a world pose and the matrices derived from them.
    const lens = { fov: 45, near: 0.1, far: 100 };
    const eye = group({ position: [0, 0, 3] });
    eye.lookAt([0, 0, 0], [0, 1, 0]);
    const pose = { position: Float32Array.from(eye.worldPosition), quaternion: Float32Array.from(eye.quaternion) };
    const projection = new Float32Array(16);
    const camera = { view: new Float32Array(16), viewProjection: new Float32Array(16) };
    const updateCamera = (aspect) => {
        perspective(lens, aspect, projection);
        viewMatrices(pose, projection, camera);
    };
    updateCamera(canvasSurface.size[0] / canvasSurface.size[1]);

    // A scene node keeps the model matrix; set() marks it dirty and worldMatrix recomputes it.
    const spin = group();

    const cube = draw(gpu, {
        shader: cubeShader,
        geometry: geometry(gpu, {
            buffers: [
                {
                    attributes: { position: "float32x3" },
                    data: positions
                },
                {
                    attributes: { color: "float32x4" },
                    data: colors
                }
            ],
            indices
        }),
        cull: "back"
    });

    canvasSurface.onResize(({ width, height }) => {
        updateCamera(width / height);
    });

    let rad = 0.0;
    frameLoop(gpu, (frame) => {
        rad += Math.PI / 180;
        spin.set({ rotation: [rad, rad, rad] });
        cube.set({
            camera: { viewProjection: camera.viewProjection },
            model: { model: spin.worldMatrix }
        });

        frame.pass({ target: canvasSurface, clear: [1.0, 1.0, 1.0, 1.0], clearDepth: 1 }, (pass) => {
            pass.draw(cube);
        });
    });
}

main().catch((error) => {
    console.error(error);
});
