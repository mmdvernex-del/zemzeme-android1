import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadState, saveState, registerAutoSave } from './platform.js';

import {
  DEFAULT_FLAGS,
  DEFAULT_SETTINGS,
  type AllSettings,
  type Interactable,
  type InteractionKind,
  type PuzzleFlags,
  type SaveData,
} from './types.js';
import { applyGraphicsSettings, HorrorPostShader, type RenderPipelineRefs } from './settings.js';
import { SpatialAudioEngine } from './audio.js';
import { buildHorrorWorld, GAME_NOTES, type HorrorWorldRefs } from './world.js';
import { PsychologicalHorrorDirector } from './horror.js';
import { HorrorUI } from './ui.js';
import { warmupShaders } from './shaderWarmup.js';
import { FirstPersonProtagonist } from './protagonist.js';
import { PersianVoiceSystem } from './voice.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { Jinn } from './jinn.js';
import { ScareDirector } from './scares.js';
import { Cinematics, CUTSCENES } from './cinematic.js';
import { buildDecor } from './decor.js';
import { setupTouch, touchMove } from './touch.js';
import { GRAPHICS_PRESETS } from './settings.js';

const SAVE_KEY = 'whispers_save_v1';
const SETTINGS_KEY = 'whispers_settings_v1';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

  // Load saved settings & check for existing save
  const rawSettings = await loadState<Partial<AllSettings>>(SETTINGS_KEY, {});
  const phone = matchMedia('(pointer: coarse)').matches;
  const settings: AllSettings = {
    graphics: {
      ...DEFAULT_SETTINGS.graphics,
      ...(phone ? { ...GRAPHICS_PRESETS.medium, preset: 'medium' as const } : {}),
      ...(rawSettings?.graphics ?? {}),
    },
    audio: { ...DEFAULT_SETTINGS.audio, ...(rawSettings?.audio ?? {}) },
    accessibility: { ...DEFAULT_SETTINGS.accessibility, ...(rawSettings?.accessibility ?? {}) },
  };

  let savedGame = await loadState<SaveData | null>(SAVE_KEY, null);

  // Renderer & Scene
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: settings.graphics.antiAliasing,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040608);
  scene.fog = new THREE.FogExp2(0x05080b, 0.048);

  // Subtle PMREM reflection environment
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / Math.max(1, window.innerHeight), 0.08, 72);
  scene.add(camera);

  // Base atmospheric light rig (kept constant — zero mid-game shader recompiles)
  const hemiLight = new THREE.HemisphereLight(0x6e949c, 0x101618, 0.38);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0x84a8bc, 0.28);
  dirLight.position.set(6, 14, 8);
  dirLight.castShadow = false;
  scene.add(dirLight);

  // Player Flashlight SpotLight attached to camera (projected forward from left off-hand tip)
  const flashlight = new THREE.SpotLight(0xffe9cc, 12.5, 25, Math.PI * 0.21, 0.62, 1.5);
  flashlight.position.set(-0.2, -0.16, -0.52);
  flashlight.target.position.set(0, -0.1, -6);
  flashlight.castShadow = true;
  flashlight.shadow.mapSize.set(1024, 1024);
  flashlight.shadow.bias = -0.0005;
  flashlight.shadow.camera.near = 0.2;
  flashlight.shadow.camera.far = 26;
  camera.add(flashlight);
  camera.add(flashlight.target);

  // Articulated First-Person Horror Protagonist Rig
  const protagonist = new FirstPersonProtagonist(scene, camera);

  // Post-processing pipeline
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.3, 0.42, 0.86);
  const horrorPass = new ShaderPass(HorrorPostShader);
  const outputPass = new OutputPass();
  const gtaoPass = new GTAOPass(scene, camera, window.innerWidth, window.innerHeight);
  gtaoPass.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 0.6, scale: 1.2, samples: 12 });
  const smaaPass = new SMAAPass();
  // اشیای شفاف (مخروط نور، لکه‌ها، آب) نباید وارد محاسبه AO شوند
  const gtaoRender = gtaoPass.render.bind(gtaoPass);
  gtaoPass.render = (...args: Parameters<typeof gtaoRender>): void => {
    const hidden: THREE.Object3D[] = [];
    scene.traverseVisible((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (mat && !Array.isArray(mat) && mat.transparent) hidden.push(o);
    });
    hidden.forEach((o) => (o.visible = false));
    gtaoRender(...args);
    hidden.forEach((o) => (o.visible = true));
  };
  composer.addPass(renderPass);
  composer.addPass(gtaoPass);
  composer.addPass(bloomPass);
  composer.addPass(horrorPass);
  composer.addPass(outputPass);
  composer.addPass(smaaPass);

  // Game runtime state
  let flags: PuzzleFlags = structuredClone(DEFAULT_FLAGS);
  const playerPos = new THREE.Vector3(0, 0, 0);
  let playerYaw = 0;
  let playerPitch = 0;
  let flashlightOn = true;
  let battery = 1.0;
  let crouching = false;
  let currentChapter = 1;
  let playTimeSec = 0;
  let elapsed = 0;
  let stepAccum = 0;
  let bobPhase = 0;
  let echoChimeTimer = 3.2;
  let activeInteractable: Interactable | null = null;
  const keys = new Set<string>();
  let worldRefs!: HorrorWorldRefs;

  // UI, Audio & Persian Voice Acting
  let ui!: HorrorUI;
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
      voice.speakSelfTalk('scared', true);
    },
    onBanished: () => {
      horror.tension = 0.3;
      battery = Math.min(1, battery + 0.3);
    },
  });
  let updateDecor: (time: number) => void = () => {};

  const playCutscene = (id: keyof typeof CUTSCENES, after?: () => void): void => {
    if (!flags.cutscenesSeen.includes(id)) flags.cutscenesSeen.push(id);
    scares.reset();
    exitLock();
    voice.stop();
    keys.clear();
    ui.setScreen('cutscene');
    cine.play(CUTSCENES[id].title, CUTSCENES[id].shots, () => {
      if (after) after();
      else {
        ui.setScreen('playing');
        requestLock();
      }
    });
  };

  const buildSaveSnapshot = (): SaveData => ({
    schemaVersion: 1,
    chapter: currentChapter,
    playerPos: {
      x: Math.round(playerPos.x * 100) / 100,
      y: Math.round(playerPos.y * 100) / 100,
      z: Math.round(playerPos.z * 100) / 100,
    },
    playerYaw: Math.round(playerYaw * 1000) / 1000,
    playerPitch: Math.round(playerPitch * 1000) / 1000,
    flashlightOn,
    battery: Math.round(battery * 1000) / 1000,
    playTimeSec: Math.round(playTimeSec),
    flags: structuredClone(flags),
  });

  const performSave = async (toastMsg?: string): Promise<void> => {
    const snap = buildSaveSnapshot();
    savedGame = snap;
    await saveState(SAVE_KEY, snap);
    ui.setHasSave(true);
    if (toastMsg) ui.showToast(toastMsg);
  };

  const applySaveData = (data: SaveData): void => {
    flags = { ...structuredClone(DEFAULT_FLAGS), ...structuredClone(data.flags ?? {}) };
    scares.reset();
    cine.cancel();
    currentChapter = Number.isFinite(data.chapter) ? data.chapter : 1;
    playerPos.set(
      Number.isFinite(data.playerPos?.x) ? data.playerPos.x : 0,
      Number.isFinite(data.playerPos?.y) ? data.playerPos.y : 0,
      Number.isFinite(data.playerPos?.z) ? data.playerPos.z : 0,
    );
    playerYaw = Number.isFinite(data.playerYaw) ? data.playerYaw : 0;
    playerPitch = Number.isFinite(data.playerPitch) ? data.playerPitch : 0;
    flashlightOn = typeof data.flashlightOn === 'boolean' ? data.flashlightOn : true;
    battery = Number.isFinite(data.battery) ? THREE.MathUtils.clamp(data.battery, 0.1, 1.0) : 1.0;
    playTimeSec = Number.isFinite(data.playTimeSec) ? data.playTimeSec : 0;
  };

  const resetNewGame = (): void => {
    flags = structuredClone(DEFAULT_FLAGS);
    playerPos.set(0, 0, 0);
    playerYaw = 0;
    playerPitch = 0;
    flashlightOn = true;
    battery = 1.0;
    crouching = false;
    currentChapter = 1;
    playTimeSec = 0;
    horror.reset();
    scares.reset();
    cine.cancel();
    protagonist.reset();
    voice.reset();
  };

  const requestLock = (): void => {
    if (ui.getScreen() === 'playing' && !matchMedia('(pointer: coarse)').matches) {
      try {
        canvas.requestPointerLock?.();
      } catch {
        // Headless or iframe pointer lock unavailable — drag/arrow fallback works
      }
    }
  };

  const exitLock = (): void => {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  };

  // Pipeline refs for live graphics updates
  const pipelineRefs: RenderPipelineRefs = {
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
    smaaPass,
  };

  // Physical 3D Letter Reading Flow (Reach -> Lift -> Read Aloud in Persian -> Lower)
  const beginLetterReading = (noteId: string): void => {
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
        // Protagonist reads the letter aloud in Persian once held in reading position
        voice.readNote(noteId);
      },
      () => {
        // Returned to normal gameplay after smoothly lowering the letter
        if (ui.getScreen() === 'note') {
          ui.setScreen('playing');
          requestLock();
        }
      },
    );
  };

  const endLetterReading = (): void => {
    voice.stop();
    if (protagonist.isReadingOrAnimatingLetter()) {
      protagonist.stopLetterReading();
    } else if (ui.getScreen() === 'note') {
      ui.setScreen('playing');
      requestLock();
    }
  };

  const replayLetterReading = (): void => {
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
      playCutscene('intro');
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
      ui.setScreen('playing');
      ui.showToast('ذخیره قبلی بارگذاری شد.');
      requestLock();
    },
    onResume: () => {
      audio.unlock();
      ui.setScreen('playing');
      requestLock();
    },
    onPause: () => {
      exitLock();
      voice.stop();
      ui.setScreen('paused');
    },
    onReturnMenu: () => {
      scares.reset();
      cine.cancel();
      exitLock();
      voice.stop();
      protagonist.reset();
      ui.setScreen('title');
    },
    onManualSave: () => {
      void performSave('پیشرفت بازی ذخیره شد.');
    },
    onManualLoad: () => {
      if (savedGame) {
        applySaveData(savedGame);
        protagonist.reset();
        voice.stop();
        ui.setScreen('playing');
        ui.showToast('آخرین ذخیره بارگذاری شد.');
        requestLock();
      } else {
        ui.showToast('هیچ فایل ذخیره‌ای یافت نشد.');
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
      audio.playSpatial('door_unlock', new THREE.Vector3(0, 1.4, -28), {
        volume: 0.95,
        subtitle: '[قفل نمادین باز شد! درِ انتهای راهرو به آرامی گشوده می‌شود]',
      });
      ui.showToast('درِ فصل دوم باز شد! (ذخیره خودکار)');
      ui.setScreen('playing');
      void performSave();
      requestLock();
    },
    onTouchLook: (dx, dy) => {
      if (ui.getScreen() !== 'playing') return;
      const sens = 0.0045 * settings.accessibility.sensitivity;
      playerYaw -= dx * sens;
      playerPitch = THREE.MathUtils.clamp(playerPitch - dy * sens, -1.35, 1.35);
    },
    onCloseModal: () => {
      ui.setScreen('playing');
      requestLock();
    },
    onCloseNote: () => {
      endLetterReading();
    },
    onReplayNote: () => {
      replayLetterReading();
    },
  });

  // Build 3D World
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
      ui.showToast(`دروازه فصل ${ch === 3 ? 'سوم' : 'بعدی'} باز شد! (ذخیره خودکار)`);
      void performSave();
    },
    onVictory: () => {
      exitLock();
      voice.stop();
      audio.play2D('echo_chime', 0.85);
      playCutscene('finale', () => ui.showEnding(playTimeSec, flags));
    },
    onFlagsChanged: () => {
      // Trigger restrained self-talk when picking up first fuse
      if ((flags.hasBlueFuse || flags.hasRedFuse) && !flags.fuseBoxPowered) {
        if (!flags.cutscenesSeen.includes('firstFuse')) playCutscene('firstFuse');
      }
    },
  });

  updateDecor = buildDecor(scene, camera, worldRefs.interactables, () => flags, (n) => {
    audio.play2D('echo_chime', 0.7);
    battery = Math.min(1, battery + 0.35);
    ui.showToast(n === 7 ? 'هر ۷ تعویذ را پیدا کردی! طلسم شکست.' : `تعویذ پیدا شد (${n} از ۷) — باتری شارژ شد`);
    if (n === 7) settings.accessibility.scareLevel = 'off';
  });
  pipelineRefs.extraShadowLights = worldRefs.focalLights;

  // Attach flashlight GLB into the protagonist's articulated left off-hand
  if (worldRefs.flashlightViewmodel) {
    protagonist.attachFlashlight(worldRefs.flashlightViewmodel);
  }
  worldRefs.allTextures.push(...protagonist.generatedTextures);

  pipelineRefs.allTextures = worldRefs.allTextures;
  pipelineRefs.dustParticles = worldRefs.dustParticles;
  pipelineRefs.waterMaterial = worldRefs.waterMaterial;
  applyGraphicsSettings(settings.graphics, pipelineRefs);

  // Warm up WebGL2 shaders behind loading gate
  camera.position.set(0, 1.68, 0);
  await warmupShaders({
    renderer,
    scene,
    camera,
    composer,
    textures: worldRefs.allTextures,
  });

  ui.markReady(Boolean(savedGame));

  // Auto-save lifecycle
  registerAutoSave(
    () => (ui.getScreen() === 'playing' || ui.getScreen() === 'paused' ? { [SAVE_KEY]: buildSaveSnapshot() } : {}),
    { intervalMs: 15000 },
  );

  // Input listeners
  const updateTouch = setupTouch((dx, dy) => {
    if (ui.getScreen() !== 'playing' || scares.isBusy()) return;
    const sens = 0.0055 * settings.accessibility.sensitivity;
    playerYaw -= dx * sens;
    playerPitch = THREE.MathUtils.clamp(playerPitch - dy * sens, -1.35, 1.35);
  });
  document.addEventListener('pointerdown', () => audio.unlock());
  let draggingLook = false;
  let lastDragX = 0;
  let lastDragY = 0;

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (ui.getScreen() === 'cutscene') {
      if (e.code === 'Escape' || e.code === 'Space') cine.skip();
      return;
    }
    if (scares.isBusy()) return;
    if (e.code === 'Escape') {
      const s = ui.getScreen();
      if (s === 'playing') {
        exitLock();
        voice.stop();
        ui.setScreen('paused');
      } else if (s === 'paused') {
        ui.setScreen('playing');
        requestLock();
      } else if (s === 'note') {
        endLetterReading();
      } else if (s === 'keypad') {
        ui.setScreen('playing');
        requestLock();
      }
    } else if (e.code === 'KeyF' && ui.getScreen() === 'playing') {
      flashlightOn = !flashlightOn;
      protagonist.triggerInteraction('flashlight_toggle', horror.tension);
      audio.play2D('switch_click', 0.55);
    } else if (e.code === 'KeyC' && ui.getScreen() === 'playing') {
      crouching = !crouching;
    } else if (e.code === 'KeyE') {
      if (ui.getScreen() === 'playing' && activeInteractable) {
        const target = activeInteractable;
        const kind = target.interactionType ?? 'switch';
        if (kind === 'note') {
          target.onInteract();
        } else {
          // Physical hand reach-and-interact animation, executing action at hand contact peak
          protagonist.triggerInteraction(kind, horror.tension, () => {
            target.onInteract();
          });
        }
      } else if (ui.getScreen() === 'note') {
        endLetterReading();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  canvas.addEventListener('pointerdown', (e) => {
    audio.unlock();
    if (ui.getScreen() !== 'playing') return;
    if (document.pointerLockElement !== canvas) {
      requestLock();
      draggingLook = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
    }
  });

  window.addEventListener('pointerup', () => {
    draggingLook = false;
  });

  window.addEventListener('mousemove', (e) => {
    if (ui.getScreen() !== 'playing') return;
    const sens = 0.0022 * settings.accessibility.sensitivity;
    if (document.pointerLockElement === canvas) {
      playerYaw -= e.movementX * sens;
      playerPitch = THREE.MathUtils.clamp(playerPitch - e.movementY * sens, -1.35, 1.35);
    } else if (draggingLook) {
      const dx = e.clientX - lastDragX;
      const dy = e.clientY - lastDragY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      playerYaw -= dx * sens * 1.4;
      playerPitch = THREE.MathUtils.clamp(playerPitch - dy * sens * 1.4, -1.35, 1.35);
    }
  });

  // Resize & WebGL context loss safety
  window.addEventListener('resize', () => {
    applyGraphicsSettings(settings.graphics, pipelineRefs);
  });

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
  });

  document.addEventListener('visibilitychange', () => {
    audio.setSuspended(document.hidden);
  });

  // Floor height helper (smooth ramp between Ch2 and Ch3)
  const getFloorY = (z: number): number => {
    if (z >= -62) return 0;
    if (z <= -66) return -1.2;
    const t = (-62 - z) / 4.0;
    return THREE.MathUtils.lerp(0, -1.2, t);
  };

  // Circle vs AABB collision resolution in XZ
  const resolveCollisions = (pos: THREE.Vector3): void => {
    const r = 0.36;
    for (const c of worldRefs.colliders) {
      if (c.active && !c.active()) continue;
      if (pos.y + 1.6 < c.minY || pos.y > c.maxY) continue;
      const closestX = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < r * r) {
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const push = r - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Inside box — push out along shallowest axis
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
    // Keep within overall outer bounds
    pos.z = THREE.MathUtils.clamp(pos.z, -95.2, 1.6);
  };

  // Raycast for interactive objects
  const raycaster = new THREE.Raycaster();
  const centerNDC = new THREE.Vector2(0, 0);

  const updateInteractionTarget = (): void => {
    raycaster.setFromCamera(centerNDC, camera);
    let best: Interactable | null = null;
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

  // Core simulation step
  const stepSim = (dt: number): void => {
    elapsed += dt;
    horrorPass.uniforms.uTime.value = elapsed;
    ui.updateTimers(dt);
    updateDecor(elapsed);
    updateTouch(ui.getScreen() === 'playing');
    const beam = camera.getObjectByName('FlashBeam');
    if (beam) beam.visible = flashlightOn && ui.getScreen() === 'playing' && settings.graphics.effectsQuality !== 'low';

    const screen = ui.getScreen();
    if (screen !== 'playing' && screen !== 'cutscene') {
      horrorPass.uniforms.uScare.value = 0;
      horrorPass.uniforms.uFlash.value = 0;
    }
    if (screen === 'cutscene') {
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
    if (screen === 'title') {
      protagonist.rigGroup.visible = false;
      protagonist.bodyGroup.visible = false;
      if (Math.abs(camera.fov - 68) > 0.05) {
        camera.fov = 68;
        camera.updateProjectionMatrix();
      }
      // Slow atmospheric camera sway in the live dark corridor behind the title menu
      camera.position.set(Math.sin(elapsed * 0.25) * 0.22, 1.68 + Math.sin(elapsed * 0.5) * 0.04, 0.2);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(Math.sin(elapsed * 0.2) * 0.03, Math.sin(elapsed * 0.18) * 0.08, 0);
      worldRefs.updateWorld(dt, elapsed, flags, camera.position, 1);
      horrorPass.uniforms.uTension.value = 0.22;
      syncWindowHandle();
      return;
    }

    if (screen === 'note') {
      // Keep 3D protagonist hands, held letter, camera focus, and Persian voice/subtitles alive!
      protagonist.rigGroup.visible = true;
      protagonist.bodyGroup.visible = true;
      voice.update(dt);
      const eyeHeight = crouching ? 1.08 : 1.68;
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
        eyeHeight,
      });

      camera.position.set(playerPos.x, playerPos.y + eyeHeight, playerPos.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(
        playerPitch + protagonist.cameraOffsets.pitchOffset,
        playerYaw + protagonist.cameraOffsets.yawOffset,
        protagonist.cameraOffsets.rollOffset,
      );
      const targetFov = 68 + protagonist.cameraOffsets.fovOffset;
      if (Math.abs(camera.fov - targetFov) > 0.02) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
      // Gently dim flashlight while holding the letter up so parchment stays crisp & warm
      const readDim = 1.0 - protagonist.getReadingBlend() * 0.85;
      flashlight.intensity = flashlightOn ? 12.5 * readDim : 0.0;
      worldRefs.updateWorld(dt, elapsed, flags, playerPos, currentChapter);
      syncWindowHandle();
      return;
    }

    if (screen !== 'playing') {
      syncWindowHandle();
      return;
    }

    protagonist.rigGroup.visible = true;
    protagonist.bodyGroup.visible = true;
    playTimeSec += dt;
    voice.update(dt);

    // Keyboard & Gamepad Look
    let moveForward = 0;
    let moveRight = 0;
    if (keys.has('KeyW')) moveForward += 1;
    if (keys.has('KeyS')) moveForward -= 1;
    if (keys.has('KeyD')) moveRight += 1;
    if (keys.has('KeyA')) moveRight -= 1;

    const keyLookSpeed = 1.75 * settings.accessibility.sensitivity;
    if (keys.has('ArrowLeft')) playerYaw += keyLookSpeed * dt;
    if (keys.has('ArrowRight')) playerYaw -= keyLookSpeed * dt;
    if (keys.has('ArrowUp')) playerPitch = THREE.MathUtils.clamp(playerPitch + keyLookSpeed * 0.7 * dt, -1.35, 1.35);
    if (keys.has('ArrowDown')) playerPitch = THREE.MathUtils.clamp(playerPitch - keyLookSpeed * 0.7 * dt, -1.35, 1.35);

    moveForward += touchMove.y;
    moveRight += touchMove.x;

    // Hardware Gamepad support
    const pads = navigator.getGamepads?.();
    if (pads && pads[0]) {
      const gp = pads[0];
      if (Math.abs(gp.axes[1]) > 0.18) moveForward -= gp.axes[1];
      if (Math.abs(gp.axes[0]) > 0.18) moveRight += gp.axes[0];
      if (Math.abs(gp.axes[2]) > 0.18) playerYaw -= gp.axes[2] * 2.2 * dt;
      if (Math.abs(gp.axes[3]) > 0.18) playerPitch = THREE.MathUtils.clamp(playerPitch - gp.axes[3] * 1.6 * dt, -1.35, 1.35);
    }

    if (scares.isBusy()) moveForward = moveRight = 0;
    const sprinting = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !crouching && moveForward > 0;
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

      // Footsteps
      stepAccum += speed * dt;
      if (stepAccum > (sprinting ? 1.85 : 1.55)) {
        stepAccum = 0;
        const stepKey = inDeepWater ? 'step_water' : currentChapter === 2 ? 'step_metal' : 'step_tile';
        audio.play2D(stepKey, crouching ? 0.22 : sprinting ? 0.52 : 0.36, 0.92 + Math.random() * 0.16);
      }
      bobPhase += dt * (sprinting ? 11.5 : crouching ? 5.5 : 8.0);
    } else {
      bobPhase = THREE.MathUtils.lerp(bobPhase, 0, dt * 4);
    }

    // Smooth vertical floor follow + head-bob
    const floorY = getFloorY(playerPos.z);
    playerPos.y = THREE.MathUtils.lerp(playerPos.y, floorY, dt * 10);
    const eyeHeight = crouching ? 1.08 : 1.68;
    const bobY = settings.accessibility.headBob && isMoving ? Math.sin(bobPhase) * (sprinting ? 0.065 : 0.04) : 0;
    const bobX = settings.accessibility.headBob && isMoving ? Math.cos(bobPhase * 0.5) * 0.028 : 0;

    // Update articulated protagonist hands, breathing, horror tremor, and camera motion offsets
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
      eyeHeight,
    });

    camera.position.set(playerPos.x + bobX, playerPos.y + eyeHeight + bobY, playerPos.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(
      playerPitch + protagonist.cameraOffsets.pitchOffset,
      playerYaw + protagonist.cameraOffsets.yawOffset,
      protagonist.cameraOffsets.rollOffset,
    );
    const targetFov = 68 + protagonist.cameraOffsets.fovOffset;
    if (Math.abs(camera.fov - targetFov) > 0.02) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }

    // Chapter tracking & Autosave on new chapter entry
    const prevChapter = currentChapter;
    if (playerPos.z < -62.5) currentChapter = 3;
    else if (playerPos.z < -28.5) currentChapter = 2;
    else currentChapter = 1;

    if (currentChapter !== prevChapter && currentChapter > prevChapter) {
      ui.showToast(`ورود به فصل ${currentChapter === 2 ? 'دوم' : 'سوم'} — ذخیره خودکار انجام شد.`);
      const scene_ = currentChapter === 2 ? 'ch2' : 'ch3';
      if (!flags.cutscenesSeen.includes(scene_)) playCutscene(scene_);
      void performSave();
    }

    // Flashlight battery & horror flicker
    if (flashlightOn) {
      battery = Math.max(0.08, battery - dt * 0.0045);
    } else {
      battery = Math.min(1.0, battery + dt * 0.035);
    }
    const lowBatFactor = battery < 0.18 ? 0.45 + Math.sin(elapsed * 22) * 0.35 : 1.0;
    flashlight.intensity = flashlightOn ? 12.5 * horror.flashlightFlicker * lowBatFactor : 0.0;

    if (ui.getScreen() !== 'playing') return; // کات‌سین در همین فریم شروع شد

    // Chapter 2: Periodic 3D HRTF Echo Chime from true vent
    if (currentChapter === 2 && !flags.echoVentSolved) {
      echoChimeTimer -= dt;
      if (echoChimeTimer <= 0) {
        echoChimeTimer = 4.6;
        const ventPos = worldRefs.ventPositions[flags.trueVentIndex];
        const dirFa = audio.describeDirection(camera, ventPos);
        audio.playSpatial('echo_chime', ventPos, {
          volume: 0.92,
          refDistance: 2.8,
          maxDistance: 36,
          subtitle: `[پژواک زنگوله فلزی از ${dirFa} به گوش می‌رسد]`,
          isHorrorSubtitle: false,
        });
      }
    }

    // Update world, audio listener, horror director, raycast & HUD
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
        onSelfTalk: (key) => voice.speakSelfTalk(key),
      },
    );
    horrorPass.uniforms.uTension.value = horror.tension;
    scares.update(dt, elapsed, playerYaw, playTimeSec > 30);
    horrorPass.uniforms.uScare.value = scares.scare * (settings.accessibility.reduceFlash ? 0.4 : 1);
    horrorPass.uniforms.uFlash.value = scares.flash;

    updateInteractionTarget();
    const label = activeInteractable ? (activeInteractable.getLabel ? activeInteractable.getLabel() : activeInteractable.label) : null;
    ui.updateHUD(currentChapter, flags, battery, label);
    syncWindowHandle();
  };

  // Expose window.game handle
  const syncWindowHandle = (): void => {
    if (!window.game) return;
    window.game.state.screen = ui.getScreen();
    window.game.state.chapter = currentChapter;
    window.game.state.tension = Number(horror.tension.toFixed(2));
    window.game.state.battery = Number(battery.toFixed(2));
    window.game.state.flashlightOn = flashlightOn;
    window.game.state.readingNoteId = protagonist.getActiveNoteId();
    window.game.state.protagonistState = protagonist.getStateLabel();
    window.game.state.score =
      (flags.fuseBoxPowered ? 100 : 0) +
      (flags.symbolLockSolved ? 200 : 0) +
      (flags.lightPuzzleSolved ? 200 : 0) +
      (flags.echoVentSolved ? 200 : 0) +
      (flags.waterDrained ? 300 : 0) +
      (flags.secretFound ? 150 : 0);
    window.game.state.scare = scares.mode;
    window.game.state.player = {
      x: Number(playerPos.x.toFixed(2)),
      y: Number(playerPos.y.toFixed(2)),
      z: Number(playerPos.z.toFixed(2)),
      yaw: Number(playerYaw.toFixed(2)),
      pitch: Number(playerPitch.toFixed(2)),
    };
    window.game.state.flags = flags;
  };

  window.game = {
    state: {
      screen: 'title',
      score: 0,
      lives: 1,
      chapter: 1,
      tension: 0.15,
      battery: 1,
      flashlightOn: true,
      readingNoteId: null,
      protagonistState: 'idle',
      player: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 },
      flags,
    },
    sim(seconds: number) {
      const steps = Math.max(1, Math.round(seconds * 60));
      for (let i = 0; i < steps; i++) stepSim(1 / 60);
    },
    pause() {
      voice.stop();
      ui.setScreen('paused');
      syncWindowHandle();
    },
    resume() {
      ui.setScreen('playing');
      syncWindowHandle();
    },
    teleportToChapter(ch: 1 | 2 | 3) {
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
        flags.valvesTurned = ['blue', 'red', 'yellow'];
        flags.waterDrained = true;
        flags.finalDoorOpen = true;
      }
      stepSim(1 / 60);
    },
    scareForTest(kind: string) {
      if (kind === 'stalk') (scares as unknown as { spawnStalker(): void }).spawnStalker();
      else scares.jump();
    },
    cineForTest(id: string) {
      playCutscene(id as keyof typeof CUTSCENES);
    },
    openNoteForTest(noteId: string) {
      if (ui.getScreen() === 'title') ui.setScreen('playing');
      beginLetterReading(noteId);
      syncWindowHandle();
    },
    triggerInteractionForTest(kind: InteractionKind) {
      if (kind === 'note') {
        beginLetterReading('note_corridor');
      } else {
        protagonist.triggerInteraction(kind, horror.tension);
      }
      syncWindowHandle();
    },
  };

  // Main render loop with optional FPS cap
  const timer = new THREE.Timer();
  let lastRenderTime = 0;

  const animate = (now: number): void => {
    requestAnimationFrame(animate);
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.05);

    stepSim(dt);

    if (settings.graphics.fpsLimit > 0) {
      const minGap = 1000 / settings.graphics.fpsLimit;
      if (now - lastRenderTime < minGap - 1) return;
      lastRenderTime = now;
    }

    composer.render();
  };

  requestAnimationFrame(animate);
}

void bootstrap();
