import type * as THREE from 'three';

export type ScreenState = 'title' | 'playing' | 'paused' | 'settings' | 'note' | 'keypad' | 'gameover' | 'cutscene';
export type ScareLevel = 'off' | 'normal' | 'intense';

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high' | 'ultra';
export type PresetLevel = QualityLevel | 'custom';

export interface GraphicsSettings {
  preset: PresetLevel;
  textureQuality: QualityLevel;
  shadowQuality: ShadowQuality;
  lightingQuality: QualityLevel;
  reflectionQuality: QualityLevel;
  effectsQuality: QualityLevel;
  ambientOcclusion: boolean;
  antiAliasing: boolean;
  viewDistance: number;
  resolutionScale: number; // 50..150
  resolution: 'native' | '1920x1080' | '1280x720' | '960x540';
  fpsLimit: 0 | 30 | 45 | 60;
  vsync: boolean;
  brightness: number; // 60..160
}

export interface AudioSettings {
  masterVolume: number; // 0..1
  ambientVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

export interface AccessibilitySettings {
  subtitles: boolean;
  headBob: boolean;
  sensitivity: number; // 0.3..2.0
  scareLevel: ScareLevel;
  reduceFlash: boolean;
}

export interface AllSettings {
  graphics: GraphicsSettings;
  audio: AudioSettings;
  accessibility: AccessibilitySettings;
}

export interface PuzzleFlags {
  illusionDoorSlammed: boolean;
  corridorShifted: boolean;
  hasBlueFuse: boolean;
  hasRedFuse: boolean;
  fusesInserted: number;
  fuseBoxPowered: boolean;
  symbolLockSolved: boolean;
  secretRoomOpened: boolean;
  secretFound: boolean;
  mirror1Step: number; // 0..7 (45 deg steps)
  mirror2Step: number; // 0..7
  lightPuzzleSolved: boolean;
  echoVentSolved: boolean;
  trueVentIndex: number; // 0..2
  valvesTurned: string[]; // e.g. ['blue', 'red', 'yellow']
  waterDrained: boolean;
  pumpOverrideUsed: boolean;
  finalDoorOpen: boolean;
  notesRead: string[];
  amulets: string[];
  cutscenesSeen: string[];
}

export interface SaveData {
  schemaVersion: number;
  chapter: number;
  playerPos: { x: number; y: number; z: number };
  playerYaw: number;
  playerPitch: number;
  flashlightOn: boolean;
  battery: number;
  playTimeSec: number;
  flags: PuzzleFlags;
}

export type InteractionKind = 'note' | 'pickup' | 'switch' | 'valve' | 'door' | 'mirror';

export interface Interactable {
  id: string;
  mesh: THREE.Object3D;
  label: string;
  interactionType?: InteractionKind;
  maxDistance?: number;
  enabled: () => boolean;
  getLabel?: () => string;
  onInteract: () => void;
}

export interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  active?: () => boolean;
}

export interface GameHandle {
  state: {
    screen: ScreenState;
    score: number;
    lives: number;
    chapter: number;
    tension: number;
    battery: number;
    flashlightOn: boolean;
    readingNoteId: string | null;
    protagonistState: string;
    scare?: string;
    player: { x: number; y: number; z: number; yaw: number; pitch: number };
    flags: PuzzleFlags;
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  teleportToChapter(chapter: 1 | 2 | 3): void;
  solveCurrentChapter(): void;
  openNoteForTest?: (noteId: string) => void;
  scareForTest?: (kind: string) => void;
  cineForTest?: (id: string) => void;
  triggerInteractionForTest?: (kind: InteractionKind) => void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}

export const DEFAULT_FLAGS: PuzzleFlags = {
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
  cutscenesSeen: [],
};

export const DEFAULT_SETTINGS: AllSettings = {
  graphics: {
    preset: 'ultra',
    textureQuality: 'ultra',
    shadowQuality: 'ultra',
    lightingQuality: 'ultra',
    reflectionQuality: 'ultra',
    effectsQuality: 'ultra',
    ambientOcclusion: true,
    antiAliasing: true,
    viewDistance: 48,
    resolutionScale: 100,
    resolution: 'native',
    fpsLimit: 0,
    vsync: true,
    brightness: 100,
  },
  audio: {
    masterVolume: 0.85,
    ambientVolume: 0.75,
    sfxVolume: 0.95,
  },
  accessibility: {
    subtitles: true,
    headBob: true,
    sensitivity: 1.0,
    scareLevel: 'normal',
    reduceFlash: false,
  },
};

export function toPersianDigits(val: number | string): string {
  const digits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(val).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}
