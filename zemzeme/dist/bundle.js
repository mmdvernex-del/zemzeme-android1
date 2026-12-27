// src/main.ts
import * as THREE12 from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// src/platform.js
var HOST_STORAGE_TIMEOUT_MS = 2e3;
var timedOutStorages = /* @__PURE__ */ new WeakSet();
function getPillowfort() {
  return globalThis.pillowfort;
}
function callHostStorage(storage, fn) {
  if (timedOutStorages.has(storage)) {
    return Promise.reject(new Error("Host storage timed out"));
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      timedOutStorages.add(storage);
      console.warn(
        "[web-kit] host storage timed out; falling back to localStorage for this session."
      );
      reject(new Error("Host storage timed out"));
    }, HOST_STORAGE_TIMEOUT_MS);
    Promise.resolve().then(fn).then(
      (value) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(value);
        }
      },
      (err) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(err);
        }
      }
    );
  });
}
function readLocalStorage(key, defaultValue) {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (raw === null || raw === void 0) return defaultValue;
    return JSON.parse(raw);
  } catch {
    return defaultValue;
  }
}
function writeLocalStorage(key, value) {
  try {
    if (value === void 0) {
      globalThis.localStorage?.removeItem(key);
      return;
    }
    const serialized = JSON.stringify(value);
    if (serialized !== void 0) {
      globalThis.localStorage?.setItem(key, serialized);
    }
  } catch {
  }
}
async function loadState(key, defaultValue) {
  const storage = getPillowfort()?.storage;
  if (storage?.get) {
    try {
      const value = await callHostStorage(
        storage,
        () => storage.get(key, defaultValue)
      );
      return value === null || value === void 0 ? defaultValue : value;
    } catch {
    }
  }
  return readLocalStorage(key, defaultValue);
}
async function saveState(key, value) {
  const storage = getPillowfort()?.storage;
  if (storage?.set) {
    try {
      return await callHostStorage(storage, () => storage.set(key, value));
    } catch {
    }
  }
  writeLocalStorage(key, value);
  return value;
}
function mirrorAutoSaveToLocalStorage(data, options) {
  if (data === void 0 || data === null) return;
  if (options.key) {
    writeLocalStorage(options.key, data);
  } else if (typeof data === "object" && !Array.isArray(data)) {
    for (const [k, v] of Object.entries(data)) {
      if (v !== void 0) writeLocalStorage(k, v);
    }
  }
}
async function persistAutoSaveResult(data, options) {
  if (data === void 0 || data === null) return;
  if (options.key) {
    await saveState(options.key, data);
  } else if (typeof data === "object" && !Array.isArray(data)) {
    await Promise.all(
      Object.entries(data).filter(([, v]) => v !== void 0).map(([k, v]) => saveState(k, v))
    );
  }
}
function registerAutoSave(callback, options = {}) {
  const storage = getPillowfort()?.storage;
  if (storage?.onAutoSave && !timedOutStorages.has(storage)) {
    return storage.onAutoSave(async (reason) => {
      const data = await callback(reason);
      if (timedOutStorages.has(storage)) {
        await persistAutoSaveResult(data, options);
        return void 0;
      }
      mirrorAutoSaveToLocalStorage(data, options);
      return data;
    }, options);
  }
  let disposed = false;
  const run = async (reason) => {
    if (disposed) return;
    try {
      const data = await callback(reason);
      await persistAutoSaveResult(data, options);
    } catch (error) {
      console.error("[web-kit] auto-save:", error);
    }
  };
  const abort = new AbortController();
  const listenerOpts = { signal: abort.signal };
  const doc = globalThis.document;
  const win = globalThis.window;
  doc?.addEventListener(
    "visibilitychange",
    () => {
      if (doc?.visibilityState === "hidden") void run("visibilitychange");
    },
    listenerOpts
  );
  win?.addEventListener("pagehide", () => void run("pagehide"), listenerOpts);
  const rawInterval = options.intervalMs ?? 1e4;
  let timer = null;
  if (Number.isFinite(rawInterval) && rawInterval > 0) {
    const clampedMs = Math.max(1e3, rawInterval);
    timer = setInterval(() => void run("interval"), clampedMs);
  }
  return () => {
    disposed = true;
    abort.abort();
    if (timer !== null) clearInterval(timer);
  };
}
function setTouchControls(controls) {
  try {
    globalThis.pillowfort?.gamepad?.setControls(controls);
  } catch {
  }
}

// src/types.ts
var DEFAULT_FLAGS = {
  illusionDoorSlammed: false,
  corridorShifted: false,
  hasBlueFuse: false,
  hasRedFuse: false,
  fusesInserted: 0,
  fuseBoxPowered: false,
  symbolLockSolved: false,
  secretRoomOpened: false,
  secretFound: false,
  mirror1Step: 1,
  mirror2Step: 5,
  lightPuzzleSolved: false,
  echoVentSolved: false,
  trueVentIndex: 2,
  valvesTurned: [],
  waterDrained: false,
  pumpOverrideUsed: false,
  finalDoorOpen: false,
  notesRead: [],
  amulets: [],
  cutscenesSeen: []
};
var DEFAULT_SETTINGS = {
  graphics: {
    preset: "ultra",
    textureQuality: "ultra",
    shadowQuality: "ultra",
    lightingQuality: "ultra",
    reflectionQuality: "ultra",
    effectsQuality: "ultra",
    ambientOcclusion: true,
    antiAliasing: true,
    viewDistance: 48,
    resolutionScale: 100,
    resolution: "native",
    fpsLimit: 0,
    vsync: true,
    brightness: 100
  },
  audio: {
    masterVolume: 0.85,
    ambientVolume: 0.75,
    sfxVolume: 0.95
  },
  accessibility: {
    subtitles: true,
    headBob: true,
    sensitivity: 1,
    scareLevel: "normal",
    reduceFlash: false
  }
};
function toPersianDigits(val) {
  const digits = ["\u06F0", "\u06F1", "\u06F2", "\u06F3", "\u06F4", "\u06F5", "\u06F6", "\u06F7", "\u06F8", "\u06F9"];
  return String(val).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}

// src/settings.ts
import * as THREE from "three";
var GRAPHICS_PRESETS = {
  low: {
    textureQuality: "low",
    shadowQuality: "off",
    lightingQuality: "low",
    reflectionQuality: "low",
    effectsQuality: "low",
    ambientOcclusion: false,
    antiAliasing: false,
    viewDistance: 24,
    resolutionScale: 70
  },
  medium: {
    textureQuality: "medium",
    shadowQuality: "medium",
    lightingQuality: "medium",
    reflectionQuality: "medium",
    effectsQuality: "medium",
    ambientOcclusion: false,
    antiAliasing: true,
    viewDistance: 34,
    resolutionScale: 90
  },
  high: {
    textureQuality: "high",
    shadowQuality: "high",
    lightingQuality: "high",
    reflectionQuality: "high",
    effectsQuality: "high",
    ambientOcclusion: true,
    antiAliasing: true,
    viewDistance: 42,
    resolutionScale: 100
  },
  ultra: {
    textureQuality: "ultra",
    shadowQuality: "ultra",
    lightingQuality: "ultra",
    reflectionQuality: "ultra",
    effectsQuality: "ultra",
    ambientOcclusion: true,
    antiAliasing: true,
    viewDistance: 54,
    resolutionScale: 100
  }
};
function anisotropyFor(q, maxAniso) {
  if (q === "low") return 1;
  if (q === "medium") return Math.min(4, maxAniso);
  if (q === "high") return Math.min(8, maxAniso);
  return Math.min(16, maxAniso);
}
function shadowMapSizeFor(q) {
  switch (q) {
    case "off":
      return 256;
    case "low":
      return 512;
    case "medium":
      return 1024;
    case "high":
      return 2048;
    case "ultra":
      return 2048;
  }
}
function applyGraphicsSettings(cfg, refs) {
  const { renderer, scene, camera, composer, bloomPass, horrorPass, shadowLights, allTextures, dustParticles, waterMaterial } = refs;
  let width = window.innerWidth;
  let height = window.innerHeight;
  if (cfg.resolution !== "native") {
    const [rw, rh] = cfg.resolution.split("x").map(Number);
    if (rw && rh) {
      width = Math.min(rw, window.innerWidth);
      height = Math.min(rh, window.innerHeight);
    }
  }
  const scale = THREE.MathUtils.clamp(cfg.resolutionScale / 100, 0.5, 1.5);
  const maxDpr = cfg.textureQuality === "ultra" ? 2 : cfg.antiAliasing ? 1.5 : 1;
  const dpr = Math.min((window.devicePixelRatio || 1) * scale, maxDpr);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  camera.far = Math.max(35, cfg.viewDistance + 24);
  camera.updateProjectionMatrix();
  const compScale = cfg.resolution === "native" ? 1 : Math.min(1, width / Math.max(1, window.innerWidth));
  composer.setPixelRatio(dpr * compScale);
  composer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMappingExposure = 0.98 * (cfg.brightness / 100);
  if (refs.gtaoPass) refs.gtaoPass.enabled = cfg.ambientOcclusion && (cfg.lightingQuality === "high" || cfg.lightingQuality === "ultra");
  if (refs.smaaPass) refs.smaaPass.enabled = cfg.antiAliasing;
  horrorPass.uniforms.uTexel.value.set(1 / Math.max(1, window.innerWidth * dpr), 1 / Math.max(1, window.innerHeight * dpr));
  horrorPass.uniforms.uSharpen.value = cfg.textureQuality === "low" ? 0 : 0.28;
  for (const light of refs.extraShadowLights ?? []) {
    light.castShadow = cfg.shadowQuality === "ultra";
    light.shadow.mapSize.set(512, 512);
    light.shadow.bias = -4e-3;
  }
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const aniso = anisotropyFor(cfg.textureQuality, maxAniso);
  for (const tex of allTextures) {
    if (tex.anisotropy !== aniso) {
      tex.anisotropy = aniso;
      tex.needsUpdate = true;
    }
  }
  const shadowsOn = cfg.shadowQuality !== "off";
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
      light.shadow.radius = cfg.shadowQuality === "ultra" ? 3.5 : cfg.shadowQuality === "high" ? 2.2 : 1;
    }
  }
  const bloomStrength = cfg.lightingQuality === "low" ? 0 : cfg.lightingQuality === "medium" ? 0.16 : cfg.lightingQuality === "high" ? 0.26 : 0.34;
  bloomPass.enabled = bloomStrength > 0.01;
  bloomPass.strength = bloomStrength;
  bloomPass.threshold = 0.86;
  bloomPass.radius = cfg.lightingQuality === "ultra" ? 0.48 : 0.35;
  horrorPass.uniforms.uAOStrength.value = cfg.ambientOcclusion ? 0.36 : 0;
  horrorPass.uniforms.uGrainStrength.value = cfg.effectsQuality === "low" ? 0.015 : cfg.effectsQuality === "medium" ? 0.032 : cfg.effectsQuality === "high" ? 0.045 : 0.055;
  horrorPass.uniforms.uSoftAA.value = cfg.antiAliasing ? 1 : 0;
  const envInt = cfg.reflectionQuality === "low" ? 0.25 : cfg.reflectionQuality === "medium" ? 0.45 : cfg.reflectionQuality === "high" ? 0.65 : 0.85;
  scene.environmentIntensity = envInt;
  if (waterMaterial && waterMaterial.uniforms.uReflectStrength) {
    waterMaterial.uniforms.uReflectStrength.value = cfg.reflectionQuality === "low" ? 0.2 : cfg.reflectionQuality === "medium" ? 0.5 : cfg.reflectionQuality === "high" ? 0.8 : 1.05;
  }
  if (scene.fog instanceof THREE.FogExp2) {
    const density = THREE.MathUtils.lerp(0.095, 0.032, (cfg.viewDistance - 18) / (65 - 18));
    scene.fog.density = density;
  }
  if (dustParticles) {
    dustParticles.visible = cfg.effectsQuality !== "low";
    const total = dustParticles.geometry.attributes.position.count;
    const ratio = cfg.effectsQuality === "low" ? 0 : cfg.effectsQuality === "medium" ? 0.4 : cfg.effectsQuality === "high" ? 0.75 : 1;
    dustParticles.geometry.setDrawRange(0, Math.floor(total * ratio));
  }
}
var HorrorPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uTension: { value: 0 },
    uAOStrength: { value: 0.36 },
    uGrainStrength: { value: 0.05 },
    uSoftAA: { value: 1 },
    uScare: { value: 0 },
    uFlash: { value: 0 },
    uSharpen: { value: 0.28 },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) }
  },
  vertexShader: (
    /* glsl */
    `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `
  ),
  fragmentShader: (
    /* glsl */
    `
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
      // \u0634\u0627\u0631\u067E \u06A9\u0631\u062F\u0646 \u062C\u0632\u0626\u06CC\u0627\u062A \u0628\u0627\u0641\u062A
      vec3 around = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb
                  + texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
      col += clamp((g - around.g * 0.25) * uSharpen, -0.08, 0.08);
      // \u062A\u0627\u0631\u06CC \u0634\u0639\u0627\u0639\u06CC \u0648 \u067E\u0627\u0631\u06AF\u06CC \u062A\u0635\u0648\u06CC\u0631 \u0647\u0646\u06AF\u0627\u0645 \u062A\u0631\u0633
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
  `
  )
};

// src/audio.ts
import * as THREE2 from "three";
var AUDIO_FILES = {
  ambient: "assets/audio/ambient_horror.mp3",
  whisper_behind: "assets/audio/whisper_behind.mp3",
  whisper_watch: "assets/audio/whisper_watch.mp3",
  whisper_door: "assets/audio/whisper_door.mp3",
  step_tile: "assets/audio/step_tile.wav",
  step_metal: "assets/audio/step_metal.wav",
  step_water: "assets/audio/step_water.wav",
  stalker_breath: "assets/audio/stalker_breath.wav",
  door_slam: "assets/audio/door_slam.wav",
  door_unlock: "assets/audio/door_unlock.wav",
  switch_click: "assets/audio/switch_click.wav",
  valve_turn: "assets/audio/valve_turn.wav",
  water_drip: "assets/audio/water_drip.wav",
  pipe_creak: "assets/audio/pipe_creak.wav",
  echo_chime: "assets/audio/echo_chime.wav",
  heartbeat: "assets/audio/heartbeat.wav",
  paper_note: "assets/audio/paper_note.wav",
  jinn_scream: "assets/audio/jinn_scream.wav",
  jinn_shriek: "assets/audio/jinn_shriek.wav",
  jinn_growl: "assets/audio/jinn_growl.wav",
  sting: "assets/audio/sting.wav",
  cine_drone: "assets/audio/cine_drone.wav",
  vo_note_corridor: "assets/audio/vo_note_corridor.mp3",
  vo_note_symbols: "assets/audio/vo_note_symbols.mp3",
  vo_note_secret: "assets/audio/vo_note_secret.mp3",
  vo_note_abyss: "assets/audio/vo_note_abyss.mp3",
  vo_note_pump: "assets/audio/vo_note_pump.mp3",
  vo_talk_start: "assets/audio/vo_talk_start.mp3",
  vo_talk_slam: "assets/audio/vo_talk_slam.mp3",
  vo_talk_footsteps: "assets/audio/vo_talk_footsteps.mp3",
  vo_talk_ch2: "assets/audio/vo_talk_ch2.mp3",
  vo_talk_ch3: "assets/audio/vo_talk_ch3.mp3",
  vo_talk_fuse: "assets/audio/vo_talk_fuse.mp3",
  vo_talk_scared: "assets/audio/vo_talk_scared.mp3"
};
var SpatialAudioEngine = class {
  ctx = null;
  masterGain = null;
  ambientGain = null;
  sfxGain = null;
  buffers = /* @__PURE__ */ new Map();
  ambientSource = null;
  activeStalkerSources = /* @__PURE__ */ new Set();
  loadingPromise = null;
  settings;
  onSubtitle;
  tmpForward = new THREE2.Vector3();
  tmpUp = new THREE2.Vector3();
  tmpRight = new THREE2.Vector3();
  tmpPos = new THREE2.Vector3();
  unlocked = false;
  constructor(settings, onSubtitle) {
    this.settings = { ...settings };
    this.onSubtitle = onSubtitle;
  }
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambientGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    this.unlocked = true;
    if (!this.loadingPromise) {
      this.loadingPromise = this.loadAllBuffers().then(() => {
        this.startAmbient();
      });
    } else if (!this.ambientSource && this.buffers.has("ambient")) {
      this.startAmbient();
    }
  }
  async loadAllBuffers() {
    if (!this.ctx) return;
    const entries = Object.entries(AUDIO_FILES);
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          if (!this.ctx) return;
          const decoded = await this.ctx.decodeAudioData(arr);
          this.buffers.set(key, decoded);
        } catch {
        }
      })
    );
  }
  startAmbient() {
    if (!this.ctx || !this.ambientGain || this.ambientSource) return;
    const buf = this.buffers.get("ambient");
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.ambientGain);
    src.start(0);
    this.ambientSource = src;
  }
  updateSettings(next) {
    this.settings = { ...next };
    this.applyVolumes();
  }
  applyVolumes() {
    if (!this.ctx || !this.masterGain || !this.ambientGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.masterVolume, now, 0.04);
    this.ambientGain.gain.setTargetAtTime(this.settings.ambientVolume * 0.42, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.04);
  }
  setAmbientDuck(duckFactor) {
    if (!this.ctx || !this.ambientGain) return;
    this.ambientGain.gain.setTargetAtTime(this.settings.ambientVolume * 0.42 * duckFactor, this.ctx.currentTime, 0.25);
  }
  updateListener(camera) {
    if (!this.ctx || !this.unlocked) return;
    const listener = this.ctx.listener;
    camera.getWorldPosition(this.tmpPos);
    camera.getWorldDirection(this.tmpForward);
    this.tmpUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
    const t = this.ctx.currentTime;
    if (listener.positionX) {
      listener.positionX.setValueAtTime(this.tmpPos.x, t);
      listener.positionY.setValueAtTime(this.tmpPos.y, t);
      listener.positionZ.setValueAtTime(this.tmpPos.z, t);
      listener.forwardX.setValueAtTime(this.tmpForward.x, t);
      listener.forwardY.setValueAtTime(this.tmpForward.y, t);
      listener.forwardZ.setValueAtTime(this.tmpForward.z, t);
      listener.upX.setValueAtTime(this.tmpUp.x, t);
      listener.upY.setValueAtTime(this.tmpUp.y, t);
      listener.upZ.setValueAtTime(this.tmpUp.z, t);
    }
  }
  has(key) {
    return this.buffers.has(key);
  }
  play2D(key, volume = 0.7, rate = 1) {
    if (!this.ctx || !this.sfxGain || !this.unlocked) return;
    const buf = this.buffers.get(key);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.sfxGain);
    src.start(0);
  }
  playVoice(key, volume = 1, onEnded) {
    if (!this.ctx || !this.sfxGain || !this.unlocked) return null;
    const buf = this.buffers.get(key);
    if (!buf) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.sfxGain);
    if (onEnded) {
      src.onended = () => onEnded();
    }
    src.start(0);
    return { source: src, duration: buf.duration };
  }
  playSpatial(key, pos, opts) {
    if (opts?.subtitle) {
      this.onSubtitle(opts.subtitle, opts.isHorrorSubtitle ?? false, 3.2);
    }
    if (!this.ctx || !this.sfxGain || !this.unlocked) return null;
    const buf = this.buffers.get(key);
    if (!buf) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = opts?.rate ?? 1;
    const panner = this.ctx.createPanner();
    panner.panningModel = "HRTF";
    panner.distanceModel = "inverse";
    panner.refDistance = opts?.refDistance ?? 1.2;
    panner.maxDistance = opts?.maxDistance ?? 32;
    panner.rolloffFactor = 1.35;
    panner.positionX.value = pos.x;
    panner.positionY.value = pos.y;
    panner.positionZ.value = pos.z;
    const gain = this.ctx.createGain();
    gain.gain.value = opts?.volume ?? 0.85;
    src.connect(panner);
    panner.connect(gain);
    gain.connect(this.sfxGain);
    if (opts?.isStalker) {
      this.activeStalkerSources.add(src);
      src.onended = () => this.activeStalkerSources.delete(src);
    }
    src.start(0);
    return src;
  }
  playRelativeToCamera(camera, key, side, distance, opts) {
    camera.getWorldPosition(this.tmpPos);
    camera.getWorldDirection(this.tmpForward);
    this.tmpForward.y = 0;
    if (this.tmpForward.lengthSq() < 1e-3) this.tmpForward.set(0, 0, -1);
    this.tmpForward.normalize();
    this.tmpRight.crossVectors(this.tmpForward, THREE2.Object3D.DEFAULT_UP).normalize();
    const target = this.tmpPos.clone();
    if (side === "behind") {
      target.addScaledVector(this.tmpForward, -distance);
      target.y -= 1.2;
    } else if (side === "left") {
      target.addScaledVector(this.tmpRight, -distance);
      target.addScaledVector(this.tmpForward, -0.2);
    } else {
      target.addScaledVector(this.tmpRight, distance);
      target.addScaledVector(this.tmpForward, -0.2);
    }
    this.playSpatial(key, target, {
      volume: opts?.volume ?? 0.9,
      rate: opts?.rate ?? 1,
      refDistance: 0.55,
      maxDistance: 18,
      isStalker: opts?.isStalker,
      subtitle: opts?.subtitle,
      isHorrorSubtitle: opts?.isHorrorSubtitle ?? true
    });
  }
  stopAllStalkerSounds() {
    for (const src of this.activeStalkerSources) {
      try {
        src.stop();
      } catch {
      }
    }
    this.activeStalkerSources.clear();
  }
  describeDirection(camera, sourcePos) {
    camera.getWorldPosition(this.tmpPos);
    camera.getWorldDirection(this.tmpForward);
    this.tmpForward.y = 0;
    this.tmpForward.normalize();
    this.tmpRight.crossVectors(this.tmpForward, THREE2.Object3D.DEFAULT_UP).normalize();
    const toSrc = sourcePos.clone().sub(this.tmpPos);
    toSrc.y = 0;
    toSrc.normalize();
    const fwd = toSrc.dot(this.tmpForward);
    const right = toSrc.dot(this.tmpRight);
    if (fwd > 0.65) return "\u0631\u0648\u0628\u0647\u200C\u0631\u0648";
    if (fwd < -0.65) return "\u067E\u0634\u062A \u0633\u0631";
    return right > 0 ? "\u0633\u0645\u062A \u0631\u0627\u0633\u062A" : "\u0633\u0645\u062A \u0686\u067E";
  }
  setSuspended(suspended) {
    if (!this.ctx) return;
    if (suspended && this.ctx.state === "running") {
      void this.ctx.suspend();
    } else if (!suspended && this.ctx.state === "suspended" && this.unlocked) {
      void this.ctx.resume();
    }
  }
};

