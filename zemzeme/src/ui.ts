import { setTouchControls } from './platform.js';
import { GRAPHICS_PRESETS } from './settings.js';
import { GAME_NOTES } from './world.js';
import { toPersianDigits, type AllSettings, type PresetLevel, type PuzzleFlags, type QualityLevel, type ScreenState, type ShadowQuality } from './types.js';

export interface UICallbacks {
  onNewGame: () => void;
  onContinueGame: () => void;
  onResume: () => void;
  onPause: () => void;
  onReturnMenu: () => void;
  onManualSave: () => void;
  onManualLoad: () => void;
  onSettingsChanged: (settings: AllSettings) => void;
  onKeypadSolved: () => void;
  onTouchLook: (dx: number, dy: number) => void;
  onCloseModal: () => void;
  onCloseNote: () => void;
  onReplayNote: () => void;
}

const DIAL_SYMBOLS = [
  { glyph: '☾', label: 'ماه' },
  { glyph: '◎', label: 'چشم' },
  { glyph: '꩜', label: 'مارپیچ' },
  { glyph: '⚷', label: 'کلید' },
];

export class HorrorUI {
  private callbacks: UICallbacks;
  private settings: AllSettings;
  private screen: ScreenState = 'title';
  private returnFromSettings: ScreenState = 'title';
  private dialValues = [0, 0, 3]; // Starts at Moon, Moon, Key -> Solution: [0, 1, 2] (Moon, Eye, Spiral)
  private subtitleTimer = 0;
  private toastTimer = 0;

  // DOM refs
  private menuScreen = document.getElementById('menu-screen')!;
  private pauseScreen = document.getElementById('pause-screen')!;
  private settingsScreen = document.getElementById('settings-screen')!;
  private noteScreen = document.getElementById('note-screen')!;
  private keypadScreen = document.getElementById('keypad-screen')!;
  private endingScreen = document.getElementById('ending-screen')!;
  private hud = document.getElementById('hud')!;

  private btnNewGame = document.getElementById('btn-new-game') as HTMLButtonElement;
  private btnContinue = document.getElementById('btn-continue') as HTMLButtonElement;
  private loadingStatus = document.getElementById('loading-status')!;

  private hudChapter = document.getElementById('hud-chapter')!;
  private hudObjective = document.getElementById('hud-objective')!;
  private pauseChapterLabel = document.getElementById('pause-chapter-label')!;
  private batteryFill = document.getElementById('battery-fill')!;
  private crosshair = document.getElementById('crosshair')!;
  private interactPrompt = document.getElementById('interact-prompt')!;
  private interactLabel = document.getElementById('interact-label')!;
  private subtitleBox = document.getElementById('subtitle-box')!;
  private toastBox = document.getElementById('toast-box')!;
  private inventoryBar = document.getElementById('inventory-bar')!;

  private noteTitle = document.getElementById('note-title')!;
  private noteBody = document.getElementById('note-body')!;
  private keypadFeedback = document.getElementById('keypad-feedback')!;
  private endingStats = document.getElementById('ending-stats')!;

  constructor(settings: AllSettings, callbacks: UICallbacks) {
    this.settings = structuredClone(settings);
    this.callbacks = callbacks;
    this.bindEvents();
    this.syncSettingsToInputs();
    this.updateDialsDOM();
  }

  public markReady(hasSave: boolean): void {
    this.menuScreen.setAttribute('data-gate', 'ready');
    this.btnNewGame.disabled = false;
    this.btnContinue.style.display = hasSave ? 'block' : 'none';
    this.loadingStatus.textContent = '';
  }

  public setHasSave(hasSave: boolean): void {
    this.btnContinue.style.display = hasSave ? 'block' : 'none';
  }

  public getScreen(): ScreenState {
    return this.screen;
  }

  public setScreen(next: ScreenState): void {
    this.screen = next;
    this.menuScreen.classList.toggle('active', next === 'title');
    this.pauseScreen.classList.toggle('active', next === 'paused');
    this.settingsScreen.classList.toggle('active', next === 'settings');
    this.noteScreen.classList.toggle('active', next === 'note');
    this.keypadScreen.classList.toggle('active', next === 'keypad');
    this.endingScreen.classList.toggle('active', next === 'gameover');
    this.hud.classList.toggle('active', next === 'playing');
    if (next === 'cutscene') this.subtitleBox.classList.remove('visible');

    if (next === 'playing') {
      setTouchControls({
        dpad: 'wasd',
        a: { label: 'تعامل', key: 'KeyE' },
        b: { label: 'چراغ', key: 'KeyF' },
        x: { label: 'خزیدن', key: 'KeyC' },
        y: { label: 'منو', key: 'Escape' },
        look: (dx, dy) => this.callbacks.onTouchLook(dx, dy),
      });
    } else {
      setTouchControls(null);
    }
  }

