import * as THREE from 'three';
import type { SpatialAudioEngine } from './audio.js';
import { Jinn, JINN_HEAD } from './jinn.js';
import type { ScareLevel } from './types.js';

export interface ScareHost {
  camera: THREE.PerspectiveCamera;
  scene: THREE.Scene;
  level: () => ScareLevel;
  reduceFlash: () => boolean;
  flashlightOn: () => boolean;
  subtitle: (t: string, horror?: boolean, dur?: number) => void;
  onCaught: () => void;
  onBanished: () => void;
}

type Mode = 'none' | 'pending' | 'jump' | 'stalk' | 'dissolve';

export class ScareDirector {
  public mode: Mode = 'none';
  public scare = 0; // شدت افکت تصویری ۰ تا ۱
  public flash = 0;
  private t = 0;
  private dist = 1;
  private turnCooldown = 0;
  private stalkCooldown = 55;
  private banish = 0;
  private count = 0;
  private lastYaw = 0;
  private yawAccum = 0;
  private ray = new THREE.Raycaster();
  private fwd = new THREE.Vector3();
  private camPos = new THREE.Vector3();
  private tmp = new THREE.Vector3();

  constructor(private jinn: Jinn, private audio: SpatialAudioEngine, private host: ScareHost) {}

  public reset(): void {
    this.mode = 'none';
    this.jinn.hide();
    document.body.classList.remove('scaring');
    this.scare = this.flash = this.yawAccum = 0;
    this.turnCooldown = 0;
    this.stalkCooldown = 55;
    this.count = 0;
  }

  /** بازیکن هنگام شنیدن قدم‌ها برگشت */
  public onTurnedAround(): void {
    if (this.host.level() === 'off' || this.mode !== 'none' || this.turnCooldown > 0) return;
    const chance = this.count === 0 ? 1 : this.host.level() === 'intense' ? 0.85 : 0.55;
    if (Math.random() > chance) return;
    this.mode = 'pending';
    this.t = 0.18;
  }

  /** فاصله آزاد تا دیوار در جهت افقی دوربین */
  private clearance(max: number): number {
    this.host.camera.getWorldPosition(this.camPos);
    this.host.camera.getWorldDirection(this.fwd);
    this.fwd.y = 0;
    this.fwd.normalize();
    this.ray.set(this.camPos, this.fwd);
    this.ray.far = max;
    this.ray.camera = this.host.camera;
    const meshes = this.host.scene.children.filter((o) => (o as THREE.Mesh).isMesh && o.visible && !((o as THREE.Mesh).material as THREE.Material).transparent);
    const hit = this.ray.intersectObjects(meshes, false)[0];
    return hit ? hit.distance : max;
  }

  public jump(): void {
    this.mode = 'jump';
    this.t = 0;
    this.count++;
    this.turnCooldown = this.host.level() === 'intense' ? 25 : 45;
    document.body.classList.add('scaring');
    this.dist = THREE.MathUtils.clamp(this.clearance(1.6) - 0.35, 0.55, 1.15);
    this.audio.stopAllStalkerSounds();
    this.audio.play2D(this.count % 2 ? 'jinn_scream' : 'jinn_shriek', 1.0);
    this.audio.play2D('sting', 0.8);
    this.host.subtitle('[جیغ!]', true, 1.6);
    navigator.vibrate?.([90, 40, 220]);
  }

  private spawnStalker(): boolean {
    const d = this.clearance(14) - 0.8;
    if (d < 4.5) return false;
    const pos = this.camPos.clone().addScaledVector(this.fwd, d);
    pos.y = this.camPos.y - 1.68;
    this.jinn.place(pos, this.camPos);
    this.mode = 'stalk';
    this.banish = 0;
    this.audio.play2D('jinn_growl', 0.75);
    this.host.subtitle('[جن! نور چراغ‌قوه را روی صورتش نگه دار!]', true, 4);
    return true;
  }

  private dissolve(): void {
    this.mode = 'dissolve';
    this.t = 0;
    this.audio.play2D('jinn_shriek', 0.6, 1.25);
    this.host.subtitle('[جن در نور سوخت و محو شد]', false, 2.6);
    this.host.onBanished();
  }

