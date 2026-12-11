// Music and sound effects decoded from the player's SWF with Web Audio.
import { getJson, setJson } from './store.js';

const MUSIC_FOR = {
  MainThemeOne: 'music_main1_mp3', MainThemeTwo: 'music_main2_mp3', MainThemeThree: 'music_main3_mp3',
  MainThemeFour: 'music_main4_mp3', MainThemeFive: 'music_main5_mp3', MainThemeSix: 'music_main6_mp3',
  BossTheme: 'music_boss_mp3', FinalBossTheme: 'music_boss_final_mp3', MenuTheme: 'music_menu_mp3',
};

// The sliders are the volumes themselves, as the original's options (which
// start both at 80): ours start music at 70 and effects at 80 (Shawn's
// choice). Kept under new names, since the old ones scaled a fixed mix.
const MUSIC_MIX = 1;
const SFX_MIX = 1;
export const MUSIC_DEFAULT = 0.7;
export const SFX_DEFAULT = 0.8;

export class Audio {
  constructor(blobs) {
    this.blobs = blobs || {};
    this.buffers = new Map();
    this.pending = new Map();
    this.ctx = null;
    this.music = null;
    this.musicKey = null;
    this.musicOn = getJson('music', true);
    this.sfxOn = getJson('sfx', true);
    // our volume sliders, 0 to 1, on top of the game's own mix
    this.musicVol = getJson('musicVolume', MUSIC_DEFAULT);
    this.sfxVol = getJson('sfxVolume', SFX_DEFAULT);
  }

  // Must be called from a user gesture (iOS).
  unlock() {
    if (!this.ctx) this.makeContext();
    if (!this.ctx) return;
    // the first tap after coming back to the app: iOS Safari can leave the old
    // context silent even when it says it's running, so a fresh one takes over
    if (this.wasHidden) {
      this.wasHidden = false;
      this.rebuild();
      return;
    }
    // or a context that says it's running but whose clock has stopped (iOS can
    // do this without telling the page it left): rebuilt too
    const now = performance.now();
    if (this.ctx.state === 'running' && this.lastCheck && now - this.lastCheck > 300 && this.ctx.currentTime - this.lastCtxTime < 0.05) {
      this.lastCheck = 0;
      this.rebuild();
      return;
    }
    this.lastCheck = now;
    this.lastCtxTime = this.ctx.currentTime;
    // iOS Safari leaves the context 'interrupted' (not just 'suspended') after
    // you switch apps, so anything but running gets a resume; if a context
    // won't come back, a fresh one replaces it
    if (this.ctx.state !== 'running') {
      const ctx = this.ctx;
      const p = ctx.resume();
      if (p && p.catch) p.catch(() => {});
      setTimeout(() => {
        if (this.ctx !== ctx || ctx.state === 'running' || document.hidden) return;
        this.rebuild();
      }, 400);
    }
    if (this.wantMusic && !this.music) this.playMusic(this.wantMusic);
  }