  public openSettings(from: ScreenState): void {
    this.returnFromSettings = from;
    this.syncSettingsToInputs();
    this.setScreen('settings');
  }

  public openNote(noteId: string): void {
    const note = GAME_NOTES[noteId];
    if (!note) return;
    this.noteTitle.textContent = note.title;
    this.noteBody.textContent = note.body;
    this.setScreen('note');
  }

  public openKeypad(): void {
    this.keypadFeedback.textContent = '';
    this.updateDialsDOM();
    this.setScreen('keypad');
  }

  public showEnding(playTimeSec: number, flags: PuzzleFlags): void {
    const mins = Math.floor(playTimeSec / 60);
    const secs = Math.floor(playTimeSec % 60);
    this.endingStats.innerHTML = `
      زمان تجربه: ${toPersianDigits(mins)} دقیقه و ${toPersianDigits(secs)} ثانیه<br/>
      یادداشت‌های خوانده‌شده: ${toPersianDigits(flags.notesRead.length)} از ${toPersianDigits(Object.keys(GAME_NOTES).length)}<br/>
      تعویذهای پیدا شده: ${toPersianDigits(flags.amulets.length)} از ۷<br/>
      اتاق پنهان نگهبان: ${flags.secretFound ? 'کشف شد ✓' : 'کشف نشد'}
    `;
    this.setScreen('gameover');
  }

  public showSubtitle(text: string, isHorror = false, durationSec = 3.2): void {
    if (!this.settings.accessibility.subtitles) return;
    this.subtitleBox.textContent = text;
    this.subtitleBox.classList.toggle('horror', isHorror);
    this.subtitleBox.classList.add('visible');
    this.subtitleTimer = durationSec;
  }

  public showToast(text: string, durationSec = 2.8): void {
    this.toastBox.textContent = text;
    this.toastBox.classList.add('visible');
    this.toastTimer = durationSec;
  }