// src/world.ts
import * as THREE3 from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
var GAME_NOTES = {
  note_corridor: {
    id: "note_corridor",
    title: "\u06CC\u0627\u062F\u062F\u0627\u0634\u062A \u0646\u06AF\u0647\u0628\u0627\u0646 \u0634\u06CC\u0641\u062A \u0634\u0628 \u2014 \u0628\u062E\u0634 \u0632\u06CC\u0631\u0632\u0645\u06CC\u0646\u06CC",
    body: `\u0633\u0627\u0639\u062A \u06F0\u06F3:\u06F1\u06F5 \u0628\u0627\u0645\u062F\u0627\u062F
\u0631\u0627\u0647\u0631\u0648 \u0628\u0627\u0632 \u0647\u0645 \u0639\u0648\u0636 \u0634\u062F\u0647. \u062A\u062E\u062A \u0628\u06CC\u0645\u0627\u0631\u0633\u062A\u0627\u0646 \u0631\u0627 \u06A9\u0646\u0627\u0631 \u062F\u06CC\u0648\u0627\u0631 \u0686\u067E \u06AF\u0630\u0627\u0634\u062A\u0647 \u0628\u0648\u062F\u0645\u060C \u0627\u0645\u0627 \u0648\u0642\u062A\u06CC \u0628\u0631\u06AF\u0634\u062A\u0645 \u0648\u0633\u0637 \u0631\u0627\u0647\u0631\u0648 \u0628\u0648\u062F.
\u062F\u0631\u0650 \u0645\u06CC\u0627\u0646\u06CC \u0627\u0632 \u062F\u0648\u0631 \u0646\u06CC\u0645\u0647\u200C\u0628\u0627\u0632 \u0628\u0647 \u0646\u0638\u0631 \u0645\u06CC\u200C\u0631\u0633\u062F\u061B \u06AF\u0648\u0644\u0634 \u0631\u0627 \u0646\u062E\u0648\u0631. \u0628\u0647 \u0645\u062D\u0636 \u0627\u06CC\u0646\u06A9\u0647 \u0646\u0632\u062F\u06CC\u06A9\u0634 \u0634\u0648\u06CC \u06A9\u0648\u0628\u06CC\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.

\u0628\u0631\u0627\u06CC \u0628\u0627\u0632 \u06A9\u0631\u062F\u0646 \u062F\u0631\u0650 \u062E\u0631\u0648\u062C\u06CC \u0627\u0646\u062A\u0647\u0627\u06CC \u0631\u0627\u0647\u0631\u0648\u060C \u0627\u0648\u0644 \u0628\u0627\u06CC\u062F \u062F\u0648 \u0641\u06CC\u0648\u0632 (\u0622\u0628\u06CC \u0648 \u0633\u0631\u062E) \u0631\u0627 \u0628\u0647 \u062C\u0639\u0628\u0647 \u0628\u0631\u0642 \u0627\u062A\u0627\u0642 \u0628\u0627\u06CC\u06AF\u0627\u0646\u06CC \u0633\u0645\u062A \u0631\u0627\u0633\u062A \u0628\u0631\u06AF\u0631\u062F\u0627\u0646\u06CC.
\u06CC\u06A9\u06CC \u0631\u0627 \u062F\u0631 \u0627\u062A\u0627\u0642 \u0628\u0627\u06CC\u06AF\u0627\u0646\u06CC \u06AF\u0630\u0627\u0634\u062A\u0645 \u0648 \u062F\u06CC\u06AF\u0631\u06CC \u0631\u0627 \u062F\u0631 \u0627\u0646\u0628\u0627\u0631\u06A9 \u0633\u0645\u062A \u0686\u067E \u0631\u0627\u0647\u0631\u0648 \u067E\u0646\u0647\u0627\u0646 \u06A9\u0631\u062F\u0645.`
  },
  note_symbols: {
    id: "note_symbols",
    title: "\u0628\u0631\u06AF\u0647 \u0631\u0645\u0632 \u0627\u0636\u0637\u0631\u0627\u0631\u06CC \u2014 \u0627\u062A\u0627\u0642 \u0628\u0627\u06CC\u06AF\u0627\u0646\u06CC",
    body: `\u0628\u062E\u0634 \u0642\u0631\u0646\u0637\u06CC\u0646\u0647 \u0648 \u0628\u0627\u06CC\u06AF\u0627\u0646\u06CC \u2014 \u062F\u0633\u062A\u0648\u0631\u0627\u0644\u0639\u0645\u0644 \u0642\u0641\u0644 \u0646\u0645\u0627\u062F\u06CC\u0646:
\u0647\u0631\u06AF\u0632 \u0631\u0645\u0632 \u0631\u0627 \u0628\u0627 \u0639\u062F\u062F \u0646\u0646\u0648\u06CC\u0633\u06CC\u062F. \u062A\u0631\u062A\u06CC\u0628 \u062F\u0631\u0633\u062A \u0635\u0641\u062D\u0647\u200C\u0647\u0627 \u0627\u0632 \u0631\u0627\u0633\u062A \u0628\u0647 \u0686\u067E \u0627\u06CC\u0646 \u0627\u0633\u062A:

\u06F1) \xAB\u0645\u0627\u0647\xBB \u2014 \u0632\u0645\u0627\u0646\u06CC \u06A9\u0647 \u0647\u0645\u0647 \u0686\u0631\u0627\u063A\u200C\u0647\u0627 \u062E\u0627\u0645\u0648\u0634 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F.
\u06F2) \xAB\u0686\u0634\u0645\xBB \u2014 \u0686\u0648\u0646 \u06A9\u0633\u06CC \u0647\u0645\u06CC\u0634\u0647 \u0627\u0632 \u067E\u0634\u062A \u0633\u0631\u062A \u0646\u06AF\u0627\u0647 \u0645\u06CC\u200C\u06A9\u0646\u062F.
\u06F3) \xAB\u0645\u0627\u0631\u067E\u06CC\u0686\xBB \u2014 \u0631\u0627\u0647\u06CC \u06A9\u0647 \u0647\u0631\u06AF\u0632 \u0628\u0647 \u0628\u06CC\u0631\u0648\u0646 \u0646\u0645\u06CC\u200C\u0631\u0633\u062F.

(\u0645\u0627\u0647 \u2190 \u0686\u0634\u0645 \u2190 \u0645\u0627\u0631\u067E\u06CC\u0686)
\u067E\u0634\u062A \u067E\u0646\u0644 \u0644\u0642\u0650 \u0627\u0646\u0628\u0627\u0631\u06A9 \u0633\u0645\u062A \u0686\u067E\u060C \u0627\u062A\u0627\u0642 \u067E\u0646\u0647\u0627\u0646 \u0646\u06AF\u0647\u0628\u0627\u0646 \u0642\u0631\u0627\u0631 \u062F\u0627\u0631\u062F.`
  },
  note_secret: {
    id: "note_secret",
    title: "\u06CC\u0627\u062F\u062F\u0627\u0634\u062A \u067E\u0646\u0647\u0627\u0646 \u2014 \u0635\u062F\u0627\u06CC \u067E\u0634\u062A \u0633\u0631",
    body: `\u0627\u06AF\u0631 \u0627\u06CC\u0646 \u0627\u062A\u0627\u0642 \u067E\u0646\u0647\u0627\u0646 \u0631\u0627 \u067E\u06CC\u062F\u0627 \u06A9\u0631\u062F\u06CC\u060C \u06CC\u0639\u0646\u06CC \u0647\u0646\u0648\u0632 \u0647\u0648\u0634\u06CC\u0627\u0631\u06CC.
\u0622\u0646 \u0686\u06CC\u0632\u06CC \u06A9\u0647 \u062F\u0631 \u0631\u0627\u0647\u0631\u0648\u0647\u0627 \u062F\u0646\u0628\u0627\u0644\u062A \u0645\u06CC\u200C\u0622\u06CC\u062F\u060C \u0641\u0642\u0637 \u0648\u0642\u062A\u06CC \u0631\u0627\u0647 \u0645\u06CC\u200C\u0631\u0648\u062F \u06A9\u0647 \u067E\u0634\u062A\u062A \u0628\u0647 \u0627\u0648 \u0628\u0627\u0634\u062F.
\u0628\u0647 \u0645\u062D\u0636 \u0627\u06CC\u0646\u06A9\u0647 \u0628\u0631\u06AF\u0631\u062F\u06CC\u060C \u0645\u06CC\u200C\u0627\u06CC\u0633\u062A\u062F \u0648 \u062F\u0631 \u0633\u06A9\u0648\u062A \u0645\u062D\u0648 \u0645\u06CC\u200C\u0634\u0648\u062F.
\u062F\u0631 \u0637\u0628\u0642\u0647 \u067E\u0644\u06A9\u0627\u0646\u060C \u0628\u0647 \u0633\u0627\u06CC\u0647\u200C\u0647\u0627\u06CC \u062F\u0648\u0631 \u0646\u0632\u062F\u06CC\u06A9 \u0646\u0634\u0648 \u2014 \u0641\u0642\u0637 \u0628\u0647 \u0628\u0627\u0632\u062A\u0627\u0628 \u0646\u0648\u0631 \u0648 \u067E\u0698\u0648\u0627\u06A9 \u0648\u0627\u0642\u0639\u06CC \u0632\u0646\u06AF\u0648\u0644\u0647 \u06AF\u0648\u0634 \u0628\u062F\u0647.`
  },
  note_abyss: {
    id: "note_abyss",
    title: "\u06AF\u0632\u0627\u0631\u0634 \u0645\u0647\u0646\u062F\u0633 \u0646\u0648\u0631\u067E\u0631\u062F\u0627\u0632\u06CC \u2014 \u067E\u0644\u06A9\u0627\u0646 \u067E\u0631\u062A\u06AF\u0627\u0647",
    body: `\u067E\u0631\u062A\u06AF\u0627\u0647 \u0645\u0631\u06A9\u0632\u06CC \u0628\u0633\u06CC\u0627\u0631 \u0639\u0645\u06CC\u0642 \u0627\u0633\u062A\u061B \u0627\u0632 \u0646\u0631\u062F\u0647\u200C\u0647\u0627 \u062E\u0645 \u0646\u0634\u0648.
\u0628\u0631\u0627\u06CC \u0628\u0627\u0632 \u06A9\u0631\u062F\u0646 \u062F\u0631\u0648\u0627\u0632\u0647 \u0647\u06CC\u062F\u0631\u0648\u0644\u06CC\u06A9 \u0627\u0646\u062A\u0647\u0627\u06CC \u067E\u0644\u06A9\u0627\u0646\u060C \u062F\u0648 \u0633\u0627\u0645\u0627\u0646\u0647 \u0628\u0627\u06CC\u062F \u0641\u0639\u0627\u0644 \u0634\u0648\u0646\u062F:
\u06F1) \u062F\u0648 \u0622\u06CC\u0646\u0647 \u06AF\u0631\u062F\u0627\u0646 \u0631\u0648\u06CC \u067E\u0644 \u0641\u0644\u0632\u06CC \u0631\u0627 \u0628\u0686\u0631\u062E\u0627\u0646 \u062A\u0627 \u067E\u0631\u062A\u0648 \u0646\u0648\u0631 \u0633\u0628\u0632 \u0628\u0647 \u06AF\u06CC\u0631\u0646\u062F\u0647 \u06A9\u0631\u06CC\u0633\u062A\u0627\u0644\u06CC \u0633\u0645\u062A \u0631\u0627\u0633\u062A \u0628\u062A\u0627\u0628\u062F.
\u06F2) \u0628\u0647 \u0635\u062F\u0627\u06CC \u067E\u0698\u0648\u0627\u06A9 \u0632\u0646\u06AF\u0648\u0644\u0647 \u0627\u0632 \u0633\u0647 \u062F\u0631\u06CC\u0686\u0647 \u062A\u0647\u0648\u06CC\u0647 \u06AF\u0648\u0634 \u0628\u062F\u0647 \u0648 \u062F\u0631\u06CC\u0686\u0647\u200C\u0627\u06CC \u0631\u0627 \u0641\u0639\u0627\u0644 \u06A9\u0646 \u06A9\u0647 \u0635\u062F\u0627\u06CC \u0648\u0627\u0642\u0639\u06CC \u0627\u0632 \u0622\u0646 \u0645\u06CC\u200C\u0622\u06CC\u062F.`
  },
  note_pump: {
    id: "note_pump",
    title: "\u062F\u0641\u062A\u0631\u0686\u0647 \u0627\u06CC\u0633\u062A\u06AF\u0627\u0647 \u067E\u0645\u067E\u0627\u0698 \u2014 \u062A\u0648\u0646\u0644 \u063A\u0631\u0642\u0627\u0628",
    body: `\u0633\u0637\u062D \u0622\u0628 \u062F\u0631 \u062A\u0648\u0646\u0644 \u067E\u0627\u06CC\u06CC\u0646 \u0628\u0627\u0644\u0627 \u0622\u0645\u062F\u0647 \u0648 \u062F\u0631\u0650 \u062E\u0631\u0648\u062C \u0646\u0647\u0627\u06CC\u06CC \u0632\u06CC\u0631 \u0641\u0634\u0627\u0631 \u0642\u0641\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A.
\u0686\u06CC\u0632\u06CC \u0632\u06CC\u0631 \u0622\u0628 \u062D\u0631\u06A9\u062A \u0645\u06CC\u200C\u06A9\u0646\u062F... \u0646\u0628\u0627\u06CC\u062F \u0632\u06CC\u0627\u062F \u062F\u0631 \u0622\u0628 \u0628\u0645\u0627\u0646\u06CC.

\u0628\u0631\u0627\u06CC \u062A\u062E\u0644\u06CC\u0647 \u0622\u0628\u060C \u0633\u0647 \u0634\u06CC\u0631 \u0641\u0634\u0627\u0631 \u0631\u0627 \u062F\u0642\u06CC\u0642\u0627\u064B \u0628\u0647 \u0627\u06CC\u0646 \u062A\u0631\u062A\u06CC\u0628 \u0628\u0686\u0631\u062E\u0627\u0646:
\u0627\u0648\u0644: \u0634\u06CC\u0631 \u0622\u0628\u06CC (\u0633\u0645\u062A \u0686\u067E)
\u062F\u0648\u0645: \u0634\u06CC\u0631 \u0642\u0631\u0645\u0632 (\u0645\u06CC\u0627\u0646\u0647 \u0627\u06CC\u0633\u062A\u06AF\u0627\u0647)
\u0633\u0648\u0645: \u0634\u06CC\u0631 \u0632\u0631\u062F (\u0633\u0645\u062A \u0631\u0627\u0633\u062A)

(\u0631\u0627\u0647 \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646: \u0627\u06AF\u0631 \u06CC\u06A9\u06CC \u0627\u0632 \u0634\u06CC\u0631\u0647\u0627 \u06AF\u06CC\u0631 \u06A9\u0631\u062F\u060C \u06A9\u0644\u06CC\u062F \u0642\u0637\u0639 \u0627\u0636\u0637\u0631\u0627\u0631\u06CC \u067E\u0645\u067E \u0631\u0648\u06CC \u0633\u062A\u0648\u0646 \u0627\u0646\u062A\u0647\u0627\u06CC\u06CC \u0633\u0645\u062A \u0686\u067E \u0646\u06CC\u0632 \u062A\u062E\u0644\u06CC\u0647 \u0631\u0627 \u0622\u063A\u0627\u0632 \u0645\u06CC\u200C\u06A9\u0646\u062F.)`
  }
};
function loadPbrSet(loader, base, repeatX, repeatY, allTextures, roughness = 0.85, metalness = 0.08, tile = 3) {
  const map = loader.load(`assets/textures/${base}_albedo.webp`);
  map.colorSpace = THREE3.SRGBColorSpace;
  const normalMap = loader.load(`assets/textures/${base}_normal.data.webp`);
  const roughnessMap = loader.load(`assets/textures/${base}_roughness.data.webp`);
  const aoMap = loader.load(`assets/textures/${base}_ao.data.webp`);
  for (const t of [map, normalMap, roughnessMap, aoMap]) {
    t.wrapS = THREE3.RepeatWrapping;
    t.wrapT = THREE3.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    allTextures.push(t);
  }
  const mat = new THREE3.MeshStandardMaterial({
    map,
    aoMap,
    aoMapIntensity: 1,
    normalMap,
    normalScale: new THREE3.Vector2(1.15, 1.15),
    roughnessMap,
    roughness,
    metalness
  });
  mat.userData.tile = tile;
  return mat;
}
function makeWaterShader() {
  return new THREE3.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uReflectStrength: { value: 1 }
    },
    vertexShader: (
      /* glsl */
      `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 1.4 + uTime * 1.6) * 0.025;
        float w2 = cos(p.y * 1.1 - uTime * 1.2) * 0.02;
        p.z += w1 + w2;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `
    ),
    fragmentShader: (
      /* glsl */
      `
      uniform float uTime;
      uniform float uReflectStrength;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz * 0.65;
        float r1 = sin(p.x * 5.2 + uTime * 1.4) * cos(p.y * 4.6 - uTime * 1.1);
        float r2 = sin((p.x * 1.3 - p.y * 0.9) * 8.5 - uTime * 1.9) * 0.5;
        float r3 = cos((p.x * 0.7 + p.y * 1.4) * 13.0 + uTime * 2.2) * 0.25;
        float ripple = clamp((r1 + r2 + r3) * 0.35 + 0.5, 0.0, 1.0);

        // Concentric eerie disturbance ring from something moving beneath
        float dCenter = length(vWorldPos.xz - vec2(0.0, -82.0));
        float ring = sin(dCenter * 4.2 - uTime * 2.6) * exp(-dCenter * 0.22) * 0.5 + 0.5;

        vec3 deepCol = vec3(0.012, 0.032, 0.042);
        vec3 surfCol = vec3(0.035, 0.085, 0.098);
        vec3 glintCol = vec3(0.24, 0.38, 0.42) * uReflectStrength;

        vec3 col = mix(deepCol, surfCol, ripple * 0.55 + ring * 0.22);
        float spec = pow(max(ripple * 0.8 + ring * 0.2, 0.0), 10.0) * 0.55;
        col += glintCol * spec;

        vec3 view = normalize(cameraPosition - vWorldPos);
        vec3 n = normalize(vec3(r1 * 0.09 + r3 * 0.12, 1.0, r2 * 0.14));
        float fres = pow(1.0 - clamp(dot(view, n), 0.0, 1.0), 4.0);
        col = mix(col, vec3(0.07, 0.13, 0.15) * uReflectStrength, fres * 0.75);
        vec3 refl = reflect(-view, n);
        vec3 lamps[3] = vec3[3](vec3(0.0, 3.9, -70.0), vec3(0.0, 3.9, -82.0), vec3(0.0, 3.9, -92.0));
        for (int i = 0; i < 3; i++) {
          float s = pow(max(dot(refl, normalize(lamps[i] - vWorldPos)), 0.0), 220.0);
          col += (i == 1 ? vec3(0.45, 0.9, 0.65) : vec3(1.0, 0.22, 0.14)) * s * uReflectStrength;
        }
        gl_FragColor = vec4(col, 0.9);
      }
    `
    )
  });
}
async function buildHorrorWorld(scene, camera, callbacks) {
  const texLoader = new THREE3.TextureLoader();
  const gltfLoader = new GLTFLoader();
  const allTextures = [];
  const colliders = [];
  const interactables = [];
  const [doorGltf, valveGltf, fuseGltf, bedGltf, mirrorGltf, flashGltf] = await Promise.all([
    gltfLoader.loadAsync("assets/models/door_heavy.glb"),
    gltfLoader.loadAsync("assets/models/valve_wheel.glb"),
    gltfLoader.loadAsync("assets/models/fuse_box.glb"),
    gltfLoader.loadAsync("assets/models/hospital_bed.glb"),
    gltfLoader.loadAsync("assets/models/mirror_stand.glb"),
    gltfLoader.loadAsync("assets/models/flashlight_vm.glb")
  ]);
  const prepGltf = (root, cast = true, recv = true) => {
    const clone = root.clone(true);
    clone.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = cast;
        c.receiveShadow = recv;
      }
    });
    return clone;
  };
  const matHospWall = loadPbrSet(texLoader, "wall_hospital", 1, 1, allTextures, 0.86, 0.05, 3.2);
  const matHospFloor = loadPbrSet(texLoader, "floor_tile", 1, 1, allTextures, 0.42, 0.12, 3);
  const matConcrete = loadPbrSet(texLoader, "concrete_abyss", 1, 1, allTextures, 0.9, 0.06, 4.5);
  const matTunnelWet = loadPbrSet(texLoader, "tunnel_wet", 1, 1, allTextures, 0.34, 0.18, 3.4);
  const matMetalRust = loadPbrSet(texLoader, "metal_rust", 1, 1, allTextures, 0.48, 0.62, 2.2);
  const matCeiling = new THREE3.MeshStandardMaterial({ color: 1777698, roughness: 0.95, metalness: 0.1 });
  const matNotePaper = new THREE3.MeshStandardMaterial({
    color: 15128757,
    emissive: 3879200,
    emissiveIntensity: 0.55,
    roughness: 0.8
  });
  const matLampWarm = new THREE3.MeshStandardMaterial({
    color: 14676705,
    emissive: 10348216,
    emissiveIntensity: 1.8,
    roughness: 0.2
  });
  const matLampRed = new THREE3.MeshStandardMaterial({
    color: 16762556,
    emissive: 14238512,
    emissiveIntensity: 1.9,
    roughness: 0.2
  });
  const addBox = (w, h, d, x, y, z, mat, collide = true, castShadow = false, receiveShadow = true, active) => {
    const geo = new THREE3.BoxGeometry(w, h, d);
    const tile = mat.userData.tile;
    if (tile) {
      const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const [fw, fh] = faces[Math.floor(i / 4)];
        uv.setXY(i, uv.getX(i) * fw / tile, uv.getY(i) * fh / tile);
      }
    }
    const mesh = new THREE3.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    scene.add(mesh);
    if (collide) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        active
      });
    }
    return mesh;
  };
  const addPipe = (x, y, z, len, rotZ = 0, rotX = Math.PI / 2, r = 0.08) => {
    const pipe = new THREE3.Mesh(new THREE3.CylinderGeometry(r, r, len, 12), matMetalRust);
    pipe.position.set(x, y, z);
    pipe.rotation.set(rotX, 0, rotZ);
    pipe.castShadow = false;
    pipe.receiveShadow = true;
    scene.add(pipe);
  };
  const addCeilingLamp = (x, y, z, mat = matLampWarm) => {
    const housing = new THREE3.Mesh(new THREE3.BoxGeometry(0.9, 0.08, 0.24), matMetalRust);
    housing.position.set(x, y, z);
    scene.add(housing);
    const bulb = new THREE3.Mesh(new THREE3.BoxGeometry(0.76, 0.05, 0.14), mat);
    bulb.position.set(x, y - 0.05, z);
    scene.add(bulb);
  };
  const addNote = (noteId, x, y, z, rotY = 0, rotX = -Math.PI / 2) => {
    const mesh = new THREE3.Mesh(new THREE3.BoxGeometry(0.28, 0.36, 0.015), matNotePaper);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, rotY, 0);
    scene.add(mesh);
    interactables.push({
      id: `interact_${noteId}`,
      mesh,
      label: `\u062E\u0648\u0627\u0646\u062F\u0646: ${GAME_NOTES[noteId].title}`,
      enabled: () => true,
      onInteract: () => {
        callbacks.play2D("paper_note", 0.75);
        callbacks.openNote(noteId);
      }
    });
  };
  const focalLights = [
    new THREE3.PointLight(10215620, 3.2, 16, 1.6),
    new THREE3.PointLight(14258786, 2.8, 18, 1.6),
    new THREE3.PointLight(8042713, 3, 22, 1.5)
  ];
  focalLights[0].position.set(0, 2.75, -8);
  focalLights[1].position.set(4.5, 2.6, -15);
  focalLights[2].position.set(0, 2.6, -24);
  for (const l of focalLights) scene.add(l);
  const flashlightViewmodel = prepGltf(flashGltf.scene, false, false);
  flashlightViewmodel.position.set(0.24, -0.22, -0.38);
  camera.add(flashlightViewmodel);
  addBox(3.4, 0.2, 31, 0, -0.1, -13, matHospFloor, false);
  addBox(3.4, 0.2, 31, 0, 3.2, -13, matCeiling, false);
  addBox(3.4, 3.3, 0.3, 0, 1.6, 2.1, matHospWall, true);
  addBox(0.3, 3.3, 14.2, -1.65, 1.6, -5, matHospWall, true);
  addBox(0.3, 3.3, 13.8, -1.65, 1.6, -21.2, matHospWall, true);
  addBox(0.3, 0.8, 2.4, -1.65, 2.85, -13.2, matHospWall, false);
  addBox(0.3, 3.3, 14.8, 1.65, 1.6, -5.3, matHospWall, true);
  addBox(0.3, 3.3, 13, 1.65, 1.6, -21.6, matHospWall, true);
  addBox(0.3, 0.8, 2.6, 1.65, 2.85, -13.9, matHospWall, false);
  addPipe(-1.32, 2.88, -13, 29, 0, Math.PI / 2, 0.07);
  addPipe(-1.12, 2.95, -13, 29, 0, Math.PI / 2, 0.05);
  addPipe(1.32, 2.88, -13, 29, 0, Math.PI / 2, 0.07);
  addCeilingLamp(0, 3.08, -5);
  addCeilingLamp(0, 3.08, -14);
  addCeilingLamp(0, 3.08, -24, matLampRed);
  addBox(0.95, 3.3, 0.25, -1.08, 1.6, -18, matHospWall, true);
  addBox(0.95, 3.3, 0.25, 1.08, 1.6, -18, matHospWall, true);
  addBox(1.3, 0.9, 0.25, 0, 2.8, -18, matHospWall, false);
  const illusionDoorPivot = new THREE3.Group();
  illusionDoorPivot.position.set(-0.58, 0, -18);
  illusionDoorPivot.rotation.y = 0.65;
  const illusionDoorMesh = prepGltf(doorGltf.scene, true, true);
  illusionDoorPivot.add(illusionDoorMesh);
  scene.add(illusionDoorPivot);
  let illusionDoorReopened = false;
  colliders.push({
    minX: -0.62,
    maxX: 0.62,
    minY: 0,
    maxY: 2.4,
    minZ: -18.2,
    maxZ: -17.8,
    active: () => callbacks.getFlags().illusionDoorSlammed && !illusionDoorReopened
  });
  interactables.push({
    id: "illusion_door",
    mesh: illusionDoorMesh,
    label: "\u0628\u0627\u0632 \u06A9\u0631\u062F\u0646 \u062F\u0631\u0650 \u0631\u0627\u0647\u0631\u0648",
    interactionType: "door",
    enabled: () => callbacks.getFlags().illusionDoorSlammed && !illusionDoorReopened,
    onInteract: () => {
      illusionDoorReopened = true;
      callbacks.playSpatial("door_unlock", illusionDoorPivot.position, "[\u062F\u0631 \u0628\u0627 \u0635\u062F\u0627\u06CC \u062C\u06CC\u0631\u062C\u06CC\u0631 \u0633\u0646\u06AF\u06CC\u0646 \u0628\u0627\u0632 \u0634\u062F]");
    }
  });
  const shiftingBed = prepGltf(bedGltf.scene, true, true);
  shiftingBed.position.set(-0.92, 0, -7.2);
  shiftingBed.rotation.y = 0.08;
  scene.add(shiftingBed);
  addBox(0.65, 0.85, 0.55, 1.12, 0.425, -5.5, matMetalRust, true, true, true);
  addNote("note_corridor", 1.12, 0.87, -5.5, 0.2, -Math.PI / 2);
  addBox(7.2, 0.2, 8.2, 5.2, -0.1, -14.5, matHospFloor, false);
  addBox(7.2, 0.2, 8.2, 5.2, 3.2, -14.5, matCeiling, false);
  addBox(7.2, 3.3, 0.3, 5.2, 1.6, -10.4, matHospWall, true);
  addBox(7.2, 3.3, 0.3, 5.2, 1.6, -18.6, matHospWall, true);
  addBox(0.3, 3.3, 8.4, 8.75, 1.6, -14.5, matHospWall, true);
  addCeilingLamp(5.2, 3.08, -14.5);
  addBox(1.8, 0.88, 0.9, 6.2, 0.44, -12.4, matMetalRust, true, true, true);
  addBox(0.7, 2.2, 2.8, 8.1, 1.1, -15.8, matMetalRust, true, true, true);
  addNote("note_symbols", 6, 0.9, -12.4, -0.15, -Math.PI / 2);
  const fuseBlueMesh = new THREE3.Mesh(
    new THREE3.CylinderGeometry(0.055, 0.055, 0.24, 14),
    new THREE3.MeshStandardMaterial({ color: 3903210, emissive: 1857702, emissiveIntensity: 1.4, metalness: 0.4, roughness: 0.3 })
  );
  fuseBlueMesh.position.set(6.75, 0.96, -12.3);
  fuseBlueMesh.rotation.z = Math.PI / 2;
  scene.add(fuseBlueMesh);
  interactables.push({
    id: "pickup_fuse_blue",
    mesh: fuseBlueMesh,
    label: "\u0628\u0631\u062F\u0627\u0634\u062A\u0646 \u0641\u06CC\u0648\u0632 \u0622\u0628\u06CC",
    interactionType: "pickup",
    enabled: () => !callbacks.getFlags().hasBlueFuse,
    onInteract: () => {
      callbacks.getFlags().hasBlueFuse = true;
      fuseBlueMesh.visible = false;
      callbacks.play2D("switch_click", 0.8);
      callbacks.showToast("\u0641\u06CC\u0648\u0632 \u0622\u0628\u06CC \u0628\u0631\u062F\u0627\u0634\u062A\u0647 \u0634\u062F.");
      callbacks.onFlagsChanged();
    }
  });
  const fuseBoxObj = prepGltf(fuseGltf.scene, true, true);
  fuseBoxObj.position.set(4.5, 1.05, -18.35);
  scene.add(fuseBoxObj);
  const fuseBoxLamp = new THREE3.Mesh(
    new THREE3.SphereGeometry(0.06, 12, 12),
    new THREE3.MeshStandardMaterial({ color: 16726831, emissive: 16722462, emissiveIntensity: 2 })
  );
  fuseBoxLamp.position.set(4.68, 1.7, -18.2);
  scene.add(fuseBoxLamp);
  interactables.push({
    id: "fuse_box",
    mesh: fuseBoxObj,
    label: "\u0628\u0631\u0631\u0633\u06CC \u062C\u0639\u0628\u0647 \u0641\u06CC\u0648\u0632",
    interactionType: "switch",
    getLabel: () => {
      const f = callbacks.getFlags();
      if (f.fuseBoxPowered) return "\u062C\u0639\u0628\u0647 \u0628\u0631\u0642 \u0641\u0639\u0627\u0644 \u0627\u0633\u062A";
      if (f.hasBlueFuse && f.hasRedFuse) return "\u062C\u0627\u06AF\u0630\u0627\u0631\u06CC \u0647\u0631 \u062F\u0648 \u0641\u06CC\u0648\u0632 \u062F\u0631 \u062C\u0639\u0628\u0647 \u0628\u0631\u0642";
      if (f.hasBlueFuse || f.hasRedFuse) return "\u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u0647\u0631 \u062F\u0648 \u0641\u06CC\u0648\u0632 (\u0622\u0628\u06CC \u0648 \u0633\u0631\u062E)";
      return "\u062C\u0639\u0628\u0647 \u0628\u0631\u0642 \u062E\u0627\u0645\u0648\u0634 \u0627\u0633\u062A (\u06F2 \u0641\u06CC\u0648\u0632 \u06A9\u0645 \u0627\u0633\u062A)";
    },
    enabled: () => !callbacks.getFlags().fuseBoxPowered,
    onInteract: () => {
      const f = callbacks.getFlags();
      if (f.hasBlueFuse && f.hasRedFuse) {
        f.fusesInserted = 2;
        f.fuseBoxPowered = true;
        const m = fuseBoxLamp.material;
        m.color.setHex(5173402);
        m.emissive.setHex(2875514);
        callbacks.playSpatial("switch_click", fuseBoxObj.position, "[\u062C\u0631\u06CC\u0627\u0646 \u0628\u0631\u0642 \u0627\u0636\u0637\u0631\u0627\u0631\u06CC \u0648\u0635\u0644 \u0634\u062F!]");
        callbacks.showToast("\u0628\u0631\u0642 \u0642\u0641\u0644 \u0646\u0645\u0627\u062F\u06CC\u0646 \u062F\u0631 \u0627\u0646\u062A\u0647\u0627\u06CC \u0631\u0627\u0647\u0631\u0648 \u0648\u0635\u0644 \u0634\u062F.");
        callbacks.onFlagsChanged();
      } else {
        callbacks.play2D("switch_click", 0.45);
        callbacks.showToast("\u0628\u0631\u0627\u06CC \u0648\u0635\u0644 \u06A9\u0631\u062F\u0646 \u0628\u0631\u0642 \u0628\u0647 \u0647\u0631 \u062F\u0648 \u0641\u06CC\u0648\u0632 \u0622\u0628\u06CC \u0648 \u0633\u0631\u062E \u0646\u06CC\u0627\u0632 \u062F\u0627\u0631\u06CC\u062F.");
      }
    }
  });
  addBox(7.8, 0.2, 5.2, -5.5, -0.1, -13.2, matHospFloor, false);
  addBox(7.8, 0.2, 5.2, -5.5, 3.2, -13.2, matCeiling, false);
  addBox(7.8, 3.3, 0.3, -5.5, 1.6, -10.6, matHospWall, true);
  addBox(7.8, 3.3, 0.3, -5.5, 1.6, -15.8, matHospWall, true);
  addBox(0.3, 3.3, 5.4, -9.35, 1.6, -13.2, matHospWall, true);
  addBox(0.85, 0.72, 0.85, -4.6, 0.36, -11.6, matMetalRust, true, true, true);
  const fuseRedMesh = new THREE3.Mesh(
    new THREE3.CylinderGeometry(0.055, 0.055, 0.24, 14),
    new THREE3.MeshStandardMaterial({ color: 15091001, emissive: 12067352, emissiveIntensity: 1.5, metalness: 0.4, roughness: 0.3 })
  );
  fuseRedMesh.position.set(-4.6, 0.78, -11.6);
  fuseRedMesh.rotation.z = Math.PI / 2;
  scene.add(fuseRedMesh);
  interactables.push({
    id: "pickup_fuse_red",
    mesh: fuseRedMesh,
    label: "\u0628\u0631\u062F\u0627\u0634\u062A\u0646 \u0641\u06CC\u0648\u0632 \u0633\u0631\u062E",
    interactionType: "pickup",
    enabled: () => !callbacks.getFlags().hasRedFuse,
    onInteract: () => {
      callbacks.getFlags().hasRedFuse = true;
      fuseRedMesh.visible = false;
      callbacks.play2D("switch_click", 0.8);
      callbacks.showToast("\u0641\u06CC\u0648\u0632 \u0633\u0631\u062E \u0628\u0631\u062F\u0627\u0634\u062A\u0647 \u0634\u062F.");
      callbacks.onFlagsChanged();
    }
  });
  addBox(0.25, 3.3, 1.8, -5.8, 1.6, -11.5, matHospWall, true);
  addBox(0.25, 3.3, 1.8, -5.8, 1.6, -14.9, matHospWall, true);
  const secretPanelMesh = addBox(
    0.16,
    2.4,
    1.65,
    -5.8,
    1.2,
    -13.2,
    matMetalRust,
    true,
    true,
    true,
    () => !callbacks.getFlags().secretRoomOpened
  );
  interactables.push({
    id: "secret_panel",
    mesh: secretPanelMesh,
    label: "\u06A9\u0646\u0627\u0631 \u0632\u062F\u0646 \u067E\u0646\u0644 \u0641\u0644\u0632\u06CC \u0644\u0642",
    interactionType: "door",
    enabled: () => !callbacks.getFlags().secretRoomOpened,
    onInteract: () => {
      callbacks.getFlags().secretRoomOpened = true;
      callbacks.getFlags().secretFound = true;
      secretPanelMesh.position.set(-6.4, 1.2, -14.5);
      secretPanelMesh.rotation.y = 0.65;
      callbacks.playSpatial("door_unlock", secretPanelMesh.position, "[\u0627\u062A\u0627\u0642 \u067E\u0646\u0647\u0627\u0646 \u0646\u06AF\u0647\u0628\u0627\u0646 \u06A9\u0634\u0641 \u0634\u062F!]");
      callbacks.showToast("\u0627\u062A\u0627\u0642 \u067E\u0646\u0647\u0627\u0646 \u06A9\u0634\u0641 \u0634\u062F!");
      callbacks.onFlagsChanged();
    }
  });
  addBox(0.9, 0.82, 1.3, -8.2, 0.41, -13.2, matMetalRust, true, true, true);
  addNote("note_secret", -8.1, 0.84, -13.2, Math.PI / 2, -Math.PI / 2);
  addBox(1.05, 3.3, 0.35, -1.12, 1.6, -28, matConcrete, true);
  addBox(1.05, 3.3, 0.35, 1.12, 1.6, -28, matConcrete, true);
  addBox(1.3, 0.9, 0.35, 0, 2.8, -28, matConcrete, false);
  const ch1ExitDoorPivot = new THREE3.Group();
  ch1ExitDoorPivot.position.set(-0.58, 0, -28);
  const ch1ExitMesh = prepGltf(doorGltf.scene, true, true);
  ch1ExitDoorPivot.add(ch1ExitMesh);
  scene.add(ch1ExitDoorPivot);
  colliders.push({
    minX: -0.65,
    maxX: 0.65,
    minY: 0,
    maxY: 2.5,
    minZ: -28.25,
    maxZ: -27.75,
    active: () => !callbacks.getFlags().symbolLockSolved
  });
  const keypadPanel = new THREE3.Mesh(
    new THREE3.BoxGeometry(0.32, 0.42, 0.08),
    new THREE3.MeshStandardMaterial({ color: 2503222, emissive: 3894886, emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.3 })
  );
  keypadPanel.position.set(0.95, 1.45, -27.78);
  scene.add(keypadPanel);
  interactables.push({
    id: "ch1_symbol_lock",
    mesh: keypadPanel,
    label: "\u0642\u0641\u0644 \u0646\u0645\u0627\u062F\u06CC\u0646 \u062E\u0631\u0648\u062C\u06CC",
    interactionType: "switch",
    getLabel: () => {
      const f = callbacks.getFlags();
      if (f.symbolLockSolved) return "\u062F\u0631 \u062E\u0631\u0648\u062C\u06CC \u0628\u0627\u0632 \u0627\u0633\u062A";
      if (!f.fuseBoxPowered) return "\u0642\u0641\u0644 \u0646\u0645\u0627\u062F\u06CC\u0646 (\u0628\u0631\u0642 \u0642\u0637\u0639 \u0627\u0633\u062A \u2014 \u062C\u0639\u0628\u0647 \u0641\u06CC\u0648\u0632 \u0631\u0627 \u0641\u0639\u0627\u0644 \u06A9\u0646)";
      return "\u0648\u0627\u0631\u062F \u06A9\u0631\u062F\u0646 \u0631\u0645\u0632 \u0646\u0645\u0627\u062F\u06CC\u0646 \u062E\u0631\u0648\u062C\u06CC";
    },
    enabled: () => !callbacks.getFlags().symbolLockSolved,
    onInteract: () => {
      const f = callbacks.getFlags();
      if (!f.fuseBoxPowered) {
        callbacks.play2D("switch_click", 0.4);
        callbacks.showToast("\u0628\u0631\u0642 \u0627\u06CC\u0646 \u0642\u0641\u0644 \u0642\u0637\u0639 \u0627\u0633\u062A. \u0627\u0648\u0644 \u0647\u0631 \u062F\u0648 \u0641\u06CC\u0648\u0632 \u0631\u0627 \u062F\u0631 \u0627\u062A\u0627\u0642 \u0628\u0627\u06CC\u06AF\u0627\u0646\u06CC \u062C\u0627\u06AF\u0630\u0627\u0631\u06CC \u06A9\u0646\u06CC\u062F.");
        return;
      }
      callbacks.openKeypad();
    }
  });
  addBox(0.5, 34, 34, -12, -5, -45, matConcrete, true);
  addBox(0.5, 34, 34, 12, -5, -45, matConcrete, true);
  addBox(24, 34, 0.5, 0, -5, -28.25, matConcrete, false);
  addBox(24, 0.5, 34, 0, 11.5, -45, matCeiling, false);
  addBox(24, 0.5, 34, 0, -20, -45, matConcrete, false);
  for (const px of [-8.5, 8.5]) {
    for (const pz of [-34, -44, -54]) {
      addBox(1.4, 32, 1.4, px, -5, pz, matConcrete, false);
    }
  }
  addBox(4.4, 0.25, 34.4, 0, -0.125, -45, matMetalRust, false);
  addBox(15.2, 0.25, 15.2, 0, -0.125, -41.5, matMetalRust, false);
  const addRailing = (x, z, w, d) => {
    const topRail = new THREE3.Mesh(new THREE3.BoxGeometry(w, 0.06, d), matMetalRust);
    topRail.position.set(x, 1.02, z);
    scene.add(topRail);
    const midRail = new THREE3.Mesh(new THREE3.BoxGeometry(w, 0.04, d), matMetalRust);
    midRail.position.set(x, 0.55, z);
    scene.add(midRail);
    colliders.push({
      minX: x - Math.max(w / 2, 0.12),
      maxX: x + Math.max(w / 2, 0.12),
      minY: 0,
      maxY: 2.5,
      minZ: z - Math.max(d / 2, 0.12),
      maxZ: z + Math.max(d / 2, 0.12)
    });
  };
  addRailing(-2.15, -31, 0.08, 6);
  addRailing(2.15, -31, 0.08, 6);
  addRailing(-4.85, -34, 5.4, 0.08);
  addRailing(4.85, -34, 5.4, 0.08);
  addRailing(-7.5, -41.5, 0.08, 15);
  addRailing(7.5, -41.5, 0.08, 15);
  addRailing(-4.85, -49, 5.4, 0.08);
  addRailing(4.85, -49, 5.4, 0.08);
  addRailing(-2.15, -55.5, 0.08, 13);
  addRailing(2.15, -55.5, 0.08, 13);
  addBox(0.55, 1, 0.45, 1.65, 0.5, -31.5, matMetalRust, true);
  addNote("note_abyss", 1.65, 1.02, -31.5, -0.35, -Math.PI / 2);
  const silGeo = new THREE3.PlaneGeometry(0.95, 2.25);
  const silMat = new THREE3.MeshBasicMaterial({
    color: 329481,
    transparent: true,
    opacity: 0.72,
    side: THREE3.DoubleSide,
    depthWrite: false
  });
  const abyssSilhouette = new THREE3.Mesh(silGeo, silMat);
  abyssSilhouette.position.set(0, 1.15, -54);
  scene.add(abyssSilhouette);
  const peripheralShadow = new THREE3.Mesh(
    new THREE3.PlaneGeometry(0.85, 2.1),
    new THREE3.MeshBasicMaterial({ color: 263431, transparent: true, opacity: 0, side: THREE3.DoubleSide, depthWrite: false })
  );
  peripheralShadow.visible = false;
  scene.add(peripheralShadow);
  const emitterPed = addBox(0.55, 1.45, 0.55, -6.2, 0.725, -36, matMetalRust, true);
  const emitterLens = new THREE3.Mesh(
    new THREE3.SphereGeometry(0.16, 14, 14),
    new THREE3.MeshStandardMaterial({ color: 9369541, emissive: 5173411, emissiveIntensity: 2.2 })
  );
  emitterLens.position.set(-5.9, 1.38, -36);
  scene.add(emitterLens);
  void emitterPed;
  const mirror1Obj = prepGltf(mirrorGltf.scene, true, true);
  mirror1Obj.position.set(0, 0, -36);
  scene.add(mirror1Obj);
  colliders.push({ minX: -0.45, maxX: 0.45, minY: 0, maxY: 1.8, minZ: -36.45, maxZ: -35.55 });
  const mirror2Obj = prepGltf(mirrorGltf.scene, true, true);
  mirror2Obj.position.set(0, 0, -46);
  scene.add(mirror2Obj);
  colliders.push({ minX: -0.45, maxX: 0.45, minY: 0, maxY: 1.8, minZ: -46.45, maxZ: -45.55 });
  addBox(0.55, 1.45, 0.55, 6.2, 0.725, -46, matMetalRust, true);
  const receiverCrystal = new THREE3.Mesh(
    new THREE3.OctahedronGeometry(0.24, 0),
    new THREE3.MeshStandardMaterial({ color: 3887704, emissive: 1716280, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.2 })
  );
  receiverCrystal.position.set(6.2, 1.65, -46);
  scene.add(receiverCrystal);
  const beamMat = new THREE3.MeshBasicMaterial({
    color: 7534010,
    transparent: true,
    opacity: 0.52,
    blending: THREE3.AdditiveBlending,
    depthWrite: false
  });
  const makeBeam = (len) => {
    const geo = new THREE3.CylinderGeometry(0.045, 0.045, len, 10);
    geo.rotateZ(Math.PI / 2);
    const m = new THREE3.Mesh(geo, beamMat);
    scene.add(m);
    return m;
  };
  const beam1 = makeBeam(6);
  beam1.position.set(-3, 1.38, -36);
  const beam2 = makeBeam(10);
  beam2.position.set(0, 1.38, -41);
  beam2.rotation.y = Math.PI / 2;
  const beam3 = makeBeam(6);
  beam3.position.set(3, 1.38, -46);
  const updateMirrorVisuals = (flags) => {
    mirror1Obj.rotation.y = flags.mirror1Step * Math.PI / 4;
    mirror2Obj.rotation.y = flags.mirror2Step * Math.PI / 4;
    const m1Aligned = flags.mirror1Step % 4 === 3;
    const m2Aligned = flags.mirror2Step % 4 === 3;
    const angle1 = flags.mirror1Step * Math.PI / 2;
    beam2.visible = true;
    beam2.position.set(Math.cos(angle1) * 4.5, 1.38, -36 + Math.sin(angle1) * 4.5);
    beam2.rotation.y = -angle1;
    if (m1Aligned) {
      beam2.position.set(0, 1.38, -41);
      beam2.rotation.y = Math.PI / 2;
    }
    beam3.visible = m1Aligned;
    if (m1Aligned) {
      if (m2Aligned) {
        beam3.position.set(3, 1.38, -46);
        beam3.rotation.y = 0;
      } else {
        const angle2 = flags.mirror2Step * Math.PI / 2;
        beam3.position.set(Math.cos(angle2) * 3, 1.38, -46 + Math.sin(angle2) * 3);
        beam3.rotation.y = -angle2;
      }
    }
    const solved = m1Aligned && m2Aligned;
    if (solved && !flags.lightPuzzleSolved) {
      flags.lightPuzzleSolved = true;
      callbacks.playSpatial("door_unlock", receiverCrystal.position, "[\u067E\u0631\u062A\u0648 \u0646\u0648\u0631 \u0628\u0647 \u06AF\u06CC\u0631\u0646\u062F\u0647 \u06A9\u0631\u06CC\u0633\u062A\u0627\u0644\u06CC \u0631\u0633\u06CC\u062F! \u0633\u0627\u0645\u0627\u0646\u0647 \u0627\u0648\u0644 \u0641\u0639\u0627\u0644 \u0634\u062F]");
      callbacks.showToast("\u067E\u0627\u0632\u0644 \u0628\u0627\u0632\u062A\u0627\u0628 \u0646\u0648\u0631 \u062D\u0644 \u0634\u062F!");
      callbacks.onFlagsChanged();
      if (flags.echoVentSolved) {
        callbacks.onChapterUnlocked(3);
      }
    }
    const rMat = receiverCrystal.material;
    rMat.emissive.setHex(flags.lightPuzzleSolved ? 5173411 : 1716280);
    rMat.emissiveIntensity = flags.lightPuzzleSolved ? 2.4 : 0.7;
  };
  interactables.push({
    id: "mirror_1",
    mesh: mirror1Obj,
    label: "\u0686\u0631\u062E\u0627\u0646\u062F\u0646 \u0622\u06CC\u0646\u0647 \u0627\u0648\u0644 (\u06F4\u06F5 \u062F\u0631\u062C\u0647)",
    interactionType: "mirror",
    enabled: () => !callbacks.getFlags().lightPuzzleSolved,
    onInteract: () => {
      const f = callbacks.getFlags();
      f.mirror1Step = (f.mirror1Step + 1) % 8;
      callbacks.playSpatial("switch_click", mirror1Obj.position);
      updateMirrorVisuals(f);
      callbacks.onFlagsChanged();
    }
  });
  interactables.push({
    id: "mirror_2",
    mesh: mirror2Obj,
    label: "\u0686\u0631\u062E\u0627\u0646\u062F\u0646 \u0622\u06CC\u0646\u0647 \u062F\u0648\u0645 (\u06F4\u06F5 \u062F\u0631\u062C\u0647)",
    interactionType: "mirror",
    enabled: () => !callbacks.getFlags().lightPuzzleSolved,
    onInteract: () => {
      const f = callbacks.getFlags();
      f.mirror2Step = (f.mirror2Step + 1) % 8;
      callbacks.playSpatial("switch_click", mirror2Obj.position);
      updateMirrorVisuals(f);
      callbacks.onFlagsChanged();
    }
  });
  const ventPositions = [
    new THREE3.Vector3(-7.1, 1.5, -42),
    // 0: Left
    new THREE3.Vector3(0, 1.5, -59.5),
    // 1: Ahead near gate
    new THREE3.Vector3(7.1, 1.5, -39)
    // 2: Right (default true vent)
  ];
  const ventNames = ["\u062F\u0631\u06CC\u0686\u0647 \u062A\u0647\u0648\u06CC\u0647 \u0633\u0645\u062A \u0686\u067E", "\u062F\u0631\u06CC\u0686\u0647 \u062A\u0647\u0648\u06CC\u0647 \u0627\u0646\u062A\u0647\u0627\u06CC \u067E\u0644", "\u062F\u0631\u06CC\u0686\u0647 \u062A\u0647\u0648\u06CC\u0647 \u0633\u0645\u062A \u0631\u0627\u0633\u062A"];
  const ventLamps = [];
  ventPositions.forEach((vp, idx) => {
    const grate = addBox(0.32, 0.9, 0.9, vp.x, vp.y, vp.z, matMetalRust, false);
    if (idx === 1) grate.rotation.y = Math.PI / 2;
    const lamp = new THREE3.Mesh(
      new THREE3.SphereGeometry(0.09, 12, 12),
      new THREE3.MeshStandardMaterial({ color: 9349282, emissive: 3891304, emissiveIntensity: 1 })
    );
    lamp.position.set(vp.x, vp.y + 0.62, vp.z);
    scene.add(lamp);
    ventLamps.push(lamp);
    interactables.push({
      id: `echo_vent_${idx}`,
      mesh: grate,
      label: `\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC ${ventNames[idx]}`,
      interactionType: "switch",
      enabled: () => !callbacks.getFlags().echoVentSolved,
      onInteract: () => {
        const f = callbacks.getFlags();
        if (idx === f.trueVentIndex) {
          f.echoVentSolved = true;
          lamp.material.emissive.setHex(5173411);
          callbacks.playSpatial("door_unlock", vp, "[\u0645\u0646\u0628\u0639 \u0648\u0627\u0642\u0639\u06CC \u067E\u0698\u0648\u0627\u06A9 \u0634\u0646\u0627\u0633\u0627\u06CC\u06CC \u0634\u062F! \u0642\u0641\u0644 \u0635\u0648\u062A\u06CC \u0628\u0627\u0632 \u0634\u062F]");
          callbacks.showToast("\u067E\u0627\u0632\u0644 \u067E\u0698\u0648\u0627\u06A9 \u0635\u0648\u062A\u06CC \u062D\u0644 \u0634\u062F!");
          callbacks.onFlagsChanged();
          if (f.lightPuzzleSolved) {
            callbacks.onChapterUnlocked(3);
          }
        } else {
          callbacks.playSpatial("pipe_creak", vp, "[\u0627\u06CC\u0646 \u062F\u0631\u06CC\u0686\u0647 \u0641\u0642\u0637 \u067E\u0698\u0648\u0627\u06A9 \u06A9\u0627\u0630\u0628 \u062F\u0627\u0631\u062F... \u062F\u0648\u0628\u0627\u0631\u0647 \u06AF\u0648\u0634 \u0628\u062F\u0647]", true);
          callbacks.showToast("\u0627\u06CC\u0646 \u062F\u0631\u06CC\u0686\u0647 \u062F\u0631\u0633\u062A \u0646\u0628\u0648\u062F. \u0628\u0647 \u062C\u0647\u062A \u062F\u0642\u06CC\u0642 \u0635\u062F\u0627\u06CC \u0632\u0646\u06AF\u0648\u0644\u0647 \u06AF\u0648\u0634 \u0628\u062F\u0647.");
        }
      }
    });
  });
  addBox(10.8, 12, 0.45, -6.6, 5.5, -62, matConcrete, true);
  addBox(10.8, 12, 0.45, 6.6, 5.5, -62, matConcrete, true);
  addBox(2.8, 9.2, 0.45, 0, 7.1, -62, matConcrete, false);
  const ch2ExitDoorPivot = new THREE3.Group();
  ch2ExitDoorPivot.position.set(-0.58, 0, -62);
  const ch2ExitMesh = prepGltf(doorGltf.scene, true, true);
  ch2ExitDoorPivot.add(ch2ExitMesh);
  scene.add(ch2ExitDoorPivot);
  colliders.push({
    minX: -1.2,
    maxX: 1.2,
    minY: 0,
    maxY: 2.6,
    minZ: -62.35,
    maxZ: -61.65,
    active: () => !(callbacks.getFlags().lightPuzzleSolved && callbacks.getFlags().echoVentSolved)
  });
  addBox(13.2, 0.25, 34.4, 0, -1.32, -79, matTunnelWet, false);
  addBox(13.2, 0.25, 34.4, 0, 4.1, -79, matCeiling, false);
  addBox(0.4, 5.6, 34.4, -6.6, 1.4, -79, matTunnelWet, true);
  addBox(0.4, 5.6, 34.4, 6.6, 1.4, -79, matTunnelWet, true);
  for (const cz of [-72, -80, -88]) {
    addBox(0.85, 5.4, 0.85, -4.4, 1.4, cz, matConcrete, true);
    addBox(0.85, 5.4, 0.85, 4.4, 1.4, cz, matConcrete, true);
    addPipe(0, 3.6, cz, 12.6, Math.PI / 2, 0, 0.16);
  }
  addCeilingLamp(0, 3.92, -70, matLampRed);
  addCeilingLamp(0, 3.92, -82, matLampWarm);
  addCeilingLamp(0, 3.92, -92, matLampRed);
  const waterMaterial = makeWaterShader();
  const waterGeo = new THREE3.PlaneGeometry(13, 31, 44, 64);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE3.Mesh(waterGeo, waterMaterial);
  waterMesh.position.set(0, -0.68, -80.5);
  scene.add(waterMesh);
  const underwaterShapes = [];
  const subMat = new THREE3.MeshStandardMaterial({ color: 329995, roughness: 0.9, metalness: 0.1 });
  for (let i = 0; i < 3; i++) {
    const s = new THREE3.Mesh(new THREE3.CapsuleGeometry(0.32, 1.8, 6, 12), subMat);
    s.rotation.x = Math.PI / 2;
    s.position.set((i - 1) * 2.5, -1.02, -76 - i * 5);
    scene.add(s);
    underwaterShapes.push(s);
  }
  addBox(0.75, 1.15, 0.65, -2.2, -0.62, -67.5, matConcrete, true);
  addNote("note_pump", -2.2, -0.02, -67.5, 0.3, -Math.PI / 2);
  const valveDefs = [
    { id: "blue", label: "\u0634\u06CC\u0631 \u0641\u0634\u0627\u0631 \u0622\u0628\u06CC", pos: [-6.15, 0.35, -75], rotY: Math.PI / 2, color: 3903210 },
    { id: "red", label: "\u0634\u06CC\u0631 \u0641\u0634\u0627\u0631 \u0642\u0631\u0645\u0632", pos: [0, 0.35, -80], rotY: 0, color: 15091001 },
    { id: "yellow", label: "\u0634\u06CC\u0631 \u0641\u0634\u0627\u0631 \u0632\u0631\u062F", pos: [6.15, 0.35, -85], rotY: -Math.PI / 2, color: 15254855 }
  ];
  const valveMeshes = {};
  addBox(0.45, 2.2, 0.45, 0, -0.2, -80.25, matMetalRust, true);
  for (const vd of valveDefs) {
    const vObj = prepGltf(valveGltf.scene, true, true);
    vObj.position.set(vd.pos[0], vd.pos[1], vd.pos[2]);
    vObj.rotation.y = vd.rotY;
    scene.add(vObj);
    valveMeshes[vd.id] = vObj;
    const badge = new THREE3.Mesh(
      new THREE3.SphereGeometry(0.11, 12, 12),
      new THREE3.MeshStandardMaterial({ color: vd.color, emissive: vd.color, emissiveIntensity: 1.5 })
    );
    badge.position.set(vd.pos[0], vd.pos[1] + 0.55, vd.pos[2]);
    scene.add(badge);
    interactables.push({
      id: `valve_${vd.id}`,
      mesh: vObj,
      label: `\u0686\u0631\u062E\u0627\u0646\u062F\u0646 ${vd.label}`,
      interactionType: "valve",
      enabled: () => !callbacks.getFlags().waterDrained,
      onInteract: () => {
        const f = callbacks.getFlags();
        const expected = ["blue", "red", "yellow"];
        const step = f.valvesTurned.length;
        vObj.rotation.z += Math.PI * 0.75;
        callbacks.playSpatial("valve_turn", vObj.position);
        if (vd.id === expected[step]) {
          f.valvesTurned.push(vd.id);
          if (f.valvesTurned.length === 3) {
            f.waterDrained = true;
            f.finalDoorOpen = true;
            callbacks.playSpatial("door_unlock", new THREE3.Vector3(0, 0.2, -95), "[\u0622\u0628 \u062A\u0648\u0646\u0644 \u062A\u062E\u0644\u06CC\u0647 \u0634\u062F! \u062F\u0631\u0650 \u062E\u0631\u0648\u062C \u0646\u0647\u0627\u06CC\u06CC \u0628\u0627\u0632 \u0634\u062F!]");
            callbacks.showToast("\u0622\u0628 \u062A\u062E\u0644\u06CC\u0647 \u0634\u062F! \u0628\u0647 \u0633\u0645\u062A \u062F\u0631 \u062E\u0631\u0648\u062C \u0646\u0647\u0627\u06CC\u06CC \u0628\u0631\u0648\u06CC\u062F.");
          } else {
            callbacks.showToast(`${vd.label} \u062F\u0631 \u062C\u0627\u06CC \u062F\u0631\u0633\u062A \u0642\u0641\u0644 \u0634\u062F (${f.valvesTurned.length} \u0627\u0632 \u06F3).`);
          }
        } else {
          f.valvesTurned = [];
          callbacks.playSpatial("pipe_creak", vObj.position, "[\u0641\u0634\u0627\u0631 \u0628\u0631\u06AF\u0634\u062A! \u062A\u0631\u062A\u06CC\u0628 \u0634\u06CC\u0631\u0647\u0627 \u0627\u0634\u062A\u0628\u0627\u0647 \u0628\u0648\u062F \u2014 \u062F\u0648\u0628\u0627\u0631\u0647 \u0627\u0632 \u0622\u0628\u06CC \u0634\u0631\u0648\u0639 \u06A9\u0646]");
          callbacks.showToast("\u062A\u0631\u062A\u06CC\u0628 \u0627\u0634\u062A\u0628\u0627\u0647 \u0628\u0648\u062F! \u062A\u0631\u062A\u06CC\u0628 \u062F\u0631\u0633\u062A: \u0622\u0628\u06CC \u2190 \u0642\u0631\u0645\u0632 \u2190 \u0632\u0631\u062F.");
        }
        callbacks.onFlagsChanged();
      }
    });
  }
  const overrideBox = new THREE3.Mesh(
    new THREE3.BoxGeometry(0.32, 0.44, 0.14),
    new THREE3.MeshStandardMaterial({ color: 3885133, emissive: 14256683, emissiveIntensity: 1.1, metalness: 0.6, roughness: 0.35 })
  );
  overrideBox.position.set(-4.4, 0.45, -87.52);
  scene.add(overrideBox);
  interactables.push({
    id: "pump_override",
    mesh: overrideBox,
    label: "\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC \u06A9\u0644\u06CC\u062F \u062A\u062E\u0644\u06CC\u0647 \u0627\u0636\u0637\u0631\u0627\u0631\u06CC \u067E\u0645\u067E (\u0645\u0633\u06CC\u0631 \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646)",
    interactionType: "switch",
    enabled: () => !callbacks.getFlags().waterDrained,
    onInteract: () => {
      const f = callbacks.getFlags();
      f.pumpOverrideUsed = true;
      f.waterDrained = true;
      f.finalDoorOpen = true;
      callbacks.playSpatial("door_unlock", overrideBox.position, "[\u062A\u062E\u0644\u06CC\u0647 \u0627\u0636\u0637\u0631\u0627\u0631\u06CC \u0641\u0639\u0627\u0644 \u0634\u062F! \u062F\u0631\u0650 \u062E\u0631\u0648\u062C \u0646\u0647\u0627\u06CC\u06CC \u0628\u0627\u0632 \u0634\u062F]");
      callbacks.showToast("\u067E\u0645\u067E \u0627\u0636\u0637\u0631\u0627\u0631\u06CC \u0641\u0639\u0627\u0644 \u0634\u062F! \u0622\u0628 \u062A\u062E\u0644\u06CC\u0647 \u0648 \u062F\u0631 \u062E\u0631\u0648\u062C \u0628\u0627\u0632 \u0634\u062F.");
      callbacks.onFlagsChanged();
    }
  });
  addBox(5.8, 5.6, 0.45, -3.6, 1.4, -95.8, matConcrete, true);
  addBox(5.8, 5.6, 0.45, 3.6, 1.4, -95.8, matConcrete, true);
  addBox(1.8, 3, 0.45, 0, 2.7, -95.8, matConcrete, false);
  const ch3ExitDoorPivot = new THREE3.Group();
  ch3ExitDoorPivot.position.set(-0.58, -1.2, -95.8);
  const ch3ExitMesh = prepGltf(doorGltf.scene, true, true);
  ch3ExitDoorPivot.add(ch3ExitMesh);
  scene.add(ch3ExitDoorPivot);
  const exitGlow = new THREE3.Mesh(
    new THREE3.PlaneGeometry(1.5, 2.6),
    new THREE3.MeshBasicMaterial({ color: 15267309 })
  );
  exitGlow.position.set(0, 0.05, -96.2);
  scene.add(exitGlow);
  interactables.push({
    id: "final_exit",
    mesh: ch3ExitMesh,
    label: "\u062E\u0631\u0648\u062C \u0627\u0632 \u0632\u06CC\u0631\u0632\u0645\u06CC\u0646 \u062A\u0627\u0631\u06CC\u06A9",
    interactionType: "door",
    getLabel: () => callbacks.getFlags().finalDoorOpen ? "\u062E\u0631\u0648\u062C \u0627\u0632 \u0645\u062C\u0645\u0648\u0639\u0647 (\u067E\u0627\u06CC\u0627\u0646 \u0628\u0627\u0632\u06CC)" : "\u062F\u0631\u0650 \u062E\u0631\u0648\u062C \u0632\u06CC\u0631 \u0641\u0634\u0627\u0631 \u0622\u0628 \u0642\u0641\u0644 \u0627\u0633\u062A",
    enabled: () => true,
    onInteract: () => {
      if (!callbacks.getFlags().finalDoorOpen) {
        callbacks.play2D("switch_click", 0.45);
        callbacks.showToast("\u062F\u0631\u0650 \u062E\u0631\u0648\u062C \u0642\u0641\u0644 \u0627\u0633\u062A. \u0627\u0648\u0644 \u0622\u0628 \u0627\u06CC\u0633\u062A\u06AF\u0627\u0647 \u067E\u0645\u067E\u0627\u0698 \u0631\u0627 \u062A\u062E\u0644\u06CC\u0647 \u06A9\u0646\u06CC\u062F.");
        return;
      }
      callbacks.onVictory();
    }
  });
  const pCount = 420;
  const pPositions = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPositions[i * 3] = (Math.random() - 0.5) * 16;
    pPositions[i * 3 + 1] = Math.random() * 4.2 - 1;
    pPositions[i * 3 + 2] = -Math.random() * 96;
  }
  const dustGeo = new THREE3.BufferGeometry();
  dustGeo.setAttribute("position", new THREE3.BufferAttribute(pPositions, 3));
  const dustMat = new THREE3.PointsMaterial({
    color: 10928057,
    size: 0.045,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  });
  const dustParticles = new THREE3.Points(dustGeo, dustMat);
  scene.add(dustParticles);
  updateMirrorVisuals(callbacks.getFlags());
  const refs = {
    allTextures,
    colliders,
    interactables,
    dustParticles,
    waterMesh,
    waterMaterial,
    flashlightViewmodel,
    illusionDoorPivot,
    ch1ExitDoorPivot,
    secretPanelMesh,
    shiftingBed,
    abyssSilhouette,
    peripheralShadow,
    mirror1Obj,
    mirror2Obj,
    beam1,
    beam2,
    beam3,
    receiverCrystal,
    ch2ExitDoorPivot,
    ventPositions,
    ventLamps,
    valveMeshes,
    ch3ExitDoorPivot,
    ch3WaterTargetY: -0.68,
    focalLights,
    fuseBlueMesh,
    fuseRedMesh,
    fuseBoxLamp,
    underwaterShapes,
    updateWorld: (dt, time, flags, playerPos, chapter) => {
      waterMaterial.uniforms.uTime.value = time;
      const targetWaterY = flags.waterDrained ? -1.19 : -0.68;
      waterMesh.position.y = THREE3.MathUtils.lerp(waterMesh.position.y, targetWaterY, dt * 1.4);
      for (let i = 0; i < underwaterShapes.length; i++) {
        const s = underwaterShapes[i];
        s.position.x = Math.sin(time * 0.45 + i * 2.1) * 3.6;
        s.rotation.y = Math.cos(time * 0.45 + i * 2.1) * 0.6;
      }
      const illTarget = flags.illusionDoorSlammed ? illusionDoorReopened ? 1.42 : 0 : 0.65;
      illusionDoorPivot.rotation.y = THREE3.MathUtils.lerp(
        illusionDoorPivot.rotation.y,
        illTarget,
        flags.illusionDoorSlammed && !illusionDoorReopened ? dt * 14 : dt * 4
      );
      const ch1Target = flags.symbolLockSolved ? 1.45 : 0;
      ch1ExitDoorPivot.rotation.y = THREE3.MathUtils.lerp(ch1ExitDoorPivot.rotation.y, ch1Target, dt * 3.5);
      const ch2Target = flags.lightPuzzleSolved && flags.echoVentSolved ? 1.45 : 0;
      ch2ExitDoorPivot.rotation.y = THREE3.MathUtils.lerp(ch2ExitDoorPivot.rotation.y, ch2Target, dt * 3.5);
      const ch3Target = flags.finalDoorOpen ? 1.45 : 0;
      ch3ExitDoorPivot.rotation.y = THREE3.MathUtils.lerp(ch3ExitDoorPivot.rotation.y, ch3Target, dt * 3.5);
      receiverCrystal.rotation.y += dt * 0.9;
      fuseBlueMesh.visible = !flags.hasBlueFuse;
      fuseRedMesh.visible = !flags.hasRedFuse;
      if (flags.fuseBoxPowered) {
        const m = fuseBoxLamp.material;
        m.color.setHex(5173402);
        m.emissive.setHex(2875514);
      }
      mirror1Obj.rotation.y = flags.mirror1Step * Math.PI / 4;
      mirror2Obj.rotation.y = flags.mirror2Step * Math.PI / 4;
      dustParticles.position.y = Math.sin(time * 0.25) * 0.18;
      if (chapter === 1) {
        focalLights[0].position.set(0, 2.7, -5.5);
        focalLights[0].color.setHex(10215620);
        focalLights[0].intensity = 2.8 + Math.sin(time * 9.3) * 0.25;
        focalLights[1].position.set(5.2, 2.6, -14.5);
        focalLights[1].color.setHex(14464134);
        focalLights[1].intensity = flags.fuseBoxPowered ? 3.8 : 2.2;
        focalLights[2].position.set(0, 2.6, -24.5);
        focalLights[2].color.setHex(flags.symbolLockSolved ? 7270573 : 14241339);
        focalLights[2].intensity = 2.6;
      } else if (chapter === 2) {
        focalLights[0].position.set(-4.5, 2.8, -36);
        focalLights[0].color.setHex(8057022);
        focalLights[0].intensity = 4.2;
        focalLights[1].position.set(4.5, 2.8, -46);
        focalLights[1].color.setHex(flags.lightPuzzleSolved ? 6484656 : 7773892);
        focalLights[1].intensity = 3.8;
        focalLights[2].position.set(0, 2.8, -59);
        focalLights[2].color.setHex(flags.echoVentSolved ? 7270573 : 12869195);
        focalLights[2].intensity = 3.4;
      } else {
        focalLights[0].position.set(0, 3.2, -70);
        focalLights[0].color.setHex(14245962);
        focalLights[0].intensity = 3.8;
        focalLights[1].position.set(0, 3.2, -82);
        focalLights[1].color.setHex(7321804);
        focalLights[1].intensity = 4.2;
        focalLights[2].position.set(0, 2.2, -93);
        focalLights[2].color.setHex(flags.finalDoorOpen ? 12776925 : 14238512);
        focalLights[2].intensity = 4.5;
      }
      void playerPos;
    }
  };
  return refs;
}