  makeContext() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = MUSIC_MIX * this.musicVol;
    this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = SFX_MIX * this.sfxVol;
    this.sfxGain.connect(this.master);
    // decoded sounds belong to no context, so they carry over
  }

  // a new context, playing what was wanted (decoded sounds carry over)
  rebuild() {
    // the song carries on from where it was
    const pos = this.musicPosition();
    const playingKey = this.musicKey;
    const old = this.ctx;
    try { if (old) old.close(); } catch (e) {}
    this.music = null;
    this.musicKey = null;
    this.makeContext();
    if (!this.ctx) return;
    const p = this.ctx.resume();
    if (p && p.catch) p.catch(() => {});
    const want = this.wantMusic;
    this.stopMusic();
    if (want) this.playMusic(want, (MUSIC_FOR[want] || want) === playingKey ? pos : 0);
    this.lastCheck = performance.now();
    this.lastCtxTime = this.ctx.currentTime;
  }

  // leaving the app: hold the sound, and remember to rebuild it on the next tap
  // (faded out first: suspending in the middle of a sound cut it off with a
  // shrill click on iPhone)
  sleep() {
    this.wasHidden = true;
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, gain = this.master.gain;
    try {
      gain.cancelScheduledValues(t);
      gain.setValueAtTime(gain.value, t);
      gain.linearRampToValueAtTime(0, t + 0.06);
    } catch (e) {}
    clearTimeout(this.sleepTimer);
    this.sleepTimer = setTimeout(() => {
      if (!document.hidden || !this.ctx || this.ctx.state !== 'running') return;
      const p = this.ctx.suspend();
      if (p && p.catch) p.catch(() => {});
    }, 120);
  }

  // back in the app: try to pick the sound up again at once (Safari may
  // still want a tap, which unlock() handles)
  wake() {
    clearTimeout(this.sleepTimer);
    if (!this.ctx) return;
    // back up from the fade
    const t = this.ctx.currentTime, gain = this.master.gain;
    try {
      gain.cancelScheduledValues(t);
      gain.setValueAtTime(gain.value, t);
      gain.linearRampToValueAtTime(1, t + 0.06);
    } catch (e) {}
    if (this.ctx.state === 'running') return;
    const p = this.ctx.resume();
    if (p && p.catch) p.catch(() => {});
  }

  async buffer(key) {
    // names our game code uses for sounds whose files are named otherwise
    // (the original's Death class is death2.mp3; death.mp3 is never played)
    key = { dog_bark: 'animals_bark', enemy_hit: 'enemyhit', enemy_miss: 'enemymiss', player_hit: 'playerhit', death: 'death2' }[key] || key;
    if (this.buffers.has(key)) return this.buffers.get(key);
    if (this.pending.has(key)) return this.pending.get(key);
    const blob = this.blobs['sounds_' + key + '_mp3'] || this.blobs[key];
    if (!blob || !this.ctx) return null;
    const job = blob.arrayBuffer().then((ab) => new Promise((res) => this.ctx.decodeAudioData(ab, res, () => res(null)))).then((b) => {
      this.buffers.set(key, b);
      this.pending.delete(key);
      return b;
    });
    this.pending.set(key, job);
    return job;
  }

  async sfx(name, vol = 1) {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running') return;
    const choices = Array.isArray(name) ? name : [name];
    const key = choices[Math.floor(Math.random() * choices.length)];
    const b = await this.buffer(key);
    if (!b) return;
    const src = this.ctx.createBufferSource();
    src.buffer = b;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(g).connect(this.sfxGain);
    src.start();
  }

  // Only the latest request may start: decoding takes a while (long on an
  // iPhone), and two requests for the same track used to both start, leaving
  // one playing that nothing could stop.
  async playMusic(theme, offset = 0) {
    this.wantMusic = theme;
    const key = MUSIC_FOR[theme] || theme;
    if (this.musicKey === key && (this.music || this.musicLoading)) return;
    this.stopMusic();
    if (!this.musicOn || !this.ctx) return;
    this.musicKey = key;
    const token = this.musicToken;
    this.musicLoading = true;
    const b = await this.buffer(key);
    if (token !== this.musicToken) return;
    this.musicLoading = false;
    if (!b || this.musicKey !== key) return;
    const src = this.ctx.createBufferSource();
    src.buffer = b;
    src.loop = true;
    src.connect(this.musicGain);
    // (from where it was, when the sound is being rebuilt)
    const at = b.duration > 0 ? offset % b.duration : 0;
    src.start(0, at);
    this.music = src;
    this.musicStart = { ctxTime: this.ctx.currentTime, offset: at, dur: b.duration };
  }

  // where the music is in its track, in seconds
  musicPosition() {
    if (!this.music || !this.musicStart || !this.ctx) return 0;
    const m = this.musicStart;
    return m.dur > 0 ? (m.offset + this.ctx.currentTime - m.ctxTime) % m.dur : 0;
  }

  // The game's own stop (death, victory, a level's script): nothing is
  // wanted any more, so a tap or a rebuilt context doesn't start it again.
  endMusic() {
    this.wantMusic = null;
    this.stopMusic();
  }

  stopMusic() {
    this.musicToken = (this.musicToken || 0) + 1;
    this.musicLoading = false;
    if (this.music) {
      try {
        this.music.stop();
      } catch (e) {}
    }
    this.music = null;
    this.musicKey = null;
  }

  // Music off pauses it, as the original's MusicManager.pause: turned back on,
  // the same track carries on from where it was.
  setMusic(on) {
    this.musicOn = on;
    setJson('music', on);
    if (!on) {
      this.pausedAt = this.music ? { key: this.musicKey, pos: this.musicPosition() } : null;
      this.stopMusic();
    } else if (this.wantMusic) {
      const at = this.pausedAt && this.pausedAt.key === (MUSIC_FOR[this.wantMusic] || this.wantMusic) ? this.pausedAt.pos : 0;
      this.pausedAt = null;
      this.playMusic(this.wantMusic, at);
    }
  }

  setSfx(on) {
    this.sfxOn = on;
    setJson('sfx', on);
  }

  setMusicVolume(v) {
    this.musicVol = Math.max(0, Math.min(1, v));
    setJson('musicVolume', this.musicVol);
    if (this.musicGain) this.musicGain.gain.value = MUSIC_MIX * this.musicVol;
  }

  setSfxVolume(v) {
    this.sfxVol = Math.max(0, Math.min(1, v));
    setJson('sfxVolume', this.sfxVol);
    if (this.sfxGain) this.sfxGain.gain.value = SFX_MIX * this.sfxVol;
  }
}
