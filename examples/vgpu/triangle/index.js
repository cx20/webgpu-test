import { draw, frameLoop, geometry, init, surface } from "vgpu";
import { prepareShader } from "@vgpu/wgsl/prepare";

// Renderers take prepared shaders: prepareShader() reflects the WGSL once, up front.
const triangleShader = prepareShader(`
struct VertexOutput {
    @builtin(position) position : vec4<f32>,
};

@vertex
fn vs_main(@location(0) position : vec3<f32>) -> VertexOutput {
    var output : VertexOutput;
    output.position = vec4<f32>(position, 1.0);
    return output;
}

@fragment
fn fs_main() -> @location(0) vec4<f32> {
    return vec4<f32>(0.0, 0.0, 1.0, 1.0);
}
`, "triangle.wgsl");

const positions = new Float32Array([
     0.0,  0.5, 0.0, // v0
    -0.5, -0.5, 0.0, // v1
     0.5, -0.5, 0.0  // v2
]);

async function main() {
    const canvas = document.querySelector("#c");

    const gpu = await init();
    const canvasSurface = surface(gpu, canvas);

    // Attributes are matched to the vertex stage by name: "position" feeds @location(0) position.
    const triangle = draw(gpu, {
        shader: triangleShader,
        geometry: geometry(gpu, {
            buffers: [
                {
                    attributes: { position: "float32x3" },
                    data: positions
                }
            ]
        })
    });

    frameLoop(gpu, (frame) => {
        frame.pass({ target: canvasSurface, clear: [1.0, 1.0, 1.0, 1.0] }, (pass) => {
            pass.draw(triangle);
        });
    });
}

main().catch((error) => {
    console.error(error);
});
