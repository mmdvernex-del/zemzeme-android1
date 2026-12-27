import type { SpatialAudioEngine } from './audio.js';

export type VoiceEmotion = 'cautious' | 'nervous' | 'surprised' | 'whisper';

export interface VoiceReadingScript {
  audioKey: string;
  emotion: VoiceEmotion;
  lines: string[];
}

export const NOTE_VOICE_SCRIPTS: Record<string, VoiceReadingScript> = {
  note_corridor: {
    audioKey: 'vo_note_corridor',
    emotion: 'cautious',
    lines: [
      '«ساعت سه و پانزده بامداد... راهرو باز هم عوض شده.»',
      '«تخت بیمارستان را کنار دیوار چپ گذاشته بودم، اما وقتی برگشتم وسط راهرو بود.»',
      '«درِ میانی از دور نیمه‌باز به نظر می‌رسد؛ گولش را نخور. به محض اینکه نزدیکش شوی کوبیده می‌شود.»',
      '«برای باز کردن درِ خروجی انتهای راهرو، اول باید دو فیوز آبی و سرخ را به جعبه برق اتاق بایگانی سمت راست برگردانی.»',
      '«یکی در اتاق بایگانی است و دیگری در انبارک سمت چپ.»',
    ],
  },
  note_symbols: {
    audioKey: 'vo_note_symbols',
    emotion: 'nervous',
    lines: [
      '«دستورالعمل قفل نمادین... ترتیب درست صفحه‌ها از راست به چپ این است:»',
      '«اول، ماه؛ زمانی که همه چراغ‌ها خاموش می‌شوند.»',
      '«دوم، چشم؛ چون کسی همیشه از پشت سرت نگاه می‌کند...»',
      '«سوم، مارپیچ؛ راهی که هرگز به بیرون نمی‌رسد.»',
      '«پشت پنل لقِ انبارک سمت چپ، اتاق پنهان نگهبان قرار دارد.»',
    ],
  },
  note_secret: {
    audioKey: 'vo_note_secret',
    emotion: 'whisper',
    lines: [
      '«اگر این اتاق پنهان را پیدا کردی، یعنی هنوز هوشیاری...»',
      '«آن چیزی که در راهروها دنبالت می‌آید، فقط وقتی راه می‌رود که پشتت به او باشد.»',
      '«به محض اینکه برگردی، می‌ایستد و در سکوت محو می‌شود.»',
      '«در طبقه پلکان، به سایه‌های دور نزدیک نشو؛ فقط به بازتاب نور و پژواک واقعی زنگوله گوش بده.»',
    ],
  },
  note_abyss: {
    audioKey: 'vo_note_abyss',
    emotion: 'cautious',
    lines: [
      '«پرتگاه مرکزی بسیار عمیق است؛ از نرده‌ها خم نشو.»',
      '«برای باز کردن دروازه هیدرولیک انتهای پلکان، دو سامانه باید فعال شوند:»',
      '«اول، دو آینه گردان روی پل فلزی را بچرخان تا پرتو نور سبز به گیرنده کریستالی سمت راست بتابد.»',
      '«دوم، به صدای پژواک زنگوله از سه دریچه تهویه گوش بده و دریچه‌ای را فعال کن که صدای واقعی از آن می‌آید.»',
    ],
  },
  note_pump: {
    audioKey: 'vo_note_pump',
    emotion: 'nervous',
    lines: [
      '«سطح آب در تونل پایین بالا آمده و درِ خروج نهایی زیر فشار قفل شده است.»',
      '«چیزی زیر آب حرکت می‌کند... نباید زیاد در آب بمانی.»',
      '«برای تخلیه آب، سه شیر فشار را دقیقاً به این ترتیب بچرخان: اول آبی، دوم قرمز، سوم زرد.»',
      '«یا کلید قطع اضطراری پمپ روی ستون انتهایی سمت چپ را بزن.»',
    ],
  },
};

export interface SelfTalkDef {
  audioKey: string;
  emotion: VoiceEmotion;
  text: string;
  durationSec: number;
}

export const SELF_TALK_LINES: Record<string, SelfTalkDef> = {
  start: {
    audioKey: 'vo_talk_start',
    emotion: 'cautious',
    text: 'اینجا کجاست... هوا چقدر سنگینه.',
    durationSec: 4.5,
  },
  slam: {
    audioKey: 'vo_talk_slam',
    emotion: 'surprised',
    text: 'این در... خودش بسته شد؟',
    durationSec: 3.3,
  },
  footsteps: {
    audioKey: 'vo_talk_footsteps',
    emotion: 'whisper',
    text: 'صدای قدم بود... ولی هیچ‌کس اینجا نیست.',
    durationSec: 5.5,
  },
  ch2: {
    audioKey: 'vo_talk_ch2',
    emotion: 'surprised',
    text: 'خدای من... این پرتگاه چقدر عمیقه.',
    durationSec: 4.2,
  },
  ch3: {
    audioKey: 'vo_talk_ch3',
    emotion: 'nervous',
    text: 'آب همه‌جا رو گرفته... یه چیزی زیر آب تکون می‌خوره.',
    durationSec: 5.2,
  },
  scared: {
    audioKey: 'vo_talk_scared',
    emotion: 'surprised',
    text: 'یا خدا... اون چی بود؟! باید از اینجا برم بیرون!',
    durationSec: 4,
  },
  fuse: {
    audioKey: 'vo_talk_fuse',
    emotion: 'cautious',
    text: 'این یکی از فیوزهاست. باید جعبه برق رو پیدا کنم.',
    durationSec: 4.5,
  },
};

