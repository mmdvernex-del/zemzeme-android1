import * as THREE from 'three';
import {
  createAgedPaperSurfaceMaps,
  createLetterAlbedoTexture,
  createRealisticSkinPbr,
  createWeatheredFabricPbr,
} from './protagonistTextures.js';
import type { InteractionKind } from './types.js';

export type LetterAnimPhase = 'idle' | 'reaching' | 'lifting' | 'reading' | 'lowering';

interface FingerRig {
  base: THREE.Group;
  mid: THREE.Group;
  tip: THREE.Group;
  restSpread: number;
}

interface ArmRig {
  root: THREE.Group;
  forearm: THREE.Group;
  wrist: THREE.Group;
  gripPivot: THREE.Group;
  fingers: {
    thumb: FingerRig;
    index: FingerRig;
    middle: FingerRig;
    ring: FingerRig;
    pinky: FingerRig;
  };
}

interface ActiveInteraction {
  kind: Exclude<InteractionKind, 'note'> | 'flashlight_toggle';
  elapsed: number;
  duration: number;
  peakTime: number;
  peakFired: boolean;
  hesitation: number;
  onPeak?: () => void;
}

export interface ProtagonistUpdateInput {
  dt: number;
  time: number;
  isMoving: boolean;
  sprinting: boolean;
  crouching: boolean;
  tension: number;
  bobPhase: number;
  headBobEnabled: boolean;
  playerPos: THREE.Vector3;
  playerYaw: number;
  eyeHeight: number;
}

export interface CameraMotionOffsets {
  pitchOffset: number;
  yawOffset: number;
  rollOffset: number;
  fovOffset: number;
}

export class FirstPersonProtagonist {
  public readonly rigGroup = new THREE.Group();
  public readonly bodyGroup = new THREE.Group();
  public readonly generatedTextures: THREE.Texture[] = [];

  private leftArm: ArmRig;
  private rightArm: ArmRig;
  private heldLetterGroup = new THREE.Group();
  private heldLetterMesh: THREE.Mesh;
  private heldLetterMat: THREE.MeshStandardMaterial;
  private letterTextureCache = new Map<string, THREE.CanvasTexture>();
  private paperNormalMap: THREE.CanvasTexture;
  private paperRoughnessMap: THREE.CanvasTexture;

  // Letter reading state machine
  private letterPhase: LetterAnimPhase = 'idle';
  private letterPhaseTime = 0;
  private activeNoteId: string | null = null;
  private onLetterReadyToRead: (() => void) | null = null;
  private onLetterLowered: (() => void) | null = null;

  // Physical object interaction state
  private interaction: ActiveInteraction | null = null;

  // Procedural horror & locomotion smoothing
  private breathPhase = 0;
  private moveBlend = 0;
  private sprintBlend = 0;
  private crouchBlend = 0;
  private prevMoving = false;
  private stopImpulse = 0;
  private flinchTimer = 0;
  private flinchStrength = 0;
  private glanceTimer = 0;
  private glanceDuration = 0.85;
  private glanceSide = 1;
  private readingBlend = 0;
  private flashlightAttached: THREE.Object3D | null = null;