// src/horror.ts
import * as THREE4 from "three";
var PsychologicalHorrorDirector = class {
  tension = 0.15;
  flashlightFlicker = 1;
  audio;
  stalkerActive = false;
  stalkerStepsLeft = 0;
  stalkerStepTimer = 0;
  stalkerOriginYaw = 0;
  stalkerCooldown = 9;
  whisperCooldown = 14;
  breathCooldown = 21;
  ambientCreakCooldown = 8;
  silenceTimer = 0;
  peripheralTimer = 0;
  peripheralSide = 1;
  silhouetteVanishing = false;
  silhouetteAlpha = 0.72;
  heartbeatTimer = 0;
  tmpDir = new THREE4.Vector3();
  tmpToObj = new THREE4.Vector3();
  constructor(audio) {
    this.audio = audio;
  }
  reset() {
    this.tension = 0.15;
    this.flashlightFlicker = 1;
    this.stalkerActive = false;
    this.stalkerStepsLeft = 0;
    this.stalkerCooldown = 8;
    this.whisperCooldown = 13;
    this.breathCooldown = 20;
    this.silhouetteVanishing = false;
    this.silhouetteAlpha = 0.72;
  }
  update(dt, camera, playerPos, playerYaw, isMoving, chapter, flags, world, onSubtitle, reactions) {
    const baseTension = chapter === 1 ? 0.22 : chapter === 2 ? 0.34 : 0.38;
    this.tension = THREE4.MathUtils.lerp(this.tension, baseTension, dt * 0.35);
    if (!flags.illusionDoorSlammed && world.illusionDoorPivot) {
      const dist = playerPos.distanceTo(world.illusionDoorPivot.position);
      if (dist < 6.4 && playerPos.z < -9.5) {
        flags.illusionDoorSlammed = true;
        this.tension = Math.min(1, this.tension + 0.55);
        reactions?.onFlinch?.(1);
        this.audio.playSpatial("door_slam", world.illusionDoorPivot.position, {
          volume: 0.95,
          refDistance: 2.5,
          subtitle: "[\u0635\u062F\u0627\u06CC \u06A9\u0648\u0628\u06CC\u062F\u0647 \u0634\u062F\u0646 \u0646\u0627\u06AF\u0647\u0627\u0646\u06CC \u062F\u0631!]",
          isHorrorSubtitle: true
        });
        setTimeout(() => {
          reactions?.onSelfTalk?.("slam");
        }, 650);
        setTimeout(() => {
          this.audio.playRelativeToCamera(camera, "whisper_door", "right", 0.45, {
            volume: 0.78,
            subtitle: "[\u0632\u0645\u0632\u0645\u0647 \u0646\u0632\u062F\u06CC\u06A9 \u06AF\u0648\u0634 \u0631\u0627\u0633\u062A: \xAB\u0627\u06CC\u0646 \u062F\u0631 \u0647\u06CC\u0686\u200C\u0648\u0642\u062A \u0628\u0627\u0632 \u0646\u0628\u0648\u062F...\xBB]"
          });
        }, 2800);
      }
    }
    if (!flags.corridorShifted && playerPos.z < -11.5 && world.shiftingBed) {
      camera.getWorldDirection(this.tmpDir);
      this.tmpToObj.copy(world.shiftingBed.position).sub(playerPos).normalize();
      if (this.tmpDir.dot(this.tmpToObj) < -0.15) {
        flags.corridorShifted = true;
        world.shiftingBed.position.set(0.15, 0, -8.8);
        world.shiftingBed.rotation.y = 0.55;
      }
    }
    if (chapter === 2 && world.abyssSilhouette && world.abyssSilhouette.visible) {
      const dist = playerPos.distanceTo(world.abyssSilhouette.position);
      camera.getWorldDirection(this.tmpDir);
      this.tmpToObj.copy(world.abyssSilhouette.position).sub(playerPos).normalize();
      const lookingAt = this.tmpDir.dot(this.tmpToObj) > 0.92;
      if (!this.silhouetteVanishing && (dist < 10.5 || dist < 17 && lookingAt)) {
        this.silhouetteVanishing = true;
        this.tension = Math.min(1, this.tension + 0.48);
        reactions?.onFlinch?.(0.65);
        this.audio.playRelativeToCamera(camera, "whisper_watch", "left", 0.5, {
          volume: 0.8,
          subtitle: "[\u0632\u0645\u0632\u0645\u0647 \u0627\u0632 \u062A\u0627\u0631\u06CC\u06A9\u06CC: \xAB\u0635\u062F\u0627\u06CC \u0642\u062F\u0645\u200C\u0647\u0627 \u0631\u0627 \u0645\u06CC\u200C\u0634\u0646\u0648\u06CC\u061F \u0647\u0646\u0648\u0632 \u0627\u06CC\u0646\u062C\u0627\u06CC\u06CC...\xBB]"
        });
      }
      if (this.silhouetteVanishing) {
        this.silhouetteAlpha = Math.max(0, this.silhouetteAlpha - dt * 1.15);
        const mat = world.abyssSilhouette.material;
        mat.opacity = this.silhouetteAlpha;
        if (this.silhouetteAlpha <= 0.01) {
          world.abyssSilhouette.visible = false;
        }
      }
    }
    if (this.stalkerActive) {
      let diff = playerYaw - this.stalkerOriginYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 1.08) {
        this.stalkerActive = false;
        this.stalkerStepsLeft = 0;
        this.audio.stopAllStalkerSounds();
        this.silenceTimer = 2.6;
        this.audio.setAmbientDuck(0.18);
        onSubtitle("[\u0635\u062F\u0627\u06CC \u0642\u062F\u0645\u200C\u0647\u0627 \u0628\u0647 \u0645\u062D\u0636 \u0628\u0631\u06AF\u0634\u062A\u0646\u062A \u0642\u0637\u0639 \u0634\u062F...]", true, 2.8);
        reactions?.onSelfTalk?.("footsteps");
        reactions?.onTurnedAround?.();
      } else {
        this.stalkerStepTimer -= dt;
        if (this.stalkerStepTimer <= 0) {
          if (this.stalkerStepsLeft > 0) {
            const stepDist = 1.4 + this.stalkerStepsLeft * 0.72;
            const stepSound = chapter === 3 ? "step_water" : chapter === 2 ? "step_metal" : "step_tile";
            if (this.stalkerStepsLeft === 4) {
              reactions?.onLookOverShoulder?.(Math.random() < 0.5 ? -1 : 1);
            }
            this.audio.playRelativeToCamera(camera, stepSound, "behind", stepDist, {
              volume: 0.85,
              rate: 0.86 + Math.random() * 0.08,
              isStalker: true,
              subtitle: this.stalkerStepsLeft === 4 ? "[\u0635\u062F\u0627\u06CC \u0642\u062F\u0645\u200C\u0647\u0627\u06CC \u0633\u0646\u06AF\u06CC\u0646 \u062F\u0631\u0633\u062A \u0627\u0632 \u067E\u0634\u062A \u0633\u0631\u062A...]" : void 0
            });
            this.stalkerStepsLeft--;
            this.stalkerStepTimer = 0.56;
            this.tension = Math.min(1, this.tension + 0.08);
          } else {
            this.stalkerActive = false;
          }
        }
      }
    } else {
      this.stalkerCooldown -= dt * (isMoving ? 1.25 : 0.85);
      if (this.stalkerCooldown <= 0) {
        this.stalkerActive = true;
        this.stalkerStepsLeft = 4;
        this.stalkerStepTimer = 0.1;
        this.stalkerOriginYaw = playerYaw;
        this.stalkerCooldown = 18 + Math.random() * 14;
      }
    }
    if (this.silenceTimer > 0) {
      this.silenceTimer -= dt;
      if (this.silenceTimer <= 0) {
        this.audio.setAmbientDuck(1);
      }
    }
    this.whisperCooldown -= dt;
    if (this.whisperCooldown <= 0) {
      const side = Math.random() < 0.5 ? "left" : "right";
      const sideFa = side === "left" ? "\u0686\u067E" : "\u0631\u0627\u0633\u062A";
      const clip = Math.random() < 0.5 ? "whisper_behind" : "whisper_watch";
      const subText = clip === "whisper_behind" ? `[\u0632\u0645\u0632\u0645\u0647 \u0646\u0632\u062F\u06CC\u06A9 \u06AF\u0648\u0634 ${sideFa}: \xAB\u0628\u0631\u0646\u06AF\u0631\u062F... \u0645\u0646 \u062F\u0631\u0633\u062A \u067E\u0634\u062A \u0633\u0631\u062A \u0647\u0633\u062A\u0645...\xBB]` : `[\u0632\u0645\u0632\u0645\u0647 \u0646\u0632\u062F\u06CC\u06A9 \u06AF\u0648\u0634 ${sideFa}: \xAB\u0635\u062F\u0627\u06CC \u0642\u062F\u0645\u200C\u0647\u0627 \u0631\u0627 \u0645\u06CC\u200C\u0634\u0646\u0648\u06CC\u061F \u0647\u0646\u0648\u0632 \u0627\u06CC\u0646\u062C\u0627\u06CC\u06CC...\xBB]`;
      reactions?.onFlinch?.(0.5);
      this.audio.playRelativeToCamera(camera, clip, side, 0.35, {
        volume: 0.72,
        subtitle: subText
      });
      this.tension = Math.min(1, this.tension + 0.25);
      this.whisperCooldown = 26 + Math.random() * 18;
    }
    this.breathCooldown -= dt;
    if (this.breathCooldown <= 0) {
      const side = Math.random() < 0.5 ? "left" : "right";
      const sideFa = side === "left" ? "\u0686\u067E" : "\u0631\u0627\u0633\u062A";
      this.audio.playRelativeToCamera(camera, "stalker_breath", side, 0.28, {
        volume: 0.62,
        subtitle: `[\u0635\u062F\u0627\u06CC \u0646\u0641\u0633 \u06A9\u0634\u06CC\u062F\u0646 \u0633\u0631\u062F \u0646\u0632\u062F\u06CC\u06A9 \u06AF\u0648\u0634 ${sideFa}]`
      });
      this.tension = Math.min(1, this.tension + 0.2);
      this.breathCooldown = 30 + Math.random() * 20;
    }
    this.ambientCreakCooldown -= dt;
    if (this.ambientCreakCooldown <= 0) {
      const key = chapter === 3 ? "water_drip" : Math.random() < 0.55 ? "pipe_creak" : "water_drip";
      const angle = Math.random() * Math.PI * 2;
      const dist = 5 + Math.random() * 8;
      const pos = new THREE4.Vector3(
        playerPos.x + Math.cos(angle) * dist,
        playerPos.y + (Math.random() * 2 - 0.5),
        playerPos.z + Math.sin(angle) * dist
      );
      this.audio.playSpatial(key, pos, {
        volume: key === "water_drip" ? 0.52 : 0.48,
        rate: 0.85 + Math.random() * 0.3
      });
      this.ambientCreakCooldown = 5.5 + Math.random() * 7.5;
    }
    if (world.peripheralShadow) {
      if (this.peripheralTimer > 0) {
        this.peripheralTimer -= dt;
        const progress = 1 - this.peripheralTimer / 0.55;
        world.peripheralShadow.visible = true;
        camera.getWorldDirection(this.tmpDir);
        const right = new THREE4.Vector3().crossVectors(this.tmpDir, THREE4.Object3D.DEFAULT_UP).normalize();
        const lateral = this.peripheralSide * (2.6 + progress * 2.2);
        world.peripheralShadow.position.copy(playerPos).addScaledVector(this.tmpDir, 4.8).addScaledVector(right, lateral);
        world.peripheralShadow.position.y = playerPos.y - 0.2;
        world.peripheralShadow.lookAt(playerPos.x, world.peripheralShadow.position.y, playerPos.z);
        world.peripheralShadow.material.opacity = Math.sin(progress * Math.PI) * 0.55;
        if (this.peripheralTimer <= 0) {
          world.peripheralShadow.visible = false;
        }
      } else if (this.tension > 0.45 && Math.random() < dt * 0.14) {
        this.peripheralTimer = 0.55;
        this.peripheralSide = Math.random() < 0.5 ? -1 : 1;
      }
    }
    if (this.tension > 0.55) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.audio.play2D("heartbeat", (this.tension - 0.45) * 0.85, 0.95 + this.tension * 0.25);
        this.heartbeatTimer = Math.max(0.55, 1.15 - this.tension * 0.5);
      }
    }
    if (this.tension > 0.42 && Math.random() < dt * (2.5 + this.tension * 5)) {
      this.flashlightFlicker = 0.25 + Math.random() * 0.75;
    } else {
      this.flashlightFlicker = THREE4.MathUtils.lerp(this.flashlightFlicker, 1, dt * 14);
    }
  }
};