  public updateTimers(dt: number): void {
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) {
        this.subtitleBox.classList.remove('visible');
      }
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastBox.classList.remove('visible');
      }
    }
  }

  public updateHUD(chapter: number, flags: PuzzleFlags, battery: number, interactLabel: string | null): void {
    // Chapter title & active objective in Persian
    let chTitle = 'فصل اول: تنگنای راهرو و اتاق بایگانی';
    let obj = 'راهرو را بررسی کن و دو فیوز (آبی و سرخ) را برای جعبه برق اتاق بایگانی بیاب.';

    if (chapter === 1) {
      if (flags.symbolLockSolved) {
        obj = 'درِ خروجی باز شد. وارد بخش پلکان پرتگاه شو.';
      } else if (flags.fuseBoxPowered) {
        obj = 'برق وصل شد! رمز نمادین (ماه ← چشم ← مارپیچ) را روی قفل انتهای راهرو وارد کن.';
      } else if (flags.hasBlueFuse && flags.hasRedFuse) {
        obj = 'هر دو فیوز را داری. به اتاق بایگانی سمت راست برگرد و آن‌ها را در جعبه برق جاگذاری کن.';
      }
    } else if (chapter === 2) {
      chTitle = 'فصل دوم: پلکان بی‌انتها و پرتگاه تاریک';
      if (flags.lightPuzzleSolved && flags.echoVentSolved) {
        obj = 'دروازه هیدرولیک باز شد. از پل بگذر و وارد تونل غرقاب شو.';
      } else if (!flags.lightPuzzleSolved && !flags.echoVentSolved) {
        obj = 'آینه‌ها را برای رساندن پرتو نور تنظیم کن و منبع واقعی پژواک زنگوله را بیاب.';
      } else if (!flags.lightPuzzleSolved) {
        obj = 'آینه‌های روی پل را بچرخان تا پرتو سبز به گیرنده کریستالی سمت راست بتابد.';
      } else {
        obj = 'به جهت صدای زنگوله گوش بده و دریچه تهویه واقعی را فعال کن.';
      }
    } else {
      chTitle = 'فصل سوم: تونل غرقاب و ایستگاه پمپاژ';
      if (flags.finalDoorOpen) {
        obj = 'آب تخلیه شد و درِ خروج نهایی باز است. به انتهای تونل برو!';
      } else {
        obj = 'شیرهای فشار را به ترتیب (آبی ← قرمز ← زرد) بچرخان یا کلید اضطراری را بزن تا آب تخلیه شود.';
      }
    }

    this.hudChapter.textContent = chTitle;
    this.hudObjective.textContent = obj;
    this.pauseChapterLabel.textContent = chTitle;

    // Battery bar
    const pct = Math.max(0, Math.min(100, Math.round(battery * 100)));
    this.batteryFill.style.width = `${pct}%`;
    this.batteryFill.style.background =
      pct < 25 ? '#d94c3d' : pct < 55 ? '#e0b354' : 'linear-gradient(90deg, #88c9b8, #d9e8a8)';

    // Crosshair & interact prompt
    const hasTarget = Boolean(interactLabel);
    this.crosshair.classList.toggle('interactive', hasTarget);
    this.interactPrompt.classList.toggle('visible', hasTarget);
    if (interactLabel) {
      this.interactLabel.textContent = interactLabel;
    }

    // Inventory chips
    const chips: string[] = [];
    if (flags.hasBlueFuse && !flags.fuseBoxPowered) chips.push('فیوز آبی');
    if (flags.hasRedFuse && !flags.fuseBoxPowered) chips.push('فیوز سرخ');
    if (flags.notesRead.length > 0) chips.push(`یادداشت‌ها: ${toPersianDigits(flags.notesRead.length)}`);
    if (flags.secretFound) chips.push('راز نگهبان ✓');
    chips.push(`تعویذ: ${toPersianDigits(flags.amulets.length)} از ۷`);
    this.inventoryBar.innerHTML = chips.map((c) => `<span class="inv-chip">${c}</span>`).join('');
  }

  private updateDialsDOM(): void {
    for (let i = 0; i < 3; i++) {
      const sym = DIAL_SYMBOLS[this.dialValues[i]];
      document.getElementById(`dial-glyph-${i}`)!.textContent = sym.glyph;
      document.getElementById(`dial-label-${i}`)!.textContent = sym.label;
    }
  }

  private syncSettingsToInputs(): void {
    const g = this.settings.graphics;
    const a = this.settings.audio;
    const acc = this.settings.accessibility;

    (document.getElementById('set-preset') as HTMLSelectElement).value = g.preset;
    (document.getElementById('set-texture') as HTMLSelectElement).value = g.textureQuality;
    (document.getElementById('set-shadow') as HTMLSelectElement).value = g.shadowQuality;
    (document.getElementById('set-lighting') as HTMLSelectElement).value = g.lightingQuality;
    (document.getElementById('set-reflection') as HTMLSelectElement).value = g.reflectionQuality;
    (document.getElementById('set-effects') as HTMLSelectElement).value = g.effectsQuality;
    (document.getElementById('set-ao') as HTMLInputElement).checked = g.ambientOcclusion;
    (document.getElementById('set-aa') as HTMLInputElement).checked = g.antiAliasing;
    (document.getElementById('set-viewdist') as HTMLInputElement).value = String(g.viewDistance);
    document.getElementById('val-viewdist')!.textContent = `${toPersianDigits(g.viewDistance)} متر`;
    (document.getElementById('set-resscale') as HTMLInputElement).value = String(g.resolutionScale);
    document.getElementById('val-resscale')!.textContent = `${toPersianDigits(g.resolutionScale)}٪`;
    (document.getElementById('set-resolution') as HTMLSelectElement).value = g.resolution;
    (document.getElementById('set-fps') as HTMLSelectElement).value = String(g.fpsLimit);
    (document.getElementById('set-vsync') as HTMLInputElement).checked = g.vsync;

    (document.getElementById('set-master-vol') as HTMLInputElement).value = String(Math.round(a.masterVolume * 100));
    document.getElementById('val-master-vol')!.textContent = `${toPersianDigits(Math.round(a.masterVolume * 100))}٪`;
    (document.getElementById('set-ambient-vol') as HTMLInputElement).value = String(Math.round(a.ambientVolume * 100));
    document.getElementById('val-ambient-vol')!.textContent = `${toPersianDigits(Math.round(a.ambientVolume * 100))}٪`;
    (document.getElementById('set-sfx-vol') as HTMLInputElement).value = String(Math.round(a.sfxVolume * 100));
    document.getElementById('val-sfx-vol')!.textContent = `${toPersianDigits(Math.round(a.sfxVolume * 100))}٪`;

    (document.getElementById('set-scare') as HTMLSelectElement).value = acc.scareLevel;
    (document.getElementById('set-reduceflash') as HTMLInputElement).checked = acc.reduceFlash;
    (document.getElementById('set-brightness') as HTMLInputElement).value = String(g.brightness);
    document.getElementById('val-brightness')!.textContent = `${toPersianDigits(g.brightness)}٪`;
    (document.getElementById('set-subtitles') as HTMLInputElement).checked = acc.subtitles;
    (document.getElementById('set-headbob') as HTMLInputElement).checked = acc.headBob;
    (document.getElementById('set-sensitivity') as HTMLInputElement).value = String(Math.round(acc.sensitivity * 100));
    document.getElementById('val-sensitivity')!.textContent = `${toPersianDigits(Math.round(acc.sensitivity * 100))}٪`;
  }

  private emitSettings(): void {
    this.callbacks.onSettingsChanged(structuredClone(this.settings));
  }

  private bindEvents(): void {
    this.btnNewGame.addEventListener('click', () => this.callbacks.onNewGame());
    this.btnContinue.addEventListener('click', () => this.callbacks.onContinueGame());
    document.getElementById('btn-open-settings')!.addEventListener('click', () => this.openSettings('title'));

    document.getElementById('btn-hud-pause')!.addEventListener('click', () => this.callbacks.onPause());
    document.getElementById('btn-resume')!.addEventListener('click', () => this.callbacks.onResume());
    document.getElementById('btn-manual-save')!.addEventListener('click', () => this.callbacks.onManualSave());
    document.getElementById('btn-manual-load')!.addEventListener('click', () => this.callbacks.onManualLoad());
    document.getElementById('btn-pause-settings')!.addEventListener('click', () => this.openSettings('paused'));
    document.getElementById('btn-return-menu')!.addEventListener('click', () => this.callbacks.onReturnMenu());

    document.getElementById('btn-close-settings')!.addEventListener('click', () => this.setScreen(this.returnFromSettings));
    document.getElementById('btn-apply-settings')!.addEventListener('click', () => {
      this.emitSettings();
      this.setScreen(this.returnFromSettings);
    });

    document.getElementById('btn-close-note')!.addEventListener('click', () => this.callbacks.onCloseNote());
    document.getElementById('btn-replay-note')!.addEventListener('click', () => this.callbacks.onReplayNote());
    document.getElementById('btn-keypad-close')!.addEventListener('click', () => this.callbacks.onCloseModal());
    document.getElementById('btn-ending-replay')!.addEventListener('click', () => this.callbacks.onNewGame());
    document.getElementById('btn-ending-menu')!.addEventListener('click', () => this.callbacks.onReturnMenu());

    // Tabs
    document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab!;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === target));
      });
    });

    // Keypad dials
    document.querySelectorAll<HTMLButtonElement>('.dial-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.dial);
        this.dialValues[idx] = (this.dialValues[idx] + 1) % DIAL_SYMBOLS.length;
        this.updateDialsDOM();
      });
    });
    document.getElementById('btn-keypad-confirm')!.addEventListener('click', () => {
      // Solution: Moon (0), Eye (1), Spiral (2)
      if (this.dialValues[0] === 0 && this.dialValues[1] === 1 && this.dialValues[2] === 2) {
        this.callbacks.onKeypadSolved();
      } else {
        this.keypadFeedback.textContent = 'ترتیب نمادها نادرست است. یادداشت اتاق بایگانی را بررسی کن.';
      }
    });

    // Graphics preset dropdown
    document.getElementById('set-preset')!.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value as PresetLevel;
      this.settings.graphics.preset = val;
      if (val !== 'custom') {
        Object.assign(this.settings.graphics, GRAPHICS_PRESETS[val]);
      }
      this.syncSettingsToInputs();
      this.emitSettings();
    });

    const markCustom = (): void => {
      this.settings.graphics.preset = 'custom';
      (document.getElementById('set-preset') as HTMLSelectElement).value = 'custom';
    };

    const bindSelect = (id: string, apply: (v: string) => void, isGfx = true): void => {
      document.getElementById(id)!.addEventListener('change', (e) => {
        apply((e.target as HTMLSelectElement).value);
        if (isGfx) markCustom();
        this.emitSettings();
      });
    };

    bindSelect('set-texture', (v) => (this.settings.graphics.textureQuality = v as QualityLevel));
    bindSelect('set-shadow', (v) => (this.settings.graphics.shadowQuality = v as ShadowQuality));
    bindSelect('set-lighting', (v) => (this.settings.graphics.lightingQuality = v as QualityLevel));
    bindSelect('set-reflection', (v) => (this.settings.graphics.reflectionQuality = v as QualityLevel));
    bindSelect('set-effects', (v) => (this.settings.graphics.effectsQuality = v as QualityLevel));
    bindSelect('set-resolution', (v) => (this.settings.graphics.resolution = v as AllSettings['graphics']['resolution']), false);
    bindSelect('set-fps', (v) => (this.settings.graphics.fpsLimit = Number(v) as AllSettings['graphics']['fpsLimit']), false);

    document.getElementById('set-ao')!.addEventListener('change', (e) => {
      this.settings.graphics.ambientOcclusion = (e.target as HTMLInputElement).checked;
      markCustom();
      this.emitSettings();
    });
    document.getElementById('set-aa')!.addEventListener('change', (e) => {
      this.settings.graphics.antiAliasing = (e.target as HTMLInputElement).checked;
      markCustom();
      this.emitSettings();
    });
    document.getElementById('set-vsync')!.addEventListener('change', (e) => {
      this.settings.graphics.vsync = (e.target as HTMLInputElement).checked;
      this.emitSettings();
    });

    document.getElementById('set-viewdist')!.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      this.settings.graphics.viewDistance = v;
      document.getElementById('val-viewdist')!.textContent = `${toPersianDigits(v)} متر`;
      markCustom();
      this.emitSettings();
    });
    document.getElementById('set-resscale')!.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      this.settings.graphics.resolutionScale = v;
      document.getElementById('val-resscale')!.textContent = `${toPersianDigits(v)}٪`;
      markCustom();
      this.emitSettings();
    });

    document.getElementById('btn-toggle-fullscreen')!.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        void document.exitFullscreen?.().catch(() => {});
      }
    });

    // Audio sliders
    document.getElementById('set-master-vol')!.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      this.settings.audio.masterVolume = v / 100;
      document.getElementById('val-master-vol')!.textContent = `${toPersianDigits(v)}٪`;
      this.emitSettings();
    });
    document.getElementById('set-ambient-vol')!.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      this.settings.audio.ambientVolume = v / 100;
      document.getElementById('val-ambient-vol')!.textContent = `${toPersianDigits(v)}٪`;
      this.emitSettings();
    });
    document.getElementById('set-sfx-vol')!.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      this.settings.audio.sfxVolume = v / 100;
      document.getElementById('val-sfx-vol')!.textContent = `${toPersianDigits(v)}٪`;
      this.emitSettings();
    });

    // Accessibility
    document.getElementById('set-scare')!.addEventListener('change', (e) => {
      this.settings.accessibility.scareLevel = (e.target as HTMLSelectElement).value as AllSettings['accessibility']['scareLevel'];
      this.emitSettings();
    });
    document.getElementById('set-reduceflash')!.addEventListener('change', (e) => {
      this.settings.accessibility.reduceFlash = (e.target as HTMLInputElement).checked;
      this.emitSettings();
    });
    document.getElementById('set-brightness')!.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      this.settings.graphics.brightness = v;
      document.getElementById('val-brightness')!.textContent = `${toPersianDigits(v)}٪`;
      this.emitSettings();
    });
    document.getElementById('set-subtitles')!.addEventListener('change', (e) => {
      this.settings.accessibility.subtitles = (e.target as HTMLInputElement).checked;
      this.emitSettings();
    });
    document.getElementById('set-headbob')!.addEventListener('change', (e) => {
      this.settings.accessibility.headBob = (e.target as HTMLInputElement).checked;
      this.emitSettings();
    });
    document.getElementById('set-sensitivity')!.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      this.settings.accessibility.sensitivity = v / 100;
      document.getElementById('val-sensitivity')!.textContent = `${toPersianDigits(v)}٪`;
      this.emitSettings();
    });
  }
}
