import * as THREE from 'three';
import type { AudioSettings } from './types.js';

export type SubtitleCallback = (text: string, isHorror?: boolean, durationSec?: number) => void;

const AUDIO_FILES: Record<string, string> = {
  ambient: 'assets/audio/ambient_horror.mp3',
  whisper_behind: 'assets/audio/whisper_behind.mp3',
  whisper_watch: 'assets/audio/whisper_watch.mp3',
  whisper_door: 'assets/audio/whisper_door.mp3',
  step_tile: 'assets/audio/step_tile.wav',
  step_metal: 'assets/audio/step_metal.wav',
  step_water: 'assets/audio/step_water.wav',
  stalker_breath: 'assets/audio/stalker_breath.wav',
  door_slam: 'assets/audio/door_slam.wav',
  door_unlock: 'assets/audio/door_unlock.wav',
  switch_click: 'assets/audio/switch_click.wav',
  valve_turn: 'assets/audio/valve_turn.wav',
  water_drip: 'assets/audio/water_drip.wav',
  pipe_creak: 'assets/audio/pipe_creak.wav',
  echo_chime: 'assets/audio/echo_chime.wav',
  heartbeat: 'assets/audio/heartbeat.wav',
  paper_note: 'assets/audio/paper_note.wav',
  jinn_scream: 'assets/audio/jinn_scream.wav',
  jinn_shriek: 'assets/audio/jinn_shriek.wav',
  jinn_growl: 'assets/audio/jinn_growl.wav',
  sting: 'assets/audio/sting.wav',
  cine_drone: 'assets/audio/cine_drone.wav',
  vo_note_corridor: 'assets/audio/vo_note_corridor.mp3',
  vo_note_symbols: 'assets/audio/vo_note_symbols.mp3',
  vo_note_secret: 'assets/audio/vo_note_secret.mp3',
  vo_note_abyss: 'assets/audio/vo_note_abyss.mp3',
  vo_note_pump: 'assets/audio/vo_note_pump.mp3',
  vo_talk_start: 'assets/audio/vo_talk_start.mp3',
  vo_talk_slam: 'assets/audio/vo_talk_slam.mp3',
  vo_talk_footsteps: 'assets/audio/vo_talk_footsteps.mp3',
  vo_talk_ch2: 'assets/audio/vo_talk_ch2.mp3',
  vo_talk_ch3: 'assets/audio/vo_talk_ch3.mp3',
  vo_talk_fuse: 'assets/audio/vo_talk_fuse.mp3',
  vo_talk_scared: 'assets/audio/vo_talk_scared.mp3',
};