// src/ui.ts
var DIAL_SYMBOLS = [
  { glyph: "\u263E", label: "\u0645\u0627\u0647" },
  { glyph: "\u25CE", label: "\u0686\u0634\u0645" },
  { glyph: "\uAA5C", label: "\u0645\u0627\u0631\u067E\u06CC\u0686" },
  { glyph: "\u26B7", label: "\u06A9\u0644\u06CC\u062F" }
];
var HorrorUI = class {
  callbacks;
  settings;
  screen = "title";
  returnFromSettings = "title";
  dialValues = [0, 0, 3];
  // Starts at Moon, Moon, Key -> Solution: [0, 1, 2] (Moon, Eye, Spiral)
  subtitleTimer = 0;
  toastTimer = 0;
  // DOM refs
  menuScreen = document.getElementById("menu-screen");
  pauseScreen = document.getElementById("pause-screen");
  settingsScreen = document.getElementById("settings-screen");
  noteScreen = document.getElementById("note-screen");
  keypadScreen = document.getElementById("keypad-screen");
  endingScreen = document.getElementById("ending-screen");
  hud = document.getElementById("hud");
  btnNewGame = document.getElementById("btn-new-game");
  btnContinue = document.getElementById("btn-continue");
  loadingStatus = document.getElementById("loading-status");
  hudChapter = document.getElementById("hud-chapter");
  hudObjective = document.getElementById("hud-objective");
  pauseChapterLabel = document.getElementById("pause-chapter-label");
  batteryFill = document.getElementById("battery-fill");
  crosshair = document.getElementById("crosshair");
  interactPrompt = document.getElementById("interact-prompt");
  interactLabel = document.getElementById("interact-label");
  subtitleBox = document.getElementById("subtitle-box");
  toastBox = document.getElementById("toast-box");
  inventoryBar = document.getElementById("inventory-bar");
  noteTitle = document.getElementById("note-title");
  noteBody = document.getElementById("note-body");
  keypadFeedback = document.getElementById("keypad-feedback");
  endingStats = document.getElementById("ending-stats");
  constructor(settings, callbacks) {
    this.settings = structuredClone(settings);
    this.callbacks = callbacks;
    this.bindEvents();
    this.syncSettingsToInputs();
    this.updateDialsDOM();
  }
  markReady(hasSave) {
    this.menuScreen.setAttribute("data-gate", "ready");
    this.btnNewGame.disabled = false;
    this.btnContinue.style.display = hasSave ? "block" : "none";
    this.loadingStatus.textContent = "";
  }
  setHasSave(hasSave) {
    this.btnContinue.style.display = hasSave ? "block" : "none";
  }
  getScreen() {
    return this.screen;
  }
  setScreen(next) {
    this.screen = next;
    this.menuScreen.classList.toggle("active", next === "title");
    this.pauseScreen.classList.toggle("active", next === "paused");
    this.settingsScreen.classList.toggle("active", next === "settings");
    this.noteScreen.classList.toggle("active", next === "note");
    this.keypadScreen.classList.toggle("active", next === "keypad");
    this.endingScreen.classList.toggle("active", next === "gameover");
    this.hud.classList.toggle("active", next === "playing");
    if (next === "cutscene") this.subtitleBox.classList.remove("visible");
    if (next === "playing") {
      setTouchControls({
        dpad: "wasd",
        a: { label: "\u062A\u0639\u0627\u0645\u0644", key: "KeyE" },
        b: { label: "\u0686\u0631\u0627\u063A", key: "KeyF" },
        x: { label: "\u062E\u0632\u06CC\u062F\u0646", key: "KeyC" },
        y: { label: "\u0645\u0646\u0648", key: "Escape" },
        look: (dx, dy) => this.callbacks.onTouchLook(dx, dy)
      });
    } else {
      setTouchControls(null);
    }
  }
  openSettings(from) {
    this.returnFromSettings = from;
    this.syncSettingsToInputs();
    this.setScreen("settings");
  }
  openNote(noteId) {
    const note = GAME_NOTES[noteId];
    if (!note) return;
    this.noteTitle.textContent = note.title;
    this.noteBody.textContent = note.body;
    this.setScreen("note");
  }
  openKeypad() {
    this.keypadFeedback.textContent = "";
    this.updateDialsDOM();
    this.setScreen("keypad");
  }
  showEnding(playTimeSec, flags) {
    const mins = Math.floor(playTimeSec / 60);
    const secs = Math.floor(playTimeSec % 60);
    this.endingStats.innerHTML = `
      \u0632\u0645\u0627\u0646 \u062A\u062C\u0631\u0628\u0647: ${toPersianDigits(mins)} \u062F\u0642\u06CC\u0642\u0647 \u0648 ${toPersianDigits(secs)} \u062B\u0627\u0646\u06CC\u0647<br/>
      \u06CC\u0627\u062F\u062F\u0627\u0634\u062A\u200C\u0647\u0627\u06CC \u062E\u0648\u0627\u0646\u062F\u0647\u200C\u0634\u062F\u0647: ${toPersianDigits(flags.notesRead.length)} \u0627\u0632 ${toPersianDigits(Object.keys(GAME_NOTES).length)}<br/>
      \u062A\u0639\u0648\u06CC\u0630\u0647\u0627\u06CC \u067E\u06CC\u062F\u0627 \u0634\u062F\u0647: ${toPersianDigits(flags.amulets.length)} \u0627\u0632 \u06F7<br/>
      \u0627\u062A\u0627\u0642 \u067E\u0646\u0647\u0627\u0646 \u0646\u06AF\u0647\u0628\u0627\u0646: ${flags.secretFound ? "\u06A9\u0634\u0641 \u0634\u062F \u2713" : "\u06A9\u0634\u0641 \u0646\u0634\u062F"}
    `;
    this.setScreen("gameover");
  }
  showSubtitle(text, isHorror = false, durationSec = 3.2) {
    if (!this.settings.accessibility.subtitles) return;
    this.subtitleBox.textContent = text;
    this.subtitleBox.classList.toggle("horror", isHorror);
    this.subtitleBox.classList.add("visible");
    this.subtitleTimer = durationSec;
  }
  showToast(text, durationSec = 2.8) {
    this.toastBox.textContent = text;
    this.toastBox.classList.add("visible");
    this.toastTimer = durationSec;
  }
  updateTimers(dt) {
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) {
        this.subtitleBox.classList.remove("visible");
      }
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastBox.classList.remove("visible");
      }
    }
  }
  updateHUD(chapter, flags, battery, interactLabel) {
    let chTitle = "\u0641\u0635\u0644 \u0627\u0648\u0644: \u062A\u0646\u06AF\u0646\u0627\u06CC \u0631\u0627\u0647\u0631\u0648 \u0648 \u0627\u062A\u0627\u0642 \u0628\u0627\u06CC\u06AF\u0627\u0646\u06CC";
    let obj = "\u0631\u0627\u0647\u0631\u0648 \u0631\u0627 \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646 \u0648 \u062F\u0648 \u0641\u06CC\u0648\u0632 (\u0622\u0628\u06CC \u0648 \u0633\u0631\u062E) \u0631\u0627 \u0628\u0631\u0627\u06CC \u062C\u0639\u0628\u0647 \u0628\u0631\u0642 \u0627\u062A\u0627\u0642 \u0628\u0627\u06CC\u06AF\u0627\u0646\u06CC \u0628\u06CC\u0627\u0628.";
    if (chapter === 1) {
      if (flags.symbolLockSolved) {
        obj = "\u062F\u0631\u0650 \u062E\u0631\u0648\u062C\u06CC \u0628\u0627\u0632 \u0634\u062F. \u0648\u0627\u0631\u062F \u0628\u062E\u0634 \u067E\u0644\u06A9\u0627\u0646 \u067E\u0631\u062A\u06AF\u0627\u0647 \u0634\u0648.";
      } else if (flags.fuseBoxPowered) {
        obj = "\u0628\u0631\u0642 \u0648\u0635\u0644 \u0634\u062F! \u0631\u0645\u0632 \u0646\u0645\u0627\u062F\u06CC\u0646 (\u0645\u0627\u0647 \u2190 \u0686\u0634\u0645 \u2190 \u0645\u0627\u0631\u067E\u06CC\u0686) \u0631\u0627 \u0631\u0648\u06CC \u0642\u0641\u0644 \u0627\u0646\u062A\u0647\u0627\u06CC \u0631\u0627\u0647\u0631\u0648 \u0648\u0627\u0631\u062F \u06A9\u0646.";
      } else if (flags.hasBlueFuse && flags.hasRedFuse) {
        obj = "\u0647\u0631 \u062F\u0648 \u0641\u06CC\u0648\u0632 \u0631\u0627 \u062F\u0627\u0631\u06CC. \u0628\u0647 \u0627\u062A\u0627\u0642 \u0628\u0627\u06CC\u06AF\u0627\u0646\u06CC \u0633\u0645\u062A \u0631\u0627\u0633\u062A \u0628\u0631\u06AF\u0631\u062F \u0648 \u0622\u0646\u200C\u0647\u0627 \u0631\u0627 \u062F\u0631 \u062C\u0639\u0628\u0647 \u0628\u0631\u0642 \u062C\u0627\u06AF\u0630\u0627\u0631\u06CC \u06A9\u0646.";
      }
    } else if (chapter === 2) {
      chTitle = "\u0641\u0635\u0644 \u062F\u0648\u0645: \u067E\u0644\u06A9\u0627\u0646 \u0628\u06CC\u200C\u0627\u0646\u062A\u0647\u0627 \u0648 \u067E\u0631\u062A\u06AF\u0627\u0647 \u062A\u0627\u0631\u06CC\u06A9";
      if (flags.lightPuzzleSolved && flags.echoVentSolved) {
        obj = "\u062F\u0631\u0648\u0627\u0632\u0647 \u0647\u06CC\u062F\u0631\u0648\u0644\u06CC\u06A9 \u0628\u0627\u0632 \u0634\u062F. \u0627\u0632 \u067E\u0644 \u0628\u06AF\u0630\u0631 \u0648 \u0648\u0627\u0631\u062F \u062A\u0648\u0646\u0644 \u063A\u0631\u0642\u0627\u0628 \u0634\u0648.";
      } else if (!flags.lightPuzzleSolved && !flags.echoVentSolved) {
        obj = "\u0622\u06CC\u0646\u0647\u200C\u0647\u0627 \u0631\u0627 \u0628\u0631\u0627\u06CC \u0631\u0633\u0627\u0646\u062F\u0646 \u067E\u0631\u062A\u0648 \u0646\u0648\u0631 \u062A\u0646\u0638\u06CC\u0645 \u06A9\u0646 \u0648 \u0645\u0646\u0628\u0639 \u0648\u0627\u0642\u0639\u06CC \u067E\u0698\u0648\u0627\u06A9 \u0632\u0646\u06AF\u0648\u0644\u0647 \u0631\u0627 \u0628\u06CC\u0627\u0628.";
      } else if (!flags.lightPuzzleSolved) {
        obj = "\u0622\u06CC\u0646\u0647\u200C\u0647\u0627\u06CC \u0631\u0648\u06CC \u067E\u0644 \u0631\u0627 \u0628\u0686\u0631\u062E\u0627\u0646 \u062A\u0627 \u067E\u0631\u062A\u0648 \u0633\u0628\u0632 \u0628\u0647 \u06AF\u06CC\u0631\u0646\u062F\u0647 \u06A9\u0631\u06CC\u0633\u062A\u0627\u0644\u06CC \u0633\u0645\u062A \u0631\u0627\u0633\u062A \u0628\u062A\u0627\u0628\u062F.";
      } else {
        obj = "\u0628\u0647 \u062C\u0647\u062A \u0635\u062F\u0627\u06CC \u0632\u0646\u06AF\u0648\u0644\u0647 \u06AF\u0648\u0634 \u0628\u062F\u0647 \u0648 \u062F\u0631\u06CC\u0686\u0647 \u062A\u0647\u0648\u06CC\u0647 \u0648\u0627\u0642\u0639\u06CC \u0631\u0627 \u0641\u0639\u0627\u0644 \u06A9\u0646.";
      }
    } else {
      chTitle = "\u0641\u0635\u0644 \u0633\u0648\u0645: \u062A\u0648\u0646\u0644 \u063A\u0631\u0642\u0627\u0628 \u0648 \u0627\u06CC\u0633\u062A\u06AF\u0627\u0647 \u067E\u0645\u067E\u0627\u0698";
      if (flags.finalDoorOpen) {
        obj = "\u0622\u0628 \u062A\u062E\u0644\u06CC\u0647 \u0634\u062F \u0648 \u062F\u0631\u0650 \u062E\u0631\u0648\u062C \u0646\u0647\u0627\u06CC\u06CC \u0628\u0627\u0632 \u0627\u0633\u062A. \u0628\u0647 \u0627\u0646\u062A\u0647\u0627\u06CC \u062A\u0648\u0646\u0644 \u0628\u0631\u0648!";
      } else {
        obj = "\u0634\u06CC\u0631\u0647\u0627\u06CC \u0641\u0634\u0627\u0631 \u0631\u0627 \u0628\u0647 \u062A\u0631\u062A\u06CC\u0628 (\u0622\u0628\u06CC \u2190 \u0642\u0631\u0645\u0632 \u2190 \u0632\u0631\u062F) \u0628\u0686\u0631\u062E\u0627\u0646 \u06CC\u0627 \u06A9\u0644\u06CC\u062F \u0627\u0636\u0637\u0631\u0627\u0631\u06CC \u0631\u0627 \u0628\u0632\u0646 \u062A\u0627 \u0622\u0628 \u062A\u062E\u0644\u06CC\u0647 \u0634\u0648\u062F.";
      }
    }
    this.hudChapter.textContent = chTitle;
    this.hudObjective.textContent = obj;
    this.pauseChapterLabel.textContent = chTitle;
    const pct = Math.max(0, Math.min(100, Math.round(battery * 100)));
    this.batteryFill.style.width = `${pct}%`;
    this.batteryFill.style.background = pct < 25 ? "#d94c3d" : pct < 55 ? "#e0b354" : "linear-gradient(90deg, #88c9b8, #d9e8a8)";
    const hasTarget = Boolean(interactLabel);
    this.crosshair.classList.toggle("interactive", hasTarget);
    this.interactPrompt.classList.toggle("visible", hasTarget);
    if (interactLabel) {
      this.interactLabel.textContent = interactLabel;
    }
    const chips = [];
    if (flags.hasBlueFuse && !flags.fuseBoxPowered) chips.push("\u0641\u06CC\u0648\u0632 \u0622\u0628\u06CC");
    if (flags.hasRedFuse && !flags.fuseBoxPowered) chips.push("\u0641\u06CC\u0648\u0632 \u0633\u0631\u062E");
    if (flags.notesRead.length > 0) chips.push(`\u06CC\u0627\u062F\u062F\u0627\u0634\u062A\u200C\u0647\u0627: ${toPersianDigits(flags.notesRead.length)}`);
    if (flags.secretFound) chips.push("\u0631\u0627\u0632 \u0646\u06AF\u0647\u0628\u0627\u0646 \u2713");
    chips.push(`\u062A\u0639\u0648\u06CC\u0630: ${toPersianDigits(flags.amulets.length)} \u0627\u0632 \u06F7`);
    this.inventoryBar.innerHTML = chips.map((c) => `<span class="inv-chip">${c}</span>`).join("");
  }
  updateDialsDOM() {
    for (let i = 0; i < 3; i++) {
      const sym = DIAL_SYMBOLS[this.dialValues[i]];
      document.getElementById(`dial-glyph-${i}`).textContent = sym.glyph;
      document.getElementById(`dial-label-${i}`).textContent = sym.label;
    }
  }
  syncSettingsToInputs() {
    const g = this.settings.graphics;
    const a = this.settings.audio;
    const acc = this.settings.accessibility;
    document.getElementById("set-preset").value = g.preset;
    document.getElementById("set-texture").value = g.textureQuality;
    document.getElementById("set-shadow").value = g.shadowQuality;
    document.getElementById("set-lighting").value = g.lightingQuality;
    document.getElementById("set-reflection").value = g.reflectionQuality;
    document.getElementById("set-effects").value = g.effectsQuality;
    document.getElementById("set-ao").checked = g.ambientOcclusion;
    document.getElementById("set-aa").checked = g.antiAliasing;
    document.getElementById("set-viewdist").value = String(g.viewDistance);
    document.getElementById("val-viewdist").textContent = `${toPersianDigits(g.viewDistance)} \u0645\u062A\u0631`;
    document.getElementById("set-resscale").value = String(g.resolutionScale);
    document.getElementById("val-resscale").textContent = `${toPersianDigits(g.resolutionScale)}\u066A`;
    document.getElementById("set-resolution").value = g.resolution;
    document.getElementById("set-fps").value = String(g.fpsLimit);
    document.getElementById("set-vsync").checked = g.vsync;
    document.getElementById("set-master-vol").value = String(Math.round(a.masterVolume * 100));
    document.getElementById("val-master-vol").textContent = `${toPersianDigits(Math.round(a.masterVolume * 100))}\u066A`;
    document.getElementById("set-ambient-vol").value = String(Math.round(a.ambientVolume * 100));
    document.getElementById("val-ambient-vol").textContent = `${toPersianDigits(Math.round(a.ambientVolume * 100))}\u066A`;
    document.getElementById("set-sfx-vol").value = String(Math.round(a.sfxVolume * 100));
    document.getElementById("val-sfx-vol").textContent = `${toPersianDigits(Math.round(a.sfxVolume * 100))}\u066A`;
    document.getElementById("set-scare").value = acc.scareLevel;
    document.getElementById("set-reduceflash").checked = acc.reduceFlash;
    document.getElementById("set-brightness").value = String(g.brightness);
    document.getElementById("val-brightness").textContent = `${toPersianDigits(g.brightness)}\u066A`;
    document.getElementById("set-subtitles").checked = acc.subtitles;
    document.getElementById("set-headbob").checked = acc.headBob;
    document.getElementById("set-sensitivity").value = String(Math.round(acc.sensitivity * 100));
    document.getElementById("val-sensitivity").textContent = `${toPersianDigits(Math.round(acc.sensitivity * 100))}\u066A`;
  }
  emitSettings() {
    this.callbacks.onSettingsChanged(structuredClone(this.settings));
  }
  bindEvents() {
    this.btnNewGame.addEventListener("click", () => this.callbacks.onNewGame());
    this.btnContinue.addEventListener("click", () => this.callbacks.onContinueGame());
    document.getElementById("btn-open-settings").addEventListener("click", () => this.openSettings("title"));
    document.getElementById("btn-hud-pause").addEventListener("click", () => this.callbacks.onPause());
    document.getElementById("btn-resume").addEventListener("click", () => this.callbacks.onResume());
    document.getElementById("btn-manual-save").addEventListener("click", () => this.callbacks.onManualSave());
    document.getElementById("btn-manual-load").addEventListener("click", () => this.callbacks.onManualLoad());
    document.getElementById("btn-pause-settings").addEventListener("click", () => this.openSettings("paused"));
    document.getElementById("btn-return-menu").addEventListener("click", () => this.callbacks.onReturnMenu());
    document.getElementById("btn-close-settings").addEventListener("click", () => this.setScreen(this.returnFromSettings));
    document.getElementById("btn-apply-settings").addEventListener("click", () => {
      this.emitSettings();
      this.setScreen(this.returnFromSettings);
    });
    document.getElementById("btn-close-note").addEventListener("click", () => this.callbacks.onCloseNote());
    document.getElementById("btn-replay-note").addEventListener("click", () => this.callbacks.onReplayNote());
    document.getElementById("btn-keypad-close").addEventListener("click", () => this.callbacks.onCloseModal());
    document.getElementById("btn-ending-replay").addEventListener("click", () => this.callbacks.onNewGame());
    document.getElementById("btn-ending-menu").addEventListener("click", () => this.callbacks.onReturnMenu());
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
        document.querySelectorAll(".tab-pane").forEach((p) => p.classList.toggle("active", p.id === target));
      });
    });
    document.querySelectorAll(".dial-slot").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.dial);
        this.dialValues[idx] = (this.dialValues[idx] + 1) % DIAL_SYMBOLS.length;
        this.updateDialsDOM();
      });
    });
    document.getElementById("btn-keypad-confirm").addEventListener("click", () => {
      if (this.dialValues[0] === 0 && this.dialValues[1] === 1 && this.dialValues[2] === 2) {
        this.callbacks.onKeypadSolved();
      } else {
        this.keypadFeedback.textContent = "\u062A\u0631\u062A\u06CC\u0628 \u0646\u0645\u0627\u062F\u0647\u0627 \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A. \u06CC\u0627\u062F\u062F\u0627\u0634\u062A \u0627\u062A\u0627\u0642 \u0628\u0627\u06CC\u06AF\u0627\u0646\u06CC \u0631\u0627 \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646.";
      }
    });
    document.getElementById("set-preset").addEventListener("change", (e) => {
      const val = e.target.value;
      this.settings.graphics.preset = val;
      if (val !== "custom") {
        Object.assign(this.settings.graphics, GRAPHICS_PRESETS[val]);
      }
      this.syncSettingsToInputs();
      this.emitSettings();
    });
    const markCustom = () => {
      this.settings.graphics.preset = "custom";
      document.getElementById("set-preset").value = "custom";
    };
    const bindSelect = (id, apply, isGfx = true) => {
      document.getElementById(id).addEventListener("change", (e) => {
        apply(e.target.value);
        if (isGfx) markCustom();
        this.emitSettings();
      });
    };
    bindSelect("set-texture", (v) => this.settings.graphics.textureQuality = v);
    bindSelect("set-shadow", (v) => this.settings.graphics.shadowQuality = v);
    bindSelect("set-lighting", (v) => this.settings.graphics.lightingQuality = v);
    bindSelect("set-reflection", (v) => this.settings.graphics.reflectionQuality = v);
    bindSelect("set-effects", (v) => this.settings.graphics.effectsQuality = v);
    bindSelect("set-resolution", (v) => this.settings.graphics.resolution = v, false);
    bindSelect("set-fps", (v) => this.settings.graphics.fpsLimit = Number(v), false);
    document.getElementById("set-ao").addEventListener("change", (e) => {
      this.settings.graphics.ambientOcclusion = e.target.checked;
      markCustom();
      this.emitSettings();
    });
    document.getElementById("set-aa").addEventListener("change", (e) => {
      this.settings.graphics.antiAliasing = e.target.checked;
      markCustom();
      this.emitSettings();
    });
    document.getElementById("set-vsync").addEventListener("change", (e) => {
      this.settings.graphics.vsync = e.target.checked;
      this.emitSettings();
    });
    document.getElementById("set-viewdist").addEventListener("input", (e) => {
      const v = Number(e.target.value);
      this.settings.graphics.viewDistance = v;
      document.getElementById("val-viewdist").textContent = `${toPersianDigits(v)} \u0645\u062A\u0631`;
      markCustom();
      this.emitSettings();
    });
    document.getElementById("set-resscale").addEventListener("input", (e) => {
      const v = Number(e.target.value);
      this.settings.graphics.resolutionScale = v;
      document.getElementById("val-resscale").textContent = `${toPersianDigits(v)}\u066A`;
      markCustom();
      this.emitSettings();
    });
    document.getElementById("btn-toggle-fullscreen").addEventListener("click", () => {
      if (!document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.().catch(() => {
        });
      } else {
        void document.exitFullscreen?.().catch(() => {
        });
      }
    });
    document.getElementById("set-master-vol").addEventListener("input", (e) => {
      const v = Number(e.target.value);
      this.settings.audio.masterVolume = v / 100;
      document.getElementById("val-master-vol").textContent = `${toPersianDigits(v)}\u066A`;
      this.emitSettings();
    });
    document.getElementById("set-ambient-vol").addEventListener("input", (e) => {
      const v = Number(e.target.value);
      this.settings.audio.ambientVolume = v / 100;
      document.getElementById("val-ambient-vol").textContent = `${toPersianDigits(v)}\u066A`;
      this.emitSettings();
    });
    document.getElementById("set-sfx-vol").addEventListener("input", (e) => {
      const v = Number(e.target.value);
      this.settings.audio.sfxVolume = v / 100;
      document.getElementById("val-sfx-vol").textContent = `${toPersianDigits(v)}\u066A`;
      this.emitSettings();
    });
    document.getElementById("set-scare").addEventListener("change", (e) => {
      this.settings.accessibility.scareLevel = e.target.value;
      this.emitSettings();
    });
    document.getElementById("set-reduceflash").addEventListener("change", (e) => {
      this.settings.accessibility.reduceFlash = e.target.checked;
      this.emitSettings();
    });
    document.getElementById("set-brightness").addEventListener("input", (e) => {
      const v = Number(e.target.value);
      this.settings.graphics.brightness = v;
      document.getElementById("val-brightness").textContent = `${toPersianDigits(v)}\u066A`;
      this.emitSettings();
    });
    document.getElementById("set-subtitles").addEventListener("change", (e) => {
      this.settings.accessibility.subtitles = e.target.checked;
      this.emitSettings();
    });
    document.getElementById("set-headbob").addEventListener("change", (e) => {
      this.settings.accessibility.headBob = e.target.checked;
      this.emitSettings();
    });
    document.getElementById("set-sensitivity").addEventListener("input", (e) => {
      const v = Number(e.target.value);
      this.settings.accessibility.sensitivity = v / 100;
      document.getElementById("val-sensitivity").textContent = `${toPersianDigits(v)}\u066A`;
      this.emitSettings();
    });
  }
};

// src/shaderWarmup.ts
import * as THREE5 from "three";
async function warmupShaders({
  renderer,
  scene,
  camera,
  composer,
  textures = []
}) {
  const savedState = [];
  const liveVisibleLights = /* @__PURE__ */ new Set();
  scene.traverseVisible((obj) => {
    if (obj instanceof THREE5.Light) liveVisibleLights.add(obj);
  });
  const prevTarget = renderer.getRenderTarget();
  const usesOffscreenPass = composer !== void 0 && composer.passes.filter((pass) => pass.enabled).length > 1;
  try {
    scene.traverse((obj) => {
      if (obj instanceof THREE5.Light) {
        if (obj.visible && !liveVisibleLights.has(obj)) {
          savedState.push({ obj, visible: obj.visible, frustumCulled: obj.frustumCulled });
          obj.visible = false;
        }
        return;
      }
      if (obj instanceof THREE5.Camera) return;
      if (!obj.visible || obj.frustumCulled) {
        savedState.push({ obj, visible: obj.visible, frustumCulled: obj.frustumCulled });
        obj.visible = true;
        obj.frustumCulled = false;
      }
    });
    for (const tex of textures) renderer.initTexture(tex);
    if (usesOffscreenPass && composer) {
      renderer.setRenderTarget(composer.readBuffer);
    }
    await renderer.compileAsync(scene, camera);
    if (usesOffscreenPass) renderer.setRenderTarget(prevTarget);
    if (composer) composer.render();
    else renderer.render(scene, camera);
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  } finally {
    if (usesOffscreenPass) renderer.setRenderTarget(prevTarget);
    for (const entry of savedState) {
      entry.obj.visible = entry.visible;
      entry.obj.frustumCulled = entry.frustumCulled;
    }
  }
}

// src/protagonist.ts
import * as THREE7 from "three";

// src/protagonistTextures.ts
import * as THREE6 from "three";
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function heightToNormalCanvas(heightCanvas, strength) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext("2d");
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const outCtx = out.getContext("2d");
  const img = outCtx.createImageData(w, h);
  const dst = img.data;
  const sample = (x, y) => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);
      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1;
      const invLen = 1 / Math.hypot(dX, dY, dZ);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(img, 0, 0);
  return out;
}
function toTexture(canvas, isColor, repeatX = 1, repeatY = 1) {
  const tex = new THREE6.CanvasTexture(canvas);
  tex.wrapS = THREE6.RepeatWrapping;
  tex.wrapT = THREE6.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE6.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}
