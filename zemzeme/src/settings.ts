import * as THREE from 'three';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import type { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { GraphicsSettings, PresetLevel, QualityLevel, ShadowQuality } from './types.js';

export const GRAPHICS_PRESETS: Record<Exclude<PresetLevel, 'custom'>, Omit<GraphicsSettings, 'preset' | 'resolution' | 'fpsLimit' | 'vsync' | 'brightness'>> = {
  low: {
    textureQuality: 'low',
    shadowQuality: 'off',
    lightingQuality: 'low',
    reflectionQuality: 'low',
    effectsQuality: 'low',
    ambientOcclusion: false,
    antiAliasing: false,
    viewDistance: 24,
    resolutionScale: 70,
  },
  medium: {
    textureQuality: 'medium',
    shadowQuality: 'medium',
    lightingQuality: 'medium',
    reflectionQuality: 'medium',
    effectsQuality: 'medium',
    ambientOcclusion: false,
    antiAliasing: true,
    viewDistance: 34,
    resolutionScale: 90,
  },
  high: {
    textureQuality: 'high',
    shadowQuality: 'high',
    lightingQuality: 'high',
    reflectionQuality: 'high',
    effectsQuality: 'high',
    ambientOcclusion: true,
    antiAliasing: true,
    viewDistance: 42,
    resolutionScale: 100,
  },
  ultra: {
    textureQuality: 'ultra',
    shadowQuality: 'ultra',
    lightingQuality: 'ultra',
    reflectionQuality: 'ultra',
    effectsQuality: 'ultra',
    ambientOcclusion: true,
    antiAliasing: true,
    viewDistance: 54,
    resolutionScale: 100,
  },
};

export interface RenderPipelineRefs {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  horrorPass: ShaderPass;
  shadowLights: Array<THREE.SpotLight | THREE.DirectionalLight | THREE.PointLight>;
  allTextures: THREE.Texture[];
  dustParticles: THREE.Points | null;
  waterMaterial: THREE.ShaderMaterial | null;
  gtaoPass?: { enabled: boolean };
  smaaPass?: { enabled: boolean };
  extraShadowLights?: THREE.PointLight[];
}

function anisotropyFor(q: QualityLevel, maxAniso: number): number {
  if (q === 'low') return 1;
  if (q === 'medium') return Math.min(4, maxAniso);
  if (q === 'high') return Math.min(8, maxAniso);
  return Math.min(16, maxAniso);
}

function shadowMapSizeFor(q: ShadowQuality): number {
  switch (q) {
    case 'off': return 256;
    case 'low': return 512;
    case 'medium': return 1024;
    case 'high': return 2048;
    case 'ultra': return 2048;
  }
}

export function applyGraphicsSettings(cfg: GraphicsSettings, refs: RenderPipelineRefs): void {
  const { renderer, scene, camera, composer, bloomPass, horrorPass, shadowLights, allTextures, dustParticles, waterMaterial } = refs;

  // 1. Resolution & Resolution Scaling
  let width = window.innerWidth;
  let height = window.innerHeight;
  if (cfg.resolution !== 'native') {
    const [rw, rh] = cfg.resolution.split('x').map(Number);
    if (rw && rh) {
      width = Math.min(rw, window.innerWidth);
      height = Math.min(rh, window.innerHeight);
    }
  }
  const scale = THREE.MathUtils.clamp(cfg.resolutionScale / 100, 0.5, 1.5);
  const maxDpr = cfg.textureQuality === 'ultra' ? 2.0 : cfg.antiAliasing ? 1.5 : 1.0;
  const dpr = Math.min((window.devicePixelRatio || 1) * scale, maxDpr);

  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  camera.far = Math.max(35, cfg.viewDistance + 24);
  camera.updateProjectionMatrix();

  // Compute composer target size taking resolution preference into account
  const compScale = cfg.resolution === 'native' ? 1.0 : Math.min(1.0, width / Math.max(1, window.innerWidth));
  composer.setPixelRatio(dpr * compScale);
  composer.setSize(window.innerWidth, window.innerHeight);

  renderer.toneMappingExposure = 0.98 * (cfg.brightness / 100);
  if (refs.gtaoPass) refs.gtaoPass.enabled = cfg.ambientOcclusion && (cfg.lightingQuality === 'high' || cfg.lightingQuality === 'ultra');
  if (refs.smaaPass) refs.smaaPass.enabled = cfg.antiAliasing;
  horrorPass.uniforms.uTexel.value.set(1 / Math.max(1, window.innerWidth * dpr), 1 / Math.max(1, window.innerHeight * dpr));
  horrorPass.uniforms.uSharpen.value = cfg.textureQuality === 'low' ? 0 : 0.28;
  for (const light of refs.extraShadowLights ?? []) {
    light.castShadow = cfg.shadowQuality === 'ultra';
    light.shadow.mapSize.set(512, 512);
    light.shadow.bias = -0.004;
  }

  // 2. Texture quality (anisotropy & mipmap bias feel)
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const aniso = anisotropyFor(cfg.textureQuality, maxAniso);
  for (const tex of allTextures) {
    if (tex.anisotropy !== aniso) {
      tex.anisotropy = aniso;
      tex.needsUpdate = true;
    }
  }

  // 3. Shadow quality
  const shadowsOn = cfg.shadowQuality !== 'off';
  renderer.shadowMap.enabled = shadowsOn;
  const mapSize = shadowMapSizeFor(cfg.shadowQuality);
  for (const light of shadowLights) {
    light.castShadow = shadowsOn;
    if (light.shadow) {
      if (light.shadow.mapSize.width !== mapSize) {
        light.shadow.mapSize.set(mapSize, mapSize);
        if (light.shadow.map) {
          light.shadow.map.dispose();
          light.shadow.map = null;
        }
      }
      light.shadow.radius = cfg.shadowQuality === 'ultra' ? 3.5 : cfg.shadowQuality === 'high' ? 2.2 : 1.0;
    }
  }

  // 4. Lighting & Bloom post-processing
  const bloomStrength =
    cfg.lightingQuality === 'low' ? 0.0 :
    cfg.lightingQuality === 'medium' ? 0.16 :
    cfg.lightingQuality === 'high' ? 0.26 : 0.34;
  bloomPass.enabled = bloomStrength > 0.01;
  bloomPass.strength = bloomStrength;
  bloomPass.threshold = 0.86;
  bloomPass.radius = cfg.lightingQuality === 'ultra' ? 0.48 : 0.35;

  // 5. Ambient Occlusion / Vignette / Grain / AA sharpening in custom shader pass
  horrorPass.uniforms.uAOStrength.value = cfg.ambientOcclusion ? 0.36 : 0.0;
  horrorPass.uniforms.uGrainStrength.value =
    cfg.effectsQuality === 'low' ? 0.015 :
    cfg.effectsQuality === 'medium' ? 0.032 :
    cfg.effectsQuality === 'high' ? 0.045 : 0.055;
  horrorPass.uniforms.uSoftAA.value = cfg.antiAliasing ? 1.0 : 0.0;

  // 6. Reflection & Water quality
  const envInt =
    cfg.reflectionQuality === 'low' ? 0.25 :
    cfg.reflectionQuality === 'medium' ? 0.45 :
    cfg.reflectionQuality === 'high' ? 0.65 : 0.85;
  scene.environmentIntensity = envInt;
  if (waterMaterial && waterMaterial.uniforms.uReflectStrength) {
    waterMaterial.uniforms.uReflectStrength.value =
      cfg.reflectionQuality === 'low' ? 0.2 :
      cfg.reflectionQuality === 'medium' ? 0.5 :
      cfg.reflectionQuality === 'high' ? 0.8 : 1.05;
  }

  // 7. Fog / View Distance
  if (scene.fog instanceof THREE.FogExp2) {
    // Higher viewDistance -> lower fog density
    const density = THREE.MathUtils.lerp(0.095, 0.032, (cfg.viewDistance - 18) / (65 - 18));
    scene.fog.density = density;
  }

  // 8. Effects / Particles
  if (dustParticles) {
    dustParticles.visible = cfg.effectsQuality !== 'low';
    const total = dustParticles.geometry.attributes.position.count;
    const ratio =
      cfg.effectsQuality === 'low' ? 0 :
      cfg.effectsQuality === 'medium' ? 0.4 :
      cfg.effectsQuality === 'high' ? 0.75 : 1.0;
    dustParticles.geometry.setDrawRange(0, Math.floor(total * ratio));
  }
}

export const HorrorPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uTension: { value: 0 },
    uAOStrength: { value: 0.36 },
    uGrainStrength: { value: 0.05 },
    uSoftAA: { value: 1.0 },
    uScare: { value: 0 },
    uFlash: { value: 0 },
    uSharpen: { value: 0.28 },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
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
    uniform float uTime;
    uniform float uTension;
    uniform float uAOStrength;
    uniform float uGrainStrength;
    uniform float uSoftAA;
    uniform float uScare;
    uniform float uFlash;
    uniform float uSharpen;
    uniform vec2 uTexel;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);

      // Subtle tension-driven chromatic aberration
      float chroma = (0.0012 + uTension * 0.0055) * smoothstep(0.18, 0.72, dist);
      vec2 dir = normalize(center + vec2(1e-5));
      float r = texture2D(tDiffuse, vUv + dir * chroma).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * chroma).b;
      vec3 col = vec3(r, g, b);
      // شارپ کردن جزئیات بافت
      vec3 around = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb
                  + texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
      col += clamp((g - around.g * 0.25) * uSharpen, -0.08, 0.08);
      // تاری شعاعی و پارگی تصویر هنگام ترس
      if (uScare > 0.01) {
        float band = step(0.93, rand(vec2(floor(vUv.y * 28.0), floor(uTime * 18.0))));
        vec2 off = vec2(band * 0.025 * uScare, 0.0);
        vec3 blur = vec3(0.0);
        for (int i = 1; i <= 5; i++) blur += texture2D(tDiffuse, vUv - center * float(i) * 0.014 * uScare + off).rgb;
        col = mix(col, blur / 5.0, uScare * smoothstep(0.12, 0.55, dist));
        col = mix(col, col * vec3(1.35, 0.55, 0.5), uScare * smoothstep(0.2, 0.7, dist));
      }

      // Subtle screen-space corner AO / claustrophobic vignette
      float vig = 1.0 - smoothstep(0.32, 0.92, dist) * (0.42 + uAOStrength * 0.45 + uTension * 0.22);
      col *= vig;

      // Subtle cold-shadow horror color grading
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 shadowTint = vec3(0.92, 0.99, 1.03);
      col = mix(col * shadowTint, col, smoothstep(0.05, 0.45, luma));

      // Tension subtle desaturation & pulse
      col = mix(col, vec3(luma), uTension * 0.18);

      // Subtle film grain
      float grain = (rand(vUv * 512.0 + fract(uTime * 17.3)) - 0.5) * (uGrainStrength + uTension * 0.035);
      col += grain;
      col += vec3(uFlash);

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};