export class SpatialAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private ambientSource: AudioBufferSourceNode | null = null;
  private activeStalkerSources = new Set<AudioBufferSourceNode>();
  private loadingPromise: Promise<void> | null = null;
  private settings: AudioSettings;
  private onSubtitle: SubtitleCallback;
  private tmpForward = new THREE.Vector3();
  private tmpUp = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpPos = new THREE.Vector3();
  private unlocked = false;

  constructor(settings: AudioSettings, onSubtitle: SubtitleCallback) {
    this.settings = { ...settings };
    this.onSubtitle = onSubtitle;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.unlocked = true;

    if (!this.loadingPromise) {
      this.loadingPromise = this.loadAllBuffers().then(() => {
        this.startAmbient();
      });
    } else if (!this.ambientSource && this.buffers.has('ambient')) {
      this.startAmbient();
    }
  }

  private async loadAllBuffers(): Promise<void> {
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
          // Ignore individual decode failure
        }
      }),
    );
  }

  private startAmbient(): void {
    if (!this.ctx || !this.ambientGain || this.ambientSource) return;
    const buf = this.buffers.get('ambient');
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.ambientGain);
    src.start(0);
    this.ambientSource = src;
  }

  public updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.ambientGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.masterVolume, now, 0.04);
    this.ambientGain.gain.setTargetAtTime(this.settings.ambientVolume * 0.42, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.04);
  }

  public setAmbientDuck(duckFactor: number): void {
    if (!this.ctx || !this.ambientGain) return;
    this.ambientGain.gain.setTargetAtTime(this.settings.ambientVolume * 0.42 * duckFactor, this.ctx.currentTime, 0.25);
  }

  public updateListener(camera: THREE.Camera): void {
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

  public has(key: string): boolean {
    return this.buffers.has(key);
  }

  public play2D(key: string, volume = 0.7, rate = 1.0): void {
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

  public playVoice(
    key: string,
    volume = 1.0,
    onEnded?: () => void,
  ): { source: AudioBufferSourceNode; duration: number } | null {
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

  public playSpatial(
    key: string,
    pos: THREE.Vector3,
    opts?: {
      volume?: number;
      rate?: number;
      refDistance?: number;
      maxDistance?: number;
      isStalker?: boolean;
      subtitle?: string;
      isHorrorSubtitle?: boolean;
    },
  ): AudioBufferSourceNode | null {
    if (opts?.subtitle) {
      this.onSubtitle(opts.subtitle, opts.isHorrorSubtitle ?? false, 3.2);
    }
    if (!this.ctx || !this.sfxGain || !this.unlocked) return null;
    const buf = this.buffers.get(key);
    if (!buf) return null;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = opts?.rate ?? 1.0;

    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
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

  public playRelativeToCamera(
    camera: THREE.Camera,
    key: string,
    side: 'left' | 'right' | 'behind',
    distance: number,
    opts?: {
      volume?: number;
      rate?: number;
      isStalker?: boolean;
      subtitle?: string;
      isHorrorSubtitle?: boolean;
    },
  ): void {
    camera.getWorldPosition(this.tmpPos);
    camera.getWorldDirection(this.tmpForward);
    this.tmpForward.y = 0;
    if (this.tmpForward.lengthSq() < 0.001) this.tmpForward.set(0, 0, -1);
    this.tmpForward.normalize();
    this.tmpRight.crossVectors(this.tmpForward, THREE.Object3D.DEFAULT_UP).normalize();

    const target = this.tmpPos.clone();
    if (side === 'behind') {
      target.addScaledVector(this.tmpForward, -distance);
      target.y -= 1.2;
    } else if (side === 'left') {
      target.addScaledVector(this.tmpRight, -distance);
      target.addScaledVector(this.tmpForward, -0.2);
    } else {
      target.addScaledVector(this.tmpRight, distance);
      target.addScaledVector(this.tmpForward, -0.2);
    }

    this.playSpatial(key, target, {
      volume: opts?.volume ?? 0.9,
      rate: opts?.rate ?? 1.0,
      refDistance: 0.55,
      maxDistance: 18,
      isStalker: opts?.isStalker,
      subtitle: opts?.subtitle,
      isHorrorSubtitle: opts?.isHorrorSubtitle ?? true,
    });
  }

  public stopAllStalkerSounds(): void {
    for (const src of this.activeStalkerSources) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    }
    this.activeStalkerSources.clear();
  }

  public describeDirection(camera: THREE.Camera, sourcePos: THREE.Vector3): string {
    camera.getWorldPosition(this.tmpPos);
    camera.getWorldDirection(this.tmpForward);
    this.tmpForward.y = 0;
    this.tmpForward.normalize();
    this.tmpRight.crossVectors(this.tmpForward, THREE.Object3D.DEFAULT_UP).normalize();

    const toSrc = sourcePos.clone().sub(this.tmpPos);
    toSrc.y = 0;
    toSrc.normalize();
    const fwd = toSrc.dot(this.tmpForward);
    const right = toSrc.dot(this.tmpRight);

    if (fwd > 0.65) return 'روبه‌رو';
    if (fwd < -0.65) return 'پشت سر';
    return right > 0 ? 'سمت راست' : 'سمت چپ';
  }

  public setSuspended(suspended: boolean): void {
    if (!this.ctx) return;
    if (suspended && this.ctx.state === 'running') {
      void this.ctx.suspend();
    } else if (!suspended && this.ctx.state === 'suspended' && this.unlocked) {
      void this.ctx.resume();
    }
  }
}
