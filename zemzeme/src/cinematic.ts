import * as THREE from 'three';
import type { Jinn } from './jinn.js';
import type { SpatialAudioEngine } from './audio.js';
import type { PersianVoiceSystem } from './voice.js';

type V = [number, number, number];
export interface Shot {
  dur: number;
  from: V; to: V;
  look: V; lookTo?: V;
  fov?: [number, number];
  roll?: number;
  /** کلید دوبله در SELF_TALK_LINES */
  say?: string;
  sfx?: Array<[number, string, number]>;
  jinn?: { from: V; to: V; mouth?: [number, number]; reach?: [number, number] };
  shake?: number;
}

export class Cinematics {
  private shots: Shot[] = [];
  private i = 0;
  private t = 0;
  private fired = new Set<number>();
  private done: (() => void) | null = null;
  private root = document.getElementById('cine')!;
  private title = document.getElementById('cine-title')!;
  private fade = document.getElementById('cine-fade')!;
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();

  constructor(
    private camera: THREE.PerspectiveCamera,
    private jinn: Jinn,
    private audio: SpatialAudioEngine,
    private voice: PersianVoiceSystem,
  ) {
    document.getElementById('btn-cine-skip')!.addEventListener('click', () => this.skip());
  }

  public get active(): boolean {
    return this.done !== null;
  }

  public play(title: string, shots: Shot[], done: () => void): void {
    this.shots = shots;
    this.done = done;
    this.i = 0;
    this.t = 0;
    this.fired.clear();
    this.title.textContent = title;
    this.root.classList.add('active');
    this.audio.setAmbientDuck(0.5);
    this.audio.play2D('cine_drone', 0.7);
    this.startShot();
  }

  private startShot(): void {
    const s = this.shots[this.i];
    this.fired.clear();
    this.jinn.hide();
    if (s.say) this.voice.speakSelfTalk(s.say, true);
  }

  public skip(): void {
    if (!this.done) return;
    this.voice.stop();
    this.finish();
  }

  public cancel(): void {
    this.done = null;
    this.root.classList.remove('active');
    this.jinn.hide();
  }

  private finish(): void {
    const cb = this.done;
    this.cancel();
    this.audio.setAmbientDuck(1);
    cb?.();
  }

  public update(dt: number, time: number): void {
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
    const k = THREE.MathUtils.smoothstep(this.t / s.dur, 0, 1);
    const lerp = (out: THREE.Vector3, p: V, q: V): THREE.Vector3 => out.set(...p).lerp(this.b.set(...q), k);
    this.camera.position.copy(lerp(this.a, s.from, s.to));
    const sh = s.shake ?? 0.004;
    this.camera.position.x += Math.sin(time * 2.1) * sh;
    this.camera.position.y += Math.sin(time * 3.3) * sh;
    this.camera.lookAt(lerp(this.a, s.look, s.lookTo ?? s.look));
    this.camera.rotation.z += s.roll ?? 0;
    const fov = THREE.MathUtils.lerp(s.fov?.[0] ?? 62, s.fov?.[1] ?? 56, k);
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
      this.jinn.mouth = THREE.MathUtils.lerp(s.jinn.mouth?.[0] ?? 0, s.jinn.mouth?.[1] ?? 0, k);
      this.jinn.reach = THREE.MathUtils.lerp(s.jinn.reach?.[0] ?? 0, s.jinn.reach?.[1] ?? 0, k);
      this.jinn.update(time);
    }
    const edge = Math.min(this.t, s.dur - this.t);
    this.fade.style.opacity = String(Math.max(0, 1 - edge / 0.35));
  }
}

