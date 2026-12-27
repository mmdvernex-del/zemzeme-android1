import * as THREE from 'three';
import type { SpatialAudioEngine } from './audio.js';
import type { PuzzleFlags } from './types.js';
import type { HorrorWorldRefs } from './world.js';

export class PsychologicalHorrorDirector {
  public tension = 0.15;
  public flashlightFlicker = 1.0;

  private audio: SpatialAudioEngine;
  private stalkerActive = false;
  private stalkerStepsLeft = 0;
  private stalkerStepTimer = 0;
  private stalkerOriginYaw = 0;
  private stalkerCooldown = 9.0;
  private whisperCooldown = 14.0;
  private breathCooldown = 21.0;
  private ambientCreakCooldown = 8.0;
  private silenceTimer = 0;
  private peripheralTimer = 0;
  private peripheralSide = 1;
  private silhouetteVanishing = false;
  private silhouetteAlpha = 0.72;
  private heartbeatTimer = 0;
  private tmpDir = new THREE.Vector3();
  private tmpToObj = new THREE.Vector3();

  constructor(audio: SpatialAudioEngine) {
    this.audio = audio;
  }

  public reset(): void {
    this.tension = 0.15;
    this.flashlightFlicker = 1.0;
    this.stalkerActive = false;
    this.stalkerStepsLeft = 0;
    this.stalkerCooldown = 8.0;
    this.whisperCooldown = 13.0;
    this.breathCooldown = 20.0;
    this.silhouetteVanishing = false;
    this.silhouetteAlpha = 0.72;
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    playerPos: THREE.Vector3,
    playerYaw: number,
    isMoving: boolean,
    chapter: number,
    flags: PuzzleFlags,
    world: HorrorWorldRefs,
    onSubtitle: (text: string, isHorror?: boolean, dur?: number) => void,
    reactions?: {
      onTurnedAround?: () => void;
      onFlinch?: (strength: number) => void;
      onLookOverShoulder?: (side: -1 | 1) => void;
      onSelfTalk?: (key: 'slam' | 'footsteps') => void;
    },
  ): void {
    // 1. Baseline tension per chapter + decay
    const baseTension = chapter === 1 ? 0.22 : chapter === 2 ? 0.34 : 0.38;
    this.tension = THREE.MathUtils.lerp(this.tension, baseTension, dt * 0.35);

    // 2. Chapter 1: Illusion door slams shut when player approaches!
    if (!flags.illusionDoorSlammed && world.illusionDoorPivot) {
      const dist = playerPos.distanceTo(world.illusionDoorPivot.position);
      if (dist < 6.4 && playerPos.z < -9.5) {
        flags.illusionDoorSlammed = true;
        this.tension = Math.min(1.0, this.tension + 0.55);
        reactions?.onFlinch?.(1.0);
        this.audio.playSpatial('door_slam', world.illusionDoorPivot.position, {
          volume: 0.95,
          refDistance: 2.5,
          subtitle: '[صدای کوبیده شدن ناگهانی در!]',
          isHorrorSubtitle: true,
        });
        setTimeout(() => {
          reactions?.onSelfTalk?.('slam');
        }, 650);
        setTimeout(() => {
          this.audio.playRelativeToCamera(camera, 'whisper_door', 'right', 0.45, {
            volume: 0.78,
            subtitle: '[زمزمه نزدیک گوش راست: «این در هیچ‌وقت باز نبود...»]',
          });
        }, 2800);
      }
    }

    // 3. Chapter 1: Subtle room shift (hospital bed moves silently when player looks away!)
    if (!flags.corridorShifted && playerPos.z < -11.5 && world.shiftingBed) {
      camera.getWorldDirection(this.tmpDir);
      this.tmpToObj.copy(world.shiftingBed.position).sub(playerPos).normalize();
      if (this.tmpDir.dot(this.tmpToObj) < -0.15) {
        flags.corridorShifted = true;
        world.shiftingBed.position.set(0.15, 0, -8.8);
        world.shiftingBed.rotation.y = 0.55;
      }
    }

    // 4. Chapter 2: Distant Silhouette vanishes when approached or looked at closely
    if (chapter === 2 && world.abyssSilhouette && world.abyssSilhouette.visible) {
      const dist = playerPos.distanceTo(world.abyssSilhouette.position);
      camera.getWorldDirection(this.tmpDir);
      this.tmpToObj.copy(world.abyssSilhouette.position).sub(playerPos).normalize();
      const lookingAt = this.tmpDir.dot(this.tmpToObj) > 0.92;
      if (!this.silhouetteVanishing && (dist < 10.5 || (dist < 17 && lookingAt))) {
        this.silhouetteVanishing = true;
        this.tension = Math.min(1.0, this.tension + 0.48);
        reactions?.onFlinch?.(0.65);
        this.audio.playRelativeToCamera(camera, 'whisper_watch', 'left', 0.5, {
          volume: 0.8,
          subtitle: '[زمزمه از تاریکی: «صدای قدم‌ها را می‌شنوی؟ هنوز اینجایی...»]',
        });
      }
      if (this.silhouetteVanishing) {
        this.silhouetteAlpha = Math.max(0, this.silhouetteAlpha - dt * 1.15);
        const mat = world.abyssSilhouette.material as THREE.MeshBasicMaterial;
        mat.opacity = this.silhouetteAlpha;
        if (this.silhouetteAlpha <= 0.01) {
          world.abyssSilhouette.visible = false;
        }
      }
    }

    // 5. Stalker Footsteps directly behind player -> STOP IMMEDIATELY when player turns around!
    if (this.stalkerActive) {
      // Measure angular turn from when footsteps started
      let diff = playerYaw - this.stalkerOriginYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      if (Math.abs(diff) > 1.08) {
        // Player turned around! Cut footsteps immediately!
        this.stalkerActive = false;
        this.stalkerStepsLeft = 0;
        this.audio.stopAllStalkerSounds();
        this.silenceTimer = 2.6;
        this.audio.setAmbientDuck(0.18);
        onSubtitle('[صدای قدم‌ها به محض برگشتنت قطع شد...]', true, 2.8);
        reactions?.onSelfTalk?.('footsteps');
        reactions?.onTurnedAround?.();
      } else {
        this.stalkerStepTimer -= dt;
        if (this.stalkerStepTimer <= 0) {
          if (this.stalkerStepsLeft > 0) {
            const stepDist = 1.4 + this.stalkerStepsLeft * 0.72;
            const stepSound = chapter === 3 ? 'step_water' : chapter === 2 ? 'step_metal' : 'step_tile';
            if (this.stalkerStepsLeft === 4) {
              reactions?.onLookOverShoulder?.(Math.random() < 0.5 ? -1 : 1);
            }
            this.audio.playRelativeToCamera(camera, stepSound, 'behind', stepDist, {
              volume: 0.85,
              rate: 0.86 + Math.random() * 0.08,
              isStalker: true,
              subtitle: this.stalkerStepsLeft === 4 ? '[صدای قدم‌های سنگین درست از پشت سرت...]' : undefined,
            });
            this.stalkerStepsLeft--;
            this.stalkerStepTimer = 0.56;
            this.tension = Math.min(1.0, this.tension + 0.08);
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

    // 6. Sudden eerie silence recovery
    if (this.silenceTimer > 0) {
      this.silenceTimer -= dt;
      if (this.silenceTimer <= 0) {
        this.audio.setAmbientDuck(1.0);
      }
    }

    // 7. Ear-level whispers & close breathing
    this.whisperCooldown -= dt;
    if (this.whisperCooldown <= 0) {
      const side = Math.random() < 0.5 ? 'left' : 'right';
      const sideFa = side === 'left' ? 'چپ' : 'راست';
      const clip = Math.random() < 0.5 ? 'whisper_behind' : 'whisper_watch';
      const subText =
        clip === 'whisper_behind'
          ? `[زمزمه نزدیک گوش ${sideFa}: «برنگرد... من درست پشت سرت هستم...»]`
          : `[زمزمه نزدیک گوش ${sideFa}: «صدای قدم‌ها را می‌شنوی؟ هنوز اینجایی...»]`;
      reactions?.onFlinch?.(0.5);
      this.audio.playRelativeToCamera(camera, clip, side, 0.35, {
        volume: 0.72,
        subtitle: subText,
      });
      this.tension = Math.min(1.0, this.tension + 0.25);
      this.whisperCooldown = 26 + Math.random() * 18;
    }

    this.breathCooldown -= dt;
    if (this.breathCooldown <= 0) {
      const side = Math.random() < 0.5 ? 'left' : 'right';
      const sideFa = side === 'left' ? 'چپ' : 'راست';
      this.audio.playRelativeToCamera(camera, 'stalker_breath', side, 0.28, {
        volume: 0.62,
        subtitle: `[صدای نفس کشیدن سرد نزدیک گوش ${sideFa}]`,
      });
      this.tension = Math.min(1.0, this.tension + 0.2);
      this.breathCooldown = 30 + Math.random() * 20;
    }

    // 8. Environmental drips & creaks
    this.ambientCreakCooldown -= dt;
    if (this.ambientCreakCooldown <= 0) {
      const key = chapter === 3 ? 'water_drip' : Math.random() < 0.55 ? 'pipe_creak' : 'water_drip';
      const angle = Math.random() * Math.PI * 2;
      const dist = 5 + Math.random() * 8;
      const pos = new THREE.Vector3(
        playerPos.x + Math.cos(angle) * dist,
        playerPos.y + (Math.random() * 2.0 - 0.5),
        playerPos.z + Math.sin(angle) * dist,
      );
      this.audio.playSpatial(key, pos, {
        volume: key === 'water_drip' ? 0.52 : 0.48,
        rate: 0.85 + Math.random() * 0.3,
      });
      this.ambientCreakCooldown = 5.5 + Math.random() * 7.5;
    }

    // 9. Peripheral Shadow Dart (brief shadow moving at edge of vision)
    if (world.peripheralShadow) {
      if (this.peripheralTimer > 0) {
        this.peripheralTimer -= dt;
        const progress = 1.0 - this.peripheralTimer / 0.55;
        world.peripheralShadow.visible = true;
        camera.getWorldDirection(this.tmpDir);
        const right = new THREE.Vector3().crossVectors(this.tmpDir, THREE.Object3D.DEFAULT_UP).normalize();
        const lateral = this.peripheralSide * (2.6 + progress * 2.2);
        world.peripheralShadow.position
          .copy(playerPos)
          .addScaledVector(this.tmpDir, 4.8)
          .addScaledVector(right, lateral);
        world.peripheralShadow.position.y = playerPos.y - 0.2;
        world.peripheralShadow.lookAt(playerPos.x, world.peripheralShadow.position.y, playerPos.z);
        (world.peripheralShadow.material as THREE.MeshBasicMaterial).opacity = Math.sin(progress * Math.PI) * 0.55;
        if (this.peripheralTimer <= 0) {
          world.peripheralShadow.visible = false;
        }
      } else if (this.tension > 0.45 && Math.random() < dt * 0.14) {
        this.peripheralTimer = 0.55;
        this.peripheralSide = Math.random() < 0.5 ? -1 : 1;
      }
    }

    // 10. Heartbeat when tension is high
    if (this.tension > 0.55) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.audio.play2D('heartbeat', (this.tension - 0.45) * 0.85, 0.95 + this.tension * 0.25);
        this.heartbeatTimer = Math.max(0.55, 1.15 - this.tension * 0.5);
      }
    }

    // 11. Flashlight flicker under high tension
    if (this.tension > 0.42 && Math.random() < dt * (2.5 + this.tension * 5.0)) {
      this.flashlightFlicker = 0.25 + Math.random() * 0.75;
    } else {
      this.flashlightFlicker = THREE.MathUtils.lerp(this.flashlightFlicker, 1.0, dt * 14);
    }
  }
}
