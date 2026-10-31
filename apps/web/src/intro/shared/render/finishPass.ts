import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/**
 * Last pass on screen: a soft vignette and fine, still grain. Night shots look
 * flat and "CG" without them. The grain holds still: re-rolling it every frame
 * read as flicker over the dark walls. Runs after OutputPass, so it works in display
 * space and does no colour conversion of its own.
 */
export function createFinishPass(): ShaderPass {
  const pass = new ShaderPass({
    name: 'FinishShader',
    uniforms: {
      tDiffuse: { value: null },
      grain: { value: 0.03 },
      vignette: { value: 0.42 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float grain;
      uniform float vignette;
      varying vec2 vUv;

      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        vec4 color = texture2D(tDiffuse, vUv);
        vec2 centered = vUv - 0.5;
        float falloff = smoothstep(0.85, 0.2, length(centered * vec2(1.0, 1.15)));
        color.rgb *= mix(1.0 - vignette, 1.0, falloff);
        // Grain is strongest in the shadows, as with a real sensor.
        float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));
        float n = hash(gl_FragCoord.xy) - 0.5;
        color.rgb += n * grain * (1.0 - luma * 0.7);
        gl_FragColor = color;
      }
    `,
  });
  return pass;
}