export const CUTSCENES: Record<'intro' | 'firstFuse' | 'ch2' | 'ch3' | 'finale', { title: string; shots: Shot[] }> = {
  intro: {
    title: 'ساعت ۰۳:۱۵ بامداد',
    shots: [
      { dur: 4.5, from: [0.9, 2.6, -24], to: [0.3, 2.0, -17.5], look: [0, 1.2, -28], fov: [70, 60], sfx: [[1.5, 'water_drip', 0.7], [3, 'pipe_creak', 0.6]] },
      { dur: 4, from: [-0.8, 0.35, -9], to: [-0.3, 0.5, -7.2], look: [-0.9, 0.6, -7], roll: 0.09, sfx: [[1, 'whisper_behind', 0.6]] },
      { dur: 3.5, from: [0.3, 1.7, -2], to: [0.1, 1.7, -3], look: [0, 1.6, -16], jinn: { from: [-0.9, 0, -15.5], to: [0.9, 0, -15.5] }, sfx: [[0.2, 'sting', 0.45]] },
      { dur: 5.2, from: [0, 1.0, 0.4], to: [0, 1.68, 0], look: [0, 0.2, -4], lookTo: [0, 1.6, -9], say: 'start' },
    ],
  },
  firstFuse: {
    title: 'او بیدار شد',
    shots: [
      { dur: 3, from: [0.6, 1.9, -6], to: [0.2, 1.8, -8], look: [0, 1.7, -17], sfx: [[0.2, 'door_slam', 0.8], [1.6, 'heartbeat', 0.9]] },
      { dur: 4.6, from: [0.1, 1.75, -18.8], to: [0, 1.9, -20.3], look: [0, 1.85, -23], fov: [60, 40], say: 'fuse', jinn: { from: [0, 0, -23.5], to: [0, 0, -22.4], mouth: [0, 0.3] }, sfx: [[0.4, 'jinn_growl', 0.8]] },
      { dur: 1.3, from: [0, 1.96, -20.6], to: [0, 1.98, -20.9], look: [0, 1.98, -22], shake: 0.03, jinn: { from: [0, 0, -22.2], to: [0, 0, -21.7], mouth: [0.6, 1], reach: [0.4, 1] }, sfx: [[0, 'jinn_scream', 1]] },
    ],
  },
  ch2: {
    title: 'فصل دوم — پرتگاه',
    shots: [
      { dur: 4.4, from: [0, 1.9, -30], to: [-2, 6, -34], look: [0, 0, -46], lookTo: [2, -16, -48], fov: [65, 78], say: 'ch2' },
      { dur: 4, from: [3.5, 0.9, -40], to: [2.6, 1.3, -41], look: [0, 1.2, -45], jinn: { from: [0, -2.6, -45], to: [0, 0, -45], reach: [1, 0.1] }, sfx: [[0.3, 'pipe_creak', 0.9], [1.4, 'jinn_growl', 0.8]] },
      { dur: 1.6, from: [0, 1.95, -42.8], to: [0, 1.98, -43.6], look: [0, 1.98, -45], shake: 0.025, jinn: { from: [0, 0, -45], to: [0, 0, -44.6], mouth: [0.2, 1], reach: [0, 1] }, sfx: [[0.2, 'jinn_shriek', 1], [0.2, 'sting', 0.7]] },
    ],
  },
  ch3: {
    title: 'فصل سوم — آب سیاه',
    shots: [
      { dur: 5.4, from: [0, 2.6, -64], to: [1.5, 0.3, -71], look: [0, -0.8, -82], say: 'ch3', sfx: [[2, 'water_drip', 0.9]] },
      { dur: 4.2, from: [1.2, -0.1, -73.5], to: [0.8, 0.2, -74.5], look: [0, 0.2, -78], fov: [60, 44], jinn: { from: [0, -3.4, -77.5], to: [0, -1.55, -77.5], mouth: [0, 0.7], reach: [0, 0.5] }, sfx: [[0.3, 'step_water', 1], [1.2, 'jinn_growl', 0.9], [2.8, 'jinn_scream', 0.8]] },
    ],
  },
  finale: {
    title: 'رهایی؟',
    shots: [
      { dur: 4.5, from: [0, 0.5, -90], to: [0, 0.5, -93.6], look: [0, 0.3, -97], sfx: [[0.2, 'door_unlock', 1]] },
      { dur: 3.5, from: [0, 0.6, -92.5], to: [0, 0.6, -91.8], look: [0, 0.6, -86], say: 'footsteps', sfx: [[0.2, 'step_water', 1], [1, 'step_water', 1]] },
      { dur: 1.8, from: [0, 0.78, -92], to: [0, 0.78, -91.6], look: [0, 0.78, -88], shake: 0.03, jinn: { from: [0, -1.2, -89.6], to: [0, -1.2, -91], mouth: [0.4, 1], reach: [0.2, 1] }, sfx: [[0, 'jinn_scream', 1], [0, 'sting', 1]] },
    ],
  },
};
