import type { WebGLRenderer } from 'three';

export type QualityTier = 'low' | 'medium' | 'high';

export interface Quality {
  tier: QualityTier;
  /** Starting device pixel ratio; the frame governor may lower it. */
  pixelRatio: number;
  /** Lowest pixel ratio the governor may drop to. */
  minPixelRatio: number;
  keyShadowSize: number;
  lampShadowSize: number;
  shadows: boolean;
  /** MSAA samples on the main render target. */
  msaa: number;
  bloom: boolean;
  /** Screen-space ambient occlusion: contact shadow in corners and under things. */
  ao: boolean;
  anisotropy: number;
}

const SOFTWARE_GPU = /swiftshader|llvmpipe|software|basic render/i;
const WEAK_GPU =
  /intel\(r\) (hd|uhd) graphics [1-6]\d{2}\b|mali-[gt][1-7]\d\b|adreno \(tm\) [1-5]\d{2}\b|powervr/i;

function gpuName(renderer: WebGLRenderer): string {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name: unknown = info
    ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
    : gl.getParameter(gl.RENDERER);
  return typeof name === 'string' ? name : '';
}

export function isHandheld(): boolean {
  return (
    window.matchMedia('(pointer: coarse)').matches &&
    Math.min(window.screen.width, window.screen.height) < 820
  );
}

function pickTier(renderer: WebGLRenderer): QualityTier {
  const forced = new URLSearchParams(window.location.search).get('quality');
  if (forced === 'low' || forced === 'medium' || forced === 'high') return forced;

  const gpu = gpuName(renderer);
  if (SOFTWARE_GPU.test(gpu)) return 'low';
  if (isHandheld()) return 'low';
  const cores = navigator.hardwareConcurrency || 4;
  if (WEAK_GPU.test(gpu) || cores <= 4) return 'medium';
  return 'high';
}

export function detectQuality(renderer: WebGLRenderer): Quality {
  const tier = pickTier(renderer);
  const dpr = window.devicePixelRatio || 1;
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  switch (tier) {
    case 'high':
      return {
        tier,
        pixelRatio: Math.min(dpr, 2),
        minPixelRatio: 1,
        keyShadowSize: 2048,
        lampShadowSize: 1024,
        shadows: true,
        msaa: 4,
        bloom: true,
        ao: true,
        anisotropy,
      };
    case 'medium':
      return {
        tier,
        pixelRatio: Math.min(dpr, 1.5),
        minPixelRatio: 0.85,
        keyShadowSize: 1024,
        lampShadowSize: 1024,
        shadows: true,
        msaa: 4,
        bloom: true,
        ao: true,
        anisotropy: Math.min(anisotropy, 4),
      };
    case 'low':
      return {
        tier,
        pixelRatio: Math.min(dpr, 1),
        minPixelRatio: 0.7,
        keyShadowSize: 1024,
        lampShadowSize: 512,
        shadows: true,
        msaa: 0,
        bloom: true,
        ao: false,
        anisotropy: Math.min(anisotropy, 2),
      };
  }
}