const EMOTION_PREFIX: Record<VoiceEmotion, string> = {
  cautious: '',
  nervous: 'با اضطراب: ',
  surprised: '',
  whisper: 'زمزمه: ',
};

export type VoiceSubtitleCallback = (text: string, isHorror: boolean, durationSec: number) => void;

/**
 * Manages natural Persian voice acting for the protagonist:
 * - Plays studio-quality generated Persian .mp3 clips via SpatialAudioEngine
 * - Synchronizes chunked Persian subtitles with exact voice playback progress
 * - Falls back gracefully to Web Speech API (fa-IR) with emotion-tuned rate/pitch if audio buffer is unavailable
 */
export class PersianVoiceSystem {
  private audio: SpatialAudioEngine;
  private onSubtitle: VoiceSubtitleCallback;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeLines: string[] = [];
  private activeThresholds: number[] = [];
  private activeEmotion: VoiceEmotion = 'cautious';
  private activeElapsed = 0;
  private activeDuration = 0;
  private lastShownIdx = -1;
  private isPlaying = false;
  private isReadingLetter = false;
  private onCompleteCb: (() => void) | null = null;
  private spokenSelfTalks = new Set<string>();
  private selfTalkCooldown = 0;

  constructor(audio: SpatialAudioEngine, onSubtitle: VoiceSubtitleCallback) {
    this.audio = audio;
    this.onSubtitle = onSubtitle;
  }

  public reset(): void {
    this.stop();
    this.spokenSelfTalks.clear();
    this.selfTalkCooldown = 0;
  }

  public isActive(): boolean {
    return this.isPlaying;
  }

  public readNote(noteId: string, onComplete?: () => void): void {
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

    // Duck ambient slightly so protagonist's voice is crystal clear
    this.audio.setAmbientDuck(0.42);

    const played = this.audio.playVoice(script.audioKey, 1.0, () => {
      // Natural completion of audio buffer
      if (this.isPlaying && this.isReadingLetter) {
        this.finishCurrent();
      }
    });

    if (played) {
      this.activeSource = played.source;
      this.activeDuration = Math.max(4, played.duration);
    } else {
      // Fallback: estimate duration and attempt Web Speech API fa-IR
      const totalChars = script.lines.reduce((s, l) => s + l.length, 0);
      this.activeDuration = Math.max(8, totalChars * 0.075);
      this.tryWebSpeechFallback(script.lines.join(' '), script.emotion);
    }

    this.computeLineThresholds();
    this.emitSubtitleForIndex(0);
  }

  public speakSelfTalk(key: keyof typeof SELF_TALK_LINES, force = false): void {
    if (this.isReadingLetter) return;
    if (!force && (this.spokenSelfTalks.has(key) || this.selfTalkCooldown > 0 || this.isPlaying)) {
      return;
    }
    const def = SELF_TALK_LINES[key];
    if (!def) return;

    this.spokenSelfTalks.add(key);
    this.selfTalkCooldown = 10.0;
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

  public stop(): void {
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
      } catch {
        // Already stopped
      }
      this.activeSource = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    if (this.isReadingLetter) {
      this.audio.setAmbientDuck(1.0);
    }
    this.isPlaying = false;
    this.isReadingLetter = false;
    this.activeLines = [];
    this.activeThresholds = [];
    this.lastShownIdx = -1;
    this.onCompleteCb = null;
  }

  public update(dt: number): void {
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

  private finishCurrent(): void {
    const cb = this.onCompleteCb;
    this.stop();
    cb?.();
  }

  private computeLineThresholds(): void {
    const weights = this.activeLines.map((l) => Math.max(12, l.length));
    const total = weights.reduce((a, b) => a + b, 0);
    let accum = 0;
    this.activeThresholds = weights.map((w) => {
      const start = accum / total;
      accum += w;
      return start;
    });
  }

  private emitSubtitleForIndex(idx: number): void {
    if (idx < 0 || idx >= this.activeLines.length) return;
    this.lastShownIdx = idx;
    const line = this.activeLines[idx];
    const prefix = EMOTION_PREFIX[this.activeEmotion];
    const remainingFrac =
      idx + 1 < this.activeThresholds.length
        ? this.activeThresholds[idx + 1] - this.activeThresholds[idx]
        : 1 - this.activeThresholds[idx];
    const dur = Math.max(2.6, remainingFrac * this.activeDuration + 0.6);
    const isHorror = this.activeEmotion === 'whisper' || this.activeEmotion === 'nervous';
    this.onSubtitle(`${prefix}${line}`, isHorror, dur);
  }

  private tryWebSpeechFallback(text: string, emotion: VoiceEmotion): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      const voices = synth.getVoices?.() ?? [];
      const faVoice = voices.find((v) => v.lang.toLowerCase().startsWith('fa'));
      if (!faVoice) return; // Never fall back to English TTS!
      const utter = new SpeechSynthesisUtterance(text);
      utter.voice = faVoice;
      utter.lang = 'fa-IR';
      utter.rate = emotion === 'whisper' ? 0.84 : emotion === 'nervous' ? 0.96 : 0.9;
      utter.pitch = emotion === 'surprised' ? 1.04 : emotion === 'whisper' ? 0.82 : 0.9;
      utter.volume = emotion === 'whisper' ? 0.7 : 0.92;
      synth.cancel();
      synth.speak(utter);
    } catch {
      // Headless or restricted browser
    }
  }
}
