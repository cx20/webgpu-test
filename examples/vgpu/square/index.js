import { draw, frameLoop, geometry, init, surface } from "vgpu";
import { prepareShader } from "@vgpu/wgsl/prepare";

// Renderers take prepared shaders: prepareShader() reflects the WGSL once, up front.
const squareShader = prepareShader(`
struct VertexOutput {
    @builtin(position) position : vec4<f32>,
    @location(0) color : vec4<f32>,
};

@vertex
fn vs_main(@location(0) position : vec3<f32>, @location(1) color : vec4<f32>) -> VertexOutput {
    var output : VertexOutput;
    output.position = vec4<f32>(position, 1.0);
    output.color = color;
    return output;
}

@fragment
fn fs_main(input : VertexOutput) -> @location(0) vec4<f32> {
    return input.color;
}
`, "square.wgsl");

const positions = new Float32Array([
    -0.5,  0.5, 0.0, // v0
     0.5,  0.5, 0.0, // v1
    -0.5, -0.5, 0.0, // v2
     0.5, -0.5, 0.0  // v3
]);

const colors = new Float32Array([
    1.0, 0.0, 0.0, 1.0, // v0
    0.0, 1.0, 0.0, 1.0, // v1
    0.0, 0.0, 1.0, 1.0, // v2
    1.0, 1.0, 0.0, 1.0  // v3
]);

const indices = new Uint32Array([
    0, 2, 1,
    1, 2, 3
]);

async function main() {
    const canvas = document.querySelector("#c");

    const gpu = await init();
    const canvasSurface = surface(gpu, canvas);

    // One vertex buffer stream per attribute; names are matched against the vertex stage.
    const square = draw(gpu, {
        shader: squareShader,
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
        })
    });

    frameLoop(gpu, (frame) => {
        frame.pass({ target: canvasSurface, clear: [1.0, 1.0, 1.0, 1.0] }, (pass) => {
            pass.draw(square);
        });
    });
}

main().catch((error) => {
    console.error(error);
});