function createRealisticSkinPbr() {
  const size = 512;
  const rand = mulberry32(41907);
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext("2d");
  const heightCanvas = document.createElement("canvas");
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hctx = heightCanvas.getContext("2d");
  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d");
  const aoCanvas = document.createElement("canvas");
  aoCanvas.width = size;
  aoCanvas.height = size;
  const octx = aoCanvas.getContext("2d");
  actx.fillStyle = "#c89f87";
  actx.fillRect(0, 0, size, size);
  hctx.fillStyle = "#808080";
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = "#9c9c9c";
  rctx.fillRect(0, 0, size, size);
  octx.fillStyle = "#efefef";
  octx.fillRect(0, 0, size, size);
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 14 + rand() * 58;
    const g = actx.createRadialGradient(x, y, 0, x, y, rad);
    const tone = rand();
    if (tone < 0.45) {
      g.addColorStop(0, "rgba(168, 92, 76, 0.08)");
    } else if (tone < 0.8) {
      g.addColorStop(0, "rgba(126, 114, 102, 0.075)");
    } else {
      g.addColorStop(0, "rgba(226, 192, 168, 0.07)");
    }
    g.addColorStop(1, "rgba(0,0,0,0)");
    actx.fillStyle = g;
    actx.beginPath();
    actx.arc(x, y, rad, 0, Math.PI * 2);
    actx.fill();
  }
  actx.lineCap = "round";
  for (let v = 0; v < 9; v++) {
    let vx = rand() * size;
    let vy = rand() * size;
    actx.beginPath();
    actx.moveTo(vx, vy);
    hctx.beginPath();
    hctx.moveTo(vx, vy);
    for (let s = 0; s < 8; s++) {
      vx += (rand() - 0.5) * 44;
      vy += 22 + rand() * 34;
      actx.lineTo(vx, vy);
      hctx.lineTo(vx, vy);
    }
    actx.strokeStyle = "rgba(72, 102, 108, 0.14)";
    actx.lineWidth = 3.2 + rand() * 3;
    actx.stroke();
    hctx.strokeStyle = "rgba(154, 154, 154, 0.25)";
    hctx.lineWidth = 3;
    hctx.stroke();
  }
  for (let c = 0; c < 180; c++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 14 + rand() * 42;
    const ang = (rand() - 0.5) * 0.42;
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    hctx.strokeStyle = "rgba(70, 70, 70, 0.28)";
    hctx.lineWidth = 0.9 + rand() * 0.8;
    hctx.beginPath();
    hctx.moveTo(x, y);
    hctx.lineTo(x2, y2);
    hctx.stroke();
    octx.strokeStyle = "rgba(145, 145, 145, 0.22)";
    octx.lineWidth = 1.2;
    octx.beginPath();
    octx.moveTo(x, y);
    octx.lineTo(x2, y2);
    octx.stroke();
    actx.strokeStyle = "rgba(98, 66, 52, 0.11)";
    actx.lineWidth = 1;
    actx.beginPath();
    actx.moveTo(x, y);
    actx.lineTo(x2, y2);
    actx.stroke();
  }
  for (let p = 0; p < 5400; p++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 1.3;
    const dark = rand() > 0.35;
    hctx.fillStyle = dark ? "rgba(84, 84, 84, 0.22)" : "rgba(165, 165, 165, 0.18)";
    hctx.fillRect(x, y, r, r);
    rctx.fillStyle = dark ? "rgba(182, 182, 182, 0.2)" : "rgba(115, 115, 115, 0.22)";
    rctx.fillRect(x, y, r * 1.4, r * 1.4);
    if (rand() < 0.08) {
      actx.fillStyle = "rgba(86, 58, 44, 0.18)";
      actx.fillRect(x, y, r + 0.8, r + 0.8);
    }
  }
  for (let d = 0; d < 28; d++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 10 + rand() * 28;
    const g = actx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, "rgba(64, 54, 46, 0.2)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    actx.fillStyle = g;
    actx.beginPath();
    actx.arc(x, y, rad, 0, Math.PI * 2);
    actx.fill();
    const rg = rctx.createRadialGradient(x, y, 0, x, y, rad);
    rg.addColorStop(0, "rgba(225, 225, 225, 0.32)");
    rg.addColorStop(1, "rgba(0,0,0,0)");
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(x, y, rad, 0, Math.PI * 2);
    rctx.fill();
  }
  const normalCanvas = heightToNormalCanvas(heightCanvas, 2.2);
  return {
    map: toTexture(albedoCanvas, true, 1.5, 1.5),
    normalMap: toTexture(normalCanvas, false, 1.5, 1.5),
    roughnessMap: toTexture(roughCanvas, false, 1.5, 1.5),
    aoMap: toTexture(aoCanvas, false, 1.5, 1.5)
  };
}
function createWeatheredFabricPbr() {
  const size = 512;
  const rand = mulberry32(99173);
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext("2d");
  const heightCanvas = document.createElement("canvas");
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hctx = heightCanvas.getContext("2d");
  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d");
  const aoCanvas = document.createElement("canvas");
  aoCanvas.width = size;
  aoCanvas.height = size;
  const octx = aoCanvas.getContext("2d");
  actx.fillStyle = "#252a27";
  actx.fillRect(0, 0, size, size);
  hctx.fillStyle = "#7c7c7c";
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = "#dcdcdc";
  rctx.fillRect(0, 0, size, size);
  octx.fillStyle = "#d8d8d8";
  octx.fillRect(0, 0, size, size);
  for (let i = 0; i < size; i += 3) {
    const alpha = 0.08 + rand() * 0.08;
    actx.fillStyle = i % 6 === 0 ? `rgba(58, 66, 60, ${alpha})` : `rgba(18, 22, 20, ${alpha})`;
    actx.fillRect(0, i, size, 1.4);
    actx.fillRect(i, 0, 1.4, size);
    hctx.fillStyle = i % 6 === 0 ? "rgba(170, 170, 170, 0.32)" : "rgba(72, 72, 72, 0.32)";
    hctx.fillRect(0, i, size, 1.4);
    hctx.fillRect(i, 0, 1.4, size);
  }
  for (let i = -size; i < size * 2; i += 10) {
    hctx.strokeStyle = "rgba(155, 155, 155, 0.16)";
    hctx.lineWidth = 2;
    hctx.beginPath();
    hctx.moveTo(i, 0);
    hctx.lineTo(i + size * 0.4, size);
    hctx.stroke();
  }
  for (let d = 0; d < 65; d++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 16 + rand() * 52;
    const g = actx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, "rgba(116, 112, 102, 0.14)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    actx.fillStyle = g;
    actx.beginPath();
    actx.arc(x, y, rad, 0, Math.PI * 2);
    actx.fill();
  }
  for (let m = 0; m < 18; m++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 20 + rand() * 64;
    const ag = actx.createRadialGradient(x, y, 0, x, y, rad);
    ag.addColorStop(0, "rgba(10, 13, 12, 0.34)");
    ag.addColorStop(1, "rgba(0,0,0,0)");
    actx.fillStyle = ag;
    actx.beginPath();
    actx.arc(x, y, rad, 0, Math.PI * 2);
    actx.fill();
    const rg = rctx.createRadialGradient(x, y, 0, x, y, rad);
    rg.addColorStop(0, "rgba(110, 110, 110, 0.45)");
    rg.addColorStop(1, "rgba(0,0,0,0)");
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(x, y, rad, 0, Math.PI * 2);
    rctx.fill();
  }
  actx.strokeStyle = "rgba(102, 98, 86, 0.48)";
  actx.setLineDash([7, 5]);
  actx.lineWidth = 2;
  actx.beginPath();
  actx.moveTo(0, size - 28);
  actx.lineTo(size, size - 28);
  actx.stroke();
  actx.setLineDash([]);
  octx.fillStyle = "rgba(65, 65, 65, 0.38)";
  octx.fillRect(0, size - 34, size, 12);
  const normalCanvas = heightToNormalCanvas(heightCanvas, 3);
  return {
    map: toTexture(albedoCanvas, true, 2, 2),
    normalMap: toTexture(normalCanvas, false, 2, 2),
    roughnessMap: toTexture(roughCanvas, false, 2, 2),
    aoMap: toTexture(aoCanvas, false, 2, 2)
  };
}
function createAgedPaperSurfaceMaps() {
  const size = 512;
  const rand = mulberry32(7331);
  const hCanvas = document.createElement("canvas");
  hCanvas.width = size;
  hCanvas.height = size;
  const hctx = hCanvas.getContext("2d");
  hctx.fillStyle = "#808080";
  hctx.fillRect(0, 0, size, size);
  const rCanvas = document.createElement("canvas");
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext("2d");
  rctx.fillStyle = "#d4d4d4";
  rctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    hctx.fillStyle = rand() > 0.5 ? "rgba(148,148,148,0.2)" : "rgba(105,105,105,0.2)";
    hctx.fillRect(x, y, 1 + rand() * 3, 1 + rand() * 2);
  }
  const drawCrease = (x1, y1, x2, y2) => {
    hctx.strokeStyle = "rgba(40,40,40,0.65)";
    hctx.lineWidth = 4;
    hctx.beginPath();
    hctx.moveTo(x1, y1);
    hctx.lineTo(x2, y2);
    hctx.stroke();
    hctx.strokeStyle = "rgba(215,215,215,0.5)";
    hctx.lineWidth = 2.5;
    hctx.beginPath();
    hctx.moveTo(x1 + 3, y1 + 3);
    hctx.lineTo(x2 + 3, y2 + 3);
    hctx.stroke();
  };
  drawCrease(0, size * 0.34, size, size * 0.36);
  drawCrease(0, size * 0.67, size, size * 0.65);
  drawCrease(size * 0.5, 0, size * 0.48, size);
  const normalCanvas = heightToNormalCanvas(hCanvas, 2.6);
  return {
    normalMap: toTexture(normalCanvas, false, 1, 1),
    roughnessMap: toTexture(rCanvas, false, 1, 1)
  };
}
function createLetterAlbedoTexture(noteId, title, body) {
  const w = 1024;
  const h = 1280;
  let hash = 2166136261;
  for (let i = 0; i < noteId.length; i++) {
    hash ^= noteId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const rand = mulberry32(hash);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 90, w * 0.5, h * 0.5, h * 0.72);
  bgGrad.addColorStop(0, "#dfd0b0");
  bgGrad.addColorStop(0.68, "#cbb58c");
  bgGrad.addColorStop(1, "#8c7250");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 42; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const rad = 35 + rand() * 145;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rand() < 0.5 ? "rgba(104, 76, 44, 0.14)" : "rgba(78, 62, 42, 0.11)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  const ringX = w * (0.18 + rand() * 0.25);
  const ringY = h * (0.72 + rand() * 0.16);
  const ringR = 78 + rand() * 45;
  ctx.strokeStyle = "rgba(92, 58, 30, 0.24)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(ringX, ringY, ringR, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(90, 68, 42, 0.08)" : "rgba(255, 248, 232, 0.09)";
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 4, 1 + rand() * 2);
  }
  ctx.strokeStyle = "rgba(84, 72, 58, 0.16)";
  ctx.lineWidth = 1.5;
  for (let y = 215; y < h - 90; y += 54) {
    ctx.beginPath();
    ctx.moveTo(76, y);
    ctx.lineTo(w - 76, y);
    ctx.stroke();
  }
  const drawFoldShadow = (x1, y1, x2, y2) => {
    ctx.save();
    ctx.strokeStyle = "rgba(54, 38, 22, 0.34)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(248, 238, 214, 0.28)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x1 + 4, y1 + 4);
    ctx.lineTo(x2 + 4, y2 + 4);
    ctx.stroke();
    ctx.restore();
  };
  drawFoldShadow(0, h * 0.34, w, h * 0.36);
  drawFoldShadow(0, h * 0.67, w, h * 0.65);
  drawFoldShadow(w * 0.5, 0, w * 0.48, h);
  ctx.save();
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.strokeStyle = "rgba(62, 42, 26, 0.45)";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(56, 56, w - 112, h - 112);
  ctx.fillStyle = "#2e1b12";
  ctx.font = 'bold 38px "Vazirmatn", "IRANSans", "Tahoma", "DejaVu Sans", sans-serif';
  ctx.fillText(title, w - 92, 96, w - 184);
  ctx.strokeStyle = "rgba(82, 34, 24, 0.6)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w - 92, 160);
  ctx.lineTo(140, 164);
  ctx.stroke();
  ctx.font = '600 31px "Vazirmatn", "IRANSans", "Tahoma", "DejaVu Sans", sans-serif';
  const maxWidth = w - 188;
  const paragraphs = body.split("\n");
  let cursorY = 204;
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      cursorY += 28;
      continue;
    }
    const words = trimmed.split(/\s+/);
    let line = "";
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillStyle = `rgba(38, 25, 18, ${0.84 + rand() * 0.14})`;
        ctx.fillText(line, w - 94, cursorY);
        cursorY += 54;
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillStyle = `rgba(38, 25, 18, ${0.84 + rand() * 0.14})`;
      ctx.fillText(line, w - 94, cursorY);
      cursorY += 54;
    }
  }
  const inkG = ctx.createRadialGradient(180, h - 150, 2, 180, h - 150, 34);
  inkG.addColorStop(0, "rgba(34, 20, 14, 0.36)");
  inkG.addColorStop(1, "rgba(34, 20, 14, 0)");
  ctx.fillStyle = inkG;
  ctx.beginPath();
  ctx.arc(180, h - 150, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const tex = new THREE6.CanvasTexture(canvas);
  tex.colorSpace = THREE6.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// src/protagonist.ts
var FirstPersonProtagonist = class {
  rigGroup = new THREE7.Group();
  bodyGroup = new THREE7.Group();
  generatedTextures = [];
  leftArm;
  rightArm;
  heldLetterGroup = new THREE7.Group();
  heldLetterMesh;
  heldLetterMat;
  letterTextureCache = /* @__PURE__ */ new Map();
  paperNormalMap;
  paperRoughnessMap;
  // Letter reading state machine
  letterPhase = "idle";
  letterPhaseTime = 0;
  activeNoteId = null;
  onLetterReadyToRead = null;
  onLetterLowered = null;
  // Physical object interaction state
  interaction = null;
  // Procedural horror & locomotion smoothing
  breathPhase = 0;
  moveBlend = 0;
  sprintBlend = 0;
  crouchBlend = 0;
  prevMoving = false;
  stopImpulse = 0;
  flinchTimer = 0;
  flinchStrength = 0;
  glanceTimer = 0;
  glanceDuration = 0.85;
  glanceSide = 1;
  readingBlend = 0;
  flashlightAttached = null;
  cameraOffsets = {
    pitchOffset: 0,
    yawOffset: 0,
    rollOffset: 0,
    fovOffset: 0
  };
  constructor(scene, camera) {
    const skinPbr = createRealisticSkinPbr();
    const fabricPbr = createWeatheredFabricPbr();
    const paperMaps = createAgedPaperSurfaceMaps();
    this.paperNormalMap = paperMaps.normalMap;
    this.paperRoughnessMap = paperMaps.roughnessMap;
    this.generatedTextures.push(
      skinPbr.map,
      skinPbr.normalMap,
      skinPbr.roughnessMap,
      skinPbr.aoMap,
      fabricPbr.map,
      fabricPbr.normalMap,
      fabricPbr.roughnessMap,
      fabricPbr.aoMap,
      paperMaps.normalMap,
      paperMaps.roughnessMap
    );
    const skinMat = new THREE7.MeshPhysicalMaterial({
      map: skinPbr.map,
      normalMap: skinPbr.normalMap,
      normalScale: new THREE7.Vector2(0.85, 0.85),
      roughnessMap: skinPbr.roughnessMap,
      roughness: 0.65,
      metalness: 0,
      aoMap: skinPbr.aoMap,
      aoMapIntensity: 0.45,
      sheen: 0.25,
      sheenRoughness: 0.72,
      sheenColor: new THREE7.Color(13136990),
      // Subtle subsurface warmth
      clearcoat: 0.06,
      clearcoatRoughness: 0.58,
      emissive: new THREE7.Color(2629144),
      emissiveIntensity: 0.25
    });
    const nailMat = new THREE7.MeshPhysicalMaterial({
      color: 14271154,
      roughness: 0.28,
      metalness: 0.02,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22
    });
    const fabricMat = new THREE7.MeshPhysicalMaterial({
      map: fabricPbr.map,
      normalMap: fabricPbr.normalMap,
      normalScale: new THREE7.Vector2(1.35, 1.35),
      roughnessMap: fabricPbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.04,
      aoMap: fabricPbr.aoMap,
      aoMapIntensity: 0.6,
      sheen: 0.3,
      sheenRoughness: 0.9,
      sheenColor: new THREE7.Color(4871502),
      emissive: new THREE7.Color(1053458),
      emissiveIntensity: 0.2
    });
    const innerCuffMat = new THREE7.MeshStandardMaterial({
      color: 1185044,
      roughness: 0.95,
      metalness: 0
    });
    this.leftArm = this.buildArmRig(-1, skinMat, nailMat, fabricMat, innerCuffMat);
    this.rightArm = this.buildArmRig(1, skinMat, nailMat, fabricMat, innerCuffMat);
    this.rigGroup.name = "ProtagonistFirstPersonRig";
    this.rigGroup.add(this.leftArm.root);
    this.rigGroup.add(this.rightArm.root);
    const paperGeo = new THREE7.PlaneGeometry(0.25, 0.315, 10, 12);
    const posAttr = paperGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const bow = -9e-3 * (x / 0.125) * (x / 0.125);
      const horizFold1 = Math.exp(-Math.pow((y - 0.052) / 0.014, 2)) * 3e-3;
      const horizFold2 = Math.exp(-Math.pow((y + 0.052) / 0.014, 2)) * -28e-4;
      const vertFold = Math.exp(-Math.pow(x / 0.016, 2)) * 22e-4;
      posAttr.setZ(i, bow + horizFold1 + horizFold2 + vertFold);
    }
    paperGeo.computeVertexNormals();
    this.heldLetterMat = new THREE7.MeshStandardMaterial({
      color: 4866872,
      normalMap: this.paperNormalMap,
      normalScale: new THREE7.Vector2(0.75, 0.75),
      roughnessMap: this.paperRoughnessMap,
      roughness: 0.94,
      metalness: 0,
      emissive: new THREE7.Color(14471352),
      emissiveIntensity: 0.68,
      side: THREE7.DoubleSide
    });
    this.heldLetterMesh = new THREE7.Mesh(paperGeo, this.heldLetterMat);
    this.heldLetterMesh.castShadow = false;
    this.heldLetterMesh.receiveShadow = false;
    this.heldLetterGroup.add(this.heldLetterMesh);
    this.heldLetterGroup.visible = false;
    this.rigGroup.add(this.heldLetterGroup);
    camera.add(this.rigGroup);
    this.buildBodyAndShadow(fabricMat);
    scene.add(this.bodyGroup);
    this.applyPose(0, 0, 0, 0);
  }
  getReadingBlend() {
    return this.readingBlend;
  }
  attachFlashlight(flashlightMesh) {
    this.flashlightAttached = flashlightMesh;
    if (flashlightMesh.parent) {
      flashlightMesh.parent.remove(flashlightMesh);
    }
    flashlightMesh.position.set(0.01, 0.01, -0.04);
    flashlightMesh.rotation.set(0.06, 0.04, 0);
    flashlightMesh.scale.setScalar(0.92);
    this.leftArm.gripPivot.add(flashlightMesh);
  }
  getLetterPhase() {
    return this.letterPhase;
  }
  getActiveNoteId() {
    return this.activeNoteId;
  }
  isReadingOrAnimatingLetter() {
    return this.letterPhase !== "idle";
  }
  getStateLabel() {
    if (this.letterPhase !== "idle") return `letter:${this.letterPhase}`;
    if (this.interaction) return `interact:${this.interaction.kind}`;
    if (this.flinchTimer > 0) return "flinch";
    if (this.glanceTimer > 0) return "look_shoulder";
    if (this.crouchBlend > 0.5) return "crouch";
    if (this.sprintBlend > 0.5) return "sprint";
    if (this.moveBlend > 0.25) return "walk";
    return "idle";
  }
  /**
   * Starts the physical reach -> grab -> lift -> hold-and-read letter sequence.
   */
  startLetterReading(noteId, title, body, onReadyToRead, onLowered) {
    let tex = this.letterTextureCache.get(noteId);
    if (!tex) {
      tex = createLetterAlbedoTexture(noteId, title, body);
      this.letterTextureCache.set(noteId, tex);
      this.generatedTextures.push(tex);
    }
    this.heldLetterMat.map = tex;
    this.heldLetterMat.emissiveMap = tex;
    this.heldLetterMat.needsUpdate = true;
    this.activeNoteId = noteId;
    this.onLetterReadyToRead = onReadyToRead;
    this.onLetterLowered = onLowered;
    this.interaction = null;
    this.letterPhase = "reaching";
    this.letterPhaseTime = 0;
    this.heldLetterGroup.visible = true;
  }
  /**
   * Smoothly lowers the held letter and returns hands to normal gameplay posture.
   */
  stopLetterReading() {
    if (this.letterPhase === "idle" || this.letterPhase === "lowering") return;
    this.letterPhase = "lowering";
    this.letterPhaseTime = 0;
  }
  reset() {
    this.letterPhase = "idle";
    this.letterPhaseTime = 0;
    this.activeNoteId = null;
    this.onLetterReadyToRead = null;
    this.onLetterLowered = null;
    this.heldLetterGroup.visible = false;
    this.interaction = null;
    this.flinchTimer = 0;
    this.glanceTimer = 0;
    this.readingBlend = 0;
    this.cameraOffsets.pitchOffset = 0;
    this.cameraOffsets.yawOffset = 0;
    this.cameraOffsets.rollOffset = 0;
    this.cameraOffsets.fovOffset = 0;
  }
  /**
   * Triggers a physical right-hand interaction animation (pickup, switch, valve, door, mirror, flashlight).
   */
  triggerInteraction(kind, tension = 0.2, onPeak) {
    if (this.letterPhase !== "idle") {
      onPeak?.();
      return;
    }
    const hesitation = kind === "door" && tension > 0.35 ? 0.16 : 0;
    const duration = kind === "valve" ? 0.72 : kind === "door" ? 0.56 + hesitation : kind === "pickup" ? 0.52 : kind === "flashlight_toggle" ? 0.24 : 0.44;
    const peakTime = kind === "valve" ? 0.34 : kind === "door" ? 0.26 + hesitation : kind === "pickup" ? 0.24 : kind === "flashlight_toggle" ? 0.1 : 0.2;
    this.interaction = {
      kind,
      elapsed: 0,
      duration,
      peakTime,
      peakFired: false,
      hesitation,
      onPeak
    };
  }
  /** Sudden-noise horror flinch reaction */
  triggerFlinch(strength = 0.8) {
    this.flinchTimer = 0.46;
    this.flinchStrength = Math.min(1.2, Math.max(0.3, strength));
  }
  /** Subtle involuntary glancing-over-shoulder cue when footsteps start behind player */
  triggerLookOverShoulder(side = 1) {
    if (this.letterPhase !== "idle") return;
    this.glanceTimer = this.glanceDuration;
    this.glanceSide = side;
  }
  update(input) {
    const { dt, time, isMoving, sprinting, crouching, tension, bobPhase, headBobEnabled, playerPos, playerYaw, eyeHeight } = input;
    this.bodyGroup.position.set(playerPos.x, playerPos.y, playerPos.z);
    this.bodyGroup.rotation.y = playerYaw;
    const torso = this.bodyGroup.getObjectByName("TorsoVisual");
    if (torso) {
      torso.position.y = eyeHeight - 0.46;
    }
    if (this.prevMoving && !isMoving) {
      this.stopImpulse = 1;
    }
    this.prevMoving = isMoving;
    this.stopImpulse = THREE7.MathUtils.lerp(this.stopImpulse, 0, dt * 7.5);
    const targetMove = isMoving && this.letterPhase === "idle" ? 1 : 0;
    const targetSprint = sprinting && this.letterPhase === "idle" ? 1 : 0;
    const targetCrouch = crouching ? 1 : 0;
    this.moveBlend = THREE7.MathUtils.lerp(this.moveBlend, targetMove, dt * 8.5);
    this.sprintBlend = THREE7.MathUtils.lerp(this.sprintBlend, targetSprint, dt * 6.5);
    this.crouchBlend = THREE7.MathUtils.lerp(this.crouchBlend, targetCrouch, dt * 7);
    const breathRate = 1.7 + tension * 2.1 + this.sprintBlend * 1.4;
    this.breathPhase += dt * breathRate;
    if (this.flinchTimer > 0) {
      this.flinchTimer = Math.max(0, this.flinchTimer - dt);
    }
    if (this.glanceTimer > 0) {
      this.glanceTimer = Math.max(0, this.glanceTimer - dt);
    }
    if (this.interaction) {
      this.interaction.elapsed += dt;
      if (!this.interaction.peakFired && this.interaction.elapsed >= this.interaction.peakTime) {
        this.interaction.peakFired = true;
        this.interaction.onPeak?.();
      }
      if (this.interaction.elapsed >= this.interaction.duration) {
        this.interaction = null;
      }
    }
    if (this.letterPhase !== "idle") {
      this.letterPhaseTime += dt;
      if (this.letterPhase === "reaching" && this.letterPhaseTime >= 0.34) {
        this.letterPhase = "lifting";
        this.letterPhaseTime = 0;
      } else if (this.letterPhase === "lifting" && this.letterPhaseTime >= 0.42) {
        this.letterPhase = "reading";
        this.letterPhaseTime = 0;
        this.onLetterReadyToRead?.();
      } else if (this.letterPhase === "lowering" && this.letterPhaseTime >= 0.36) {
        this.letterPhase = "idle";
        this.letterPhaseTime = 0;
        this.activeNoteId = null;
        this.heldLetterGroup.visible = false;
        const done = this.onLetterLowered;
        this.onLetterLowered = null;
        this.onLetterReadyToRead = null;
        done?.();
      }
    }
    const targetReadBlend = this.letterPhase === "reading" ? 1 : this.letterPhase === "lifting" ? THREE7.MathUtils.smoothstep(this.letterPhaseTime / 0.42, 0, 1) : this.letterPhase === "lowering" ? 1 - THREE7.MathUtils.smoothstep(this.letterPhaseTime / 0.36, 0, 1) : 0;
    this.readingBlend = THREE7.MathUtils.lerp(this.readingBlend, targetReadBlend, dt * 14);
    const flinchEnv = this.flinchTimer > 0 ? Math.sin(this.flinchTimer / 0.46 * Math.PI) * this.flinchStrength : 0;
    const glanceEnv = this.glanceTimer > 0 ? Math.sin(this.glanceTimer / this.glanceDuration * Math.PI) : 0;
    this.cameraOffsets.pitchOffset = flinchEnv * 0.055 - this.readingBlend * 0.03;
    this.cameraOffsets.yawOffset = glanceEnv * this.glanceSide * 0.22;
    this.cameraOffsets.rollOffset = flinchEnv * 0.045 - glanceEnv * this.glanceSide * 0.045;
    this.cameraOffsets.fovOffset = -this.readingBlend * 10;
    this.applyPose(time, tension, headBobEnabled ? bobPhase : 0, flinchEnv);
  }
  applyPose(time, tension, bobPhase, flinchEnv) {
    const breath = Math.sin(this.breathPhase);
    const breathDepth = 8e-3 + tension * 0.011 + this.sprintBlend * 8e-3;
    const tremorAmp = Math.max(0, tension - 0.24) * 45e-4;
    const tremorX = Math.sin(time * 29.3) * tremorAmp;
    const tremorY = Math.cos(time * 34.7) * tremorAmp;
    const walkSwayX = Math.cos(bobPhase * 0.5) * 0.016 * this.moveBlend;
    const walkSwayY = Math.abs(Math.sin(bobPhase * 0.5)) * 0.014 * this.moveBlend;
    const sprintPump = Math.sin(bobPhase) * 0.032 * this.sprintBlend;
    const stopDip = this.stopImpulse * 0.016;
    const crouchShift = this.crouchBlend * 0.035;
    let lPosX = -0.235 + walkSwayX * 0.7 - crouchShift * 0.4 + tremorX;
    let lPosY = -0.215 + breath * breathDepth - walkSwayY - stopDip - crouchShift * 0.6 + tremorY + flinchEnv * 0.04;
    let lPosZ = -0.37 + sprintPump * 0.6 + flinchEnv * 0.05;
    let lRotX = 0.14 + breath * 0.02 + this.sprintBlend * 0.18 + flinchEnv * 0.22;
    let lRotY = 0.2 - this.sprintBlend * 0.12;
    let lRotZ = -0.14;
    let lCurl = 0.92;
    let rPosX = 0.265 + walkSwayX * 0.8 + crouchShift * 0.35 - tremorX * 1.15;
    let rPosY = -0.245 + breath * breathDepth * 1.1 - walkSwayY * 1.1 - stopDip - crouchShift * 0.4 + tremorY * 1.15 + flinchEnv * 0.07;
    let rPosZ = -0.36 - sprintPump * 0.8 + flinchEnv * 0.06;
    let rRotX = 0.24 + breath * 0.03 + tension * 0.12 + flinchEnv * 0.34;
    let rRotY = -0.24 - flinchEnv * 0.16;
    let rRotZ = 0.16;
    let rCurl = 0.36 + tension * 0.26 + flinchEnv * 0.45;
    let rIndexExtend = 0;
    if (this.interaction) {
      const it = this.interaction;
      const tNorm = Math.min(1, it.elapsed / it.duration);
      const reachCurve = Math.sin(tNorm * Math.PI);
      if (it.kind === "flashlight_toggle") {
        lRotX += reachCurve * 0.08;
        lPosZ -= reachCurve * 0.025;
      } else if (it.kind === "pickup") {
        rPosX = THREE7.MathUtils.lerp(rPosX, 0.06, reachCurve);
        rPosY = THREE7.MathUtils.lerp(rPosY, -0.14, reachCurve);
        rPosZ = THREE7.MathUtils.lerp(rPosZ, -0.62, reachCurve);
        rRotX = THREE7.MathUtils.lerp(rRotX, -0.18, reachCurve);
        rRotY = THREE7.MathUtils.lerp(rRotY, -0.1, reachCurve);
        rCurl = it.elapsed < it.peakTime ? 0.12 : 1.05;
      } else if (it.kind === "switch") {
        rPosX = THREE7.MathUtils.lerp(rPosX, 0.05, reachCurve);
        rPosY = THREE7.MathUtils.lerp(rPosY, -0.06, reachCurve);
        rPosZ = THREE7.MathUtils.lerp(rPosZ, -0.6, reachCurve);
        rRotX = THREE7.MathUtils.lerp(rRotX, -0.12, reachCurve);
        rCurl = 0.85;
        rIndexExtend = reachCurve;
      } else if (it.kind === "valve") {
        const grabPhase = THREE7.MathUtils.clamp(tNorm / 0.3, 0, 1);
        const releasePhase = THREE7.MathUtils.clamp((1 - tNorm) / 0.25, 0, 1);
        const env = Math.min(grabPhase, releasePhase);
        const twist = tNorm > 0.25 && tNorm < 0.78 ? Math.sin((tNorm - 0.25) / 0.53 * Math.PI) : 0;
        rPosX = THREE7.MathUtils.lerp(rPosX, 0.04, env);
        rPosY = THREE7.MathUtils.lerp(rPosY, -0.09, env);
        rPosZ = THREE7.MathUtils.lerp(rPosZ, -0.58, env);
        rRotX = THREE7.MathUtils.lerp(rRotX, -0.15, env);
        rRotZ = THREE7.MathUtils.lerp(rRotZ, -1.25, twist);
        rCurl = THREE7.MathUtils.lerp(rCurl, 1.02, env);
      } else if (it.kind === "door") {
        if (it.elapsed < it.hesitation) {
          const h = it.elapsed / Math.max(0.01, it.hesitation);
          rPosX = THREE7.MathUtils.lerp(rPosX, 0.14, h * 0.6);
          rPosY = THREE7.MathUtils.lerp(rPosY, -0.14, h * 0.6);
          rPosZ = THREE7.MathUtils.lerp(rPosZ, -0.46, h * 0.6);
          rPosX += Math.sin(time * 38) * 4e-3;
        } else {
          const pushT = (it.elapsed - it.hesitation) / Math.max(0.01, it.duration - it.hesitation);
          const pCurve = Math.sin(pushT * Math.PI);
          rPosX = THREE7.MathUtils.lerp(rPosX, 0.08, pCurve);
          rPosY = THREE7.MathUtils.lerp(rPosY, -0.1, pCurve);
          rPosZ = THREE7.MathUtils.lerp(rPosZ, -0.62, pCurve);
          rRotX = THREE7.MathUtils.lerp(rRotX, -0.35, pCurve);
          rCurl = 0.2;
        }
      } else if (it.kind === "mirror") {
        rPosX = THREE7.MathUtils.lerp(rPosX, -0.02, reachCurve);
        rPosY = THREE7.MathUtils.lerp(rPosY, -0.1, reachCurve);
        rPosZ = THREE7.MathUtils.lerp(rPosZ, -0.6, reachCurve);
        rRotY = THREE7.MathUtils.lerp(rRotY, 0.35, reachCurve);
        rCurl = 0.25;
      }
    }
    if (this.letterPhase !== "idle") {
      const readSwayX = Math.sin(time * 1.1) * 3e-3 + tremorX * 0.6;
      const readSwayY = breath * 4e-3 + tremorY * 0.6;
      const letterReadPos = new THREE7.Vector3(readSwayX, 0.028 + readSwayY, -0.47);
      const letterReadRot = new THREE7.Euler(-0.06, Math.sin(time * 0.7) * 0.02, 0);
      if (this.letterPhase === "reaching") {
        const t = THREE7.MathUtils.smoothstep(this.letterPhaseTime / 0.34, 0, 1);
        rPosX = THREE7.MathUtils.lerp(rPosX, 0.05, t);
        rPosY = THREE7.MathUtils.lerp(rPosY, -0.16, t);
        rPosZ = THREE7.MathUtils.lerp(rPosZ, -0.58, t);
        rRotX = THREE7.MathUtils.lerp(rRotX, -0.14, t);
        rCurl = t < 0.65 ? 0.18 : 0.72;
        this.heldLetterGroup.position.set(
          THREE7.MathUtils.lerp(0.06, 0.02, t),
          THREE7.MathUtils.lerp(-0.34, -0.22, t),
          THREE7.MathUtils.lerp(-0.62, -0.54, t)
        );
        this.heldLetterGroup.rotation.set(THREE7.MathUtils.lerp(-0.95, -0.45, t), 0.15 * (1 - t), 0);
      } else if (this.letterPhase === "lifting" || this.letterPhase === "reading" || this.letterPhase === "lowering") {
        const b = this.readingBlend;
        lPosX = THREE7.MathUtils.lerp(lPosX, -0.132 + readSwayX, b);
        lPosY = THREE7.MathUtils.lerp(lPosY, -0.088 + readSwayY, b);
        lPosZ = THREE7.MathUtils.lerp(lPosZ, -0.455, b);
        lRotX = THREE7.MathUtils.lerp(lRotX, 0.36, b);
        lRotY = THREE7.MathUtils.lerp(lRotY, 0.42, b);
        lRotZ = THREE7.MathUtils.lerp(lRotZ, -0.34, b);
        lCurl = THREE7.MathUtils.lerp(lCurl, 0.65, b);
        rPosX = THREE7.MathUtils.lerp(rPosX, 0.132 + readSwayX, b);
        rPosY = THREE7.MathUtils.lerp(rPosY, -0.088 + readSwayY, b);
        rPosZ = THREE7.MathUtils.lerp(rPosZ, -0.455, b);
        rRotX = THREE7.MathUtils.lerp(rRotX, 0.36, b);
        rRotY = THREE7.MathUtils.lerp(rRotY, -0.42, b);
        rRotZ = THREE7.MathUtils.lerp(rRotZ, 0.34, b);
        rCurl = THREE7.MathUtils.lerp(rCurl, 0.65, b);
        this.heldLetterGroup.position.set(
          THREE7.MathUtils.lerp(0.02, letterReadPos.x, b),
          THREE7.MathUtils.lerp(-0.32, letterReadPos.y, b),
          THREE7.MathUtils.lerp(-0.56, letterReadPos.z, b)
        );
        this.heldLetterGroup.rotation.set(
          THREE7.MathUtils.lerp(-0.55, letterReadRot.x, b),
          THREE7.MathUtils.lerp(0.1, letterReadRot.y, b),
          0
        );
      }
    }
    this.leftArm.root.position.set(lPosX, lPosY, lPosZ);
    this.leftArm.root.rotation.set(lRotX, lRotY, lRotZ);
    this.poseFingers(this.leftArm, lCurl, 0, time, tension, -1);
    this.rightArm.root.position.set(rPosX, rPosY, rPosZ);
    this.rightArm.root.rotation.set(rRotX, rRotY, rRotZ);
    this.poseFingers(this.rightArm, rCurl, rIndexExtend, time, tension, 1);
    if (this.flashlightAttached) {
      this.flashlightAttached.visible = this.readingBlend < 0.35;
      this.flashlightAttached.rotation.x = THREE7.MathUtils.lerp(0.06, -0.58, this.readingBlend);
    }
  }
  poseFingers(arm, curl, indexExtend, time, tension, side) {
    const tremor = Math.max(0, tension - 0.25) * 0.08;
    const applyFinger = (f, c, phaseOffset) => {
      const micro = Math.sin(time * 24 + phaseOffset) * tremor;
      f.base.rotation.x = -(c * 0.65 + micro);
      f.mid.rotation.x = -(c * 0.85 + micro * 0.8);
      f.tip.rotation.x = -(c * 0.55);
      f.base.rotation.z = f.restSpread * (1 - c * 0.45);
    };
    applyFinger(arm.fingers.index, Math.max(0.05, curl * (1 - indexExtend * 0.92)), 0);
    applyFinger(arm.fingers.middle, curl * 1.04, 1.2);
    applyFinger(arm.fingers.ring, curl * 1.1, 2.4);
    applyFinger(arm.fingers.pinky, curl * 1.16, 3.6);
    const thumb = arm.fingers.thumb;
    thumb.base.rotation.y = side * (0.52 + curl * 0.22);
    thumb.base.rotation.x = -(0.22 + curl * 0.28);
    thumb.mid.rotation.x = -(0.18 + curl * 0.35);
    thumb.tip.rotation.x = -(0.12 + curl * 0.22);
  }
  buildArmRig(side, skinMat, nailMat, fabricMat, innerCuffMat) {
    const root = new THREE7.Group();
    const forearm = new THREE7.Group();
    root.add(forearm);
    const sleeveGeo = new THREE7.CylinderGeometry(0.044, 0.056, 0.34, 16, 4, false);
    sleeveGeo.rotateX(Math.PI / 2);
    const sleeve = new THREE7.Mesh(sleeveGeo, fabricMat);
    sleeve.position.set(0, -8e-3, 0.23);
    forearm.add(sleeve);
    const cuffGeo = new THREE7.TorusGeometry(0.043, 8e-3, 10, 18);
    const cuff = new THREE7.Mesh(cuffGeo, fabricMat);
    cuff.position.set(0, -6e-3, 0.065);
    forearm.add(cuff);
    const innerCuff = new THREE7.Mesh(new THREE7.CylinderGeometry(0.041, 0.041, 0.04, 14), innerCuffMat);
    innerCuff.rotation.x = Math.PI / 2;
    innerCuff.position.set(0, -6e-3, 0.075);
    forearm.add(innerCuff);
    const skinArmGeo = new THREE7.CylinderGeometry(0.036, 0.044, 0.14, 16);
    skinArmGeo.rotateX(Math.PI / 2);
    const skinArm = new THREE7.Mesh(skinArmGeo, skinMat);
    skinArm.scale.set(1.08, 0.84, 1);
    skinArm.position.set(0, -4e-3, 0.025);
    forearm.add(skinArm);
    const wrist = new THREE7.Group();
    wrist.position.set(0, 0, -0.045);
    forearm.add(wrist);
    const palmGeo = new THREE7.BoxGeometry(0.078, 0.026, 0.086, 4, 2, 4);
    const pAttr = palmGeo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      const px = pAttr.getX(i);
      const py = pAttr.getY(i);
      const pz = pAttr.getZ(i);
      const arch = 1 - 0.16 * (px / 0.039) * (px / 0.039);
      pAttr.setY(i, py * arch + (py > 0 ? 3e-3 * arch : 0));
      pAttr.setX(i, px * (1 - 0.08 * Math.max(0, pz / 0.043)));
    }
    palmGeo.computeVertexNormals();
    const palm = new THREE7.Mesh(palmGeo, skinMat);
    palm.position.set(0, 0, -0.042);
    wrist.add(palm);
    const pad = new THREE7.Mesh(new THREE7.SphereGeometry(0.022, 12, 10), skinMat);
    pad.scale.set(0.85, 0.65, 1.35);
    pad.position.set(-side * 0.024, -8e-3, -0.028);
    wrist.add(pad);
    const gripPivot = new THREE7.Group();
    gripPivot.position.set(-side * 6e-3, -0.022, -0.052);
    wrist.add(gripPivot);
    const buildFinger = (xOff, yOff, zOff, len1, len2, len3, radius, restSpread) => {
      const base = new THREE7.Group();
      base.position.set(xOff, yOff, zOff);
      wrist.add(base);
      const knuckle = new THREE7.Mesh(new THREE7.SphereGeometry(radius * 1.12, 10, 8), skinMat);
      base.add(knuckle);
      const seg1Geo = new THREE7.CylinderGeometry(radius * 0.92, radius * 1.02, len1, 10);
      seg1Geo.rotateX(Math.PI / 2);
      const seg1 = new THREE7.Mesh(seg1Geo, skinMat);
      seg1.position.z = -len1 * 0.5;
      base.add(seg1);
      const mid = new THREE7.Group();
      mid.position.z = -len1;
      base.add(mid);
      const pip = new THREE7.Mesh(new THREE7.SphereGeometry(radius * 0.96, 8, 8), skinMat);
      mid.add(pip);
      const seg2Geo = new THREE7.CylinderGeometry(radius * 0.84, radius * 0.92, len2, 10);
      seg2Geo.rotateX(Math.PI / 2);
      const seg2 = new THREE7.Mesh(seg2Geo, skinMat);
      seg2.position.z = -len2 * 0.5;
      mid.add(seg2);
      const tip = new THREE7.Group();
      tip.position.z = -len2;
      mid.add(tip);
      const seg3Geo = new THREE7.CapsuleGeometry(radius * 0.78, Math.max(4e-3, len3 - radius * 1.2), 6, 10);
      seg3Geo.rotateX(Math.PI / 2);
      const seg3 = new THREE7.Mesh(seg3Geo, skinMat);
      seg3.position.z = -len3 * 0.5;
      tip.add(seg3);
      const nailGeo = new THREE7.BoxGeometry(radius * 1.28, 24e-4, len3 * 0.58);
      const nail = new THREE7.Mesh(nailGeo, nailMat);
      nail.position.set(0, radius * 0.72, -len3 * 0.56);
      tip.add(nail);
      return { base, mid, tip, restSpread };
    };
    const index = buildFinger(-side * 0.028, 2e-3, -0.084, 0.036, 0.024, 0.02, 86e-4, side * 0.08);
    const middle = buildFinger(-side * 9e-3, 4e-3, -0.087, 0.04, 0.027, 0.021, 9e-3, side * 0.02);
    const ring = buildFinger(side * 0.011, 2e-3, -0.084, 0.036, 0.024, 0.02, 85e-4, -side * 0.04);
    const pinky = buildFinger(side * 0.029, -2e-3, -0.078, 0.028, 0.019, 0.017, 72e-4, -side * 0.11);
    const thumb = buildFinger(-side * 0.041, -7e-3, -0.04, 0.028, 0.024, 0.02, 0.0102, side * 0.35);
    return {
      root,
      forearm,
      wrist,
      gripPivot,
      fingers: { thumb, index, middle, ring, pinky }
    };
  }
  buildBodyAndShadow(fabricMat) {
    const torso = new THREE7.Group();
    torso.name = "TorsoVisual";
    const chestGeo = new THREE7.CylinderGeometry(0.18, 0.21, 0.54, 14);
    chestGeo.scale(1.22, 1, 0.68);
    const chest = new THREE7.Mesh(chestGeo, fabricMat);
    chest.position.set(0, -0.18, 0.08);
    chest.castShadow = false;
    chest.receiveShadow = true;
    torso.add(chest);
    this.bodyGroup.add(torso);
    const shadowGeo = new THREE7.PlaneGeometry(0.95, 0.95);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE7.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      vertexShader: (
        /* glsl */
        `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `
      ),
      fragmentShader: (
        /* glsl */
        `
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float a = (1.0 - smoothstep(0.12, 1.0, d)) * 0.52;
          gl_FragColor = vec4(0.02, 0.03, 0.04, a);
        }
      `
      )
    });
    const shadowDecal = new THREE7.Mesh(shadowGeo, shadowMat);
    shadowDecal.position.y = 0.025;
    this.bodyGroup.add(shadowDecal);
  }
};