  public readonly cameraOffsets: CameraMotionOffsets = {
    pitchOffset: 0,
    yawOffset: 0,
    rollOffset: 0,
    fovOffset: 0,
  };

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    // 1. Procedural high-detail PBR materials for skin, nails, weathered coat sleeve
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
      paperMaps.roughnessMap,
    );

    const skinMat = new THREE.MeshPhysicalMaterial({
      map: skinPbr.map,
      normalMap: skinPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: skinPbr.roughnessMap,
      roughness: 0.65,
      metalness: 0.0,
      aoMap: skinPbr.aoMap,
      aoMapIntensity: 0.45,
      sheen: 0.25,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xc8745e), // Subtle subsurface warmth
      clearcoat: 0.06,
      clearcoatRoughness: 0.58,
      emissive: new THREE.Color(0x281e18),
      emissiveIntensity: 0.25,
    });

    const nailMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9c2b2,
      roughness: 0.28,
      metalness: 0.02,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
    });

    const fabricMat = new THREE.MeshPhysicalMaterial({
      map: fabricPbr.map,
      normalMap: fabricPbr.normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: fabricPbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.04,
      aoMap: fabricPbr.aoMap,
      aoMapIntensity: 0.6,
      sheen: 0.3,
      sheenRoughness: 0.9,
      sheenColor: new THREE.Color(0x4a554e),
      emissive: new THREE.Color(0x101312),
      emissiveIntensity: 0.2,
    });

    const innerCuffMat = new THREE.MeshStandardMaterial({
      color: 0x121514,
      roughness: 0.95,
      metalness: 0.0,
    });

    // 2. Build articulated left (off-hand/flashlight) and right (dominant/interaction) arms
    this.leftArm = this.buildArmRig(-1, skinMat, nailMat, fabricMat, innerCuffMat);
    this.rightArm = this.buildArmRig(1, skinMat, nailMat, fabricMat, innerCuffMat);

    this.rigGroup.name = 'ProtagonistFirstPersonRig';
    this.rigGroup.add(this.leftArm.root);
    this.rigGroup.add(this.rightArm.root);

    // 3. Build 3D curved/folded aged paper letter prop held between both hands
    const paperGeo = new THREE.PlaneGeometry(0.25, 0.315, 10, 12);
    const posAttr = paperGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      // Subtle organic bend + fold crease relief
      const bow = -0.009 * (x / 0.125) * (x / 0.125);
      const horizFold1 = Math.exp(-Math.pow((y - 0.052) / 0.014, 2)) * 0.003;
      const horizFold2 = Math.exp(-Math.pow((y + 0.052) / 0.014, 2)) * -0.0028;
      const vertFold = Math.exp(-Math.pow(x / 0.016, 2)) * 0.0022;
      posAttr.setZ(i, bow + horizFold1 + horizFold2 + vertFold);
    }
    paperGeo.computeVertexNormals();

    // Exposure-safe material: warm readable parchment & crisp Persian ink without bloom blowout
    this.heldLetterMat = new THREE.MeshStandardMaterial({
      color: 0x4a4338,
      normalMap: this.paperNormalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: this.paperRoughnessMap,
      roughness: 0.94,
      metalness: 0.0,
      emissive: new THREE.Color(0xdcd0b8),
      emissiveIntensity: 0.68,
      side: THREE.DoubleSide,
    });

    this.heldLetterMesh = new THREE.Mesh(paperGeo, this.heldLetterMat);
    this.heldLetterMesh.castShadow = false;
    this.heldLetterMesh.receiveShadow = false;
    this.heldLetterGroup.add(this.heldLetterMesh);
    this.heldLetterGroup.visible = false;
    this.rigGroup.add(this.heldLetterGroup);

    camera.add(this.rigGroup);

    // 4. Lower torso / weathered coat silhouette + grounded contact shadow (visible when looking down)
    this.buildBodyAndShadow(fabricMat);
    scene.add(this.bodyGroup);

    // Set initial rest poses
    this.applyPose(0, 0, 0, 0);
  }

  public getReadingBlend(): number {
    return this.readingBlend;
  }

  public attachFlashlight(flashlightMesh: THREE.Object3D): void {
    this.flashlightAttached = flashlightMesh;
    if (flashlightMesh.parent) {
      flashlightMesh.parent.remove(flashlightMesh);
    }
    // Orient flashlight cleanly inside left-hand grip pointing forward (-Z)
    flashlightMesh.position.set(0.01, 0.01, -0.04);
    flashlightMesh.rotation.set(0.06, 0.04, 0);
    flashlightMesh.scale.setScalar(0.92);
    this.leftArm.gripPivot.add(flashlightMesh);
  }

  public getLetterPhase(): LetterAnimPhase {
    return this.letterPhase;
  }

  public getActiveNoteId(): string | null {
    return this.activeNoteId;
  }

  public isReadingOrAnimatingLetter(): boolean {
    return this.letterPhase !== 'idle';
  }

  public getStateLabel(): string {
    if (this.letterPhase !== 'idle') return `letter:${this.letterPhase}`;
    if (this.interaction) return `interact:${this.interaction.kind}`;
    if (this.flinchTimer > 0) return 'flinch';
    if (this.glanceTimer > 0) return 'look_shoulder';
    if (this.crouchBlend > 0.5) return 'crouch';
    if (this.sprintBlend > 0.5) return 'sprint';
    if (this.moveBlend > 0.25) return 'walk';
    return 'idle';
  }

  /**
   * Starts the physical reach -> grab -> lift -> hold-and-read letter sequence.
   */
  public startLetterReading(
    noteId: string,
    title: string,
    body: string,
    onReadyToRead: () => void,
    onLowered: () => void,
  ): void {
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
    this.letterPhase = 'reaching';
    this.letterPhaseTime = 0;
    this.heldLetterGroup.visible = true;
  }

  /**
   * Smoothly lowers the held letter and returns hands to normal gameplay posture.
   */
  public stopLetterReading(): void {
    if (this.letterPhase === 'idle' || this.letterPhase === 'lowering') return;
    this.letterPhase = 'lowering';
    this.letterPhaseTime = 0;
  }

  public reset(): void {
    this.letterPhase = 'idle';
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
  public triggerInteraction(
    kind: Exclude<InteractionKind, 'note'> | 'flashlight_toggle',
    tension = 0.2,
    onPeak?: () => void,
  ): void {
    if (this.letterPhase !== 'idle') {
      onPeak?.();
      return;
    }
    const hesitation = kind === 'door' && tension > 0.35 ? 0.16 : 0;
    const duration =
      kind === 'valve'
        ? 0.72
        : kind === 'door'
          ? 0.56 + hesitation
          : kind === 'pickup'
            ? 0.52
            : kind === 'flashlight_toggle'
              ? 0.24
              : 0.44;
    const peakTime =
      kind === 'valve'
        ? 0.34
        : kind === 'door'
          ? 0.26 + hesitation
          : kind === 'pickup'
            ? 0.24
            : kind === 'flashlight_toggle'
              ? 0.1
              : 0.2;

    this.interaction = {
      kind,
      elapsed: 0,
      duration,
      peakTime,
      peakFired: false,
      hesitation,
      onPeak,
    };
  }

  /** Sudden-noise horror flinch reaction */
  public triggerFlinch(strength = 0.8): void {
    this.flinchTimer = 0.46;
    this.flinchStrength = Math.min(1.2, Math.max(0.3, strength));
  }

  /** Subtle involuntary glancing-over-shoulder cue when footsteps start behind player */
  public triggerLookOverShoulder(side: -1 | 1 = 1): void {
    if (this.letterPhase !== 'idle') return;
    this.glanceTimer = this.glanceDuration;
    this.glanceSide = side;
  }

  public update(input: ProtagonistUpdateInput): void {
    const { dt, time, isMoving, sprinting, crouching, tension, bobPhase, headBobEnabled, playerPos, playerYaw, eyeHeight } =
      input;

    // 1. Update lower body & grounded contact shadow
    this.bodyGroup.position.set(playerPos.x, playerPos.y, playerPos.z);
    this.bodyGroup.rotation.y = playerYaw;
    const torso = this.bodyGroup.getObjectByName('TorsoVisual');
    if (torso) {
      torso.position.y = eyeHeight - 0.46;
    }

    // 2. Smooth locomotion state blends & stopping inertia
    if (this.prevMoving && !isMoving) {
      this.stopImpulse = 1.0;
    }
    this.prevMoving = isMoving;
    this.stopImpulse = THREE.MathUtils.lerp(this.stopImpulse, 0, dt * 7.5);

    const targetMove = isMoving && this.letterPhase === 'idle' ? 1 : 0;
    const targetSprint = sprinting && this.letterPhase === 'idle' ? 1 : 0;
    const targetCrouch = crouching ? 1 : 0;

    this.moveBlend = THREE.MathUtils.lerp(this.moveBlend, targetMove, dt * 8.5);
    this.sprintBlend = THREE.MathUtils.lerp(this.sprintBlend, targetSprint, dt * 6.5);
    this.crouchBlend = THREE.MathUtils.lerp(this.crouchBlend, targetCrouch, dt * 7.0);

    // 3. Natural breathing cycle (faster & deeper when tense or sprinting)
    const breathRate = 1.7 + tension * 2.1 + this.sprintBlend * 1.4;
    this.breathPhase += dt * breathRate;

    // 4. Flinch & Look-over-shoulder timers
    if (this.flinchTimer > 0) {
      this.flinchTimer = Math.max(0, this.flinchTimer - dt);
    }
    if (this.glanceTimer > 0) {
      this.glanceTimer = Math.max(0, this.glanceTimer - dt);
    }

    // 5. Advance physical object interaction if active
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

    // 6. Advance letter-reading 4-phase state machine
    if (this.letterPhase !== 'idle') {
      this.letterPhaseTime += dt;
      if (this.letterPhase === 'reaching' && this.letterPhaseTime >= 0.34) {
        this.letterPhase = 'lifting';
        this.letterPhaseTime = 0;
      } else if (this.letterPhase === 'lifting' && this.letterPhaseTime >= 0.42) {
        this.letterPhase = 'reading';
        this.letterPhaseTime = 0;
        this.onLetterReadyToRead?.();
      } else if (this.letterPhase === 'lowering' && this.letterPhaseTime >= 0.36) {
        this.letterPhase = 'idle';
        this.letterPhaseTime = 0;
        this.activeNoteId = null;
        this.heldLetterGroup.visible = false;
        const done = this.onLetterLowered;
        this.onLetterLowered = null;
        this.onLetterReadyToRead = null;
        done?.();
      }
    }

    // 7. Compute reading blend & camera focus offsets
    const targetReadBlend =
      this.letterPhase === 'reading'
        ? 1.0
        : this.letterPhase === 'lifting'
          ? THREE.MathUtils.smoothstep(this.letterPhaseTime / 0.42, 0, 1)
          : this.letterPhase === 'lowering'
            ? 1.0 - THREE.MathUtils.smoothstep(this.letterPhaseTime / 0.36, 0, 1)
            : 0.0;
    this.readingBlend = THREE.MathUtils.lerp(this.readingBlend, targetReadBlend, dt * 14);

    // Flinch & glance camera offsets
    const flinchEnv = this.flinchTimer > 0 ? Math.sin((this.flinchTimer / 0.46) * Math.PI) * this.flinchStrength : 0;
    const glanceEnv = this.glanceTimer > 0 ? Math.sin((this.glanceTimer / this.glanceDuration) * Math.PI) : 0;

    this.cameraOffsets.pitchOffset = flinchEnv * 0.055 - this.readingBlend * 0.03;
    this.cameraOffsets.yawOffset = glanceEnv * this.glanceSide * 0.22;
    this.cameraOffsets.rollOffset = flinchEnv * 0.045 - glanceEnv * this.glanceSide * 0.045;
    this.cameraOffsets.fovOffset = -this.readingBlend * 10.0; // Smooth subtle zoom-in while reading

    // 8. Apply full articulated arm, finger, and letter transforms
    this.applyPose(time, tension, headBobEnabled ? bobPhase : 0, flinchEnv);
  }

  private applyPose(time: number, tension: number, bobPhase: number, flinchEnv: number): void {
    const breath = Math.sin(this.breathPhase);
    const breathDepth = 0.008 + tension * 0.011 + this.sprintBlend * 0.008;

    // Tension-driven nervous hand tremor
    const tremorAmp = Math.max(0, tension - 0.24) * 0.0045;
    const tremorX = Math.sin(time * 29.3) * tremorAmp;
    const tremorY = Math.cos(time * 34.7) * tremorAmp;

    // Locomotion sway
    const walkSwayX = Math.cos(bobPhase * 0.5) * 0.016 * this.moveBlend;
    const walkSwayY = Math.abs(Math.sin(bobPhase * 0.5)) * 0.014 * this.moveBlend;
    const sprintPump = Math.sin(bobPhase) * 0.032 * this.sprintBlend;
    const stopDip = this.stopImpulse * 0.016;
    const crouchShift = this.crouchBlend * 0.035;

    // --- BASE LEFT ARM (Off-hand holding flashlight) ---
    let lPosX = -0.235 + walkSwayX * 0.7 - crouchShift * 0.4 + tremorX;
    let lPosY = -0.215 + breath * breathDepth - walkSwayY - stopDip - crouchShift * 0.6 + tremorY + flinchEnv * 0.04;
    let lPosZ = -0.37 + sprintPump * 0.6 + flinchEnv * 0.05;
    let lRotX = 0.14 + breath * 0.02 + this.sprintBlend * 0.18 + flinchEnv * 0.22;
    let lRotY = 0.2 - this.sprintBlend * 0.12;
    let lRotZ = -0.14;
    let lCurl = 0.92; // Gripping flashlight handle firmly

    // --- BASE RIGHT ARM (Dominant hand, free for horror idle & interactions) ---
    let rPosX = 0.265 + walkSwayX * 0.8 + crouchShift * 0.35 - tremorX * 1.15;
    let rPosY = -0.245 + breath * breathDepth * 1.1 - walkSwayY * 1.1 - stopDip - crouchShift * 0.4 + tremorY * 1.15 + flinchEnv * 0.07;
    let rPosZ = -0.36 - sprintPump * 0.8 + flinchEnv * 0.06;
    let rRotX = 0.24 + breath * 0.03 + tension * 0.12 + flinchEnv * 0.34;
    let rRotY = -0.24 - flinchEnv * 0.16;
    let rRotZ = 0.16;
    let rCurl = 0.36 + tension * 0.26 + flinchEnv * 0.45;
    let rIndexExtend = 0;

    // --- PHYSICAL OBJECT INTERACTION OVERLAYS ---
    if (this.interaction) {
      const it = this.interaction;
      const tNorm = Math.min(1, it.elapsed / it.duration);
      const reachCurve = Math.sin(tNorm * Math.PI);

      if (it.kind === 'flashlight_toggle') {
        lRotX += reachCurve * 0.08;
        lPosZ -= reachCurve * 0.025;
      } else if (it.kind === 'pickup') {
        rPosX = THREE.MathUtils.lerp(rPosX, 0.06, reachCurve);
        rPosY = THREE.MathUtils.lerp(rPosY, -0.14, reachCurve);
        rPosZ = THREE.MathUtils.lerp(rPosZ, -0.62, reachCurve);
        rRotX = THREE.MathUtils.lerp(rRotX, -0.18, reachCurve);
        rRotY = THREE.MathUtils.lerp(rRotY, -0.1, reachCurve);
        // Fingers open while reaching, then close firmly after peakTime
        rCurl = it.elapsed < it.peakTime ? 0.12 : 1.05;
      } else if (it.kind === 'switch') {
        rPosX = THREE.MathUtils.lerp(rPosX, 0.05, reachCurve);
        rPosY = THREE.MathUtils.lerp(rPosY, -0.06, reachCurve);
        rPosZ = THREE.MathUtils.lerp(rPosZ, -0.6, reachCurve);
        rRotX = THREE.MathUtils.lerp(rRotX, -0.12, reachCurve);
        rCurl = 0.85;
        rIndexExtend = reachCurve;
      } else if (it.kind === 'valve') {
        const grabPhase = THREE.MathUtils.clamp(tNorm / 0.3, 0, 1);
        const releasePhase = THREE.MathUtils.clamp((1 - tNorm) / 0.25, 0, 1);
        const env = Math.min(grabPhase, releasePhase);
        const twist = tNorm > 0.25 && tNorm < 0.78 ? Math.sin(((tNorm - 0.25) / 0.53) * Math.PI) : 0;
        rPosX = THREE.MathUtils.lerp(rPosX, 0.04, env);
        rPosY = THREE.MathUtils.lerp(rPosY, -0.09, env);
        rPosZ = THREE.MathUtils.lerp(rPosZ, -0.58, env);
        rRotX = THREE.MathUtils.lerp(rRotX, -0.15, env);
        rRotZ = THREE.MathUtils.lerp(rRotZ, -1.25, twist);
        rCurl = THREE.MathUtils.lerp(rCurl, 1.02, env);
      } else if (it.kind === 'door') {
        // Subtle hesitation hover before pushing open
        if (it.elapsed < it.hesitation) {
          const h = it.elapsed / Math.max(0.01, it.hesitation);
          rPosX = THREE.MathUtils.lerp(rPosX, 0.14, h * 0.6);
          rPosY = THREE.MathUtils.lerp(rPosY, -0.14, h * 0.6);
          rPosZ = THREE.MathUtils.lerp(rPosZ, -0.46, h * 0.6);
          rPosX += Math.sin(time * 38) * 0.004;
        } else {
          const pushT = (it.elapsed - it.hesitation) / Math.max(0.01, it.duration - it.hesitation);
          const pCurve = Math.sin(pushT * Math.PI);
          rPosX = THREE.MathUtils.lerp(rPosX, 0.08, pCurve);
          rPosY = THREE.MathUtils.lerp(rPosY, -0.1, pCurve);
          rPosZ = THREE.MathUtils.lerp(rPosZ, -0.62, pCurve);
          rRotX = THREE.MathUtils.lerp(rRotX, -0.35, pCurve);
          rCurl = 0.2;
        }
      } else if (it.kind === 'mirror') {
        rPosX = THREE.MathUtils.lerp(rPosX, -0.02, reachCurve);
        rPosY = THREE.MathUtils.lerp(rPosY, -0.1, reachCurve);
        rPosZ = THREE.MathUtils.lerp(rPosZ, -0.6, reachCurve);
        rRotY = THREE.MathUtils.lerp(rRotY, 0.35, reachCurve);
        rCurl = 0.25;
      }
    }

    // --- 4-PHASE PHYSICAL LETTER READING ANIMATION ---
    if (this.letterPhase !== 'idle') {
      const readSwayX = Math.sin(time * 1.1) * 0.003 + tremorX * 0.6;
      const readSwayY = breath * 0.004 + tremorY * 0.6;

      // Target reading pose: aged 3D letter centered cleanly above subtitles, both hands gripping lower side margins
      const letterReadPos = new THREE.Vector3(readSwayX, 0.028 + readSwayY, -0.47);
      const letterReadRot = new THREE.Euler(-0.06, Math.sin(time * 0.7) * 0.02, 0);

      if (this.letterPhase === 'reaching') {
        const t = THREE.MathUtils.smoothstep(this.letterPhaseTime / 0.34, 0, 1);
        // Right hand reaches forward to pick up the letter
        rPosX = THREE.MathUtils.lerp(rPosX, 0.05, t);
        rPosY = THREE.MathUtils.lerp(rPosY, -0.16, t);
        rPosZ = THREE.MathUtils.lerp(rPosZ, -0.58, t);
        rRotX = THREE.MathUtils.lerp(rRotX, -0.14, t);
        rCurl = t < 0.65 ? 0.18 : 0.72;

        // Letter appears at grab point and begins lifting
        this.heldLetterGroup.position.set(
          THREE.MathUtils.lerp(0.06, 0.02, t),
          THREE.MathUtils.lerp(-0.34, -0.22, t),
          THREE.MathUtils.lerp(-0.62, -0.54, t),
        );
        this.heldLetterGroup.rotation.set(THREE.MathUtils.lerp(-0.95, -0.45, t), 0.15 * (1 - t), 0);
      } else if (this.letterPhase === 'lifting' || this.letterPhase === 'reading' || this.letterPhase === 'lowering') {
        const b = this.readingBlend;

        // Left hand grips lower-left margin of the letter cleanly from the bottom-left
        lPosX = THREE.MathUtils.lerp(lPosX, -0.132 + readSwayX, b);
        lPosY = THREE.MathUtils.lerp(lPosY, -0.088 + readSwayY, b);
        lPosZ = THREE.MathUtils.lerp(lPosZ, -0.455, b);
        lRotX = THREE.MathUtils.lerp(lRotX, 0.36, b);
        lRotY = THREE.MathUtils.lerp(lRotY, 0.42, b);
        lRotZ = THREE.MathUtils.lerp(lRotZ, -0.34, b);
        lCurl = THREE.MathUtils.lerp(lCurl, 0.65, b);

        // Right hand grips lower-right margin of the letter cleanly from the bottom-right
        rPosX = THREE.MathUtils.lerp(rPosX, 0.132 + readSwayX, b);
        rPosY = THREE.MathUtils.lerp(rPosY, -0.088 + readSwayY, b);
        rPosZ = THREE.MathUtils.lerp(rPosZ, -0.455, b);
        rRotX = THREE.MathUtils.lerp(rRotX, 0.36, b);
        rRotY = THREE.MathUtils.lerp(rRotY, -0.42, b);
        rRotZ = THREE.MathUtils.lerp(rRotZ, 0.34, b);
        rCurl = THREE.MathUtils.lerp(rCurl, 0.65, b);

        // Letter smoothly interpolates between lower carry position and clear reading focus
        this.heldLetterGroup.position.set(
          THREE.MathUtils.lerp(0.02, letterReadPos.x, b),
          THREE.MathUtils.lerp(-0.32, letterReadPos.y, b),
          THREE.MathUtils.lerp(-0.56, letterReadPos.z, b),
        );
        this.heldLetterGroup.rotation.set(
          THREE.MathUtils.lerp(-0.55, letterReadRot.x, b),
          THREE.MathUtils.lerp(0.1, letterReadRot.y, b),
          0,
        );
      }
    }

    // Apply transforms to Left Arm
    this.leftArm.root.position.set(lPosX, lPosY, lPosZ);
    this.leftArm.root.rotation.set(lRotX, lRotY, lRotZ);
    this.poseFingers(this.leftArm, lCurl, 0, time, tension, -1);

    // Apply transforms to Right Arm
    this.rightArm.root.position.set(rPosX, rPosY, rPosZ);
    this.rightArm.root.rotation.set(rRotX, rRotY, rRotZ);
    this.poseFingers(this.rightArm, rCurl, rIndexExtend, time, tension, 1);

    // Lower/hide flashlight cleanly while left hand is holding the letter edge
    if (this.flashlightAttached) {
      this.flashlightAttached.visible = this.readingBlend < 0.35;
      this.flashlightAttached.rotation.x = THREE.MathUtils.lerp(0.06, -0.58, this.readingBlend);
    }
  }

  private poseFingers(
    arm: ArmRig,
    curl: number,
    indexExtend: number,
    time: number,
    tension: number,
    side: -1 | 1,
  ): void {
    const tremor = Math.max(0, tension - 0.25) * 0.08;
    const applyFinger = (f: FingerRig, c: number, phaseOffset: number): void => {
      const micro = Math.sin(time * 24 + phaseOffset) * tremor;
      f.base.rotation.x = -(c * 0.65 + micro);
      f.mid.rotation.x = -(c * 0.85 + micro * 0.8);
      f.tip.rotation.x = -(c * 0.55);
      f.base.rotation.z = f.restSpread * (1 - c * 0.45);
    };

    applyFinger(arm.fingers.index, Math.max(0.05, curl * (1 - indexExtend * 0.92)), 0.0);
    applyFinger(arm.fingers.middle, curl * 1.04, 1.2);
    applyFinger(arm.fingers.ring, curl * 1.1, 2.4);
    applyFinger(arm.fingers.pinky, curl * 1.16, 3.6);

    // Thumb opposes palm naturally (and rests visibly on front edge of letter when reading)
    const thumb = arm.fingers.thumb;
    thumb.base.rotation.y = side * (0.52 + curl * 0.22);
    thumb.base.rotation.x = -(0.22 + curl * 0.28);
    thumb.mid.rotation.x = -(0.18 + curl * 0.35);
    thumb.tip.rotation.x = -(0.12 + curl * 0.22);
  }

  private buildArmRig(
    side: -1 | 1,
    skinMat: THREE.Material,
    nailMat: THREE.Material,
    fabricMat: THREE.Material,
    innerCuffMat: THREE.Material,
  ): ArmRig {
    const root = new THREE.Group();

    // Forearm group oriented extending forward (-Z) from shoulder toward hand
    const forearm = new THREE.Group();
    root.add(forearm);

    // Slim tailored weathered coat sleeve (from behind camera at +Z down to wrist)
    const sleeveGeo = new THREE.CylinderGeometry(0.044, 0.056, 0.34, 16, 4, false);
    sleeveGeo.rotateX(Math.PI / 2);
    const sleeve = new THREE.Mesh(sleeveGeo, fabricMat);
    sleeve.position.set(0, -0.008, 0.23);
    forearm.add(sleeve);

    // Rolled weathered cuff rim
    const cuffGeo = new THREE.TorusGeometry(0.043, 0.008, 10, 18);
    const cuff = new THREE.Mesh(cuffGeo, fabricMat);
    cuff.position.set(0, -0.006, 0.065);
    forearm.add(cuff);

    // Dark inner cuff cavity
    const innerCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.04, 14), innerCuffMat);
    innerCuff.rotation.x = Math.PI / 2;
    innerCuff.position.set(0, -0.006, 0.075);
    forearm.add(innerCuff);

    // Exposed anatomical skin forearm & wrist taper
    const skinArmGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.14, 16);
    skinArmGeo.rotateX(Math.PI / 2);
    const skinArm = new THREE.Mesh(skinArmGeo, skinMat);
    skinArm.scale.set(1.08, 0.84, 1.0);
    skinArm.position.set(0, -0.004, 0.025);
    forearm.add(skinArm);

    // Wrist pivot
    const wrist = new THREE.Group();
    wrist.position.set(0, 0, -0.045);
    forearm.add(wrist);

    // Sculpted palm (metacarpal arch + dorsal contour)
    const palmGeo = new THREE.BoxGeometry(0.078, 0.026, 0.086, 4, 2, 4);
    // Round palm corners organically
    const pAttr = palmGeo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      const px = pAttr.getX(i);
      const py = pAttr.getY(i);
      const pz = pAttr.getZ(i);
      const arch = 1.0 - 0.16 * (px / 0.039) * (px / 0.039);
      pAttr.setY(i, py * arch + (py > 0 ? 0.003 * arch : 0));
      pAttr.setX(i, px * (1.0 - 0.08 * Math.max(0, pz / 0.043)));
    }
    palmGeo.computeVertexNormals();
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.position.set(0, 0, -0.042);
    wrist.add(palm);

    // Thenar eminence (thumb muscle pad)
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), skinMat);
    pad.scale.set(0.85, 0.65, 1.35);
    pad.position.set(-side * 0.024, -0.008, -0.028);
    wrist.add(pad);

    // Grip pivot inside palm (for flashlight or held items)
    const gripPivot = new THREE.Group();
    gripPivot.position.set(-side * 0.006, -0.022, -0.052);
    wrist.add(gripPivot);

    // Build 5 articulated fingers with 3 phalanges + knuckles + fingernails
    const buildFinger = (
      xOff: number,
      yOff: number,
      zOff: number,
      len1: number,
      len2: number,
      len3: number,
      radius: number,
      restSpread: number,
    ): FingerRig => {
      const base = new THREE.Group();
      base.position.set(xOff, yOff, zOff);
      wrist.add(base);

      // MCP knuckle bump
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.12, 10, 8), skinMat);
      base.add(knuckle);

      // Proximal phalanx
      const seg1Geo = new THREE.CylinderGeometry(radius * 0.92, radius * 1.02, len1, 10);
      seg1Geo.rotateX(Math.PI / 2);
      const seg1 = new THREE.Mesh(seg1Geo, skinMat);
      seg1.position.z = -len1 * 0.5;
      base.add(seg1);

      const mid = new THREE.Group();
      mid.position.z = -len1;
      base.add(mid);

      // PIP joint
      const pip = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.96, 8, 8), skinMat);
      mid.add(pip);

      // Middle phalanx
      const seg2Geo = new THREE.CylinderGeometry(radius * 0.84, radius * 0.92, len2, 10);
      seg2Geo.rotateX(Math.PI / 2);
      const seg2 = new THREE.Mesh(seg2Geo, skinMat);
      seg2.position.z = -len2 * 0.5;
      mid.add(seg2);

      const tip = new THREE.Group();
      tip.position.z = -len2;
      mid.add(tip);

      // Distal phalanx + rounded fingertip
      const seg3Geo = new THREE.CapsuleGeometry(radius * 0.78, Math.max(0.004, len3 - radius * 1.2), 6, 10);
      seg3Geo.rotateX(Math.PI / 2);
      const seg3 = new THREE.Mesh(seg3Geo, skinMat);
      seg3.position.z = -len3 * 0.5;
      tip.add(seg3);

      // Realistic dorsal fingernail plate
      const nailGeo = new THREE.BoxGeometry(radius * 1.28, 0.0024, len3 * 0.58);
      const nail = new THREE.Mesh(nailGeo, nailMat);
      nail.position.set(0, radius * 0.72, -len3 * 0.56);
      tip.add(nail);

      return { base, mid, tip, restSpread };
    };

    // Index -> Pinky positioned across the distal palm edge (mirrored by `side`)
    const index = buildFinger(-side * 0.028, 0.002, -0.084, 0.036, 0.024, 0.02, 0.0086, side * 0.08);
    const middle = buildFinger(-side * 0.009, 0.004, -0.087, 0.04, 0.027, 0.021, 0.009, side * 0.02);
    const ring = buildFinger(side * 0.011, 0.002, -0.084, 0.036, 0.024, 0.02, 0.0085, -side * 0.04);
    const pinky = buildFinger(side * 0.029, -0.002, -0.078, 0.028, 0.019, 0.017, 0.0072, -side * 0.11);
    const thumb = buildFinger(-side * 0.041, -0.007, -0.04, 0.028, 0.024, 0.02, 0.0102, side * 0.35);

    return {
      root,
      forearm,
      wrist,
      gripPivot,
      fingers: { thumb, index, middle, ring, pinky },
    };
  }

  private buildBodyAndShadow(fabricMat: THREE.Material): void {
    // Subtle dark weathered coat chest/shoulders visible only when looking straight down
    const torso = new THREE.Group();
    torso.name = 'TorsoVisual';
    const chestGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.54, 14);
    chestGeo.scale(1.22, 1.0, 0.68);
    const chest = new THREE.Mesh(chestGeo, fabricMat);
    chest.position.set(0, -0.18, 0.08);
    chest.castShadow = false;
    chest.receiveShadow = true;
    torso.add(chest);
    this.bodyGroup.add(torso);

    // Grounded soft contact shadow decal at player's feet
    const shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float a = (1.0 - smoothstep(0.12, 1.0, d)) * 0.52;
          gl_FragColor = vec4(0.02, 0.03, 0.04, a);
        }
      `,
    });
    const shadowDecal = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDecal.position.y = 0.025;
    this.bodyGroup.add(shadowDecal);
  }
}