  public update(dt: number, time: number, yaw: number, allowStalk: boolean): void {
    this.turnCooldown -= dt;
    this.scare = Math.max(0, this.scare - dt * 1.3);
    this.flash = Math.max(0, this.flash - dt * 4);
    const cam = this.host.camera;

    // چرخش ناگهانی و سریع هم گاهی جن را بیدار می‌کند
    let d = yaw - this.lastYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.lastYaw = yaw;
    this.yawAccum = this.yawAccum * Math.max(0, 1 - dt * 3) + d;
    if (Math.abs(this.yawAccum) > 2.3 && this.turnCooldown <= -40) {
      this.yawAccum = 0;
      if (Math.random() < 0.4) this.onTurnedAround();
    }

    if (this.mode === 'pending') {
      this.t -= dt;
      if (this.t <= 0) this.jump();
    } else if (this.mode === 'jump') {
      this.t += dt;
      cam.getWorldPosition(this.camPos);
      cam.getWorldDirection(this.fwd);
      this.fwd.y = 0;
      this.fwd.normalize();
      const rush = THREE.MathUtils.smoothstep(this.t, 0, 0.22);
      const lunge = THREE.MathUtils.smoothstep(this.t, 0.75, 1.15);
      const dist = this.dist + (1 - rush) * 0.9 - lunge * (this.dist - 0.42) + JINN_HEAD.z;
      const pos = this.camPos.clone().addScaledVector(this.fwd, dist);
      pos.y = this.camPos.y - JINN_HEAD.y - 0.02;
      this.jinn.place(pos, this.camPos);
      this.jinn.mouth = THREE.MathUtils.smoothstep(this.t, 0, 0.14);
      this.jinn.reach = rush;
      cam.rotation.x = THREE.MathUtils.lerp(cam.rotation.x, 0, rush);
      const shake = 0.035 * (1 - this.t / 1.4);
      cam.rotation.x += Math.sin(time * 71) * shake;
      cam.rotation.y += Math.sin(time * 83) * shake;
      cam.rotation.z += Math.sin(time * 57) * shake * 1.5;
      this.scare = 1;
      if (this.t < 0.06 && !this.host.reduceFlash()) this.flash = 0.7;
      if (this.t > 1.3) {
        this.jinn.hide();
        this.mode = 'none';
        document.body.classList.remove('scaring');
        this.host.onCaught();
      }
    } else if (this.mode === 'stalk') {
      cam.getWorldPosition(this.camPos);
      cam.getWorldDirection(this.fwd);
      this.jinn.headWorld(this.tmp).sub(this.camPos);
      const range = this.tmp.length();
      const lit = this.host.flashlightOn() && this.tmp.normalize().dot(this.fwd) > 0.965;
      this.banish = Math.max(0, this.banish + (lit ? dt : -dt * 0.5));
      const toCam = this.camPos.clone().sub(this.jinn.group.position);
      toCam.y = 0;
      const flat = toCam.length();
      const speed = (this.host.level() === 'intense' ? 1.6 : 1.1) * (lit ? 0.3 : 1);
      this.jinn.group.position.addScaledVector(toCam.normalize(), speed * dt);
      this.jinn.group.lookAt(this.camPos.x, this.jinn.group.position.y, this.camPos.z);
      this.jinn.reach = THREE.MathUtils.clamp(1 - (range - 1.5) / 6, 0, 1);
      this.jinn.mouth = lit ? this.banish / 1.7 : 0.15;
      this.scare = Math.max(this.scare, THREE.MathUtils.clamp(1 - range / 9, 0, 0.6));
      if (this.banish > 1.7) this.dissolve();
      else if (flat < 1.35) this.jump();
      else if (range > 30) this.reset();
    } else if (this.mode === 'dissolve') {
      this.t += dt;
      const k = Math.max(0.02, 1 - this.t / 0.7);
      this.jinn.group.scale.set(k, 1 + this.t, k);
      if (this.t > 0.7) {
        this.jinn.group.scale.setScalar(1);
        this.jinn.hide();
        this.mode = 'none';
      }
    } else if (allowStalk && this.host.level() !== 'off') {
      this.stalkCooldown -= dt;
      if (this.stalkCooldown <= 0) {
        const ok = this.spawnStalker();
        this.stalkCooldown = ok ? (this.host.level() === 'intense' ? 55 : 90) + Math.random() * 30 : 4;
      }
    }
    this.jinn.update(time);
  }

  public isBusy(): boolean {
    return this.mode === 'jump';
  }
}