// src/voice.ts
var NOTE_VOICE_SCRIPTS = {
  note_corridor: {
    audioKey: "vo_note_corridor",
    emotion: "cautious",
    lines: [
      "\xAB\u0633\u0627\u0639\u062A \u0633\u0647 \u0648 \u067E\u0627\u0646\u0632\u062F\u0647 \u0628\u0627\u0645\u062F\u0627\u062F... \u0631\u0627\u0647\u0631\u0648 \u0628\u0627\u0632 \u0647\u0645 \u0639\u0648\u0636 \u0634\u062F\u0647.\xBB",
      "\xAB\u062A\u062E\u062A \u0628\u06CC\u0645\u0627\u0631\u0633\u062A\u0627\u0646 \u0631\u0627 \u06A9\u0646\u0627\u0631 \u062F\u06CC\u0648\u0627\u0631 \u0686\u067E \u06AF\u0630\u0627\u0634\u062A\u0647 \u0628\u0648\u062F\u0645\u060C \u0627\u0645\u0627 \u0648\u0642\u062A\u06CC \u0628\u0631\u06AF\u0634\u062A\u0645 \u0648\u0633\u0637 \u0631\u0627\u0647\u0631\u0648 \u0628\u0648\u062F.\xBB",
      "\xAB\u062F\u0631\u0650 \u0645\u06CC\u0627\u0646\u06CC \u0627\u0632 \u062F\u0648\u0631 \u0646\u06CC\u0645\u0647\u200C\u0628\u0627\u0632 \u0628\u0647 \u0646\u0638\u0631 \u0645\u06CC\u200C\u0631\u0633\u062F\u061B \u06AF\u0648\u0644\u0634 \u0631\u0627 \u0646\u062E\u0648\u0631. \u0628\u0647 \u0645\u062D\u0636 \u0627\u06CC\u0646\u06A9\u0647 \u0646\u0632\u062F\u06CC\u06A9\u0634 \u0634\u0648\u06CC \u06A9\u0648\u0628\u06CC\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.\xBB",
      "\xAB\u0628\u0631\u0627\u06CC \u0628\u0627\u0632 \u06A9\u0631\u062F\u0646 \u062F\u0631\u0650 \u062E\u0631\u0648\u062C\u06CC \u0627\u0646\u062A\u0647\u0627\u06CC \u0631\u0627\u0647\u0631\u0648\u060C \u0627\u0648\u0644 \u0628\u0627\u06CC\u062F \u062F\u0648 \u0641\u06CC\u0648\u0632 \u0622\u0628\u06CC \u0648 \u0633\u0631\u062E \u0631\u0627 \u0628\u0647 \u062C\u0639\u0628\u0647 \u0628\u0631\u0642 \u0627\u062A\u0627\u0642 \u0628\u0627\u06CC\u06AF\u0627\u0646\u06CC \u0633\u0645\u062A \u0631\u0627\u0633\u062A \u0628\u0631\u06AF\u0631\u062F\u0627\u0646\u06CC.\xBB",
      "\xAB\u06CC\u06A9\u06CC \u062F\u0631 \u0627\u062A\u0627\u0642 \u0628\u0627\u06CC\u06AF\u0627\u0646\u06CC \u0627\u0633\u062A \u0648 \u062F\u06CC\u06AF\u0631\u06CC \u062F\u0631 \u0627\u0646\u0628\u0627\u0631\u06A9 \u0633\u0645\u062A \u0686\u067E.\xBB"
    ]
  },
  note_symbols: {
    audioKey: "vo_note_symbols",
    emotion: "nervous",
    lines: [
      "\xAB\u062F\u0633\u062A\u0648\u0631\u0627\u0644\u0639\u0645\u0644 \u0642\u0641\u0644 \u0646\u0645\u0627\u062F\u06CC\u0646... \u062A\u0631\u062A\u06CC\u0628 \u062F\u0631\u0633\u062A \u0635\u0641\u062D\u0647\u200C\u0647\u0627 \u0627\u0632 \u0631\u0627\u0633\u062A \u0628\u0647 \u0686\u067E \u0627\u06CC\u0646 \u0627\u0633\u062A:\xBB",
      "\xAB\u0627\u0648\u0644\u060C \u0645\u0627\u0647\u061B \u0632\u0645\u0627\u0646\u06CC \u06A9\u0647 \u0647\u0645\u0647 \u0686\u0631\u0627\u063A\u200C\u0647\u0627 \u062E\u0627\u0645\u0648\u0634 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F.\xBB",
      "\xAB\u062F\u0648\u0645\u060C \u0686\u0634\u0645\u061B \u0686\u0648\u0646 \u06A9\u0633\u06CC \u0647\u0645\u06CC\u0634\u0647 \u0627\u0632 \u067E\u0634\u062A \u0633\u0631\u062A \u0646\u06AF\u0627\u0647 \u0645\u06CC\u200C\u06A9\u0646\u062F...\xBB",
      "\xAB\u0633\u0648\u0645\u060C \u0645\u0627\u0631\u067E\u06CC\u0686\u061B \u0631\u0627\u0647\u06CC \u06A9\u0647 \u0647\u0631\u06AF\u0632 \u0628\u0647 \u0628\u06CC\u0631\u0648\u0646 \u0646\u0645\u06CC\u200C\u0631\u0633\u062F.\xBB",
      "\xAB\u067E\u0634\u062A \u067E\u0646\u0644 \u0644\u0642\u0650 \u0627\u0646\u0628\u0627\u0631\u06A9 \u0633\u0645\u062A \u0686\u067E\u060C \u0627\u062A\u0627\u0642 \u067E\u0646\u0647\u0627\u0646 \u0646\u06AF\u0647\u0628\u0627\u0646 \u0642\u0631\u0627\u0631 \u062F\u0627\u0631\u062F.\xBB"
    ]
  },
  note_secret: {
    audioKey: "vo_note_secret",
    emotion: "whisper",
    lines: [
      "\xAB\u0627\u06AF\u0631 \u0627\u06CC\u0646 \u0627\u062A\u0627\u0642 \u067E\u0646\u0647\u0627\u0646 \u0631\u0627 \u067E\u06CC\u062F\u0627 \u06A9\u0631\u062F\u06CC\u060C \u06CC\u0639\u0646\u06CC \u0647\u0646\u0648\u0632 \u0647\u0648\u0634\u06CC\u0627\u0631\u06CC...\xBB",
      "\xAB\u0622\u0646 \u0686\u06CC\u0632\u06CC \u06A9\u0647 \u062F\u0631 \u0631\u0627\u0647\u0631\u0648\u0647\u0627 \u062F\u0646\u0628\u0627\u0644\u062A \u0645\u06CC\u200C\u0622\u06CC\u062F\u060C \u0641\u0642\u0637 \u0648\u0642\u062A\u06CC \u0631\u0627\u0647 \u0645\u06CC\u200C\u0631\u0648\u062F \u06A9\u0647 \u067E\u0634\u062A\u062A \u0628\u0647 \u0627\u0648 \u0628\u0627\u0634\u062F.\xBB",
      "\xAB\u0628\u0647 \u0645\u062D\u0636 \u0627\u06CC\u0646\u06A9\u0647 \u0628\u0631\u06AF\u0631\u062F\u06CC\u060C \u0645\u06CC\u200C\u0627\u06CC\u0633\u062A\u062F \u0648 \u062F\u0631 \u0633\u06A9\u0648\u062A \u0645\u062D\u0648 \u0645\u06CC\u200C\u0634\u0648\u062F.\xBB",
      "\xAB\u062F\u0631 \u0637\u0628\u0642\u0647 \u067E\u0644\u06A9\u0627\u0646\u060C \u0628\u0647 \u0633\u0627\u06CC\u0647\u200C\u0647\u0627\u06CC \u062F\u0648\u0631 \u0646\u0632\u062F\u06CC\u06A9 \u0646\u0634\u0648\u061B \u0641\u0642\u0637 \u0628\u0647 \u0628\u0627\u0632\u062A\u0627\u0628 \u0646\u0648\u0631 \u0648 \u067E\u0698\u0648\u0627\u06A9 \u0648\u0627\u0642\u0639\u06CC \u0632\u0646\u06AF\u0648\u0644\u0647 \u06AF\u0648\u0634 \u0628\u062F\u0647.\xBB"
    ]
  },
  note_abyss: {
    audioKey: "vo_note_abyss",
    emotion: "cautious",
    lines: [
      "\xAB\u067E\u0631\u062A\u06AF\u0627\u0647 \u0645\u0631\u06A9\u0632\u06CC \u0628\u0633\u06CC\u0627\u0631 \u0639\u0645\u06CC\u0642 \u0627\u0633\u062A\u061B \u0627\u0632 \u0646\u0631\u062F\u0647\u200C\u0647\u0627 \u062E\u0645 \u0646\u0634\u0648.\xBB",
      "\xAB\u0628\u0631\u0627\u06CC \u0628\u0627\u0632 \u06A9\u0631\u062F\u0646 \u062F\u0631\u0648\u0627\u0632\u0647 \u0647\u06CC\u062F\u0631\u0648\u0644\u06CC\u06A9 \u0627\u0646\u062A\u0647\u0627\u06CC \u067E\u0644\u06A9\u0627\u0646\u060C \u062F\u0648 \u0633\u0627\u0645\u0627\u0646\u0647 \u0628\u0627\u06CC\u062F \u0641\u0639\u0627\u0644 \u0634\u0648\u0646\u062F:\xBB",
      "\xAB\u0627\u0648\u0644\u060C \u062F\u0648 \u0622\u06CC\u0646\u0647 \u06AF\u0631\u062F\u0627\u0646 \u0631\u0648\u06CC \u067E\u0644 \u0641\u0644\u0632\u06CC \u0631\u0627 \u0628\u0686\u0631\u062E\u0627\u0646 \u062A\u0627 \u067E\u0631\u062A\u0648 \u0646\u0648\u0631 \u0633\u0628\u0632 \u0628\u0647 \u06AF\u06CC\u0631\u0646\u062F\u0647 \u06A9\u0631\u06CC\u0633\u062A\u0627\u0644\u06CC \u0633\u0645\u062A \u0631\u0627\u0633\u062A \u0628\u062A\u0627\u0628\u062F.\xBB",
      "\xAB\u062F\u0648\u0645\u060C \u0628\u0647 \u0635\u062F\u0627\u06CC \u067E\u0698\u0648\u0627\u06A9 \u0632\u0646\u06AF\u0648\u0644\u0647 \u0627\u0632 \u0633\u0647 \u062F\u0631\u06CC\u0686\u0647 \u062A\u0647\u0648\u06CC\u0647 \u06AF\u0648\u0634 \u0628\u062F\u0647 \u0648 \u062F\u0631\u06CC\u0686\u0647\u200C\u0627\u06CC \u0631\u0627 \u0641\u0639\u0627\u0644 \u06A9\u0646 \u06A9\u0647 \u0635\u062F\u0627\u06CC \u0648\u0627\u0642\u0639\u06CC \u0627\u0632 \u0622\u0646 \u0645\u06CC\u200C\u0622\u06CC\u062F.\xBB"
    ]
  },
  note_pump: {
    audioKey: "vo_note_pump",
    emotion: "nervous",
    lines: [
      "\xAB\u0633\u0637\u062D \u0622\u0628 \u062F\u0631 \u062A\u0648\u0646\u0644 \u067E\u0627\u06CC\u06CC\u0646 \u0628\u0627\u0644\u0627 \u0622\u0645\u062F\u0647 \u0648 \u062F\u0631\u0650 \u062E\u0631\u0648\u062C \u0646\u0647\u0627\u06CC\u06CC \u0632\u06CC\u0631 \u0641\u0634\u0627\u0631 \u0642\u0641\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A.\xBB",
      "\xAB\u0686\u06CC\u0632\u06CC \u0632\u06CC\u0631 \u0622\u0628 \u062D\u0631\u06A9\u062A \u0645\u06CC\u200C\u06A9\u0646\u062F... \u0646\u0628\u0627\u06CC\u062F \u0632\u06CC\u0627\u062F \u062F\u0631 \u0622\u0628 \u0628\u0645\u0627\u0646\u06CC.\xBB",
      "\xAB\u0628\u0631\u0627\u06CC \u062A\u062E\u0644\u06CC\u0647 \u0622\u0628\u060C \u0633\u0647 \u0634\u06CC\u0631 \u0641\u0634\u0627\u0631 \u0631\u0627 \u062F\u0642\u06CC\u0642\u0627\u064B \u0628\u0647 \u0627\u06CC\u0646 \u062A\u0631\u062A\u06CC\u0628 \u0628\u0686\u0631\u062E\u0627\u0646: \u0627\u0648\u0644 \u0622\u0628\u06CC\u060C \u062F\u0648\u0645 \u0642\u0631\u0645\u0632\u060C \u0633\u0648\u0645 \u0632\u0631\u062F.\xBB",
      "\xAB\u06CC\u0627 \u06A9\u0644\u06CC\u062F \u0642\u0637\u0639 \u0627\u0636\u0637\u0631\u0627\u0631\u06CC \u067E\u0645\u067E \u0631\u0648\u06CC \u0633\u062A\u0648\u0646 \u0627\u0646\u062A\u0647\u0627\u06CC\u06CC \u0633\u0645\u062A \u0686\u067E \u0631\u0627 \u0628\u0632\u0646.\xBB"
    ]
  }
};
var SELF_TALK_LINES = {
  start: {
    audioKey: "vo_talk_start",
    emotion: "cautious",
    text: "\u0627\u06CC\u0646\u062C\u0627 \u06A9\u062C\u0627\u0633\u062A... \u0647\u0648\u0627 \u0686\u0642\u062F\u0631 \u0633\u0646\u06AF\u06CC\u0646\u0647.",
    durationSec: 4.5
  },
  slam: {
    audioKey: "vo_talk_slam",
    emotion: "surprised",
    text: "\u0627\u06CC\u0646 \u062F\u0631... \u062E\u0648\u062F\u0634 \u0628\u0633\u062A\u0647 \u0634\u062F\u061F",
    durationSec: 3.3
  },
  footsteps: {
    audioKey: "vo_talk_footsteps",
    emotion: "whisper",
    text: "\u0635\u062F\u0627\u06CC \u0642\u062F\u0645 \u0628\u0648\u062F... \u0648\u0644\u06CC \u0647\u06CC\u0686\u200C\u06A9\u0633 \u0627\u06CC\u0646\u062C\u0627 \u0646\u06CC\u0633\u062A.",
    durationSec: 5.5
  },
  ch2: {
    audioKey: "vo_talk_ch2",
    emotion: "surprised",
    text: "\u062E\u062F\u0627\u06CC \u0645\u0646... \u0627\u06CC\u0646 \u067E\u0631\u062A\u06AF\u0627\u0647 \u0686\u0642\u062F\u0631 \u0639\u0645\u06CC\u0642\u0647.",
    durationSec: 4.2
  },
  ch3: {
    audioKey: "vo_talk_ch3",
    emotion: "nervous",
    text: "\u0622\u0628 \u0647\u0645\u0647\u200C\u062C\u0627 \u0631\u0648 \u06AF\u0631\u0641\u062A\u0647... \u06CC\u0647 \u0686\u06CC\u0632\u06CC \u0632\u06CC\u0631 \u0622\u0628 \u062A\u06A9\u0648\u0646 \u0645\u06CC\u200C\u062E\u0648\u0631\u0647.",
    durationSec: 5.2
  },
  scared: {
    audioKey: "vo_talk_scared",
    emotion: "surprised",
    text: "\u06CC\u0627 \u062E\u062F\u0627... \u0627\u0648\u0646 \u0686\u06CC \u0628\u0648\u062F\u061F! \u0628\u0627\u06CC\u062F \u0627\u0632 \u0627\u06CC\u0646\u062C\u0627 \u0628\u0631\u0645 \u0628\u06CC\u0631\u0648\u0646!",
    durationSec: 4
  },
  fuse: {
    audioKey: "vo_talk_fuse",
    emotion: "cautious",
    text: "\u0627\u06CC\u0646 \u06CC\u06A9\u06CC \u0627\u0632 \u0641\u06CC\u0648\u0632\u0647\u0627\u0633\u062A. \u0628\u0627\u06CC\u062F \u062C\u0639\u0628\u0647 \u0628\u0631\u0642 \u0631\u0648 \u067E\u06CC\u062F\u0627 \u06A9\u0646\u0645.",
    durationSec: 4.5
  }
};
var EMOTION_PREFIX = {
  cautious: "",
  nervous: "\u0628\u0627 \u0627\u0636\u0637\u0631\u0627\u0628: ",
  surprised: "",
  whisper: "\u0632\u0645\u0632\u0645\u0647: "
};
var PersianVoiceSystem = class {
  audio;
  onSubtitle;
  activeSource = null;
  activeLines = [];
  activeThresholds = [];
  activeEmotion = "cautious";
  activeElapsed = 0;
  activeDuration = 0;
  lastShownIdx = -1;
  isPlaying = false;
  isReadingLetter = false;
  onCompleteCb = null;
  spokenSelfTalks = /* @__PURE__ */ new Set();
  selfTalkCooldown = 0;
  constructor(audio, onSubtitle) {
    this.audio = audio;
    this.onSubtitle = onSubtitle;
  }
  reset() {
    this.stop();
    this.spokenSelfTalks.clear();
    this.selfTalkCooldown = 0;
  }
  isActive() {
    return this.isPlaying;
  }
  readNote(noteId, onComplete) {
    this.stop();
    const script = NOTE_VOICE_SCRIPTS[noteId];
    if (!script) {
      onComplete?.();
      return;
    }
    this.activeLines = script.lines;
    this.activeEmotion = script.emotion;
    this.activeElapsed = 0;
    this.lastShownIdx = -1;
    this.isPlaying = true;
    this.isReadingLetter = true;
    this.onCompleteCb = onComplete ?? null;
    this.audio.setAmbientDuck(0.42);
    const played = this.audio.playVoice(script.audioKey, 1, () => {
      if (this.isPlaying && this.isReadingLetter) {
        this.finishCurrent();
      }
    });
    if (played) {
      this.activeSource = played.source;
      this.activeDuration = Math.max(4, played.duration);
    } else {
      const totalChars = script.lines.reduce((s, l) => s + l.length, 0);
      this.activeDuration = Math.max(8, totalChars * 0.075);
      this.tryWebSpeechFallback(script.lines.join(" "), script.emotion);
    }
    this.computeLineThresholds();
    this.emitSubtitleForIndex(0);
  }
  speakSelfTalk(key, force = false) {
    if (this.isReadingLetter) return;
    if (!force && (this.spokenSelfTalks.has(key) || this.selfTalkCooldown > 0 || this.isPlaying)) {
      return;
    }
    const def = SELF_TALK_LINES[key];
    if (!def) return;
    this.spokenSelfTalks.add(key);
    this.selfTalkCooldown = 10;
    this.stop();
    this.activeLines = [def.text];
    this.activeEmotion = def.emotion;
    this.activeElapsed = 0;
    this.lastShownIdx = -1;
    this.isPlaying = true;
    this.isReadingLetter = false;
    this.onCompleteCb = null;
    const played = this.audio.playVoice(def.audioKey, 0.92, () => {
      if (this.isPlaying && !this.isReadingLetter) {
        this.finishCurrent();
      }
    });
    if (played) {
      this.activeSource = played.source;
      this.activeDuration = Math.max(2.2, played.duration);
    } else {
      this.activeDuration = def.durationSec;
      this.tryWebSpeechFallback(def.text, def.emotion);
    }
    this.computeLineThresholds();
    this.emitSubtitleForIndex(0);
  }
  stop() {
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
      } catch {
      }
      this.activeSource = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
      }
    }
    if (this.isReadingLetter) {
      this.audio.setAmbientDuck(1);
    }
    this.isPlaying = false;
    this.isReadingLetter = false;
    this.activeLines = [];
    this.activeThresholds = [];
    this.lastShownIdx = -1;
    this.onCompleteCb = null;
  }
  update(dt) {
    if (this.selfTalkCooldown > 0) {
      this.selfTalkCooldown = Math.max(0, this.selfTalkCooldown - dt);
    }
    if (!this.isPlaying || this.activeLines.length === 0) return;
    this.activeElapsed += dt;
    const progress = Math.min(1, this.activeElapsed / Math.max(0.1, this.activeDuration));
    let idx = 0;
    for (let i = 0; i < this.activeThresholds.length; i++) {
      if (progress >= this.activeThresholds[i]) {
        idx = i;
      }
    }
    if (idx !== this.lastShownIdx) {
      this.emitSubtitleForIndex(idx);
    }
    if (this.activeElapsed >= this.activeDuration + 0.35) {
      this.finishCurrent();
    }
  }
  finishCurrent() {
    const cb = this.onCompleteCb;
    this.stop();
    cb?.();
  }
  computeLineThresholds() {
    const weights = this.activeLines.map((l) => Math.max(12, l.length));
    const total = weights.reduce((a, b) => a + b, 0);
    let accum = 0;
    this.activeThresholds = weights.map((w) => {
      const start = accum / total;
      accum += w;
      return start;
    });
  }
  emitSubtitleForIndex(idx) {
    if (idx < 0 || idx >= this.activeLines.length) return;
    this.lastShownIdx = idx;
    const line = this.activeLines[idx];
    const prefix = EMOTION_PREFIX[this.activeEmotion];
    const remainingFrac = idx + 1 < this.activeThresholds.length ? this.activeThresholds[idx + 1] - this.activeThresholds[idx] : 1 - this.activeThresholds[idx];
    const dur = Math.max(2.6, remainingFrac * this.activeDuration + 0.6);
    const isHorror = this.activeEmotion === "whisper" || this.activeEmotion === "nervous";
    this.onSubtitle(`${prefix}${line}`, isHorror, dur);
  }
  tryWebSpeechFallback(text, emotion) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      const synth = window.speechSynthesis;
      const voices = synth.getVoices?.() ?? [];
      const faVoice = voices.find((v) => v.lang.toLowerCase().startsWith("fa"));
      if (!faVoice) return;
      const utter = new SpeechSynthesisUtterance(text);
      utter.voice = faVoice;
      utter.lang = "fa-IR";
      utter.rate = emotion === "whisper" ? 0.84 : emotion === "nervous" ? 0.96 : 0.9;
      utter.pitch = emotion === "surprised" ? 1.04 : emotion === "whisper" ? 0.82 : 0.9;
      utter.volume = emotion === "whisper" ? 0.7 : 0.92;
      synth.cancel();
      synth.speak(utter);
    } catch {
    }
  }
};

// src/main.ts
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";

// src/jinn.ts
import * as THREE8 from "three";
var JINN_HEAD = new THREE8.Vector3(0, 1.98, 0.3);
var Jinn = class {
  group = new THREE8.Group();
  light = new THREE8.PointLight(11191512, 0, 2.6, 1.6);
  head = new THREE8.Group();
  jaw = new THREE8.Group();
  maw;
  arms = [];
  hair = [];
  mouth = 0;
  reach = 0;
  constructor(scene) {
    const pbr = createRealisticSkinPbr();
    const skin = new THREE8.MeshStandardMaterial({
      color: 11844532,
      map: pbr.map,
      normalMap: pbr.normalMap,
      normalScale: new THREE8.Vector2(2.4, 2.4),
      roughness: 0.55,
      emissive: 724750
    });
    const dark = new THREE8.MeshStandardMaterial({ color: 460810, roughness: 0.9, side: THREE8.DoubleSide });
    const mouthMat = new THREE8.MeshBasicMaterial({ color: 327680 });
    const teeth = new THREE8.MeshStandardMaterial({ color: 10259036, roughness: 0.3 });
    const eye = new THREE8.MeshBasicMaterial({ color: new THREE8.Color(7, 6, 4.5) });
    const hoof = new THREE8.MeshStandardMaterial({ color: 1314829, roughness: 0.3, metalness: 0.2 });
    const add = (p, g, m, x = 0, y = 0, z = 0) => {
      const mesh = new THREE8.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      p.add(mesh);
      return mesh;
    };
    const bone = (p, len, r1, r2, m = skin) => {
      add(p, new THREE8.CylinderGeometry(r1, r2, len, 10), m, 0, -len / 2, 0);
      add(p, new THREE8.SphereGeometry(r2 * 1.35, 10, 8), m, 0, -len, 0);
    };
    const torso = new THREE8.Group();
    torso.position.set(0, 1, 0);
    torso.rotation.x = 0.28;
    this.group.add(torso);
    add(torso, new THREE8.CylinderGeometry(0.2, 0.09, 0.8, 14), skin, 0, 0.42, 0).scale.z = 0.62;
    for (let i = 0; i < 6; i++) {
      const rib = add(torso, new THREE8.TorusGeometry(0.175 - i * 0.012, 0.012, 6, 20, Math.PI), skin, 0, 0.68 - i * 0.075, 0.015);
      rib.rotation.x = Math.PI / 2;
    }
    for (let i = 0; i < 9; i++) add(torso, new THREE8.SphereGeometry(0.035, 8, 6), skin, 0, 0.08 + i * 0.085, -0.12);
    const robeGeo = new THREE8.CylinderGeometry(0.17, 0.42, 0.95, 28, 6, true);
    const rp = robeGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const y = rp.getY(i);
      if (y < -0.4) rp.setY(i, y + Math.abs(Math.sin(i * 7.3)) * 0.3);
      rp.setX(i, rp.getX(i) * (1 + Math.sin(i * 3.1) * 0.09));
    }
    robeGeo.computeVertexNormals();
    add(this.group, robeGeo, dark, 0, 0.82, 0);
    for (const s of [-1, 1]) {
      const hip = new THREE8.Group();
      hip.position.set(s * 0.11, 1, 0);
      hip.rotation.x = -0.45;
      this.group.add(hip);
      bone(hip, 0.52, 0.065, 0.04);
      const knee = new THREE8.Group();
      knee.position.y = -0.52;
      knee.rotation.x = 0.9;
      hip.add(knee);
      bone(knee, 0.62, 0.04, 0.026);
      add(knee, new THREE8.CylinderGeometry(0.035, 0.075, 0.12, 8), hoof, 0, -0.66, 0).rotation.x = -0.45;
    }
    for (const s of [-1, 1]) {
      const shoulder = new THREE8.Group();
      shoulder.position.set(s * 0.24, 1.66, 0.19);
      this.group.add(shoulder);
      bone(shoulder, 0.55, 0.05, 0.03);
      const elbow = new THREE8.Group();
      elbow.position.y = -0.55;
      shoulder.add(elbow);
      bone(elbow, 0.62, 0.032, 0.022);
      for (let f = 0; f < 5; f++) {
        const finger = new THREE8.Group();
        finger.position.set((f - 2) * 0.022, -0.64, 0);
        finger.rotation.z = (f - 2) * 0.17;
        finger.rotation.x = -0.25;
        elbow.add(finger);
        bone(finger, 0.2, 0.012, 7e-3);
        add(finger, new THREE8.ConeGeometry(0.01, 0.12, 6), hoof, 0, -0.26, 0.015).rotation.x = Math.PI - 0.25;
      }
      this.arms.push({ shoulder, elbow, side: s });
    }
    this.head.position.copy(JINN_HEAD);
    this.group.add(this.head);
    add(torso, new THREE8.CylinderGeometry(0.045, 0.06, 0.24, 10), skin, 0, 0.9, 0.03);
    add(this.head, new THREE8.SphereGeometry(0.145, 32, 24), skin, 0, 0.03, -0.01).scale.set(0.9, 1.15, 0.95);
    for (const s of [-1, 1]) {
      add(this.head, new THREE8.SphereGeometry(0.047, 16, 12), mouthMat, s * 0.052, 0.055, 0.104).scale.set(0.95, 1.2, 0.55);
      add(this.head, new THREE8.SphereGeometry(65e-4, 8, 6), eye, s * (s > 0 ? 0.048 : 0.056), s > 0 ? 0.062 : 0.046, 0.133);
      const horn = add(this.head, new THREE8.ConeGeometry(0.022, 0.24, 7), hoof, s * 0.085, 0.21, -0.02);
      horn.rotation.z = -s * 0.5;
      horn.rotation.x = -0.35;
    }
    add(this.head, new THREE8.ConeGeometry(0.014, 0.05, 4), mouthMat, 0, 5e-3, 0.13).rotation.x = Math.PI;
    this.maw = add(this.head, new THREE8.SphereGeometry(0.07, 22, 16), mouthMat, 0, -0.082, 0.082);
    this.jaw.position.set(0, -0.055, 0.02);
    this.head.add(this.jaw);
    add(this.jaw, new THREE8.TorusGeometry(0.066, 0.013, 8, 18, Math.PI), skin, 0, -0.052, 0.062).rotation.x = Math.PI * 0.62;
    for (let i = 0; i < 15; i++) {
      const u = (i - 7) / 7;
      const x = u * 0.058 + Math.sin(i * 9.1) * 2e-3;
      const z = 0.14 - u * u * 0.034;
      const len = 0.016 + Math.abs(Math.sin(i * 5.7)) * 0.03;
      const top = add(this.head, new THREE8.ConeGeometry(38e-4, len, 5), teeth, x, -0.035 - len / 2 - u * u * 0.012, z);
      top.rotation.set(Math.PI, 0, Math.sin(i * 3.3) * 0.18);
      add(this.jaw, new THREE8.ConeGeometry(34e-4, len * 0.85, 5), teeth, x, -0.062 + len / 2 + u * u * 0.012, z - 0.018).rotation.z = Math.sin(i * 7) * 0.2;
    }
    for (let i = 0; i < 90; i++) {
      const a = Math.PI * 0.36 + i / 89 * Math.PI * 1.28;
      const x = Math.sin(a) * 0.13;
      const z = Math.cos(a) * 0.13;
      const len = 0.45 + Math.abs(Math.sin(i * 12.9)) * 0.55;
      const curve = new THREE8.CatmullRomCurve3([
        new THREE8.Vector3(x * 0.3, 0.19, z * 0.3),
        new THREE8.Vector3(x * 1.15, 0.08, z * 1.1),
        new THREE8.Vector3(x * 1.25, -len * 0.45, z * 1.2 + Math.sin(i) * 0.04),
        new THREE8.Vector3(x * 1.1 + Math.sin(i * 5) * 0.06, -len, z)
      ]);
      this.hair.push(add(this.head, new THREE8.TubeGeometry(curve, 10, 28e-4, 3), dark));
    }
    this.group.visible = false;
    scene.add(this.group);
    scene.add(this.light);
  }
  place(pos, lookAt) {
    this.group.position.copy(pos);
    this.group.lookAt(lookAt.x, pos.y, lookAt.z);
    this.group.visible = true;
  }
  headWorld(out) {
    return out.copy(JINN_HEAD).applyQuaternion(this.group.quaternion).add(this.group.position);
  }
  hide() {
    this.group.visible = false;
    this.light.intensity = 0;
    this.mouth = 0;
    this.reach = 0;
  }
  update(t) {
    if (!this.group.visible) return;
    const twitch = Math.sin(t * 2.3) > 0.82 ? Math.sin(t * 61) : 0;
    this.head.rotation.set(Math.sin(t * 1.7) * 0.06, twitch * 0.16, Math.sin(t * 0.9) * 0.22 + twitch * 0.2);
    this.jaw.rotation.x = 0.05 + this.mouth * 0.95 + Math.sin(t * 47) * 0.06 * this.mouth;
    this.jaw.position.y = -0.055 - this.mouth * 0.07;
    this.maw.scale.set(0.95, 0.45 + this.mouth * 1.15, 0.75);
    this.maw.position.y = -0.072 - this.mouth * 0.04;
    for (const a of this.arms) {
      a.shoulder.rotation.set(-this.reach * 1.35 + Math.sin(t * 3 + a.side) * 0.07, 0, a.side * (0.13 + this.reach * 0.25));
      a.elbow.rotation.x = -this.reach * 0.75 - 0.15;
    }
    this.hair.forEach((h, i) => h.rotation.z = Math.sin(t * 3 + i) * 0.025 * (1 + this.mouth * 3));
    this.headWorld(this.light.position);
    this.light.position.x += Math.sin(this.group.rotation.y) * 0.45;
    this.light.position.z += Math.cos(this.group.rotation.y) * 0.45;
    this.light.position.y -= 0.3;
    this.light.intensity = 0.25 + this.mouth * 0.7;
  }
};

// src/scares.ts
import * as THREE9 from "three";
var ScareDirector = class {
  constructor(jinn, audio, host) {
    this.jinn = jinn;
    this.audio = audio;
    this.host = host;
  }
  jinn;
  audio;
  host;
  mode = "none";
  scare = 0;
  // شدت افکت تصویری ۰ تا ۱
  flash = 0;
  t = 0;
  dist = 1;
  turnCooldown = 0;
  stalkCooldown = 55;
  banish = 0;
  count = 0;
  lastYaw = 0;
  yawAccum = 0;
  ray = new THREE9.Raycaster();
  fwd = new THREE9.Vector3();
  camPos = new THREE9.Vector3();
  tmp = new THREE9.Vector3();
  reset() {
    this.mode = "none";
    this.jinn.hide();
    document.body.classList.remove("scaring");
    this.scare = this.flash = this.yawAccum = 0;
    this.turnCooldown = 0;
    this.stalkCooldown = 55;
    this.count = 0;
  }
  /** بازیکن هنگام شنیدن قدم‌ها برگشت */
  onTurnedAround() {
    if (this.host.level() === "off" || this.mode !== "none" || this.turnCooldown > 0) return;
    const chance = this.count === 0 ? 1 : this.host.level() === "intense" ? 0.85 : 0.55;
    if (Math.random() > chance) return;
    this.mode = "pending";
    this.t = 0.18;
  }
  /** فاصله آزاد تا دیوار در جهت افقی دوربین */
  clearance(max) {
    this.host.camera.getWorldPosition(this.camPos);
    this.host.camera.getWorldDirection(this.fwd);
    this.fwd.y = 0;
    this.fwd.normalize();
    this.ray.set(this.camPos, this.fwd);
    this.ray.far = max;
    this.ray.camera = this.host.camera;
    const meshes = this.host.scene.children.filter((o) => o.isMesh && o.visible && !o.material.transparent);
    const hit = this.ray.intersectObjects(meshes, false)[0];
    return hit ? hit.distance : max;
  }
  jump() {
    this.mode = "jump";
    this.t = 0;
    this.count++;
    this.turnCooldown = this.host.level() === "intense" ? 25 : 45;
    document.body.classList.add("scaring");
    this.dist = THREE9.MathUtils.clamp(this.clearance(1.6) - 0.35, 0.55, 1.15);
    this.audio.stopAllStalkerSounds();
    this.audio.play2D(this.count % 2 ? "jinn_scream" : "jinn_shriek", 1);
    this.audio.play2D("sting", 0.8);
    this.host.subtitle("[\u062C\u06CC\u063A!]", true, 1.6);
    navigator.vibrate?.([90, 40, 220]);
  }
  spawnStalker() {
    const d = this.clearance(14) - 0.8;
    if (d < 4.5) return false;
    const pos = this.camPos.clone().addScaledVector(this.fwd, d);
    pos.y = this.camPos.y - 1.68;
    this.jinn.place(pos, this.camPos);
    this.mode = "stalk";
    this.banish = 0;
    this.audio.play2D("jinn_growl", 0.75);
    this.host.subtitle("[\u062C\u0646! \u0646\u0648\u0631 \u0686\u0631\u0627\u063A\u200C\u0642\u0648\u0647 \u0631\u0627 \u0631\u0648\u06CC \u0635\u0648\u0631\u062A\u0634 \u0646\u06AF\u0647 \u062F\u0627\u0631!]", true, 4);
    return true;
  }
  dissolve() {
    this.mode = "dissolve";
    this.t = 0;
    this.audio.play2D("jinn_shriek", 0.6, 1.25);
    this.host.subtitle("[\u062C\u0646 \u062F\u0631 \u0646\u0648\u0631 \u0633\u0648\u062E\u062A \u0648 \u0645\u062D\u0648 \u0634\u062F]", false, 2.6);
    this.host.onBanished();
  }
  update(dt, time, yaw, allowStalk) {
    this.turnCooldown -= dt;
    this.scare = Math.max(0, this.scare - dt * 1.3);
    this.flash = Math.max(0, this.flash - dt * 4);
    const cam = this.host.camera;
    let d = yaw - this.lastYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.lastYaw = yaw;
    this.yawAccum = this.yawAccum * Math.max(0, 1 - dt * 3) + d;
    if (Math.abs(this.yawAccum) > 2.3 && this.turnCooldown <= -40) {
      this.yawAccum = 0;
      if (Math.random() < 0.4) this.onTurnedAround();
    }
    if (this.mode === "pending") {
      this.t -= dt;
      if (this.t <= 0) this.jump();
    } else if (this.mode === "jump") {
      this.t += dt;
      cam.getWorldPosition(this.camPos);
      cam.getWorldDirection(this.fwd);
      this.fwd.y = 0;
      this.fwd.normalize();
      const rush = THREE9.MathUtils.smoothstep(this.t, 0, 0.22);
      const lunge = THREE9.MathUtils.smoothstep(this.t, 0.75, 1.15);
      const dist = this.dist + (1 - rush) * 0.9 - lunge * (this.dist - 0.42) + JINN_HEAD.z;
      const pos = this.camPos.clone().addScaledVector(this.fwd, dist);
      pos.y = this.camPos.y - JINN_HEAD.y - 0.02;
      this.jinn.place(pos, this.camPos);
      this.jinn.mouth = THREE9.MathUtils.smoothstep(this.t, 0, 0.14);
      this.jinn.reach = rush;
      cam.rotation.x = THREE9.MathUtils.lerp(cam.rotation.x, 0, rush);
      const shake = 0.035 * (1 - this.t / 1.4);
      cam.rotation.x += Math.sin(time * 71) * shake;
      cam.rotation.y += Math.sin(time * 83) * shake;
      cam.rotation.z += Math.sin(time * 57) * shake * 1.5;
      this.scare = 1;
      if (this.t < 0.06 && !this.host.reduceFlash()) this.flash = 0.7;
      if (this.t > 1.3) {
        this.jinn.hide();
        this.mode = "none";
        document.body.classList.remove("scaring");
        this.host.onCaught();
      }
    } else if (this.mode === "stalk") {
      cam.getWorldPosition(this.camPos);
      cam.getWorldDirection(this.fwd);
      this.jinn.headWorld(this.tmp).sub(this.camPos);
      const range = this.tmp.length();
      const lit = this.host.flashlightOn() && this.tmp.normalize().dot(this.fwd) > 0.965;
      this.banish = Math.max(0, this.banish + (lit ? dt : -dt * 0.5));
      const toCam = this.camPos.clone().sub(this.jinn.group.position);
      toCam.y = 0;
      const flat = toCam.length();
      const speed = (this.host.level() === "intense" ? 1.6 : 1.1) * (lit ? 0.3 : 1);
      this.jinn.group.position.addScaledVector(toCam.normalize(), speed * dt);
      this.jinn.group.lookAt(this.camPos.x, this.jinn.group.position.y, this.camPos.z);
      this.jinn.reach = THREE9.MathUtils.clamp(1 - (range - 1.5) / 6, 0, 1);
      this.jinn.mouth = lit ? this.banish / 1.7 : 0.15;
      this.scare = Math.max(this.scare, THREE9.MathUtils.clamp(1 - range / 9, 0, 0.6));
      if (this.banish > 1.7) this.dissolve();
      else if (flat < 1.35) this.jump();
      else if (range > 30) this.reset();
    } else if (this.mode === "dissolve") {
      this.t += dt;
      const k = Math.max(0.02, 1 - this.t / 0.7);
      this.jinn.group.scale.set(k, 1 + this.t, k);
      if (this.t > 0.7) {
        this.jinn.group.scale.setScalar(1);
        this.jinn.hide();
        this.mode = "none";
      }
    } else if (allowStalk && this.host.level() !== "off") {
      this.stalkCooldown -= dt;
      if (this.stalkCooldown <= 0) {
        const ok = this.spawnStalker();
        this.stalkCooldown = ok ? (this.host.level() === "intense" ? 55 : 90) + Math.random() * 30 : 4;
      }
    }
    this.jinn.update(time);
  }
  isBusy() {
    return this.mode === "jump";
  }
};

// src/cinematic.ts
import * as THREE10 from "three";
var Cinematics = class {
  constructor(camera, jinn, audio, voice) {
    this.camera = camera;
    this.jinn = jinn;
    this.audio = audio;
    this.voice = voice;
    document.getElementById("btn-cine-skip").addEventListener("click", () => this.skip());
  }
  camera;
  jinn;
  audio;
  voice;
  shots = [];
  i = 0;
  t = 0;
  fired = /* @__PURE__ */ new Set();
  done = null;
  root = document.getElementById("cine");
  title = document.getElementById("cine-title");
  fade = document.getElementById("cine-fade");
  a = new THREE10.Vector3();
  b = new THREE10.Vector3();
  get active() {
    return this.done !== null;
  }
  play(title, shots, done) {
    this.shots = shots;
    this.done = done;
    this.i = 0;
    this.t = 0;
    this.fired.clear();
    this.title.textContent = title;
    this.root.classList.add("active");
    this.audio.setAmbientDuck(0.5);
    this.audio.play2D("cine_drone", 0.7);
    this.startShot();
  }
  startShot() {
    const s = this.shots[this.i];
    this.fired.clear();
    this.jinn.hide();
    if (s.say) this.voice.speakSelfTalk(s.say, true);
  }
  skip() {
    if (!this.done) return;
    this.voice.stop();
    this.finish();
  }
  cancel() {
    this.done = null;
    this.root.classList.remove("active");
    this.jinn.hide();
  }
  finish() {
    const cb = this.done;
    this.cancel();
    this.audio.setAmbientDuck(1);
    cb?.();
  }
  update(dt, time) {
    if (!this.done) return;
    this.t += dt;
    let s = this.shots[this.i];
    if (this.t >= s.dur) {
      this.i++;
      this.t = 0;
      if (this.i >= this.shots.length) return this.finish();
      this.startShot();
      s = this.shots[this.i];
    }
    const k = THREE10.MathUtils.smoothstep(this.t / s.dur, 0, 1);
    const lerp = (out, p, q) => out.set(...p).lerp(this.b.set(...q), k);
    this.camera.position.copy(lerp(this.a, s.from, s.to));
    const sh = s.shake ?? 4e-3;
    this.camera.position.x += Math.sin(time * 2.1) * sh;
    this.camera.position.y += Math.sin(time * 3.3) * sh;
    this.camera.lookAt(lerp(this.a, s.look, s.lookTo ?? s.look));
    this.camera.rotation.z += s.roll ?? 0;
    const fov = THREE10.MathUtils.lerp(s.fov?.[0] ?? 62, s.fov?.[1] ?? 56, k);
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    s.sfx?.forEach(([at, key, vol], n) => {
      if (this.t >= at && !this.fired.has(n)) {
        this.fired.add(n);
        this.audio.play2D(key, vol);
      }
    });
    if (s.jinn) {
      lerp(this.a, s.jinn.from, s.jinn.to);
      this.jinn.place(this.a, this.camera.position);
      this.jinn.mouth = THREE10.MathUtils.lerp(s.jinn.mouth?.[0] ?? 0, s.jinn.mouth?.[1] ?? 0, k);
      this.jinn.reach = THREE10.MathUtils.lerp(s.jinn.reach?.[0] ?? 0, s.jinn.reach?.[1] ?? 0, k);
      this.jinn.update(time);
    }
    const edge = Math.min(this.t, s.dur - this.t);
    this.fade.style.opacity = String(Math.max(0, 1 - edge / 0.35));
  }
};
var CUTSCENES = {
  intro: {
    title: "\u0633\u0627\u0639\u062A \u06F0\u06F3:\u06F1\u06F5 \u0628\u0627\u0645\u062F\u0627\u062F",
    shots: [
      { dur: 4.5, from: [0.9, 2.6, -24], to: [0.3, 2, -17.5], look: [0, 1.2, -28], fov: [70, 60], sfx: [[1.5, "water_drip", 0.7], [3, "pipe_creak", 0.6]] },
      { dur: 4, from: [-0.8, 0.35, -9], to: [-0.3, 0.5, -7.2], look: [-0.9, 0.6, -7], roll: 0.09, sfx: [[1, "whisper_behind", 0.6]] },
      { dur: 3.5, from: [0.3, 1.7, -2], to: [0.1, 1.7, -3], look: [0, 1.6, -16], jinn: { from: [-0.9, 0, -15.5], to: [0.9, 0, -15.5] }, sfx: [[0.2, "sting", 0.45]] },
      { dur: 5.2, from: [0, 1, 0.4], to: [0, 1.68, 0], look: [0, 0.2, -4], lookTo: [0, 1.6, -9], say: "start" }
    ]
  },
  firstFuse: {
    title: "\u0627\u0648 \u0628\u06CC\u062F\u0627\u0631 \u0634\u062F",
    shots: [
      { dur: 3, from: [0.6, 1.9, -6], to: [0.2, 1.8, -8], look: [0, 1.7, -17], sfx: [[0.2, "door_slam", 0.8], [1.6, "heartbeat", 0.9]] },
      { dur: 4.6, from: [0.1, 1.75, -18.8], to: [0, 1.9, -20.3], look: [0, 1.85, -23], fov: [60, 40], say: "fuse", jinn: { from: [0, 0, -23.5], to: [0, 0, -22.4], mouth: [0, 0.3] }, sfx: [[0.4, "jinn_growl", 0.8]] },
      { dur: 1.3, from: [0, 1.96, -20.6], to: [0, 1.98, -20.9], look: [0, 1.98, -22], shake: 0.03, jinn: { from: [0, 0, -22.2], to: [0, 0, -21.7], mouth: [0.6, 1], reach: [0.4, 1] }, sfx: [[0, "jinn_scream", 1]] }
    ]
  },
  ch2: {
    title: "\u0641\u0635\u0644 \u062F\u0648\u0645 \u2014 \u067E\u0631\u062A\u06AF\u0627\u0647",
    shots: [
      { dur: 4.4, from: [0, 1.9, -30], to: [-2, 6, -34], look: [0, 0, -46], lookTo: [2, -16, -48], fov: [65, 78], say: "ch2" },
      { dur: 4, from: [3.5, 0.9, -40], to: [2.6, 1.3, -41], look: [0, 1.2, -45], jinn: { from: [0, -2.6, -45], to: [0, 0, -45], reach: [1, 0.1] }, sfx: [[0.3, "pipe_creak", 0.9], [1.4, "jinn_growl", 0.8]] },
      { dur: 1.6, from: [0, 1.95, -42.8], to: [0, 1.98, -43.6], look: [0, 1.98, -45], shake: 0.025, jinn: { from: [0, 0, -45], to: [0, 0, -44.6], mouth: [0.2, 1], reach: [0, 1] }, sfx: [[0.2, "jinn_shriek", 1], [0.2, "sting", 0.7]] }
    ]
  },
  ch3: {
    title: "\u0641\u0635\u0644 \u0633\u0648\u0645 \u2014 \u0622\u0628 \u0633\u06CC\u0627\u0647",
    shots: [
      { dur: 5.4, from: [0, 2.6, -64], to: [1.5, 0.3, -71], look: [0, -0.8, -82], say: "ch3", sfx: [[2, "water_drip", 0.9]] },
      { dur: 4.2, from: [1.2, -0.1, -73.5], to: [0.8, 0.2, -74.5], look: [0, 0.2, -78], fov: [60, 44], jinn: { from: [0, -3.4, -77.5], to: [0, -1.55, -77.5], mouth: [0, 0.7], reach: [0, 0.5] }, sfx: [[0.3, "step_water", 1], [1.2, "jinn_growl", 0.9], [2.8, "jinn_scream", 0.8]] }
    ]
  },
  finale: {
    title: "\u0631\u0647\u0627\u06CC\u06CC\u061F",
    shots: [
      { dur: 4.5, from: [0, 0.5, -90], to: [0, 0.5, -93.6], look: [0, 0.3, -97], sfx: [[0.2, "door_unlock", 1]] },
      { dur: 3.5, from: [0, 0.6, -92.5], to: [0, 0.6, -91.8], look: [0, 0.6, -86], say: "footsteps", sfx: [[0.2, "step_water", 1], [1, "step_water", 1]] },
      { dur: 1.8, from: [0, 0.78, -92], to: [0, 0.78, -91.6], look: [0, 0.78, -88], shake: 0.03, jinn: { from: [0, -1.2, -89.6], to: [0, -1.2, -91], mouth: [0.4, 1], reach: [0.2, 1] }, sfx: [[0, "jinn_scream", 1], [0, "sting", 1]] }
    ]
  }
};

// src/decor.ts
import * as THREE11 from "three";
var AMULETS = [
  [-1.15, 1.05, -3],
  [7.7, 1.15, -11.2],
  [-8.6, 1.15, -11.4],
  [6.8, 1, -35],
  [-6.8, 1, -48],
  [5.8, -0.1, -70],
  [-5.8, -0.1, -92]
];
function buildDecor(scene, camera, interactables, getFlags, onAmulet) {
  const canvasTex = (w, h, draw) => {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    draw(cv.getContext("2d"));
    const t = new THREE11.CanvasTexture(cv);
    t.colorSpace = THREE11.SRGBColorSpace;
    return t;
  };
  const decal = (tex, w, h, x, y, z, ry, rx = 0) => {
    const m = new THREE11.Mesh(
      new THREE11.PlaneGeometry(w, h),
      new THREE11.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.25, polygonOffset: true, polygonOffsetFactor: -2 })
    );
    m.position.set(x, y, z);
    m.rotation.order = "YXZ";
    m.rotation.set(rx, ry, 0);
    m.receiveShadow = true;
    scene.add(m);
  };
  const writing = (text) => canvasTex(512, 256, (c) => {
    c.direction = "rtl";
    c.textAlign = "center";
    c.font = "bold 82px Tahoma, sans-serif";
    c.fillStyle = "rgba(92,6,4,0.92)";
    c.fillText(text, 256, 120, 490);
    for (let i = 0; i < 34; i++) c.fillRect(60 + Math.random() * 390, 105 + Math.random() * 30, 1 + Math.random() * 3, 15 + Math.random() * 90);
  });
  const hand = canvasTex(256, 256, (c) => {
    c.strokeStyle = c.fillStyle = "rgba(80,5,3,0.85)";
    c.lineCap = "round";
    c.beginPath();
    c.ellipse(128, 175, 36, 42, 0, 0, Math.PI * 2);
    c.fill();
    [[-70, -20], [-42, -110], [-5, -135], [32, -118], [60, -78]].forEach(([x, y]) => {
      c.lineWidth = 17;
      c.beginPath();
      c.moveTo(128 + x * 0.3, 165);
      c.lineTo(128 + x, 165 + y);
      c.stroke();
    });
    c.fillRect(118, 200, 7, 56);
  });
  const stain = canvasTex(256, 256, (c) => {
    for (let i = 0; i < 90; i++) {
      const r = Math.random() ** 3 * 46 + 3;
      const a = Math.random() * Math.PI * 2;
      const d2 = Math.random() ** 1.6 * 95;
      c.fillStyle = "rgba(48,4,2,0.7)";
      c.beginPath();
      c.arc(128 + Math.cos(a) * d2, 128 + Math.sin(a) * d2, r * 0.5, 0, Math.PI * 2);
      c.fill();
    }
  });
  decal(writing("\u0628\u0631\u0646\u06AF\u0631\u062F"), 1.7, 0.85, -1.49, 1.7, -9, Math.PI / 2);
  decal(writing("\u067E\u0634\u062A \u0633\u0631\u062A"), 1.8, 0.9, 1.49, 1.55, -22, -Math.PI / 2);
  decal(writing("\u0627\u0648 \u0645\u06CC\u200C\u0628\u06CC\u0646\u062F"), 2.6, 1.3, 6.38, 1, -77, -Math.PI / 2);
  decal(writing("\u0641\u0631\u0627\u0631 \u06A9\u0646"), 2.4, 1.2, -6.38, 1, -83, Math.PI / 2);
  for (const [x, y, z, ry] of [[-1.49, 1.2, -16.4, 1], [-1.49, 1.45, -16.9, 1], [1.49, 1.1, -10, -1], [1.49, 1.3, -26, -1], [-1.49, 0.9, -24.5, 1]]) {
    decal(hand, 0.34, 0.34, x, y, z, ry * Math.PI / 2);
  }
  for (const [x, z, s] of [[0.3, -10.5, 1.3], [-0.5, -20, 1], [3.5, -15.5, 1.8], [-7.4, -13.8, 1.4], [0.4, -26.5, 1.5]]) {
    decal(stain, s, s, x, 0.012, z, x * 3, -Math.PI / 2);
  }
  const cableMat = new THREE11.MeshStandardMaterial({ color: 790031, roughness: 0.6, metalness: 0.5 });
  for (const z of [-4, -11, -17, -23, -26.5, -73, -86]) {
    const y = z < -62 ? 4 : 3.1;
    const curve = new THREE11.CatmullRomCurve3([
      new THREE11.Vector3(-1.5, y, z),
      new THREE11.Vector3(-0.3, y - 0.5, z - 0.3),
      new THREE11.Vector3(0.7, y - 0.25, z),
      new THREE11.Vector3(1.5, y, z + 0.2)
    ]);
    scene.add(new THREE11.Mesh(new THREE11.TubeGeometry(curve, 24, 0.016, 6), cableMat));
  }
  const link = new THREE11.TorusGeometry(0.05, 0.012, 6, 12);
  for (const [x, z] of [[-3, -37], [3.5, -44], [-4, -48], [-2, -75], [2.5, -89]]) {
    for (let i = 0; i < 30; i++) {
      const m = new THREE11.Mesh(link, cableMat);
      m.position.set(x, 5.2 - i * 0.082, z);
      if (z < -62) m.position.y -= 1.3;
      m.rotation.y = i % 2 ? Math.PI / 2 : 0;
      scene.add(m);
    }
  }
  const rubble = new THREE11.InstancedMesh(new THREE11.DodecahedronGeometry(0.05, 0), new THREE11.MeshStandardMaterial({ color: 5593686, roughness: 0.95 }), 320);
  const d = new THREE11.Object3D();
  for (let i = 0; i < 320; i++) {
    const inCorridor = i < 230;
    const side = i % 2 ? 1 : -1;
    d.position.set(side * (inCorridor ? 1.15 + Math.random() * 0.3 : 5.4 + Math.random() * 0.9), inCorridor ? 0.02 : -1.17, inCorridor ? -Math.random() * 27 : -66 - Math.random() * 28);
    d.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    d.scale.setScalar(0.25 + Math.random() ** 2 * 1.3);
    d.updateMatrix();
    rubble.setMatrixAt(i, d.matrix);
  }
  rubble.receiveShadow = true;
  scene.add(rubble);
  const coneMat = (color, strength) => new THREE11.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE11.DoubleSide,
    blending: THREE11.AdditiveBlending,
    uniforms: { uColor: { value: new THREE11.Color(color) }, uK: { value: strength } },
    vertexShader: "varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }",
    fragmentShader: "uniform vec3 uColor; uniform float uK; varying vec2 vUv; varying float vF; void main(){ gl_FragColor=vec4(uColor, uK*pow(vF,2.0)*pow(vUv.y,1.7)); }"
  });
  const lamps = [
    [0, 3, -5, 10348216, 2.9],
    [0, 3, -14, 10348216, 2.9],
    [0, 3, -24, 14238512, 2.9],
    [0, 3.85, -70, 14238512, 4.9],
    [0, 3.85, -82, 10348216, 4.9],
    [0, 3.85, -92, 14238512, 4.9]
  ];
  for (const [x, y, z, col, h] of lamps) {
    const cone = new THREE11.Mesh(new THREE11.CylinderGeometry(0.2, 1.1, h, 28, 1, true), coneMat(col, 0.11));
    cone.position.set(x, y - h / 2, z);
    scene.add(cone);
  }
  const beam = new THREE11.Mesh(new THREE11.CylinderGeometry(0.03, 0.9, 4.2, 28, 1, true), coneMat(16771532, 0.035));
  beam.rotation.x = Math.PI / 2;
  beam.position.set(-0.15, -0.14, -2.7);
  beam.name = "FlashBeam";
  camera.add(beam);
  const gold = new THREE11.MeshStandardMaterial({ color: 16762970, emissive: 9067024, emissiveIntensity: 1.6, metalness: 0.9, roughness: 0.25 });
  const amulets = AMULETS.map(([x, y, z], i) => {
    const g = new THREE11.Group();
    g.position.set(x, y, z);
    g.add(new THREE11.Mesh(new THREE11.TorusGeometry(0.085, 0.016, 10, 28), gold));
    g.add(new THREE11.Mesh(new THREE11.OctahedronGeometry(0.05), gold));
    const hit = new THREE11.Mesh(new THREE11.SphereGeometry(0.17, 8, 8), new THREE11.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    g.add(hit);
    scene.add(g);
    const id = `amulet_${i}`;
    interactables.push({
      id,
      mesh: g,
      label: "\u0628\u0631\u062F\u0627\u0634\u062A\u0646 \u062A\u0639\u0648\u06CC\u0630",
      interactionType: "pickup",
      enabled: () => !getFlags().amulets.includes(id),
      onInteract: () => {
        const f = getFlags();
        if (f.amulets.includes(id)) return;
        f.amulets.push(id);
        g.visible = false;
        onAmulet(f.amulets.length);
      }
    });
    return { g, id, y };
  });
  return (time) => {
    const have = getFlags().amulets;
    for (const a of amulets) {
      a.g.visible = !have.includes(a.id);
      a.g.rotation.y = time * 1.4;
      a.g.position.y = a.y + Math.sin(time * 2 + a.y * 9) * 0.05;
    }
  };
}

// src/touch.ts
var touchMove = { x: 0, y: 0 };
function setupTouch(onLook) {
  const host = globalThis.pillowfort?.gamepad;
  const root = document.getElementById("touch");
  if (host || !("ontouchstart" in window || navigator.maxTouchPoints > 0)) return () => {
  };
  const stick = document.getElementById("stick");
  const knob = document.getElementById("knob");
  const look = document.getElementById("lookpad");
  let stickId = -1;
  let lookId = -1;
  let lx = 0;
  let ly = 0;
  const release = () => {
    stickId = lookId = -1;
    touchMove.x = touchMove.y = 0;
    knob.style.transform = "";
  };
  const moveStick = (e) => {
    const r = stick.getBoundingClientRect();
    const max = r.width / 2;
    let x = e.clientX - r.left - max;
    let y = e.clientY - r.top - max;
    const k = Math.min(1, max / Math.max(1, Math.hypot(x, y)));
    x *= k;
    y *= k;
    touchMove.x = x / max;
    touchMove.y = -y / max;
    knob.style.transform = `translate(${x}px, ${y}px)`;
  };
  stick.addEventListener("pointerdown", (e) => {
    stickId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    moveStick(e);
  });
  stick.addEventListener("pointermove", (e) => {
    if (e.pointerId === stickId) moveStick(e);
  });
  look.addEventListener("pointerdown", (e) => {
    lookId = e.pointerId;
    lx = e.clientX;
    ly = e.clientY;
    look.setPointerCapture(e.pointerId);
  });
  look.addEventListener("pointermove", (e) => {
    if (e.pointerId !== lookId) return;
    onLook(e.clientX - lx, e.clientY - ly);
    lx = e.clientX;
    ly = e.clientY;
  });
  for (const ev of ["pointerup", "pointercancel"]) {
    stick.addEventListener(ev, (e) => {
      if (e.pointerId === stickId) {
        stickId = -1;
        touchMove.x = touchMove.y = 0;
        knob.style.transform = "";
      }
    });
    look.addEventListener(ev, (e) => {
      if (e.pointerId === lookId) lookId = -1;
    });
  }
  root.querySelectorAll("button[data-key]").forEach((btn) => {
    const code = btn.dataset.key;
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      window.dispatchEvent(new KeyboardEvent("keydown", { code }));
    });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) {
      btn.addEventListener(ev, () => window.dispatchEvent(new KeyboardEvent("keyup", { code })));
    }
  });
  let shown = false;
  return (playing) => {
    if (playing === shown) return;
    shown = playing;
    root.classList.toggle("active", playing);
    if (!playing) release();
  };
}

// src/main.ts
var SAVE_KEY = "whispers_save_v1";
var SETTINGS_KEY = "whispers_settings_v1";
async function bootstrap() {
  const canvas = document.getElementById("game-canvas");
  const rawSettings = await loadState(SETTINGS_KEY, {});
  const phone = matchMedia("(pointer: coarse)").matches;
  const settings = {
    graphics: {
      ...DEFAULT_SETTINGS.graphics,
      ...phone ? { ...GRAPHICS_PRESETS.medium, preset: "medium" } : {},
      ...rawSettings?.graphics ?? {}
    },
    audio: { ...DEFAULT_SETTINGS.audio, ...rawSettings?.audio ?? {} },
    accessibility: { ...DEFAULT_SETTINGS.accessibility, ...rawSettings?.accessibility ?? {} }
  };
  let savedGame = await loadState(SAVE_KEY, null);
  const renderer = new THREE12.WebGLRenderer({
    canvas,
    antialias: settings.graphics.antiAliasing,
    powerPreference: "high-performance"
  });
  renderer.outputColorSpace = THREE12.SRGBColorSpace;
  renderer.toneMapping = THREE12.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE12.PCFShadowMap;
  const scene = new THREE12.Scene();
  scene.background = new THREE12.Color(263688);
  scene.fog = new THREE12.FogExp2(329739, 0.048);
  const pmrem = new THREE12.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();
  const camera = new THREE12.PerspectiveCamera(68, window.innerWidth / Math.max(1, window.innerHeight), 0.08, 72);
  scene.add(camera);
  const hemiLight = new THREE12.HemisphereLight(7247004, 1054232, 0.38);
  scene.add(hemiLight);
  const dirLight = new THREE12.DirectionalLight(8693948, 0.28);
  dirLight.position.set(6, 14, 8);
  dirLight.castShadow = false;
  scene.add(dirLight);
  const flashlight = new THREE12.SpotLight(16771532, 12.5, 25, Math.PI * 0.21, 0.62, 1.5);
  flashlight.position.set(-0.2, -0.16, -0.52);
  flashlight.target.position.set(0, -0.1, -6);
  flashlight.castShadow = true;
  flashlight.shadow.mapSize.set(1024, 1024);
  flashlight.shadow.bias = -5e-4;
  flashlight.shadow.camera.near = 0.2;
  flashlight.shadow.camera.far = 26;
  camera.add(flashlight);
  camera.add(flashlight.target);
  const protagonist = new FirstPersonProtagonist(scene, camera);
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(new THREE12.Vector2(window.innerWidth, window.innerHeight), 0.3, 0.42, 0.86);
  const horrorPass = new ShaderPass(HorrorPostShader);
  const outputPass = new OutputPass();
  const gtaoPass = new GTAOPass(scene, camera, window.innerWidth, window.innerHeight);
  gtaoPass.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 0.6, scale: 1.2, samples: 12 });
  const smaaPass = new SMAAPass();
  const gtaoRender = gtaoPass.render.bind(gtaoPass);
  gtaoPass.render = (...args) => {
    const hidden = [];
    scene.traverseVisible((o) => {
      const mat = o.material;
      if (mat && !Array.isArray(mat) && mat.transparent) hidden.push(o);
    });
    hidden.forEach((o) => o.visible = false);
    gtaoRender(...args);
    hidden.forEach((o) => o.visible = true);
  };
  composer.addPass(renderPass);
  composer.addPass(gtaoPass);
  composer.addPass(bloomPass);
  composer.addPass(horrorPass);
  composer.addPass(outputPass);
  composer.addPass(smaaPass);
  let flags = structuredClone(DEFAULT_FLAGS);
  const playerPos = new THREE12.Vector3(0, 0, 0);
  let playerYaw = 0;
  let playerPitch = 0;
  let flashlightOn = true;
  let battery = 1;
  let crouching = false;
  let currentChapter = 1;
  let playTimeSec = 0;
  let elapsed = 0;
  let stepAccum = 0;
  let bobPhase = 0;
  let echoChimeTimer = 3.2;
  let activeInteractable = null;
  const keys = /* @__PURE__ */ new Set();
  let worldRefs;
  let ui;
  const audio = new SpatialAudioEngine(settings.audio, (text, isHorror, dur) => {
    ui?.showSubtitle(text, isHorror, dur);
  });
  const voice = new PersianVoiceSystem(audio, (text, isHorror, dur) => {
    ui?.showSubtitle(text, isHorror, dur);
  });
  const horror = new PsychologicalHorrorDirector(audio);
  const jinn = new Jinn(scene);
  const cine = new Cinematics(camera, jinn, audio, voice);
  const scares = new ScareDirector(jinn, audio, {
    camera,
    scene,
    level: () => settings.accessibility.scareLevel,
    reduceFlash: () => settings.accessibility.reduceFlash,
    flashlightOn: () => flashlightOn,
    subtitle: (t, h, d) => ui?.showSubtitle(t, h, d),
    onCaught: () => {
      battery = Math.max(0.15, battery - 0.25);
      horror.tension = 1;
      voice.speakSelfTalk("scared", true);
    },
    onBanished: () => {
      horror.tension = 0.3;
      battery = Math.min(1, battery + 0.3);
    }
  });
  let updateDecor = () => {
  };
  const playCutscene = (id, after) => {
    if (!flags.cutscenesSeen.includes(id)) flags.cutscenesSeen.push(id);
    scares.reset();
    exitLock();
    voice.stop();
    keys.clear();
    ui.setScreen("cutscene");
    cine.play(CUTSCENES[id].title, CUTSCENES[id].shots, () => {
      if (after) after();
      else {
        ui.setScreen("playing");
        requestLock();
      }
    });
  };
  const buildSaveSnapshot = () => ({
    schemaVersion: 1,
    chapter: currentChapter,
    playerPos: {
      x: Math.round(playerPos.x * 100) / 100,
      y: Math.round(playerPos.y * 100) / 100,
      z: Math.round(playerPos.z * 100) / 100
    },
    playerYaw: Math.round(playerYaw * 1e3) / 1e3,
    playerPitch: Math.round(playerPitch * 1e3) / 1e3,
    flashlightOn,
    battery: Math.round(battery * 1e3) / 1e3,
    playTimeSec: Math.round(playTimeSec),
    flags: structuredClone(flags)
  });
  const performSave = async (toastMsg) => {
    const snap = buildSaveSnapshot();
    savedGame = snap;
    await saveState(SAVE_KEY, snap);
    ui.setHasSave(true);
    if (toastMsg) ui.showToast(toastMsg);
  };
  const applySaveData = (data) => {
    flags = { ...structuredClone(DEFAULT_FLAGS), ...structuredClone(data.flags ?? {}) };
    scares.reset();
    cine.cancel();
    currentChapter = Number.isFinite(data.chapter) ? data.chapter : 1;
    playerPos.set(
      Number.isFinite(data.playerPos?.x) ? data.playerPos.x : 0,
      Number.isFinite(data.playerPos?.y) ? data.playerPos.y : 0,
      Number.isFinite(data.playerPos?.z) ? data.playerPos.z : 0
    );
    playerYaw = Number.isFinite(data.playerYaw) ? data.playerYaw : 0;
    playerPitch = Number.isFinite(data.playerPitch) ? data.playerPitch : 0;
    flashlightOn = typeof data.flashlightOn === "boolean" ? data.flashlightOn : true;
    battery = Number.isFinite(data.battery) ? THREE12.MathUtils.clamp(data.battery, 0.1, 1) : 1;
    playTimeSec = Number.isFinite(data.playTimeSec) ? data.playTimeSec : 0;
  };
  const resetNewGame = () => {
    flags = structuredClone(DEFAULT_FLAGS);
    playerPos.set(0, 0, 0);
    playerYaw = 0;
    playerPitch = 0;
    flashlightOn = true;
    battery = 1;
    crouching = false;
    currentChapter = 1;
    playTimeSec = 0;
    horror.reset();
    scares.reset();
    cine.cancel();
    protagonist.reset();
    voice.reset();
  };
  const requestLock = () => {
    if (ui.getScreen() === "playing" && !matchMedia("(pointer: coarse)").matches) {
      try {
        canvas.requestPointerLock?.();
      } catch {
      }
    }
  };
  const exitLock = () => {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  };
  const pipelineRefs = {
    renderer,
    scene,
    camera,
    composer,
    bloomPass,
    horrorPass,
    shadowLights: [flashlight],
    allTextures: [],
    dustParticles: null,
    waterMaterial: null,
    gtaoPass,
    smaaPass
  };
  const beginLetterReading = (noteId) => {
    const note = GAME_NOTES[noteId];
    if (!note) return;
    if (!flags.notesRead.includes(noteId)) flags.notesRead.push(noteId);
    exitLock();
    ui.openNote(noteId);
    protagonist.startLetterReading(
      noteId,
      note.title,
      note.body,
      () => {
        voice.readNote(noteId);
      },
      () => {
        if (ui.getScreen() === "note") {
          ui.setScreen("playing");
          requestLock();
        }
      }
    );
  };
  const endLetterReading = () => {
    voice.stop();
    if (protagonist.isReadingOrAnimatingLetter()) {
      protagonist.stopLetterReading();
    } else if (ui.getScreen() === "note") {
      ui.setScreen("playing");
      requestLock();
    }
  };
  const replayLetterReading = () => {
    const activeId = protagonist.getActiveNoteId();
    if (activeId) {
      audio.unlock();
      voice.readNote(activeId);
    }
  };
  ui = new HorrorUI(settings, {
    onNewGame: () => {
      audio.unlock();
      resetNewGame();
      playCutscene("intro");
    },
    onContinueGame: () => {
      audio.unlock();
      if (savedGame) {
        applySaveData(savedGame);
      } else {
        resetNewGame();
      }
      protagonist.reset();
      voice.stop();
      ui.setScreen("playing");
      ui.showToast("\u0630\u062E\u06CC\u0631\u0647 \u0642\u0628\u0644\u06CC \u0628\u0627\u0631\u06AF\u0630\u0627\u0631\u06CC \u0634\u062F.");
      requestLock();
    },
    onResume: () => {
      audio.unlock();
      ui.setScreen("playing");
      requestLock();
    },
    onPause: () => {
      exitLock();
      voice.stop();
      ui.setScreen("paused");
    },
    onReturnMenu: () => {
      scares.reset();
      cine.cancel();
      exitLock();
      voice.stop();
      protagonist.reset();
      ui.setScreen("title");
    },
    onManualSave: () => {
      void performSave("\u067E\u06CC\u0634\u0631\u0641\u062A \u0628\u0627\u0632\u06CC \u0630\u062E\u06CC\u0631\u0647 \u0634\u062F.");
    },
    onManualLoad: () => {
      if (savedGame) {
        applySaveData(savedGame);
        protagonist.reset();
        voice.stop();
        ui.setScreen("playing");
        ui.showToast("\u0622\u062E\u0631\u06CC\u0646 \u0630\u062E\u06CC\u0631\u0647 \u0628\u0627\u0631\u06AF\u0630\u0627\u0631\u06CC \u0634\u062F.");
        requestLock();
      } else {
        ui.showToast("\u0647\u06CC\u0686 \u0641\u0627\u06CC\u0644 \u0630\u062E\u06CC\u0631\u0647\u200C\u0627\u06CC \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
      }
    },
    onSettingsChanged: (next) => {
      Object.assign(settings.graphics, next.graphics);
      Object.assign(settings.audio, next.audio);
      Object.assign(settings.accessibility, next.accessibility);
      applyGraphicsSettings(settings.graphics, pipelineRefs);
      audio.updateSettings(settings.audio);
      void saveState(SETTINGS_KEY, settings);
    },
    onKeypadSolved: () => {
      flags.symbolLockSolved = true;
      audio.playSpatial("door_unlock", new THREE12.Vector3(0, 1.4, -28), {
        volume: 0.95,
        subtitle: "[\u0642\u0641\u0644 \u0646\u0645\u0627\u062F\u06CC\u0646 \u0628\u0627\u0632 \u0634\u062F! \u062F\u0631\u0650 \u0627\u0646\u062A\u0647\u0627\u06CC \u0631\u0627\u0647\u0631\u0648 \u0628\u0647 \u0622\u0631\u0627\u0645\u06CC \u06AF\u0634\u0648\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F]"
      });
      ui.showToast("\u062F\u0631\u0650 \u0641\u0635\u0644 \u062F\u0648\u0645 \u0628\u0627\u0632 \u0634\u062F! (\u0630\u062E\u06CC\u0631\u0647 \u062E\u0648\u062F\u06A9\u0627\u0631)");
      ui.setScreen("playing");
      void performSave();
      requestLock();
    },
    onTouchLook: (dx, dy) => {
      if (ui.getScreen() !== "playing") return;
      const sens = 45e-4 * settings.accessibility.sensitivity;
      playerYaw -= dx * sens;
      playerPitch = THREE12.MathUtils.clamp(playerPitch - dy * sens, -1.35, 1.35);
    },
    onCloseModal: () => {
      ui.setScreen("playing");
      requestLock();
    },
    onCloseNote: () => {
      endLetterReading();
    },
    onReplayNote: () => {
      replayLetterReading();
    }
  });
  worldRefs = await buildHorrorWorld(scene, camera, {
    getFlags: () => flags,
    openNote: (noteId) => {
      beginLetterReading(noteId);
    },
    openKeypad: () => {
      exitLock();
      ui.openKeypad();
    },
    showToast: (msg) => ui.showToast(msg),
    playSpatial: (key, pos, subtitle, isHorror) => {
      audio.playSpatial(key, pos, { volume: 0.9, subtitle, isHorrorSubtitle: isHorror });
    },
    play2D: (key, vol) => audio.play2D(key, vol),
    onChapterUnlocked: (ch) => {
      ui.showToast(`\u062F\u0631\u0648\u0627\u0632\u0647 \u0641\u0635\u0644 ${ch === 3 ? "\u0633\u0648\u0645" : "\u0628\u0639\u062F\u06CC"} \u0628\u0627\u0632 \u0634\u062F! (\u0630\u062E\u06CC\u0631\u0647 \u062E\u0648\u062F\u06A9\u0627\u0631)`);
      void performSave();
    },
    onVictory: () => {
      exitLock();
      voice.stop();
      audio.play2D("echo_chime", 0.85);
      playCutscene("finale", () => ui.showEnding(playTimeSec, flags));
    },
    onFlagsChanged: () => {
      if ((flags.hasBlueFuse || flags.hasRedFuse) && !flags.fuseBoxPowered) {
        if (!flags.cutscenesSeen.includes("firstFuse")) playCutscene("firstFuse");
      }
    }
  });
  updateDecor = buildDecor(scene, camera, worldRefs.interactables, () => flags, (n) => {
    audio.play2D("echo_chime", 0.7);
    battery = Math.min(1, battery + 0.35);
    ui.showToast(n === 7 ? "\u0647\u0631 \u06F7 \u062A\u0639\u0648\u06CC\u0630 \u0631\u0627 \u067E\u06CC\u062F\u0627 \u06A9\u0631\u062F\u06CC! \u0637\u0644\u0633\u0645 \u0634\u06A9\u0633\u062A." : `\u062A\u0639\u0648\u06CC\u0630 \u067E\u06CC\u062F\u0627 \u0634\u062F (${n} \u0627\u0632 \u06F7) \u2014 \u0628\u0627\u062A\u0631\u06CC \u0634\u0627\u0631\u0698 \u0634\u062F`);
    if (n === 7) settings.accessibility.scareLevel = "off";
  });
  pipelineRefs.extraShadowLights = worldRefs.focalLights;
  if (worldRefs.flashlightViewmodel) {
    protagonist.attachFlashlight(worldRefs.flashlightViewmodel);
  }
  worldRefs.allTextures.push(...protagonist.generatedTextures);
  pipelineRefs.allTextures = worldRefs.allTextures;
  pipelineRefs.dustParticles = worldRefs.dustParticles;
  pipelineRefs.waterMaterial = worldRefs.waterMaterial;
  applyGraphicsSettings(settings.graphics, pipelineRefs);
  camera.position.set(0, 1.68, 0);
  await warmupShaders({
    renderer,
    scene,
    camera,
    composer,
    textures: worldRefs.allTextures
  });
  ui.markReady(Boolean(savedGame));
  registerAutoSave(
    () => ui.getScreen() === "playing" || ui.getScreen() === "paused" ? { [SAVE_KEY]: buildSaveSnapshot() } : {},
    { intervalMs: 15e3 }
  );
  const updateTouch = setupTouch((dx, dy) => {
    if (ui.getScreen() !== "playing" || scares.isBusy()) return;
    const sens = 55e-4 * settings.accessibility.sensitivity;
    playerYaw -= dx * sens;
    playerPitch = THREE12.MathUtils.clamp(playerPitch - dy * sens, -1.35, 1.35);
  });
  document.addEventListener("pointerdown", () => audio.unlock());
  let draggingLook = false;
  let lastDragX = 0;
  let lastDragY = 0;
  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (ui.getScreen() === "cutscene") {
      if (e.code === "Escape" || e.code === "Space") cine.skip();
      return;
    }
    if (scares.isBusy()) return;
    if (e.code === "Escape") {
      const s = ui.getScreen();
      if (s === "playing") {
        exitLock();
        voice.stop();
        ui.setScreen("paused");
      } else if (s === "paused") {
        ui.setScreen("playing");
        requestLock();
      } else if (s === "note") {
        endLetterReading();
      } else if (s === "keypad") {
        ui.setScreen("playing");
        requestLock();
      }
    } else if (e.code === "KeyF" && ui.getScreen() === "playing") {
      flashlightOn = !flashlightOn;
      protagonist.triggerInteraction("flashlight_toggle", horror.tension);
      audio.play2D("switch_click", 0.55);
    } else if (e.code === "KeyC" && ui.getScreen() === "playing") {
      crouching = !crouching;
    } else if (e.code === "KeyE") {
      if (ui.getScreen() === "playing" && activeInteractable) {
        const target = activeInteractable;
        const kind = target.interactionType ?? "switch";
        if (kind === "note") {
          target.onInteract();
        } else {
          protagonist.triggerInteraction(kind, horror.tension, () => {
            target.onInteract();
          });
        }
      } else if (ui.getScreen() === "note") {
        endLetterReading();
      }
    }
  });
  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });
  canvas.addEventListener("pointerdown", (e) => {
    audio.unlock();
    if (ui.getScreen() !== "playing") return;
    if (document.pointerLockElement !== canvas) {
      requestLock();
      draggingLook = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
    }
  });
  window.addEventListener("pointerup", () => {
    draggingLook = false;
  });
  window.addEventListener("mousemove", (e) => {
    if (ui.getScreen() !== "playing") return;
    const sens = 22e-4 * settings.accessibility.sensitivity;
    if (document.pointerLockElement === canvas) {
      playerYaw -= e.movementX * sens;
      playerPitch = THREE12.MathUtils.clamp(playerPitch - e.movementY * sens, -1.35, 1.35);
    } else if (draggingLook) {
      const dx = e.clientX - lastDragX;
      const dy = e.clientY - lastDragY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      playerYaw -= dx * sens * 1.4;
      playerPitch = THREE12.MathUtils.clamp(playerPitch - dy * sens * 1.4, -1.35, 1.35);
    }
  });
  window.addEventListener("resize", () => {
    applyGraphicsSettings(settings.graphics, pipelineRefs);
  });
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
  });
  document.addEventListener("visibilitychange", () => {
    audio.setSuspended(document.hidden);
  });
  const getFloorY = (z) => {
    if (z >= -62) return 0;
    if (z <= -66) return -1.2;
    const t = (-62 - z) / 4;
    return THREE12.MathUtils.lerp(0, -1.2, t);
  };
  const resolveCollisions = (pos) => {
    const r = 0.36;
    for (const c of worldRefs.colliders) {
      if (c.active && !c.active()) continue;
      if (pos.y + 1.6 < c.minY || pos.y > c.maxY) continue;
      const closestX = THREE12.MathUtils.clamp(pos.x, c.minX, c.maxX);
      const closestZ = THREE12.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < r * r) {
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const push = r - dist;
          pos.x += dx / dist * push;
          pos.z += dz / dist * push;
        } else {
          const ox1 = Math.abs(pos.x - c.minX);
          const ox2 = Math.abs(c.maxX - pos.x);
          const oz1 = Math.abs(pos.z - c.minZ);
          const oz2 = Math.abs(c.maxZ - pos.z);
          const m = Math.min(ox1, ox2, oz1, oz2);
          if (m === ox1) pos.x = c.minX - r;
          else if (m === ox2) pos.x = c.maxX + r;
          else if (m === oz1) pos.z = c.minZ - r;
          else pos.z = c.maxZ + r;
        }
      }
    }
    pos.z = THREE12.MathUtils.clamp(pos.z, -95.2, 1.6);
  };
  const raycaster = new THREE12.Raycaster();
  const centerNDC = new THREE12.Vector2(0, 0);
  const updateInteractionTarget = () => {
    raycaster.setFromCamera(centerNDC, camera);
    let best = null;
    let bestDist = 3.2;
    for (const item of worldRefs.interactables) {
      if (!item.enabled()) continue;
      const maxD = item.maxDistance ?? 3.1;
      const hits = raycaster.intersectObject(item.mesh, true);
      if (hits.length > 0 && hits[0].distance < Math.min(bestDist, maxD)) {
        bestDist = hits[0].distance;
        best = item;
      }
    }
    activeInteractable = best;
  };
  const stepSim = (dt) => {
    elapsed += dt;
    horrorPass.uniforms.uTime.value = elapsed;
    ui.updateTimers(dt);
    updateDecor(elapsed);
    updateTouch(ui.getScreen() === "playing");
    const beam = camera.getObjectByName("FlashBeam");
    if (beam) beam.visible = flashlightOn && ui.getScreen() === "playing" && settings.graphics.effectsQuality !== "low";
    const screen = ui.getScreen();
    if (screen !== "playing" && screen !== "cutscene") {
      horrorPass.uniforms.uScare.value = 0;
      horrorPass.uniforms.uFlash.value = 0;
    }
    if (screen === "cutscene") {
      protagonist.rigGroup.visible = false;
      protagonist.bodyGroup.visible = false;
      voice.update(dt);
      cine.update(dt, elapsed);
      flashlight.intensity = 6;
      const z = camera.position.z;
      worldRefs.updateWorld(dt, elapsed, flags, camera.position, z < -62.5 ? 3 : z < -28.5 ? 2 : 1);
      audio.updateListener(camera);
      horrorPass.uniforms.uTension.value = 0.4;
      horrorPass.uniforms.uScare.value = 0;
      syncWindowHandle();
      return;
    }
    if (screen === "title") {
      protagonist.rigGroup.visible = false;
      protagonist.bodyGroup.visible = false;
      if (Math.abs(camera.fov - 68) > 0.05) {
        camera.fov = 68;
        camera.updateProjectionMatrix();
      }
      camera.position.set(Math.sin(elapsed * 0.25) * 0.22, 1.68 + Math.sin(elapsed * 0.5) * 0.04, 0.2);
      camera.rotation.order = "YXZ";
      camera.rotation.set(Math.sin(elapsed * 0.2) * 0.03, Math.sin(elapsed * 0.18) * 0.08, 0);
      worldRefs.updateWorld(dt, elapsed, flags, camera.position, 1);
      horrorPass.uniforms.uTension.value = 0.22;
      syncWindowHandle();
      return;
    }
    if (screen === "note") {
      protagonist.rigGroup.visible = true;
      protagonist.bodyGroup.visible = true;
      voice.update(dt);
      const eyeHeight2 = crouching ? 1.08 : 1.68;
      protagonist.update({
        dt,
        time: elapsed,
        isMoving: false,
        sprinting: false,
        crouching,
        tension: horror.tension,
        bobPhase,
        headBobEnabled: settings.accessibility.headBob,
        playerPos,
        playerYaw,
        eyeHeight: eyeHeight2
      });
      camera.position.set(playerPos.x, playerPos.y + eyeHeight2, playerPos.z);
      camera.rotation.order = "YXZ";
      camera.rotation.set(
        playerPitch + protagonist.cameraOffsets.pitchOffset,
        playerYaw + protagonist.cameraOffsets.yawOffset,
        protagonist.cameraOffsets.rollOffset
      );
      const targetFov2 = 68 + protagonist.cameraOffsets.fovOffset;
      if (Math.abs(camera.fov - targetFov2) > 0.02) {
        camera.fov = targetFov2;
        camera.updateProjectionMatrix();
      }
      const readDim = 1 - protagonist.getReadingBlend() * 0.85;
      flashlight.intensity = flashlightOn ? 12.5 * readDim : 0;
      worldRefs.updateWorld(dt, elapsed, flags, playerPos, currentChapter);
      syncWindowHandle();
      return;
    }
    if (screen !== "playing") {
      syncWindowHandle();
      return;
    }
    protagonist.rigGroup.visible = true;
    protagonist.bodyGroup.visible = true;
    playTimeSec += dt;
    voice.update(dt);
    let moveForward = 0;
    let moveRight = 0;
    if (keys.has("KeyW")) moveForward += 1;
    if (keys.has("KeyS")) moveForward -= 1;
    if (keys.has("KeyD")) moveRight += 1;
    if (keys.has("KeyA")) moveRight -= 1;
    const keyLookSpeed = 1.75 * settings.accessibility.sensitivity;
    if (keys.has("ArrowLeft")) playerYaw += keyLookSpeed * dt;
    if (keys.has("ArrowRight")) playerYaw -= keyLookSpeed * dt;
    if (keys.has("ArrowUp")) playerPitch = THREE12.MathUtils.clamp(playerPitch + keyLookSpeed * 0.7 * dt, -1.35, 1.35);
    if (keys.has("ArrowDown")) playerPitch = THREE12.MathUtils.clamp(playerPitch - keyLookSpeed * 0.7 * dt, -1.35, 1.35);
    moveForward += touchMove.y;
    moveRight += touchMove.x;
    const pads = navigator.getGamepads?.();
    if (pads && pads[0]) {
      const gp = pads[0];
      if (Math.abs(gp.axes[1]) > 0.18) moveForward -= gp.axes[1];
      if (Math.abs(gp.axes[0]) > 0.18) moveRight += gp.axes[0];
      if (Math.abs(gp.axes[2]) > 0.18) playerYaw -= gp.axes[2] * 2.2 * dt;
      if (Math.abs(gp.axes[3]) > 0.18) playerPitch = THREE12.MathUtils.clamp(playerPitch - gp.axes[3] * 1.6 * dt, -1.35, 1.35);
    }
    if (scares.isBusy()) moveForward = moveRight = 0;
    const sprinting = (keys.has("ShiftLeft") || keys.has("ShiftRight")) && !crouching && moveForward > 0;
    const inDeepWater = currentChapter === 3 && !flags.waterDrained && playerPos.z < -66;
    const baseSpeed = crouching ? 1.85 : sprinting ? 4.35 : 2.95;
    const speed = inDeepWater ? baseSpeed * 0.76 : baseSpeed;
    const len = Math.hypot(moveForward, moveRight);
    const isMoving = len > 0.05;
    if (isMoving) {
      const nf = moveForward / Math.max(1, len);
      const nr = moveRight / Math.max(1, len);
      const sinY = Math.sin(playerYaw);
      const cosY = Math.cos(playerYaw);
      playerPos.x += (-sinY * nf + cosY * nr) * speed * dt;
      playerPos.z += (-cosY * nf - sinY * nr) * speed * dt;
      resolveCollisions(playerPos);
      stepAccum += speed * dt;
      if (stepAccum > (sprinting ? 1.85 : 1.55)) {
        stepAccum = 0;
        const stepKey = inDeepWater ? "step_water" : currentChapter === 2 ? "step_metal" : "step_tile";
        audio.play2D(stepKey, crouching ? 0.22 : sprinting ? 0.52 : 0.36, 0.92 + Math.random() * 0.16);
      }
      bobPhase += dt * (sprinting ? 11.5 : crouching ? 5.5 : 8);
    } else {
      bobPhase = THREE12.MathUtils.lerp(bobPhase, 0, dt * 4);
    }
    const floorY = getFloorY(playerPos.z);
    playerPos.y = THREE12.MathUtils.lerp(playerPos.y, floorY, dt * 10);
    const eyeHeight = crouching ? 1.08 : 1.68;
    const bobY = settings.accessibility.headBob && isMoving ? Math.sin(bobPhase) * (sprinting ? 0.065 : 0.04) : 0;
    const bobX = settings.accessibility.headBob && isMoving ? Math.cos(bobPhase * 0.5) * 0.028 : 0;
    protagonist.update({
      dt,
      time: elapsed,
      isMoving,
      sprinting,
      crouching,
      tension: horror.tension,
      bobPhase,
      headBobEnabled: settings.accessibility.headBob,
      playerPos,
      playerYaw,
      eyeHeight
    });
    camera.position.set(playerPos.x + bobX, playerPos.y + eyeHeight + bobY, playerPos.z);
    camera.rotation.order = "YXZ";
    camera.rotation.set(
      playerPitch + protagonist.cameraOffsets.pitchOffset,
      playerYaw + protagonist.cameraOffsets.yawOffset,
      protagonist.cameraOffsets.rollOffset
    );
    const targetFov = 68 + protagonist.cameraOffsets.fovOffset;
    if (Math.abs(camera.fov - targetFov) > 0.02) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }
    const prevChapter = currentChapter;
    if (playerPos.z < -62.5) currentChapter = 3;
    else if (playerPos.z < -28.5) currentChapter = 2;
    else currentChapter = 1;
    if (currentChapter !== prevChapter && currentChapter > prevChapter) {
      ui.showToast(`\u0648\u0631\u0648\u062F \u0628\u0647 \u0641\u0635\u0644 ${currentChapter === 2 ? "\u062F\u0648\u0645" : "\u0633\u0648\u0645"} \u2014 \u0630\u062E\u06CC\u0631\u0647 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0627\u0646\u062C\u0627\u0645 \u0634\u062F.`);
      const scene_ = currentChapter === 2 ? "ch2" : "ch3";
      if (!flags.cutscenesSeen.includes(scene_)) playCutscene(scene_);
      void performSave();
    }
    if (flashlightOn) {
      battery = Math.max(0.08, battery - dt * 45e-4);
    } else {
      battery = Math.min(1, battery + dt * 0.035);
    }
    const lowBatFactor = battery < 0.18 ? 0.45 + Math.sin(elapsed * 22) * 0.35 : 1;
    flashlight.intensity = flashlightOn ? 12.5 * horror.flashlightFlicker * lowBatFactor : 0;
    if (ui.getScreen() !== "playing") return;
    if (currentChapter === 2 && !flags.echoVentSolved) {
      echoChimeTimer -= dt;
      if (echoChimeTimer <= 0) {
        echoChimeTimer = 4.6;
        const ventPos = worldRefs.ventPositions[flags.trueVentIndex];
        const dirFa = audio.describeDirection(camera, ventPos);
        audio.playSpatial("echo_chime", ventPos, {
          volume: 0.92,
          refDistance: 2.8,
          maxDistance: 36,
          subtitle: `[\u067E\u0698\u0648\u0627\u06A9 \u0632\u0646\u06AF\u0648\u0644\u0647 \u0641\u0644\u0632\u06CC \u0627\u0632 ${dirFa} \u0628\u0647 \u06AF\u0648\u0634 \u0645\u06CC\u200C\u0631\u0633\u062F]`,
          isHorrorSubtitle: false
        });
      }
    }
    worldRefs.updateWorld(dt, elapsed, flags, playerPos, currentChapter);
    audio.updateListener(camera);
    horror.update(
      dt,
      camera,
      playerPos,
      playerYaw,
      isMoving,
      currentChapter,
      flags,
      worldRefs,
      (t, h, d) => ui.showSubtitle(t, h, d),
      {
        onTurnedAround: () => scares.onTurnedAround(),
        onFlinch: (strength) => protagonist.triggerFlinch(strength),
        onLookOverShoulder: (side) => protagonist.triggerLookOverShoulder(side),
        onSelfTalk: (key) => voice.speakSelfTalk(key)
      }
    );
    horrorPass.uniforms.uTension.value = horror.tension;
    scares.update(dt, elapsed, playerYaw, playTimeSec > 30);
    horrorPass.uniforms.uScare.value = scares.scare * (settings.accessibility.reduceFlash ? 0.4 : 1);
    horrorPass.uniforms.uFlash.value = scares.flash;
    updateInteractionTarget();
    const label = activeInteractable ? activeInteractable.getLabel ? activeInteractable.getLabel() : activeInteractable.label : null;
    ui.updateHUD(currentChapter, flags, battery, label);
    syncWindowHandle();
  };
  const syncWindowHandle = () => {
    if (!window.game) return;
    window.game.state.screen = ui.getScreen();
    window.game.state.chapter = currentChapter;
    window.game.state.tension = Number(horror.tension.toFixed(2));
    window.game.state.battery = Number(battery.toFixed(2));
    window.game.state.flashlightOn = flashlightOn;
    window.game.state.readingNoteId = protagonist.getActiveNoteId();
    window.game.state.protagonistState = protagonist.getStateLabel();
    window.game.state.score = (flags.fuseBoxPowered ? 100 : 0) + (flags.symbolLockSolved ? 200 : 0) + (flags.lightPuzzleSolved ? 200 : 0) + (flags.echoVentSolved ? 200 : 0) + (flags.waterDrained ? 300 : 0) + (flags.secretFound ? 150 : 0);
    window.game.state.scare = scares.mode;
    window.game.state.player = {
      x: Number(playerPos.x.toFixed(2)),
      y: Number(playerPos.y.toFixed(2)),
      z: Number(playerPos.z.toFixed(2)),
      yaw: Number(playerYaw.toFixed(2)),
      pitch: Number(playerPitch.toFixed(2))
    };
    window.game.state.flags = flags;
  };
  window.game = {
    state: {
      screen: "title",
      score: 0,
      lives: 1,
      chapter: 1,
      tension: 0.15,
      battery: 1,
      flashlightOn: true,
      readingNoteId: null,
      protagonistState: "idle",
      player: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 },
      flags
    },
    sim(seconds) {
      const steps = Math.max(1, Math.round(seconds * 60));
      for (let i = 0; i < steps; i++) stepSim(1 / 60);
    },
    pause() {
      voice.stop();
      ui.setScreen("paused");
      syncWindowHandle();
    },
    resume() {
      ui.setScreen("playing");
      syncWindowHandle();
    },
    teleportToChapter(ch) {
      if (ch === 1) {
        playerPos.set(0, 0, -2);
        playerYaw = 0;
        playerPitch = 0;
      } else if (ch === 2) {
        flags.fuseBoxPowered = true;
        flags.symbolLockSolved = true;
        playerPos.set(0, 0, -32);
        playerYaw = 0;
        playerPitch = -0.05;
      } else {
        flags.lightPuzzleSolved = true;
        flags.echoVentSolved = true;
        playerPos.set(0, -1.2, -68);
        playerYaw = 0;
        playerPitch = -0.05;
      }
      currentChapter = ch;
      stepSim(1 / 60);
    },
    solveCurrentChapter() {
      if (currentChapter === 1) {
        flags.hasBlueFuse = true;
        flags.hasRedFuse = true;
        flags.fusesInserted = 2;
        flags.fuseBoxPowered = true;
        flags.symbolLockSolved = true;
      } else if (currentChapter === 2) {
        flags.mirror1Step = 3;
        flags.mirror2Step = 3;
        flags.lightPuzzleSolved = true;
        flags.echoVentSolved = true;
      } else {
        flags.valvesTurned = ["blue", "red", "yellow"];
        flags.waterDrained = true;
        flags.finalDoorOpen = true;
      }
      stepSim(1 / 60);
    },
    scareForTest(kind) {
      if (kind === "stalk") scares.spawnStalker();
      else scares.jump();
    },
    cineForTest(id) {
      playCutscene(id);
    },
    openNoteForTest(noteId) {
      if (ui.getScreen() === "title") ui.setScreen("playing");
      beginLetterReading(noteId);
      syncWindowHandle();
    },
    triggerInteractionForTest(kind) {
      if (kind === "note") {
        beginLetterReading("note_corridor");
      } else {
        protagonist.triggerInteraction(kind, horror.tension);
      }
      syncWindowHandle();
    }
  };
  const timer = new THREE12.Timer();
  let lastRenderTime = 0;
  const animate = (now) => {
    requestAnimationFrame(animate);
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.05);
    stepSim(dt);
    if (settings.graphics.fpsLimit > 0) {
      const minGap = 1e3 / settings.graphics.fpsLimit;
      if (now - lastRenderTime < minGap - 1) return;
      lastRenderTime = now;
    }
    composer.render();
  };
  requestAnimationFrame(animate);
}
void bootstrap();
