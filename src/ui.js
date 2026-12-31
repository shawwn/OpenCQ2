// HUD, overlays and input handling.
import { Renderer } from './render.js';
import { bumpActorIds, Game, Actor } from './game.js';
import { getJson, setJson } from './store.js';
import { xpForNext, xpForLevel, DIFFICULTY, EQUIP_SLOTS, hitChance as hitChanceUi, critChance, resistChance, effectiveSpeed, statFactor as statFactorUi } from './rules.js';
import { CHANGELOG } from './changelog.js';
import { prettify } from './tables.js';
import { playerFrame } from './sprites.js';
import { isFlagStat, isPercentStat } from './loot.js';
import { scoreOf } from './effects.js';
import { Meta } from './meta.js';
import { ACT4, actName } from './act4.js';
import { ACT5, ACT5_BUILD, ACT5_MODES, STYLE_TEXT, TECHS } from './act5.js';
import { BubbleRunner, buildBubbles } from './bubbles.js';
import { STAT_FORMAT } from './statformat.js';

// Ours: what a monster's skills do, said of the monster ("it", "a foe"), for
// its card; the original's descriptions speak to you as the caster ("renders
// you invisible"). Each is read from the skill's row in spells.txt (target,
// range, buffs, effect) and our port of its effect; durations are left as
// "for a while". A name is given for the seven skills strings.txt never
// names; the rest keep the original's. Your Shadow's card uses the
// original's lines, as if it were you.
const MONSTER_SKILLS = {
  FLIGHT_SHORT: ['Short Leap', 'Leaps to a spot up to 4 tiles away.'],
  FLIGHT_LONG: ['Long Leap', 'Leaps to a spot up to 12 tiles away.'],
  FIREBREATH: ['Fire Breath', 'Breathes fire at a foe up to 12 tiles away.'],
  BOSS_THROW: ['Fling', 'Hurls a foe within 5 tiles to a spot 4 to 8 tiles from where it stood.'],
  SUMMON_ELEMENTAL: ['Summon Elemental', 'Calls up an elemental to fight beside it for a while.'],
  C1BOSS_MINIONS: ['Call Minions', 'Calls a band of monsters to its side as it takes wounds.'],
  C2SPIDER_MINIONS: ['Brood', 'Spills out baby spiders as it takes wounds.'],
  SHADOW_WALK: [null, 'Turns it invisible for a while.'],
  ELEMENTAL_PACT: [null, 'Calls up two elementals to fight for it for a while.'],
  CHARGE: [null, 'Rushes at a foe up to 3 tiles away for a sure hit.'],
  BOW: [null, 'Shoots arrows at foes up to 12 tiles away.'],
  TELEPORT: [null, 'Teleports it to a spot up to 12 tiles away.'],
  ENFEEBLE_MONSTER: [null, 'Weakens a foe up to 12 tiles away: -3 attack for a while.'],
  FIREBALL: [null, 'Hurls a ball of fire at a foe up to 12 tiles away.'],
  STONE_SKIN: [null, 'Hardens its skin: +6 defense and -1 speed for a while.'],
  STONE_SKIN_FAIL: [null, 'Hardens its skin: +9 defense and -5 speed for a while.'],
  MAGIC_MIRROR: [null, 'Makes a copy of itself to draw its foes away, for a while.'],
  HASTE: [null, 'Makes it faster: +6 speed for a while.'],
  HOWL: [null, 'Howls to bring its pack to where it last saw you.'],
  MAGIC_ARMOR: [null, 'A holy aura: +3 defense for a while, and its attackers are hurt by its Faith.'],
  BERSERK: [null, 'Flies into a rage: +3 attack and +3 speed for a while.'],
  VENOM: [null, 'Poisons a foe up to 2 tiles away: 1 damage on about half of its turns, and -3 speed, for a while.'],
  ACID: [null, 'Burns a foe beside it with acid: 2 damage on about half of its turns for a while.'],
  PETRIFY: [null, 'Stiffens a foe up to 12 tiles away: -4 speed for a while.'],
  ARMOR_ALLY: [null, 'Shields an ally: +3 defense for a while.'],
  HASTE_ALLY: [null, 'Speeds up an ally: +5 speed for a while.'],
  HEAL_ALLY: [null, 'Heals an ally by half its health.'],
  HEAL: [null, 'Heals itself fully, then has -3 defense for a while.'],
  FREEZE: [null, 'Slows a foe up to 12 tiles away: -6 speed for a while.'],
  WOLF_BITE: [null, 'A crippling bite: the foe beside it gets -4 speed for a while.'],
  DISPEL: [null, 'Ends a foe\'s magical effects, shows it if invisible, and can drain its magic skills.'],
  TELEPORT_AWAY: [null, 'Sends a foe up to 12 tiles away to a random spot 5 to 10 tiles off.'],
  DASH: [null, 'Leaps to a spot up to 3 tiles away.'],
  UPPERCUT: [null, 'Uppercuts the foe beside it, knocking it back a square. Charged by its blows.'],
  FROSTBREATH: [null, 'Breathes frost at a foe up to 12 tiles away, slowing it (-4 speed) for a while.'],
  MIND_BLAST: [null, 'Strikes a foe up to 12 tiles away with raw force of will, dazing it.'],
  THROW: [null, 'Flings the foe beside it to a spot 2 to 4 tiles away.'],
  BLESS_WEAPON: [null, 'Blesses its weapon: +5 attack for a while.'],
  CRIPPLE: [null, 'Flays a foe up to 12 tiles away: it bleeds 0, 1 or 2 damage a turn, and has -4 speed, for a while.'],
  LIFESWAP: [null, 'Swaps health with a foe, up to each one\'s max health.'],
};

// Where the game lives, for links in shared scores
const GAME_URL = 'https://shawwn.github.io/OpenCQ2/';

// continues cost no morale for now (the original charges 2000/3500/5000)
const FREE_CONTINUES = true;

const $ = (sel, root = document) => root.querySelector(sel);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (v != null && v !== false) el.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
};

// How fast a message is read, for how long it stays up: 13 characters a
// second, the slow end of subtitle guides (Netflix allows 17 to 20 for
// adults' English, 13 for children's in some languages; the BBC's 160 to 180
// words a minute come to 15 to 17), since you read these mid-fight.
export const READ_CPS = 13;

// Minimum time between two player actions, so taps cannot pile up turns.
const MIN_ACTION_MS = 300;
// Act 5 (experimental): how long a lost turn (stunned) stays on screen,
// with no way to act, before it passes.
const STUN_MS = 750;
const PAD_DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const put = (el, ...kids) => {
  for (const c of kids.flat()) if (c != null && c !== false && c !== '') el.append(c);
};

// stats with a worked-out effect on the talent card (to hit, turn time and so on)
const EFFECT_STATS = new Set(['attack', 'defense', 'speed', 'intelligence', 'faith', 'stealth', 'spellResist']);
// how the original prints each stat; anything not listed is a plain number
// the Shock Staff's sparks: the original's 2x2 bitmap (white over yellow and
// cyan) as 16x16 colour data
const SPARK_COLORS = (() => {
  const d = new Uint8ClampedArray(16 * 16 * 4);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const c = y < 8 ? [255, 255, 255] : x < 8 ? [255, 253, 125] : [125, 255, 250];
      d.set([...c, 255], (y * 16 + x) * 4);
    }
  return d;
})();
// events that wait for a projectile to land
const LANDING = new Set(['text', 'injured', 'hit', 'miss', 'block', 'death', 'spellBurst', 'sfx', 'playerInjured', 'swing', 'killBlow']);

export class UI {
  constructor(root, db, atlas, opts = {}) {
    this.root = root;
    this.db = db;
    this.atlas = atlas;
    this.opts = opts;
    this.game = null;
    // the meta game: achievements, ranks, morale and unlocks
    this.meta = new Meta(db);
    // acts beaten before meta progression existed stay open
    const was = getJson('unlocked', 1);
    if (was >= 2) this.meta.buyUnlock(0, 'ACT2');
    if (was >= 3) this.meta.buyUnlock(0, 'ACT3');
    if (was > 1) setJson('unlocked', 1);
    this.meta.onToast = (t) => this.showToast(t);
    // the menus' click (MenuItemClick), for any button on a panel
    root.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('.panel button');
      if (b && !b.disabled) this.audio && this.audio.sfx('menuitemclick', 0.7);
    }, true);
    this.mode = null; // null | {type:'cast', slot} | {type:'use', slot}
    this.autoPath = null;
    this.nextActionAt = 0;
    this.queued = null;
    this.held = null;
    this.lastStep = 0;
    this.build();
    this.renderer = new Renderer(this.canvas, atlas);
    this.renderer.autoZoom(getJson('zoom', 0));
    window.addEventListener('resize', () => {
      this.renderer.resize();
    });
    this.audio = opts.audio || null;
    this.bindInput();
    // save right away when the page is hidden or closed
    const flush = () => this.game && this.autosave(true);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'hidden') return;
      flush();
      // a press held as you leave never sees its release: don't walk on alone
      this.held = null;
    });
    window.addEventListener('pagehide', flush);
    window.addEventListener('blur', () => (this.held = null));
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  build() {
    this.root.innerHTML = '';
    this.canvas = h('canvas', { id: 'view' });
    this.hudTop = h('div', { class: 'hud-top' });
    this.hudBottom = h('div', { class: 'hud-bottom' });
    this.banner = h('div', { class: 'banner hidden' });
    // one column under the top HUD (and any boss bar) for everything that
    // announces itself there, so a hint, the targeting banner and an
    // achievement never sit on top of one another
    this.notices = h('div', { class: 'notices' }, this.banner);
    this.logEl = h('div', { class: 'log' });
    this.overlay = h('div', { class: 'overlay hidden' });
    this.pad = this.buildPad();
    this.root.append(this.canvas, this.hudTop, this.logEl, this.notices, this.pad, this.hudBottom, this.overlay);
    // stop iOS from showing its text magnifier when a finger rests on the
    // map, the arrows or the action bars (these all work from pointer events)
    for (const el of [this.canvas, this.pad, this.logEl]) el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    this.applyPadSide();
  }

  // On-screen arrow pad: tap for one step, hold to keep walking.
  buildPad() {
    const pad = h('div', { class: 'pad hidden' });
    const arrows = { up: '▲', left: '◀', right: '▶', down: '▼' };
    for (const [dir, glyph] of Object.entries(arrows)) {
      const b = h('button', { class: 'padbtn ' + dir, 'aria-label': 'Move ' + dir }, glyph);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.setPointerCapture && b.setPointerCapture(e.pointerId);
        this.autoPath = null;
        // Act 5 (experimental), Techniques: an arrow aims it
        if (this.mode && this.mode.type === 'tech') {
          const [dx, dy] = PAD_DIRS[dir];
          this.mode = null;
          return this.doCmd({ type: 'tech', dx, dy }, true, false, true);
        }
        // Act 5 (experimental), Facing: an arrow turns a guard that way
        if (this.mode && this.mode.type === 'guard') {
          const [dx, dy] = PAD_DIRS[dir];
          const kind = this.mode.kind;
          this.mode = null;
          return this.doCmd({ type: 'guard', kind, dx, dy }, false, false, true);
        }
        if (this.mode) this.cancelMode();
        this.held = PAD_DIRS[dir];
        this.doCmd({ type: 'move', dx: this.held[0], dy: this.held[1] }, false, false, true);
      });
      const release = () => (this.held = null);
      b.addEventListener('pointerup', release);
      b.addEventListener('pointercancel', release);
      b.addEventListener('lostpointercapture', release);
      pad.append(b);
    }
    this.padCenter = h('button', { class: 'padbtn center', 'aria-label': 'Wait' }, 'Wait');
    this.padCenter.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const g = this.game;
      if (g && g.atExit()) this.descend();
      else this.doCmd({ type: 'wait' }, false, false, true);
    });
    pad.append(this.padCenter);
    // Act 5 (experimental), Techniques: the class's own, top left
    this.padTech = h('button', { class: 'padbtn guardbtn tech hidden', 'aria-label': 'Technique' }, 'Tech');
    this.padTech.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.toggleTech();
    });
    pad.append(this.padTech);
    // Act 5 (experimental): Parry and Absorb, in the pad's bottom corners
    this.padGuards = [['blow', 'Parry', 'parry'], ['spell', 'Absorb', 'absorb']].map(([kind, label, cls]) => {
      const b = h('button', { class: 'padbtn guardbtn ' + cls + ' hidden', 'aria-label': label }, label);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.guardTap(kind);
      });
      pad.append(b);
      return b;
    });
    return pad;
  }

  applyPadSide() {
    const side = getJson('pad', 'right');
    this.root.classList.toggle('pad-left', side === 'left');
    this.root.classList.toggle('pad-off', side === 'off');
  }

  // ---------- screens ----------
  showTitle() {
    this.dismissHint(null);
    const fromRun = !!this.game;
    this.game = null;
    this.pad.classList.add('hidden');
    // NewMainMenuState: the gate, then the menu theme
    if (!this.titleShown || fromRun) this.audio && this.audio.sfx('fortressgate');
    this.titleShown = true;
    // (0.2 s after the gate, unless you've already left the title)
    setTimeout(() => !this.game && this.audio && this.audio.playMusic('MenuTheme'), 200);
    // a Tower run saved before the two were kept apart moves to its own slot
    let save = getJson('save', null);
    if (save && (save.isTower || save.chapter === 4) && !getJson('saveTower', null)) {
      setJson('saveTower', save);
      setJson('save', undefined);
      save = null;
    }
    const towerSave = getJson('saveTower', null);
    const unlocked = getJson('unlocked', 1);
    // NewMainMenuState's resume line: hero, level, and where they are
    const resume = (sv, key) => sv ? h('div', { class: 'row resume' },
      h('button', { class: 'big', onclick: () => this.continueRun(sv) }, `Continue: ${key === 'saveTower' ? `The Tower, ${this.db.str('UI_FLOOR', 'Floor').toLowerCase()} ${sv.levelIndex + 1}` : `${actName(sv.chapter)}, ${this.db.str('UI_LEVEL', 'Level').toLowerCase()} ${sv.levelIndex + 1}`} (${this.db.str(sv.player.classId, sv.player.classId)}${sv.player.level ? `, lv ${sv.player.level}` : ''}${sv.chapter === ACT5 ? `, ${this.a5ModeName(sv)}` : ''})`),
      h('button', { class: 'subtle', onclick: () => this.confirmDelete(key) }, this.db.str('UI_CLEARDATA', 'Delete'))) : null;
    this.hudTop.innerHTML = '';
    this.hudBottom.innerHTML = '';
    this.logEl.innerHTML = '';
    const box = h('div', { class: 'panel title' },
      h('h1', {}, 'OpenCQ2'),
      h('p', { class: 'sub' }, 'An open engine for Cardinal Quest II'),
      resume(save, 'save'),
      resume(towerSave, 'saveTower'),
      // a new run replaces only a saved run of its own kind
      h('button', { class: 'big', onclick: () => this.showNewGame(unlocked) }, 'New game',
        save || towerSave ? h('span', { class: 'btn-sub' }, save && towerSave ? 'keeps your saved runs' : towerSave ? 'keeps your Tower run' : `keeps your ${actName(save.chapter)} run`) : null),
      h('button', { onclick: () => this.showHighScores() }, 'High scores'),
      h('button', { onclick: () => this.showAchievements() }, 'Achievements'),
      h('button', { onclick: () => this.showUnlockSettings() }, 'Unlocks'),
      h('div', { class: 'row center' }, this.moraleBadge(), this.meta.highestRank ? h('span', { class: 'rank-badge' }, `${this.db.str('RANK', 'Rank')}: ${this.db.str('RANK' + this.meta.highestRank, String(this.meta.highestRank))}`) : null),
      h('button', { onclick: () => this.showOptions(() => this.showTitle()) }, this.db.str('MENU_OPTIONS', 'Options')),
      h('button', { onclick: () => this.showHelp() }, 'How to play'),
      h('button', { onclick: () => this.showChanges() }, "What's new"),
      h('button', { onclick: () => this.showCredits() }, this.db.str('MENU_CREDITS', 'Credits')),
      h('button', { class: 'subtle', onclick: () => this.opts.onResetAssets && this.opts.onResetAssets() }, 'Load a different SWF'),
    );
    this.openOverlay(box, false);
  }

  // NewMainMenuState's Delete: the run is thrown away, with no score or morale
  confirmDelete(key = 'save') {
    const box = h('div', { class: 'panel' },
      h('h3', {}, this.db.str('DELETE_TITLE', 'Delete Game')),
      h('p', {}, key === 'saveTower' ? 'Are you sure you want to delete your Tower run?' : this.db.str('DELETE_MESSAGE', 'Are you sure you want to delete your current run?').replace(/\\n/g, '\n')),
      h('div', { class: 'row' },
        h('button', { onclick: () => this.showTitle() }, this.db.str('DELETE_CANCEL', 'Cancel')),
        h('button', { class: 'big', onclick: () => { setJson(key, undefined); this.showTitle(); } }, this.db.str('DELETE_OK', 'Delete'))));
    this.openOverlay(box, false);
  }

  // OptionsState (and the in-game menu's settings): sound, music, controls
  optionRows(refresh) {
    return [
      h('div', { class: 'row' },
        h('button', { onclick: () => { this.audio && this.audio.setMusic(!this.audio.musicOn); refresh(); } }, `${this.db.str('OPTIONS_MUSIC', 'Music')}: ${this.audio && this.audio.musicOn ? 'on' : 'off'}`),
        h('button', { onclick: () => { this.audio && this.audio.setSfx(!this.audio.sfxOn); refresh(); } }, `${this.db.str('OPTIONS_SOUND', 'Sound')}: ${this.audio && this.audio.sfxOn ? 'on' : 'off'}`)),
      this.volumeRow('Music volume', 'musicVol', (v) => this.audio && this.audio.setMusicVolume(v)),
      this.volumeRow('Sound volume', 'sfxVol', (v) => {
        if (!this.audio) return;
        this.audio.setSfxVolume(v);
        this.audio.sfx('potionequipped');
      }),
      h('div', { class: 'row' }, ...['left', 'right', 'off'].map((side) => h('button', { class: 'chip' + (getJson('pad', 'right') === side ? ' on' : ''), onclick: () => { setJson('pad', side); this.applyPadSide(); refresh(); } }, side === 'off' ? 'No arrows' : `Arrows ${side}`))),
      h('div', { class: 'row' }, h('button', { class: 'chip' + (getJson('tapwalk', false) ? ' on' : ''), onclick: () => { setJson('tapwalk', !getJson('tapwalk', false)); refresh(); } }, getJson('tapwalk', false) ? 'Tap far away to walk there: on' : 'Tap far away to walk there: off')),
      h('div', { class: 'row' }, h('button', { class: 'chip' + (getJson('hints', true) ? ' on' : ''), onclick: () => { setJson('hints', !getJson('hints', true)); if (getJson('hints', true)) setJson('hintsSeen', {}); refresh(); } }, getJson('hints', true) ? 'Tutorial hints: on' : 'Tutorial hints: off')),
    ];
  }

  // Volume sliders: the volume itself, 0 to 100%
  volumeRow(label, key, set) {
    const now = Math.round(100 * (this.audio ? this.audio[key] : key === 'musicVol' ? getJson('musicVolume', 0.7) : getJson('sfxVolume', 0.8)));
    const pct = h('span', { class: 'volpct' }, now + '%');
    let last = 0;
    const input = h('input', {
      type: 'range', min: 0, max: 100, step: 5, value: now, 'aria-label': label,
      oninput: (e) => {
        const v = Number(e.target.value);
        pct.textContent = v + '%';
        // the sound sample plays at most a few times a second while dragging
        if (key === 'sfxVol') {
          if (performance.now() - last < 250) {
            if (this.audio) this.audio.setSfxVolume(v / 100);
            return;
          }
          last = performance.now();
        }
        set(v / 100);
      },
    });
    return h('label', { class: 'vol' }, h('span', { class: 'vollabel' }, label), input, pct);
  }

  showOptions(back) {
    const box = h('div', { class: 'panel' },
      h('h2', {}, this.db.str('OPTIONS_TITLE', 'Options')),
      ...this.optionRows(() => this.showOptions(back)),
      h('button', { class: 'big', onclick: back }, this.db.str('OPTIONS_OK', 'OK')));
    this.openOverlay(box, false);
  }

  // CreditsState: the original's credits, word for word
  // What's new: CHANGELOG.md, newest first (headings, bullets and bold only)
  showChanges() {
    const inline = (t) => t.split(/(\*\*[^*]+\*\*)/).map((part) => (part.startsWith('**') ? h('b', {}, part.slice(2, -2)) : part));
    const body = [];
    let list = null;
    for (const line of CHANGELOG.split('\n')) {
      if (line.startsWith('# ')) continue;
      if (line.startsWith('## ')) {
        list = null;
        body.push(h('h3', {}, line.slice(3)));
      } else if (line.startsWith('- ')) {
        if (!list) body.push((list = h('ul', { class: 'changes' })));
        list.append(h('li', {}, ...inline(line.slice(2))));
      } else if (line.startsWith('  - ') && list && list.lastChild) {
        // a point under the one above
        const li = list.lastChild;
        let sub = li.querySelector('ul');
        if (!sub) li.append((sub = h('ul', { class: 'changes sub' })));
        sub.append(h('li', {}, ...inline(line.slice(4))));
      } else if (line.trim()) {
        list = null;
        body.push(h('p', { class: 'small' }, ...inline(line)));
      }
    }
    const menu = () => h('button', { class: 'big', onclick: () => this.showTitle() }, this.db.str('UI_MENU', 'Menu'));
    // a way out at the very top as well as the bottom
    const box = h('div', { class: 'panel' }, menu(), h('h2', {}, "What's new"), ...body, menu());
    this.tapTopToScroll(box);
    this.openOverlay(box, false);
  }

  // A long panel scrolls back to its top when you tap its top edge, as a
  // page does when you tap the phone's status bar (which can't reach a panel
  // that scrolls inside the page). The strip only takes taps once scrolled,
  // so it never covers what's at the top.
  tapTopToScroll(box) {
    const strip = h('div', { class: 'toptap', 'aria-label': 'Scroll to top', onclick: () => box.scrollTo({ top: 0, behavior: 'smooth' }) });
    box.prepend(strip);
    box.addEventListener('scroll', () => strip.classList.toggle('active', box.scrollTop > 8), { passive: true });
  }

  showCredits() {
    const T = (t) => h('div', { class: 'ctitle' }, t);
    const C = (...names) => h('div', { class: 'cnames' }, ...names.map((n) => h('div', {}, n)));
    const box = h('div', { class: 'panel credits' },
      h('h2', {}, 'Cardinal Quest II'),
      T('Programmer & Designer'), C("Ruari O'Sullivan"),
      T('Based on "Cardinal Quest" by'), C('Ido Yehieli'),
      T('Environment Artist & Additional Art'), C('John Attea'),
      T('Illustrators'), C('Daisy Williams', 'West Clendinning'),
      T('Additional Artists'), C('Stephen Challener', 'Jagosh Kalezich', 'Ben Palgi'),
      T('Composer'), C('Whitaker Trebella'),
      T('Additional Programmer'), C('Joshua Day'),
      T('Special Thanks'), C('Albert Marshall', 'Brittany & Eli', 'Elizabeth Curson', 'Henric Swahn', 'John McAnally III', 'Tom Attea', 'Wes Smith', 'the team at Kongregate'),
      T('Testers'), h('div', { class: 'cnames split' }, ...['Alex Cançado', 'Alexey Zubkov', 'Alistair Roche', 'Almog Koren', 'Andrew Fletcher', 'Ash Berlin', 'Chris Coleman', 'Darren Grey', 'Dom Camus', 'Dominic Baggott', 'Ed Stastny', 'Hayden Scott-Baron', 'James Andrews', 'Jan Willem Nijman', 'Jarrad Woods', 'Jasper Byrne', 'Jessica denHeyer', 'Jonas Kyratzes', 'Jonathan Pikalek', 'Jonathan Prior', 'Jonathan Whiting', 'Joseph Nichols', 'Liam Dawe', 'Lloyd Atkinson', 'Matthew Antezzo', 'Michael Bonfils', 'Michael Brough', 'Nate Drake', 'Neil Murton', 'Neil Thapen', 'Nicolai Troshinsky', 'Ricardo J. Méndez', 'Robert Yang', 'Sean Chan', 'Stephen Jones', 'Stephen Kenway', 'Stephen Lavelle', 'Steven Roberts', 'Stuart Hill', 'Terry Cavanagh', 'Tim Bewick', 'Tormod Renberg Lerøy'].map((n) => h('div', {}, n))),
      T('and thanks to many others'), T('without whose help and advice'), T('this game would be lesser'),
      h('p', { class: 'small' }, 'OpenCQ2 reads the art, data and sounds from your own copy of the game.'),
      h('button', { class: 'big', onclick: () => this.showTitle() }, this.db.str('UI_MENU', 'Menu')));
    this.openOverlay(box, false);
  }

  // How to play: a button per topic
  showHelp(topic = null) {
    const back = () => (this.game ? this.showMenu() : this.showTitle());
    if (!topic) {
      const box = h('div', { class: 'panel' },
        h('h2', {}, 'How to play'),
        h('button', { class: 'big', onclick: () => this.showHelp('basics') }, 'The basics'),
        h('button', { onclick: () => this.showHelp('stealth') }, 'Stealth and awareness'),
        h('button', { onclick: back }, 'Back'),
      );
      this.openOverlay(box);
      return;
    }
    const sec = (title, ...items) => [h('h3', {}, title), h('ul', { class: 'help' }, ...items.map((t) => h('li', {}, t)))];
    let body;
    if (topic === 'basics') {
      body = [h('h2', {}, 'The basics'), h('ul', { class: 'help' },
        h('li', {}, 'Use the arrows, or tap right next to your hero, to step or attack. Tap your hero to wait. Walking to a tapped spot far away can be turned on in the menu.'),
        h('li', {}, 'Tap the magnifying glass, then tap anything (monsters, items, chests, tiles, your spells and belt items) to learn about it. Tap it again to stop. A long press also works.'),
        h('li', {}, 'Swipe anywhere to take a single step in that direction.'),
        h('li', {}, 'Tap your hero to wait a turn (or pick up what you stand on).'),
        h('li', {}, 'Spells recharge as you act. Tap a glowing spell, then tap its target.'),
        h('li', {}, 'Potions and scrolls sit on your belt; tap to use.'),
        h('li', {}, "Monsters with dots over them haven't noticed you, and a ? means one is close to it. Hitting one first is a sneak attack, for extra damage. See Stealth and awareness."),
        h('li', {}, 'Find the stairs to go deeper. Defeat the boss at the end of the act.'),
        h('li', {}, 'Keyboard: arrows/WASD move, space waits, Enter descends, 1 to 5 cast, Z to N use belt items.'),
      )];
    } else {
      // the numbers are the game's own (CqMob.updateAwareness, alertPackmatesToEnemy, CqActor.attackOther)
      const chance = (st) => Math.round(100 * Math.pow(0.78, st + 1));
      const twice = (st) => Math.round(100 * Math.pow(0.78, 2 * (st + 1)));
      const g = this.game;
      const mine = g && g.player && g.state !== 'over' ? g.player.stat('stealth') : null;
      body = [h('h2', {}, 'Stealth and awareness'),
        mine != null ? h('p', { class: 'help mine' }, `Your stealth is ${mine}: a monster that can see you notices you on ${chance(mine)}% of its turns` + (mine > 0 ? `, or ${twice(mine)}% while it shows dots.` : '.')) : null,
        ...sec('Noticing you',
          'Each turn a monster can see you, it rolls against your stealth. The chance it notices you is 0.78 to the power of (stealth + 1): 78% at stealth 0, 61% at 1, 37% at 3, 22% at 5, 13% at 7.',
          'From (9 − stealth) tiles away or farther, that chance is halved.',
          'A hurt monster is far more watchful: its chance is halfway between the usual one and certain.',
          'Tougher monsters (on later levels, elite versions, deep in the Tower) see through some of your stealth: 1 point for the first two steps of toughness, 2 for the next two, and so on. A Spyglass tip about a kind of monster can give you +4 stealth against it.',
          'Bushes block sight, and standing in one gives you +2 stealth and −2 defense (not while flying).'),
        ...sec('Dots and ?',
          "Three dots: it doesn't suspect anything. Every monster starts this way.",
          `?: it half suspects you. While your stealth is above 0, a monster with dots needs two successful rolls in the same turn to notice you (at stealth 3, 14% instead of 37%). If only the first succeeds, it gets a ?, and from then on one success is enough.`,
          'At stealth 0 or below there is no in-between: one success alerts it.'),
        ...sec('Once it has seen you',
          'An alert monster shows ! for a moment. While it can see you it stays alert.',
          'Each of its turns out of sight, its alertness drops by 1 from 6 (Normal), 7 (Hard) or 8 (Suicide). A hurt monster may hold on to it. At 0 it shows a ? again, and a turn later it is back to dots.',
          'A monster that has just seen you may call its pack: each packmate hears with a 50% (Normal), 60% (Hard) or 70% (Suicide) chance, wherever it is.',
          'On Suicide only: a monster outside a pack alerts monsters within 6 tiles of it 70% of the time, and they pass it on in turn (our own rule). And while you are within 6 tiles of a monster that spots you, every other monster has a 1% chance to hear too.',
          'With the Ghost Run trait, a hurt monster that is smart enough may raise an alarm that brings more monsters.'),
        ...sec('Sneak attacks',
          "Hitting a monster with dots or a ? (or striking from invisibility) is a sneak attack: its defense counts as 0, and you deal 1.5× damage, or 2.5× with a light weapon such as a dagger.",
          'A sneak attack never crits, and it alerts the monster.'),
        ...sec('Invisibility',
          "While you are invisible, an alert monster drops to 2 alertness on its next turn, then 1 less on each of its turns after that: the ? at 0, the dots at −1. They are the monster's turns, so a slower monster takes more of yours.",
          'On Suicide only, an alert monster may sense you anyway: each of its turns it has a 30% chance to try (every turn if it is hurt), and the try succeeds with 0.85 to the power of (stealth + 1), less 5% for each tile between you. Each success adds 1 alertness back and keeps it hunting where it last saw you.',
          'A monster that walks into you while you are invisible rolls to hit you; if it would have hit, you are discovered and it is fully alert again (except on the very turn you vanished).',
          'Attacking ends it. Shadow Walk cannot be cast while an alert monster that is not blind or asleep can see you (the slot says FIND COVER).'),
      ];
    }
    const box = h('div', { class: 'panel' }, ...body.filter(Boolean), h('button', { onclick: () => this.showHelp() }, 'Back'));
    this.openOverlay(box);
  }

  showNewGame(unlocked) {
    const db = this.db;
    // as the original's favourites: act, class, look, difficulty and each
    // class's own perk picks are remembered between runs
    // (ChapterState: the last difficulty chosen, else the first, Normal)
    const sel = { classId: db.classes[0].ID, chapter: 1, difficulty: 0, female: false, skin: 0, perkSel: {} };
    const saved = getJson('create', null);
    if (saved) {
      if (db.classes.some((c) => c.ID === saved.classId)) sel.classId = saved.classId;
      if (db.chapters().includes(saved.chapter) || saved.chapter === 4) sel.chapter = saved.chapter;
      if (saved.difficulty >= 0 && saved.difficulty < DIFFICULTY.length) sel.difficulty = saved.difficulty;
      sel.female = !!saved.female;
      if (saved.skin >= 0 && saved.skin <= 3) sel.skin = saved.skin;
      if (saved.perkSel) sel.perkSel = { ...saved.perkSel };
      if (ACT5_MODES.some(([id]) => id === saved.a5mode)) sel.a5mode = saved.a5mode;
    }
    sel.a5mode = sel.a5mode || 'tiles';
    const box = h('div', { class: 'panel newgame' });
    const render = () => {
      setJson('create', sel);
      box.innerHTML = '';
      const chapters = db.chapters().filter((c) => c <= 3);
      const meta = this.meta;
      // what is locked, as the original's character creation: acts and the
      // Tower by achievements, classes and perks by morale, the Alchemist by
      // blood samples
      // open: playable now (the switch counts); own: by your own progress alone
      // (ours: Act 4 (beta) opens once you've cleared Act 3)
      const act3Cleared = () => getJson('highscores', []).some((r) => r.finished && !r.tower && r.chapter === 3);
      const actOwn = (c, strict = true) => c === 1 || (c === ACT4 || c === ACT5 ? act3Cleared() || (!strict && meta.unlockAll) : meta.isUnlocked(c === 4 ? 'TOWER' : 'ACT' + c, strict));
      const clsRow = (id) => db.classes.find((c) => c.ID === id) || {};
      const clsOwn = (id, strict = true) => clsRow(id).Cost === 0 || meta.isUnlocked(id, strict);
      const perkOwn = (r, strict = true) => !(r.Cost > 0) || meta.isUnlocked(r.ID, strict);
      const actOpen = (c) => actOwn(c, false), clsOpen = (id) => clsOwn(id, false), perkOpen = (r) => perkOwn(r, false);
      // 🔒 locked, 🔓 open only by the Unlock everything switch
      const mark = (open, own) => own ? '' : open ? '🔓 ' : '🔒 ';
      const buy = (id, cost) => {
        if (meta.morale < cost) return;
        meta.buyUnlock(cost, id);
        this.audio && this.audio.sfx('levelup');
        render();
      };
      // ours: a random hero, from what you can play now: an act (not the
      // Tower), a class, and its trait and starting kit; the look and the
      // difficulty stay yours
      const randomHero = () => {
        const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
        const acts = [...chapters, ACT4].filter(actOpen);
        if (acts.length) sel.chapter = pick(acts);
        const classes = db.classes.filter((c) => clsOpen(c.ID));
        if (!classes.length) return render();
        sel.classId = pick(classes).ID;
        for (const slot of [0, 1]) {
          const opts = db.perks.filter((r) => r.ClassID === sel.classId && String(r.Slot) === String(slot) && r.MoraleStatus !== 2 && perkOpen(r));
          if (opts.length) sel.perkSel[sel.classId + ':' + slot] = pick(opts).ID;
        }
        render();
      };
      const lockNote = (text, open) => h('p', { class: 'small locknote' }, open ? '🔓 Open by Unlock everything. On your own, ' + text : '🔒 ' + text[0].toUpperCase() + text.slice(1));
      const chosenPerks = [0, 1].map((slot) => {
        const opts = db.perks.filter((r) => r.ClassID === sel.classId && String(r.Slot) === String(slot) && r.MoraleStatus !== 2);
        const cur = sel.perkSel[sel.classId + ':' + slot];
        return opts.find((r) => r.ID === cur) || opts[0];
      }).filter(Boolean);
      const ready = actOpen(sel.chapter) && clsOpen(sel.classId) && chosenPerks.every(perkOpen);
      const replaces = getJson(sel.chapter === 4 ? 'saveTower' : 'save', null);
      const scores = getJson('highscores', []);
      put(box,
        h('div', { class: 'row spread' }, h('h2', {}, 'New adventure'), this.moraleBadge()),
        // the same switch as on the Unlocks screen: everything open to play,
        // while your own progress keeps counting underneath
        h('label', { class: 'toggle unlockall' }, h('input', { type: 'checkbox', checked: meta.unlockAll, onchange: (e) => { meta.setUnlockAll(e.target.checked); render(); } }),
          ' Unlock everything', h('span', { class: 'small' }, meta.unlockAll ? ' (your own progress still counts; turn off to see it)' : ' (your progress still counts)')),
        h('div', { class: 'row' }, ...chapters.map((c) => h('button', { class: 'chip' + (sel.chapter === c ? ' on' : '') + (actOpen(c) ? '' : ' locked'), onclick: () => { sel.chapter = c; render(); } }, mark(actOpen(c), actOwn(c)) + db.str('ACT' + c, 'Act ' + c))),
          h('button', { class: 'chip' + (sel.chapter === ACT4 ? ' on' : '') + (actOpen(ACT4) ? '' : ' locked'), onclick: () => { sel.chapter = ACT4; render(); } }, mark(actOpen(ACT4), actOwn(ACT4)) + actName(ACT4)),
          h('button', { class: 'chip' + (sel.chapter === ACT5 ? ' on' : '') + (actOpen(ACT5) ? '' : ' locked'), onclick: () => { sel.chapter = ACT5; render(); } }, mark(actOpen(ACT5), actOwn(ACT5)) + actName(ACT5)),
          h('button', { class: 'chip' + (sel.chapter === 4 ? ' on' : '') + (actOpen(4) ? '' : ' locked'), onclick: () => { sel.chapter = 4; render(); } }, mark(actOpen(4), actOwn(4)) + db.str('TOWER', 'The Tower'))),
        !actOwn(sel.chapter) ? lockNote(sel.chapter === 4 ? `it unlocks at 15 achievements (you have ${meta.countAchievements()}).` : sel.chapter === ACT4 || sel.chapter === ACT5 ? 'clear Act 3 to unlock it.' : `complete Act ${sel.chapter - 1} to unlock it.`, actOpen(sel.chapter)) : null,
        sel.chapter === ACT4 ? h('p', { class: 'small' }, 'New for OpenCQ2: the Ashen Cult, with new monsters and a new boss, built from monster art the original never used. Still being balanced.') : null,
        sel.chapter === ACT5 ? h('p', { class: 'small' }, `An experiment: the Silver Order wind up every attack and mark the tiles it will hit. Yellow: Parry (Q). Blue: Absorb (E). Red: get out of the way. Purple follows you: guard. Build ${ACT5_BUILD}.`) : null,
        // Act 5 (experimental): which rules to try
        sel.chapter === ACT5 ? h('div', { class: 'a5modes' }, ...ACT5_MODES.map(([id, label, text]) => h('label', { class: 'a5mode' + (sel.a5mode === id ? ' on' : '') },
          h('input', { type: 'radio', name: 'a5mode', checked: sel.a5mode === id ? true : null, onchange: () => { sel.a5mode = id; render(); } }),
          ' ', h('b', {}, label), h('span', { class: 'small' }, ' ' + text)))) : null,
        sel.chapter === ACT5 && sel.a5mode === 'styles' ? h('p', { class: 'small' }, `As ${db.str(sel.classId, sel.classId)}: ${STYLE_TEXT[sel.classId] || ''}`) : null,
        h('div', { class: 'row' }, h('button', { class: 'chip random', onclick: randomHero }, '🎲 Random hero')),
        h('div', { class: 'classes' }, ...db.classes.map((c) => {
          const f = playerFrame(c.Sprite, sel.female, sel.skin, '');
          // ChapterSelectCharacter2: the hardest difficulty this class has
          // cleared the chosen act on, as its icon in the portrait's corner
          // (HighScoreSystem.getHighestDifficultyClear: the first record of the
          // highest difficulty). Ours: only clears made without a continue
          // count (the original counts any, and adds the continue icon to
          // one that used them)
          let best = null;
          if (clsOpen(c.ID)) for (const r of scores) if (r.finished && !r.tower && !(r.continues > 0) && r.chapter === sel.chapter && r.classId === c.ID && (!best || (r.difficulty || 0) > (best.difficulty || 0))) best = r;
          return h('button', { class: 'cls' + (sel.classId === c.ID ? ' on' : '') + (clsOpen(c.ID) ? '' : ' locked'), title: best ? `Cleared on ${DIFFICULTY[best.difficulty || 0].name} without continues` : '', onclick: () => { sel.classId = c.ID; render(); } },
            h('span', { class: 'cls-pic' }, h('img', { src: this.atlas.iconUrl('player', f, 48) }),
              best ? h('img', { class: 'cleared', alt: `Cleared on ${DIFFICULTY[best.difficulty || 0].name} without continues`, src: this.imgUrl(`menu_difficulty_${(best.difficulty || 0) + 1}_png`, 32) }) : null),
            h('span', {}, mark(clsOpen(c.ID), clsOwn(c.ID)) + db.str(c.ID, prettify(c.ID))));
        })),
        !clsOwn(sel.classId) ? (clsRow(sel.classId).MoraleUnlock === 1
          ? h('div', { class: 'row' }, lockNote(`it costs ${clsRow(sel.classId).Cost} morale.`, clsOpen(sel.classId)), h('button', { class: clsOpen(sel.classId) ? '' : 'big', disabled: meta.morale < clsRow(sel.classId).Cost, onclick: () => buy(sel.classId, clsRow(sel.classId).Cost) }, `Unlock (${clsRow(sel.classId).Cost})`))
          : lockNote(`collect blood samples from bosses with the Sample Vial to unlock it (${Math.min(5, meta.vials)}/5).`, clsOpen(sel.classId))) : null,
        h('p', { class: 'desc' }, db.descriptions.get(sel.classId) || ''),
        this.classStatLine(sel.classId, sel.difficulty),
        ...[0, 1].map((slot) => {
          const opts = db.perks.filter((r) => r.ClassID === sel.classId && String(r.Slot) === String(slot) && r.MoraleStatus !== 2);
          if (!opts.length) return null;
          const key = sel.classId + ':' + slot;
          const cur = sel.perkSel[key] || opts[0].ID;
          const row = opts.find((r) => r.ID === cur) || opts[0];
          return h('div', { class: 'perks' },
            h('div', { class: 'small' }, slot === 0 ? 'Trait' : 'Starting kit'),
            h('div', { class: 'row' }, ...opts.map((r) => h('button', { class: 'chip perk' + (r.ID === cur ? ' on' : '') + (perkOpen(r) ? '' : ' locked'), title: db.str(r.ID, r.ID), onclick: () => { sel.perkSel[key] = r.ID; render(); } }, h('img', { src: this.atlas.iconUrl('perks', r.Sprite, 28) })))),
            h('div', { class: 'small' }, h('b', {}, db.str(row.ID, prettify(row.ID))), ' · ', db.descriptions.get(row.ID) || ''),
            perkOwn(row) ? null : h('div', { class: 'row' }, lockNote(`it costs ${row.Cost} morale.`, perkOpen(row)), h('button', { disabled: meta.morale < row.Cost || !clsOwn(sel.classId), onclick: () => buy(row.ID, row.Cost) }, `Unlock (${row.Cost})`)));
        }),
        h('div', { class: 'row' },
          h('button', { class: 'chip' + (!sel.female ? ' on' : ''), onclick: () => { sel.female = false; render(); } }, 'Male'),
          h('button', { class: 'chip' + (sel.female ? ' on' : ''), onclick: () => { sel.female = true; render(); } }, 'Female'),
          ...[0, 1, 2, 3].map((s) => h('button', { class: 'chip skin' + (sel.skin === s ? ' on' : ''), onclick: () => { sel.skin = s; render(); } }, h('img', { src: this.atlas.iconUrl('player', playerFrame(sel.classId === 'FIGHTER' ? 'fighter' : (db.classes.find((c) => c.ID === sel.classId) || {}).Sprite, sel.female, s, ''), 32) }))),
        ),
        // the tower has one difficulty of its own
        sel.chapter === 4 ? h('p', { class: 'small' }, 'An endless climb: monsters grow stronger every twenty floors, and a boss guards the stairs every fourth.')
          : h('div', { class: 'row' }, ...DIFFICULTY.map((d, k) => {
            // ChapterSelectDifficulty: a tick on each difficulty this class has cleared here
            const won = getJson('highscores', []).some((r) => r.finished && !r.tower && r.chapter === sel.chapter && r.classId === sel.classId && (r.difficulty || 0) >= k);
            return h('button', { class: 'chip diff' + (sel.difficulty === k ? ' on' : '') + (won ? ' cleared' : ''), title: won ? 'Cleared' : '', onclick: () => { sel.difficulty = k; render(); } }, h('img', { src: this.imgUrl('menu_difficulty_' + (k + 1) + '_png', 32) }), d.name + (won ? ' ✓' : ''));
          })),
        h('div', { class: 'row' },
          h('button', { onclick: () => this.showTitle() }, 'Back'),
          h('button', { class: 'big', disabled: !ready, onclick: () => ready && this.startRun({ ...sel, perks: chosenPerks.map((r) => r.ID) }) }, ready ? 'Begin' : '🔒 Locked',
            // the one saved run this would replace, if any
            ready && replaces ? h('span', { class: 'btn-sub' }, sel.chapter === 4 ? `replaces your Tower run (floor ${replaces.levelIndex + 1})` : `replaces your ${actName(replaces.chapter)} run (level ${replaces.levelIndex + 1})`) : null),
        ),
      );
    };
    render();
    this.openOverlay(box, false);
  }

  classStatLine(classId, diff) {
    const rows = this.db.classStats.get(classId) || [];
    const st = rows.find((r) => r.Difficulty === diff) || rows[0];
    if (!st) return null;
    return h('div', { class: 'statline' },
      ...[['HP', st.HP], ['Atk', st.Attack], ['Def', st.Defense], ['Spd', st.Speed], ['Int', st.Intelligence], ['Fth', st.Faith], ['Sth', st.Stealth]].map(([k, v]) => h('span', {}, h('b', {}, k), ' ', v)));
  }

  startRun(sel) {
    // a fresh log, as when a run starts from the title (Restart used to keep
    // the last run's lines)
    this.logEl.innerHTML = '';
    const g = new Game(this.db);
    this.game = g;
    // kept for Restart (HighScoreState's UI_RESTART: the same hero again)
    g.startSel = { ...sel, perks: [...(sel.perks || [])] };
    // set first: the first floor's generation reads the challenge rank
    g.challengeRank = this.meta.highestRank;
    // Act 5 (experimental): the rules picked for it (before the first level
    // is made: Classic gives its fighters spells as they're spawned)
    g.a5Mode = sel.chapter === ACT5 ? sel.a5mode || 'tiles' : null;
    g.newRun(sel);
    g.attachMeta(this.meta);
    g.metaRunStart();
    g.state = 'ready';
    this.afterLoad();
  }

  // Two runs are kept side by side: the acts' and the Tower's, each with its
  // own Continue, so starting or dropping one leaves the other alone (ours: the
  // original keeps one).
  saveSlot(g = this.game) {
    return g && (g.isTower || g.chapter === 4) ? 'saveTower' : 'save';
  }

  continueRun(save, continued = false) {
    const g = new Game(this.db);
    this.game = g;
    try {
      if (save.v === 2 && save.full) {
        g.loadState(save.full);
        Actor.world = g;
        let maxId = 0;
        for (const a of [g.player, g.dog, ...g.mobs]) if (a && a.id > maxId) maxId = a.id;
        bumpActorIds(maxId);
        g.sellRefusedGear();
      } else g.restore(save);
    } catch (e) {
      console.error(e);
      setJson(this.saveSlot(save), undefined);
      this.showTitle();
      return;
    }
    // (Act 5: saved in a lost turn, it's still lost)
    g.state = g.isAct5 && g.isAct5() && g.player.a5Stagger && g.player.ap >= 60 ? 'stunned' : 'ready';
    g.attachMeta(this.meta);
    // going back after a death counts as a continue, which costs score
    if (continued) g.continueCount = (g.continueCount || 0) + 1;
    this.afterLoad();
    // CqLevel.resumeMusic on a loaded level: its own music (or the boss's, once
    // a boss has made its entrance), not the title screen's
    this.levelMusic();
  }

  levelMusic() {
    const g = this.game;
    if (g && this.audio) this.audio.playMusic(g.bossMusic || g.plotRow.Music || 'MainThemeOne');
  }

  // CqTutorial: three hints, each shown once (Options can bring them back).
  // Combat when a monster first comes into view, then items when the coast
  // is clear, and low health at half health or less.
  updateHints() {
    const g = this.game;
    if (!g || g.state !== 'ready' || !getJson('hints', true)) return this.dismissHint(null);
    const seen = getJson('hintsSeen', {});
    const p = g.player;
    const T = (id, fb) => this.db.str(id, fb).replace(/\\n/g, ' ');
    if (this.hint) {
      const hn = this.hint;
      const low = p.hp + p.buff('life') <= 0.5 * (p.maxHp + p.buff('life'));
      if (hn.id === 'health' && !low) this.dismissHint('health');
      else if (hn.id === 'combat' && (g.playerAttacks || 0) > hn.attacks) this.dismissHint('combat');
      else if (hn.id === 'items' && g.turns - hn.turn > 30) this.dismissHint('items');
      return;
    }
    const low = p.hp + p.buff('life') <= 0.5 * (p.maxHp + p.buff('life'));
    const foes = g.mobs.some((m) => m.alive && m.faction === 'monster' && g.visible(m.x, m.y) && m.revealed !== false);
    if (low && !seen.health) this.showHint('health', T('TUT_HEALTH1', 'Low Health'), T('TUT_HEALTH2', 'Use a health potion or reach the exit to recover health.'), 'hp');
    else if (foes && !seen.combat) this.showHint('combat', T('TUT_COMBAT1', 'Combat'), T('TUT_COMBAT2', 'Run into enemies to attack.') + ' ' + T('TUT_COMBAT3', 'Time your skills wisely - they are slow to recharge.'), 'spells');
    else if (!foes && seen.combat && !seen.items && p.belt.some(Boolean)) this.showHint('items', '', T('TUT_ITEMS1', 'These items are rare but powerful. Use them well!'), 'belt');
  }

  showHint(id, head, text, at) {
    const seen = getJson('hintsSeen', {});
    seen[id] = true;
    setJson('hintsSeen', seen);
    const arrow = h('span', { class: 'arrow' }, at === 'hp' ? '▲' : '▼');
    const el = h('div', { class: 'hint at-' + at, onclick: () => this.dismissHint(id) }, at === 'hp' ? arrow : null, head ? h('b', {}, head) : null, h('span', {}, text), at === 'hp' ? null : arrow);
    // the health hint leads the notice column, pointing up at the bar; the
    // others sit above the action bars and lift the message log over them
    if (at === 'hp') this.noticeBox().prepend(el);
    else {
      this.root.append(el);
      requestAnimationFrame(() => {
        if (el.isConnected) this.logEl.style.bottom = `calc(var(--hud-h) + var(--safe-bottom) + ${el.offsetHeight + 8}px)`;
      });
    }
    this.hint = { id, el, turn: this.game.turns, attacks: this.game.playerAttacks || 0 };
  }

  dismissHint(id) {
    if (!this.hint || (id && this.hint.id !== id)) return;
    const el = this.hint.el;
    el.classList.add('gone');
    setTimeout(() => el.remove(), 600);
    this.logEl.style.bottom = '';
    this.hint = null;
  }

  // Restart: the same class, act, traits and look again (if still unlocked)
  restartRun(g) {
    this.closeOverlay();
    this.startRun({ ...g.startSel, perks: [...g.startSel.perks] });
  }

  // Share: the run's score, with a link to the game, through the phone's
  // share sheet, or the clipboard. Takes a high score record or its date
  // (what recordHighScore hands back).
  shareScore(rec) {
    if (rec && typeof rec !== 'object') rec = getJson('highscores', []).find((r) => r.date === rec);
    if (!rec) return;
    const total = scoreOf(rec).total;
    const where = rec.tower ? `on floor ${rec.area} of the Tower` : rec.finished ? `clearing ${actName(rec.chapter)}` : `in ${actName(rec.chapter)}, level ${rec.area}`;
    const text = `I scored ${total} in Cardinal Quest II as a level ${rec.level} ${this.db.str(rec.classId, rec.classId)}, ${where}.`;
    const url = GAME_URL;
    if (navigator.share) navigator.share({ title: 'Cardinal Quest II', text, url }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(`${text} ${url}`).then(() => this.toast('Copied to the clipboard.'));
  }

  // Morale this run has earned (HighScoreState's tally): kills, gold,
  // perks, achievements, and the score's share once the run is recorded.
  moraleTable(g, recorded) {
    const r = g.metaRun;
    if (!r) return null;
    const row = (a, b) => h('tr', {}, h('td', {}, a), h('td', { class: 'num' }, b));
    const total = r.moraleEarnedKills + r.moraleEarnedGold + r.moraleEarnedPerk + r.moraleEarnedAchievements + (recorded ? r.moraleEarnedScore : 0);
    return h('table', { class: 'score morale' },
      row('Morale from kills', r.moraleEarnedKills),
      row('Morale from gold', r.moraleEarnedGold),
      r.moraleEarnedPerk ? row('Morale from your trait', r.moraleEarnedPerk) : null,
      r.moraleEarnedAchievements ? row('Morale from achievements', r.moraleEarnedAchievements) : null,
      recorded ? row('Morale for a new best score', r.moraleEarnedScore) : null,
      h('tr', { class: 'total' }, h('td', {}, recorded ? 'Morale earned' : 'Morale so far (kills and gold count when the run ends)'), h('td', { class: 'num' }, total)));
  }

  moraleBadge() {
    return h('span', { class: 'morale-badge', title: 'Morale' }, '✦ ', String(this.meta.morale));
  }

  // an achievement or rank, announced over play (the original's toaster).
  // NotificationOverlayState queues them and shows one at a time: each stays
  // 5.3 s, or 4.65 s when another is waiting; of several ranks reached at once
  // only the highest is shown, carrying the others' morale.
  showToast(t) {
    this.toastQueue = this.toastQueue || [];
    this.toastQueue.push(t);
    if (!this.toastBusy) this.nextToast();
  }

  // keep the notice column just under the top HUD and the boss bar, whatever
  // their height on this screen
  placeNotices() {
    if (!this.notices || !this.hudTop) return;
    requestAnimationFrame(() => {
      // under the portrait and bars (and boss bar), beside the button column
      const R = this.root.getBoundingClientRect();
      const btns = this.hudTop.querySelector('.topbtns');
      let bottom = 0;
      for (const el of this.hudTop.children) if (el !== btns) bottom = Math.max(bottom, el.getBoundingClientRect().bottom);
      const right = btns ? btns.getBoundingClientRect().left - R.left - 8 : R.width - 8;
      const width = Math.max(160, right - 8);
      Object.assign(this.notices.style, { top: `${Math.round(bottom - R.top + 6)}px`, left: `${Math.round(8 + width / 2)}px`, maxWidth: `${Math.round(width)}px` });
    });
  }

  noticeBox() {
    if (this.notices && this.notices.isConnected) return this.notices;
    // outside play (menus), a column of its own over the screen
    if (!this.menuNotices || !this.menuNotices.isConnected) {
      this.menuNotices = h('div', { class: 'notices menu' });
      this.root.append(this.menuNotices);
    }
    return this.menuNotices;
  }

  nextToast() {
    // in play, a toast waits while a panel is open and shows once it closes,
    // rather than slide in behind it
    if (this.game && this.overlayOpen && this.toastQueue.length) {
      this.toastBusy = true;
      setTimeout(() => this.nextToast(), 300);
      return;
    }
    const t = this.toastQueue.shift();
    if (!t) {
      this.toastBusy = false;
      return;
    }
    this.toastBusy = true;
    if (t.kind === 'rank' && this.meta && t.rank !== this.meta.highestRank) {
      this.storedRankMorale = (this.storedRankMorale || 0) + (t.morale || 0);
      this.nextToast();
      return;
    }
    let morale = t.morale || 0;
    if (t.kind === 'rank') {
      morale += this.storedRankMorale || 0;
      this.storedRankMorale = 0;
    }
    const name = this.db.str(t.id, t.id);
    const text = (t.kind === 'rank' ? `Rank reached: ${t.rank}. ` : 'Achievement: ') + name + (morale ? ` (+${morale} morale)` : '');
    if (this.game && this.addNote) this.addNote(text);
    // the name and its brief line, without a sound; a rank (the original's
    // unlock box) chimes with MenuClear
    const brief = t.kind === 'achievement' ? this.db.descriptions.get(t.id + '_BRF') : null;
    const el = h('div', { class: 'toast gone' }, t.kind === 'achievement' ? h('img', { src: this.achIconUrl(t.sprite) }) : null, h('div', {}, h('div', {}, text), brief ? h('div', { class: 'small' }, brief) : null));
    const box = this.noticeBox();
    // on the menus (themselves panels) the toast takes the top of the screen
    // and the panel moves down out of its way until it has gone
    const menu = !this.game;
    if (menu) {
      box.classList.add('above');
      Object.assign(box.style, { top: 'calc(8px + var(--safe-top))', left: '50%', maxWidth: '92vw' });
    }
    box.append(el);
    if (menu) requestAnimationFrame(() => {
      if (el.isConnected && !this.game) this.overlay.style.paddingTop = `${Math.round(el.getBoundingClientRect().bottom + 20)}px`;
    });
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('gone')));
    if (t.kind !== 'achievement') this.audio && this.audio.sfx('menu_clear', 0.85);
    const end = () => {
      el.classList.add('gone');
      if (menu) this.overlay.style.paddingTop = '';
      setTimeout(() => {
        el.remove();
        box.classList.remove('above');
        this.nextToast();
      }, 650);
    };
    setTimeout(() => {
      if (this.toastQueue.length) end();
      else setTimeout(end, 650);
    }, 4000);
  }

  // a whole image from the SWF, scaled up crisply, as a data URL
  // GameUI.flashAnkh and decayAnkh: a white ankh flashes in over 0.1 s,
  // the ankh shows through as the white fades (0.3 s), and from 0.9 s it
  // fades out over 0.6 s. Sized as the original: the art scaled by the
  // screen against 320 by 480, 45% of the way down the free space.
  // CqPlayer.deathEffectComplete and resurrect: your death spin plays where
  // you fell (1 s), then the Ankh flashes, and a second later you slide to
  // where you rise. The view stays on the spot (and on what you could see
  // from it) until then, and nothing can be done meanwhile.
  ankhRevival(e) {
    const g = this.game, m = g.map, p = g.player;
    const live = { vis: m.vis, light: m.light };
    if (e.vis) m.vis = e.vis;
    if (e.light) m.light = e.light;
    this.cutscene = true;
    this.renderer.revive = { x: e.from[0], y: e.from[1], t0: performance.now() };
    setTimeout(() => this.game === g && this.flashAnkh(), 1000);
    setTimeout(() => {
      if (this.game !== g) return;
      m.vis = live.vis;
      m.light = live.light;
      g.updateFov();
      this.renderer.revive = null;
      this.renderer.slideFrom(p, e.from[0], e.from[1]);
      this.cutscene = false;
      this.updateHud();
    }, 2000);
  }

  flashAnkh() {
    const img = this.atlas.images.giant_ankh_png;
    if (!img) return;
    const R = this.root.getBoundingClientRect();
    const sc = Math.min(R.height / 480, R.width / 320);
    const w = Math.round(img.width * sc), ht = Math.round(img.height * sc);
    if (!this.ankhUrl) {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      this.ankhUrl = c.toDataURL();
    }
    const src = this.ankhUrl;
    const box = h('div', { class: 'ankhflash', style: `left:${Math.round((R.width - w) / 2)}px;top:${Math.round(0.45 * (R.height - ht))}px;width:${w}px;height:${ht}px` },
      h('img', { class: 'ankh', src }), h('img', { class: 'glow', src }));
    this.root.append(box);
    setTimeout(() => box.remove(), 1700);
  }

  imgUrl(name, size) {
    this.imgUrls = this.imgUrls || new Map();
    const key = name + '@' + size;
    if (this.imgUrls.has(key)) return this.imgUrls.get(key);
    const img = this.atlas.images[name];
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    if (img) x.drawImage(img, 0, 0, size, size);
    const url = c.toDataURL();
    this.imgUrls.set(key, url);
    return url;
  }

  // a 16px icon from the achievements sheet
  achIconUrl(i) {
    this.achIcons = this.achIcons || new Map();
    if (this.achIcons.has(i)) return this.achIcons.get(i);
    const img = this.atlas.images.achievements_icons_png;
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    if (img) x.drawImage(img, (i % 10) * 16, Math.floor(i / 10) * 16, 16, 16, 0, 0, 32, 32);
    const url = c.toDataURL();
    this.achIcons.set(i, url);
    return url;
  }

  // Achievements, by challenge rank, with progress where there is any
  showAchievements() {
    const meta = this.meta, db = this.db;
    const byRank = new Map();
    for (const a of meta.achs) if (a.rank > 0) {
      if (!byRank.has(a.rank)) byRank.set(a.rank, []);
      byRank.get(a.rank).push(a);
    }
    const ranks = [...byRank.keys()].sort((a, b) => a - b);
    const box = h('div', { class: 'panel achievements' },
      h('div', { class: 'row spread' }, h('h2', {}, 'Achievements'), this.moraleBadge()),
      h('p', { class: 'small' }, `${meta.countAchievements()} earned (${meta.achievementPercentage()}%). Rank: ${meta.highestRank ? db.str('RANK' + meta.highestRank, 'Rank ' + meta.highestRank) : 'none yet'}.`),
      h('div', { class: 'achlist' }, ...ranks.map((r) => {
        const R = meta.ranks[r - 1];
        const blocked = r > 1 && !meta.ranks[r - 2].passed;
        return h('div', { class: 'rank' + (R.passed ? ' passed' : '') + (blocked ? ' blocked' : '') },
          h('div', { class: 'rankhead' }, h('b', {}, `${r}. ${db.str('RANK' + r, 'Rank ' + r)}`), R.special ? ' (special)' : '', ` · ${R.row.Morale} morale`, R.passed ? ' ✓' : blocked ? ' · earn two from the rank above first' : ''),
          ...byRank.get(r).map((a) => {
            const thr = meta.achievementThreshold(a);
            // AchievementsState: an unfinished one shows its progress; the score
            // ones (ProgressType 2) your best score, the speedruns (3) your best
            // time (kept as 36000 less the seconds), the rest a count
            let prog = '';
            if (!a.cleared) {
              const pt = a.row.ProgressType;
              const best = meta.achievementProgress(a, true);
              if (pt === 2) prog = ` (Best: ${best.toLocaleString('en-US')})`;
              else if (pt === 3) {
                const secs = 36000 - best;
                prog = ` (Best: ${best <= 0 ? '--:--' : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`})`;
              } else if (thr > 1) prog = ` (${meta.achievementProgress(a)}/${thr})`;
            }
            return h('div', { class: 'ach' + (a.cleared ? ' done' : '') },
              h('img', { src: this.achIconUrl(a.row.SpriteIndex) }),
              h('div', {}, h('div', {}, h('b', {}, db.str(a.id, a.id)), a.morale ? ` · ${a.morale}` : ''), h('div', { class: 'small' }, (db.descriptions.get(a.id) || '') + prog)));
          }));
      })),
      h('button', { class: 'big', onclick: () => this.showTitle() }, 'Title screen'));
    this.openOverlay(box, false);
  }

  // the switches for what is unlocked
  showUnlockSettings() {
    const meta = this.meta;
    const box = h('div', { class: 'panel' },
      h('h2', {}, 'Unlocks'),
      h('p', {}, `As in the original, acts and the Tower open through achievements, classes and traits are bought with morale, and the Alchemist needs five blood samples. You have ${meta.morale} morale.`),
      h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked: meta.unlockAll, onchange: (e) => { meta.setUnlockAll(e.target.checked); this.showUnlockSettings(); } }), ' Unlock everything (acts, the Tower, every class and trait)'),
      h('p', { class: 'small' }, 'This only opens things up to play. Your own progress keeps counting underneath: achievements, ranks, morale, blood samples and what you buy. Turn it off and everything is exactly where your own play has taken it. The same switch is on the New adventure screen.'),
      h('button', { onclick: () => { if (confirm('Relock everything you have bought? The morale you spent comes back; what achievements unlocked stays open.')) { meta.relockAll(); this.showUnlockSettings(); } } }, 'Relock everything'),
      h('button', { class: 'big', onclick: () => this.showTitle() }, 'Done'));
    this.openOverlay(box, false);
  }

  // The game over screen's Continue (the original's ContinueState.continueGame)
  // ContinueState.getContinueCost: by difficulty, half again for each continue
  // Free for now (FREE_CONTINUES); the original's cost is kept below.
  continueCost(g) {
    if (FREE_CONTINUES) return 0;
    return Math.floor([2000, 3500, 5000][g.difficulty || 0] * (1 + 0.5 * (g.continueCount || 0)));
  }

  doContinue() {
    const g = this.game;
    const cost = this.continueCost(g);
    if (this.meta.morale < cost) return;
    this.meta.payMorale(cost);
    g.useContinue();
    // GameUI.showUI: the HUD comes back
    this.hudTop.style.visibility = this.hudBottom.style.visibility = this.pad.style.visibility = '';
    this.afterLoad();
    this.levelMusic();
    this.savedTurn = -1;
    g.saveCheckpoint();
    this.flushEvents();
  }

  // HighScoreSystem.addRecord: kept per act, best first. Returns the new
  // record's date, which marks it in the list.
  recordHighScore(g, finished) {
    if (g.scoreRecorded) return g.scoreRecorded;
    const rec = g.scoreRecord(finished);
    const list = getJson('highscores', []);
    // morale for beating your best score here (HighScoreSystem.getBestActScore)
    const key = (r) => (r.tower ? 4 : r.chapter);
    const best = list.filter((r) => key(r) === key(rec)).reduce((m, r) => Math.max(m, scoreOf(r).total), 0);
    g.metaRecordRun(rec, scoreOf(rec).total, best);
    list.push(rec);
    list.sort((a, b) => scoreOf(b).total - scoreOf(a).total);
    setJson('highscores', list);
    g.scoreRecorded = rec.date;
    return rec.date;
  }

  // HighScoreState: one tab per act and one for the Tower
  showHighScores(latest = null, tab = null) {
    // HighScoreState: the menu theme comes up with the list (after a run's
    // silence; from the title it is already playing)
    this.audio && this.audio.playMusic('MenuTheme');
    const list = getJson('highscores', []);
    const key = (r) => (r.tower ? 4 : r.chapter);
    if (tab == null) {
      const mine = latest && list.find((r) => r.date === latest);
      tab = mine ? key(mine) : 1;
    }
    const rows = list.filter((r) => key(r) === tab);
    const fmt = (t) => `${Math.floor(t / 6 / 60)}:${String(Math.floor(t / 6) % 60).padStart(2, '0')}`;
    const icon = (sheet, name, px = 20) => (name != null && name !== '' ? h('img', { src: this.atlas.iconUrl(sheet, name, px) }) : null);
    const box = h('div', { class: 'panel hiscores' },
      h('h2', {}, 'High scores'),
      h('div', { class: 'row tabs' }, ...[1, 2, 3, ACT4, ACT5, 4].map((t) => h('button', { class: 'chip' + (t === tab ? ' on' : ''), onclick: () => this.showHighScores(latest, t) }, t === 4 ? 'The Tower' : t === ACT4 ? 'Act 4β' : t === ACT5 ? 'Act 5x' : 'Act ' + t))),
      rows.length ? h('p', { class: 'sub hs-tip' }, 'Tap a score to share it.') : null,
      rows.length ? h('ol', { class: 'hs' }, ...rows.map((r, i) => {
        const where = r.finished ? 'Cleared Act' : `${r.explore}% of ${r.tower ? 'Twr' : r.chapter === ACT4 ? '4β' : r.chapter === ACT5 ? '5x' : r.chapter}-${r.area}`;
        const cause = r.finished ? '' : r.cause === 'Alive' ? 'Alive' : 'Killed by';
        // any score can be shared by tapping it
        return h('li', { class: r.date === latest ? 'latest' : '', onclick: () => this.shareScore(r) },
          h('div', { class: 'hs-top' },
            h('span', { class: 'rank' }, `${i + 1}.`),
            icon('player', playerFrame(r.sprite, r.female, r.skin, ''), 36),
            h('div', { class: 'hs-who' },
              h('div', {}, h('b', {}, this.db.str(r.classId, r.classId)), ` lv ${r.level} · ${(DIFFICULTY[r.difficulty] || {}).name || ''}`, ...r.perks.map((x) => icon('perks', x, 16))),
              h('div', { class: 'hs-score' }, `${scoreOf(r).total} pts`))),
          h('div', { class: 'hs-line' }, `${where} · ${r.kills} kills · ${r.gold}g · ${fmt(r.ticks)}${r.continues ? ` · ${r.continues} continue${r.continues > 1 ? 's' : ''}` : ''}`),
          cause ? h('div', { class: 'hs-line' }, cause, r.killerName ? ' ' : '', r.killerName ? h('span', { class: 'gold' }, r.killerName) : '', r.killerSprite ? icon('monsters', r.killerSprite, 20) : null) : null,
          h('div', { class: 'hs-icons' }, ...r.spells.map((x) => icon('spells', x)), ...r.items.map((x) => icon('items', x))));
      })) : h('p', { class: 'sub' }, 'No scores yet.'),
      h('div', { class: 'row' },
        latest && list.find((r) => r.date === latest) ? h('button', { onclick: () => this.shareScore(list.find((r) => r.date === latest)) }, this.db.str('UI_SHARE', 'Share')) : null,
        latest && this.game && this.game.startSel ? h('button', { onclick: () => this.restartRun(this.game) }, this.db.str('UI_RESTART', 'Restart')) : null),
      h('button', { class: 'big', onclick: () => this.showTitle() }, 'Title screen'));
    this.openOverlay(box, false);
    const mark = box.querySelector('li.latest');
    if (mark) mark.scrollIntoView({ block: 'center' });
  }

  // The score and how it was made (HighScoreRecord.calcScore).
  scoreTable(g, finished) {
    const s = g.scoreParts(finished);
    const p = g.player;
    const row = (a, b) => h('tr', {}, h('td', {}, a), h('td', { class: 'num' }, b));
    const diffMult = 1 + 0.5 * (g.difficulty || 0);
    const contMult = Math.pow(0.9, g.continueCount || 0);
    const mins = Math.floor(s.time / 6 / 60), secs = Math.floor(s.time / 6) % 60;
    return h('div', {},
      h('p', {}, `${p.name}, level ${p.level}, ${finished ? 'finished' : 'fell on'} ${g.levelTitle()} after ${g.turns} turns.`),
      h('table', { class: 'score' },
        row(`${s.areas} area${s.areas === 1 ? '' : 's'} cleared`, 5000 * s.areas),
        finished ? row('Act complete', 10000) : row(`${s.explore}% of this area seen`, 50 * s.explore),
        row(`${g.killCount || 0} kills`, s.kills),
        row(`${p.gold} gold`, s.gold),
        row(`Time (${mins}:${String(secs).padStart(2, '0')})`, -s.time),
        row(`Difficulty: ${g.isTower ? 'Tower' : (DIFFICULTY[g.difficulty || 0] || {}).name || ''}`, '×' + diffMult.toFixed(1)),
        g.continueCount ? row(`${g.continueCount} continue${g.continueCount > 1 ? 's' : ''}`, '×' + contMult.toFixed(2)) : null,
        h('tr', { class: 'total' }, h('td', {}, 'Score'), h('td', { class: 'num' }, s.total + ' pts'))));
  }


  // The whole game is saved after every action, so closing the page or
  // switching apps never loses progress.
  autosave(now = false) {
    clearTimeout(this.saveTimer);
    const run = () => {
      const g = this.game;
      if (!g || !g.player || !g.player.alive || g.won || g.state === 'over' || g.state === 'dead') return;
      // Act 5 (experimental): never while you're stunned, so leaving then
      // brings you back to the move before it, for another go (Shawn)
      if (g.state === 'stunned') return;
      try {
        setJson(this.saveSlot(g), { v: 2, chapter: g.chapter, isTower: !!g.isTower, levelIndex: g.levelIndex, a5Mode: g.a5Mode || null, player: { classId: g.player.classId, level: g.player.level }, full: g.saveState() });
      } catch (e) {
        console.error('save failed', e);
      }
    };
    if (now) run();
    else this.saveTimer = setTimeout(run, 120);
  }

  afterLoad() {
    this.closeOverlay();
    // a new run, a load or a continue: the HUD and the pad come back (a death
    // or a won act hides them, and a run started after one used to begin
    // without them), and no cutscene is left over
    this.hudTop.style.visibility = this.hudBottom.style.visibility = this.pad.style.visibility = '';
    this.cutscene = false;
    this.renderer.camFocus = null;
    this.renderer.clearFloats();
    this.snapCam = true;
    this.flushEvents();
    this.updateHud();
  }

  // ---------- overlays ----------
  openOverlay(content, closable = true) {
    this.overlay.innerHTML = '';
    this.overlay.append(content);
    this.overlay.classList.remove('hidden');
    this.overlay.onclick = closable ? (e) => { if (e.target === this.overlay) this.closeOverlay(); } : null;
  }
  closeOverlay() {
    if (this.game && this.game.state === 'ready') this.autosave();
    // the Hero and Talents magnifiers are off again next time (moving between
    // a detail and its tab replaces the panel without closing it)
    this.equipInspect = false;
    this.talentInspect = false;
    this.overlay.classList.add('hidden');
    this.overlay.innerHTML = '';
    if (this.game && this.game.prompt && this.game.prompt.type === 'shop') this.game.prompt = null;
  }
  get overlayOpen() {
    return !this.overlay.classList.contains('hidden');
  }

  // the numbers behind a special gear effect, as the game applies it
  // What a bleeding or poisoning strike does once it takes, in numbers, as
  // attack() applies it (a timer of 6 x (1 / speed + 5 to 10) ticks for
  // bleeding, 6 to 12 for poison, run down by 60 / speed each of the
  // victim's turns) and ongoing() bites: bleeding 0, 1 or 2 a turn (a third
  // each), poison 1 on half of its turns. Given for a speed 10 monster.
  strikeNumbers(k) {
    const rule = { bleedStrike: [5, 5, 1, 'Bleeding: 0, 1 or 2 damage on each of the victim\'s turns', 'bleed'], poisonStrike: [6, 6, 0.5, 'Poison: 1 damage on about half of the victim\'s turns', 'poisoning'] }[k];
    if (!rule) return '';
    const [lo, span, perTurn, what, noun] = rule;
    const e = effectiveSpeed(10);
    const turns = (r) => Math.max(0, Math.ceil(Math.floor(6 * (1 / e + lo + span * r)) / (60 / e) - 1e-9) - 1);
    let sum = 0;
    const N = 400;
    for (let i = 0; i < N; i++) sum += turns((i + 0.5) / N);
    const total = Math.round((perTurn * sum) / N);
    return `${what}, for ${turns(0)} to ${turns(0.999)} turns: about ${total} in all to a speed 10 monster. A new ${noun} replaces the old.`;
  }

  gearFlagNumbers(k) {
    switch (k) {
      case 'darkRosary': return 'Drains 1 health on 17% of your turns; at 1 health it shatters instead';
      case 'magic_cloak': return 'Invisible for about 7 to 10 turns each time';
      case 'block_sparks': return 'Each spark deals 1-3 damage to a creature near the blow: 67% chance beside it, 50% at 2 tiles, 25% at 3, none farther';
      case 'wrathsong': return 'Each kill adds +1 damage (stacking) for up to 30 turns; every 2 stacks cost 1 stealth';
    }
    return '';
  }

  // What wearing a piece of gear would do for you, in numbers: it's put on
  // for a moment, every figure is read, and it comes off again. Attack and
  // defense are measured against the monsters on this level. Each line is
  // [text, better?] (null when it's neither).
  swapEffectLines(it) {
    const g = this.game;
    const p = g && g.player;
    if (!p || !it || it.kind !== 'equip' || !it.slot) return [];
    const read = () => {
      const [lo, hi] = g.weaponDamageRange(p);
      const o = { lo, hi, hp: p.totalMaxHp, crit: p.buff('criticalHit') };
      for (const k of ['stealth', 'attack', 'defense', 'speed', 'spellResist', 'intelligence', 'faith']) o[k] = p.stat(k);
      // a Classicist's pool: its size and refill grow with Intellect
      if (p.buff('classicist') > 0) {
        o.mpMax = g.manaShown(p)[1];
        o.mpRegen = g.manaRegenShown(p);
      }
      o.other = {};
      return o;
    };
    const keys = new Set([...Object.keys(it.buffs || {}), ...Object.keys((p.equip[it.slot] || {}).buffs || {})]);
    const before = read();
    for (const k of keys) before.other[k] = p.buff(k);
    const old = p.equip[it.slot];
    p.equip[it.slot] = it;
    let after;
    try {
      after = read();
      for (const k of keys) after.other[k] = p.buff(k);
    } finally {
      p.equip[it.slot] = old;
    }
    const out = [];
    const pc = (x) => `${Math.round(x)}%`;
    // the monsters still here, or once they're all dead, the ones the level
    // started with (as they were then)
    const alive = g.statFoes();
    const foes = alive.length ? alive.map((m) => ({ name: m.name, attack: m.stat('attack'), defense: m.stat('defense'), speed: m.stat('speed'), summoned: !!m.summoned })) : g.levelFoes || [];
    const median = (xs) => {
      if (!xs.length) return null;
      const v = xs.slice().sort((a, b) => a - b);
      return v[Math.floor(v.length / 2)];
    };
    // and failing those (a game saved before we kept them), the original's
    // reference monster for this depth, as the Hero tab's readouts use
    const ref = g.isTower ? Math.round(7 + 0.4 * g.refLevel() + 3.3 * g.enemyTier()) : 7 + g.refLevel();
    const D = median(foes.map((m) => m.defense)) ?? ref;
    const A = median(foes.map((m) => m.attack)) ?? ref;
    const vsWho = foes.length ? "this level's monsters" : 'a typical monster this deep';
    if (before.lo !== after.lo || before.hi !== after.hi)
      out.push([`Damage ${before.lo}-${before.hi} → ${after.lo}-${after.hi}`, after.lo + after.hi > before.lo + before.hi]);
    if (before.hp !== after.hp) out.push([`Max health ${before.hp} → ${after.hp}`, after.hp > before.hp]);
    if (before.attack !== after.attack || before.crit !== after.crit) {
      const h0 = hitChanceUi(before.attack, D), h1 = hitChanceUi(after.attack, D);
      const c0 = Math.max(0, critChance(before.attack, D) + before.crit), c1 = Math.max(0, critChance(after.attack, D) + after.crit);
      out.push([`Attack ${before.attack} → ${after.attack}: against ${vsWho} (defense ${D}) you hit ${pc(h0)} → ${pc(h1)} of the time and crit ${pc(c0)} → ${pc(c1)}`, h1 + c1 > h0 + c0]);
    }
    if (before.defense !== after.defense) {
      const h0 = hitChanceUi(A, before.defense), h1 = hitChanceUi(A, after.defense);
      out.push([`Defense ${before.defense} → ${after.defense}: ${vsWho} (attack ${A}) ${foes.length ? 'hit' : 'hits'} you ${pc(h0)} → ${pc(h1)} of the time`, h1 < h0]);
    }
    if (before.stealth !== after.stealth) {
      // CqMob.updateAwareness: each turn an unaware monster can see you
      // (with stealth above 0, one that hasn't begun to suspect you, at
      // awareness -1, must succeed twice in the turn: the chance squared)
      const n = (s) => 100 * Math.pow(0.78, s + 1);
      const n0 = (s) => (s > 0 ? 100 * Math.pow(0.78, 2 * (s + 1)) : n(s));
      const far = (s) => Math.max(1, 9 - s);
      out.push([`Stealth ${before.stealth} → ${after.stealth}: an unaware monster that can see you notices you on ${pc(n(before.stealth))} → ${pc(n(after.stealth))} of its turns (${pc(n0(before.stealth))} → ${pc(n0(after.stealth))} before it suspects anything), half as often from ${far(before.stealth)} → ${far(after.stealth)} tiles away or more`, after.stealth > before.stealth]);
    }
    if (before.speed !== after.speed) {
      // against the fastest monster here that moves (not merchants, summons,
      // traps or tentacles)
      let fast = null;
      for (const m of foes) if (!m.summoned && (!fast || m.speed > fast.speed)) fast = m;
      const vs = fast ? fast.speed : 10;
      const t = (v) => (10 * effectiveSpeed(v) / effectiveSpeed(vs)).toFixed(1).replace(/\.0$/, '');
      const who = fast ? `the fastest monster on this level (${fast.name}, speed ${vs})` : 'a speed 10 monster';
      out.push([`Speed ${before.speed} → ${after.speed}: you get ${t(before.speed)} → ${t(after.speed)} turns for every 10 that ${who} gets`, after.speed > before.speed]);
    }
    if (before.spellResist !== after.spellResist)
      out.push([`Spell resist ${before.spellResist} → ${after.spellResist}: you shrug off enemy spells ${pc(Math.max(0, resistChance(before.spellResist)))} → ${pc(Math.max(0, resistChance(after.spellResist)))} of the time`, after.spellResist > before.spellResist]);
    const rate = (v) => pc(100 * Math.pow(1.15, v - 10));
    if (before.intelligence !== after.intelligence) {
      // a Classicist's Magic skills run on MP, so Intellect sizes the pool and its refill instead
      const mp = (x) => (x < 1 ? x.toFixed(2).replace(/0$/, '') : x.toFixed(1));
      if (before.mpMax != null)
        out.push([`Intelligence ${before.intelligence} → ${after.intelligence}: max MP ${before.mpMax} → ${after.mpMax}, refilling about ${mp(before.mpRegen)} → ${mp(after.mpRegen)} a turn`, after.intelligence > before.intelligence]);
      else out.push([`Intelligence ${before.intelligence} → ${after.intelligence}: Magic skills charge at ${rate(before.intelligence)} → ${rate(after.intelligence)} of the normal rate`, after.intelligence > before.intelligence]);
    }
    if (before.faith !== after.faith) out.push([`Faith ${before.faith} → ${after.faith}: Holy skills charge at ${rate(before.faith)} → ${rate(after.faith)} of the normal rate`, after.faith > before.faith]);
    // everything else: the total, and what the stat does (descriptions.txt)
    const done = new Set(['stealth', 'attack', 'defense', 'speed', 'spellResist', 'intelligence', 'faith', 'life', 'lifeBoost', 'damage', 'minDamage', 'criticalHit', 'sneakWeapon', 'heavyWeapon']);
    for (const k of keys) {
      if (done.has(k)) continue;
      const b0 = before.other[k] || 0, b1 = after.other[k] || 0;
      if (b0 === b1) continue;
      // (some descriptions open with the stat's name in capitals, which
      // the line already gives: "BLEEDSTRIKE: Chance to ...")
      const desc = isFlagStat(k) ? '' : (this.db.descriptions.get(k) || '').replace(/^[A-Z_ ]+:\s*/, '');
      const name = isFlagStat(k) ? (this.db.descriptions.get(k) || this.statName(k)) : `${this.statName(k)} ${b0}${isPercentStat(k) ? '%' : ''} → ${b1}${isPercentStat(k) ? '%' : ''}`;
      const sn = b1 > 0 ? this.strikeNumbers(k) : '';
      out.push([(isFlagStat(k) ? (b1 > b0 ? 'Gain: ' : 'Lose: ') : '') + name + (desc ? `: ${desc}` : '') + (sn ? ' ' + sn : ''), b1 > b0]);
    }
    // light and heavy weapons
    for (const [k, gain, lose] of [['sneakWeapon', 'Light weapon: sneak attacks deal 2.5× damage instead of 1.5×', 'No longer a light weapon: sneak attacks deal 1.5× damage'], ['heavyWeapon', 'Heavy weapon: critical hits deal 2× damage instead of 1.5×', 'No longer a heavy weapon: critical hits deal 1.5× damage']]) {
      const b0 = before.other[k] || 0, b1 = after.other[k] || 0;
      if (b0 !== b1) out.push([b1 > b0 ? gain : lose, b1 > b0]);
    }
    return out;
  }

  // the swap lines as a block for a card
  swapEffectBlock(it) {
    const lines = this.swapEffectLines(it);
    if (!lines.length) return h('div', { class: 'swapfx' }, h('div', { class: 'swaphead' }, 'If you equip it: no change to your numbers'));
    return h('div', { class: 'swapfx' }, h('div', { class: 'swaphead' }, 'If you equip it:'),
      ...lines.map(([t, up]) => h('div', { class: 'swapline ' + (up === true ? 'up' : up === false ? 'down' : '') }, t)));
  }

  itemCard(it, compare, worn, explain = false) {
    const lines = [];
    if (it.kind === 'equip') {
      // the item's own words, as the original's item dialog shows them
      const desc = this.db.descriptions.get(it.id);
      if (desc) lines.push(h('i', { class: 'desc' }, desc));
      if (it.dmax > 0) lines.push(`Damage ${it.dmin}-${it.dmax}`);
      for (const [k, v] of Object.entries(it.buffs)) {
        // (the attack's multipliers: a sneak attack adds 0.5, or 1.5 with a
        // light weapon; a critical adds 0.5, or 1 with a heavy one)
        if (k === 'sneakWeapon') lines.push('Light weapon: sneak attacks deal 2.5× damage instead of 1.5×');
        else if (k === 'heavyWeapon') lines.push('Heavy weapon: critical hits deal 2× damage instead of 1.5×');
        // a special effect says what it does (descriptions.txt), not just its name
        else if (isFlagStat(k)) {
          lines.push(this.db.descriptions.get(k) || this.statName(k));
          const n = this.gearFlagNumbers(k);
          if (n) lines.push(h('span', { class: 'effect' }, n));
        }
        else {
          lines.push(`${v > 0 ? '+' : ''}${v}${isPercentStat(k) ? '%' : ''} ${this.statName(k)}`);
          const sn = v > 0 && this.strikeNumbers(k);
          if (sn) lines.push(h('span', { class: 'effect' }, sn));
        }
        // inspecting: what the stat does (descriptions.txt)
        const sd = explain && k !== 'sneakWeapon' && k !== 'heavyWeapon' && !isFlagStat(k) && this.db.descriptions.get(k);
        if (sd) lines.push(h('small', { class: 'statdesc' }, sd));
        // and what it means for you, as the original's item dialog
        // (considerShowingStat): your stat now, and with this item instead of
        // what you wear (or, for what you wear, without it)
        const g = this.game;
        if (explain && g && g.player && it.slot && this.statReadout(k, 0)) {
          const p = g.player, cur = this.statValue(k, false), on = p.equip[it.slot];
          const mine = on === it;
          const other = mine ? cur - v : cur - ((on && on.buffs[k]) || 0) + v;
          lines.push(h('div', { class: 'statfx' },
            h('div', { class: 'readout' }, h('span', { class: 'dull' }, 'Current stat: '), h('span', { class: 'val' }, String(cur))),
            ...this.readoutEls(this.statReadout(k, cur)),
            h('div', { class: 'readout' }, h('span', { class: 'dull' }, mine ? 'Without it: ' : 'With this item: '), h('span', { class: 'val' }, String(other))),
            ...this.readoutEls(this.statReadout(k, other))));
        }
      }
      // what changes if you swap: green for gains, red for losses
      if (worn) {
        const diff = [];
        const dd = (it.dmin || 0) + (it.dmax || 0) - (worn.dmin || 0) - (worn.dmax || 0);
        if (dd) diff.push([dd > 0, `${dd > 0 ? '+' : ''}${dd / 2} avg damage`]);
        for (const k of new Set([...Object.keys(it.buffs), ...Object.keys(worn.buffs)])) {
          if (isFlagStat(k) || k === 'sneakWeapon' || k === 'heavyWeapon') continue;
          const d = (it.buffs[k] || 0) - (worn.buffs[k] || 0);
          if (d) diff.push([d > 0, `${d > 0 ? '+' : ''}${d}${isPercentStat(k) ? '%' : ''} ${this.statName(k)}`]);
        }
        if (diff.length) lines.push(h('span', { class: 'diff' }, 'If swapped: ', ...diff.map(([up, t], i) => h('span', { style: `color:${up ? '#7dff7d' : '#ff7d7d'}` }, (i ? ', ' : '') + t))));
        else lines.push('Same as what you wear');
      }
    } else if (it.kind === 'potion' || it.kind === 'spell') {
      const d = this.db.descriptions.get(it.id);
      if (d) lines.push(d);
      if (it.kind === 'potion') lines.push(...this.itemEffectLines(it).map((l) => h('span', { class: 'effect' }, l)));
      if (it.kind === 'spell') lines.push(...[...this.spellDamageLines(it.id), ...this.spellEffectLines(it.spell)].map((l) => h('span', { class: 'effect' }, l)));
    }
    const sheet = it.kind === 'spell' ? 'spells' : 'items';
    return h('div', { class: 'card' + (it.legendary ? ' legendary' : '') },
      h('img', { src: this.atlas.iconUrl(sheet, it.sprite, 48) }),
      h('div', {}, h('div', { class: 'name' }, it.name + (it.count > 1 ? ` ×${it.count}` : ''), compare ? h('span', { class: 'tag' }, compare) : null), ...lines.map((l) => h('div', { class: 'line' }, l))));
  }

  // What a consumable does, in plain words, from the same numbers that using
  // it applies: damage, its special effect, and each buff with how long it
  // lasts (your item duration bonus included) and on whom.
  itemEffectLines(it) {
    const g = this.game;
    if (!g || !g.player || !it.row) return [];
    const p = g.player;
    const S = g.srcFromItem(it);
    const T = it.row.Target;
    const out = [];
    const turns = (ticks) => {
      const n = Math.max(1, Math.round(ticks / 6));
      return `${n} turn${n === 1 ? '' : 's'}`;
    };
    let dmg = g.spellDamageRange(it.id, p);
    if (!(dmg.start || dmg.end) && S.damageMax) dmg = { start: S.damageMin, end: S.damageMax };
    if (dmg.start || dmg.end) out.push(`${dmg.start}-${dmg.end} damage` + (S.targetsArea ? ' to everyone in the blast' : ''));
    const v = S.effectVal;
    const w = p.equip && p.equip.WEAPON, arm = p.equip && p.equip.ARMOR;
    switch (S.effect) {
      case 'heal': out.push(v >= 100 ? 'Restores all your health' : `Restores ${v}% of your health`); break;
      case 'recharge': {
        out.push(v === 1 ? 'Fully charges your Holy skills and restores 25% of your health' : 'Fully charges your Magic skills' + (p.buff('classicist') > 0 ? ' and refills your mana' : ''));
        // name them: Holy skills have a cyan border, Magic ones red
        const hit = p.spells.filter((sp) => sp && (v === 1 ? sp.holy : sp.unholy));
        if (!hit.length) out.push(`You have no ${v === 1 ? 'Holy' : 'Magic'} skills right now`);
        else {
          const low = hit.filter((sp) => sp.points < sp.required).map((sp) => `${sp.name} (${Math.floor((100 * sp.points) / sp.required)}%)`);
          const full = hit.filter((sp) => sp.points >= sp.required).map((sp) => sp.name);
          if (low.length) out.push('Refills ' + low.join(', '));
          if (full.length) out.push('Already full: ' + full.join(', '));
        }
        break;
      }
      case 'blink': out.push('Teleports you to a random spot on this level'); break;
      case 'summon': out.push(`Summons an Elemental to fight for you for ${turns(v)}`); break;
      case 'enchant_weapon':
        if (w && w.dmax) {
          const c = { ...w, buffs: { ...w.buffs } };
          g.buffWeaponDamage(c);
          out.push(`Your ${w.name}: ${w.dmin}-${w.dmax} becomes ${c.dmin}-${c.dmax} damage, for good`);
        } else out.push('Needs a weapon to sharpen');
        break;
      case 'enchant_armour': out.push(arm ? `Your ${arm.name} gains +1 defense, for good` : 'Needs armor to patch'); break;
      case 'reveal_loot': out.push('Shows where the treasure on this level lies'); break;
      case 'reveal_walls': out.push(v >= 50 ? 'Maps the walls of this level' : `Maps the walls within ${v} tiles`); break;
      case 'calm_enemies': out.push('Monsters that noticed you forget you, and any fear or paralysis on them ends'); break;
      case 'tome': {
        const c = p.classId;
        const st = c === 'FIGHTER' ? ['life', 'attack', 'speed', 'defense'] : c === 'WIZARD' || c === 'PALADIN' ? ['life', 'attack', 'defense', 'speed', 'faith', 'stealth', 'spellResist'] : c === 'ALCHEMIST' ? ['life', 'attack', 'defense', 'speed', 'intelligence', 'stealth'] : ['life', 'attack', 'defense', 'speed', 'intelligence', 'faith', 'stealth'];
        out.push('Permanently raises one of ' + st.map((k) => this.statName(k)).join(', ') + ` (${this.statName('life')} by 2, the rest by 1)` + (c === 'WIZARD' ? `; half the time also +1 ${this.statName('intelligence')}` : ''));
        break;
      }
      case 'spellbook': out.push("Teaches a random skill from another class: it lands at your feet"); break;
      case 'nova': out.push(`Right now: ${Math.max(0, p.hp + p.buff('life') - 1)} damage to everyone in sight, you included`); break;
      case 'renewal': out.push('Refunds all your talent points and grants experience toward your next level'); break;
      case 'drop_clone': out.push('Lands where it hits: pick it up to throw it again'); break;
    }
    // the buffs, for how long, on whom
    const FLAG = {
      invisible: 'Invisible', invincible: 'Immune to physical blows', spellReflect: 'Reflects magic back at its caster',
      freeze_time: 'Time stops for everyone but you', antivenom: 'Cures poison and wards it off', blind: 'Blinds the target',
      sleep: 'Puts the target to sleep', calm_enemy: 'Monsters stay calm unless attacked directly', metabolic: 'Doubles all your status effects',
    };
    const parts = [];
    let grows = false;
    for (const [b, val] of S.buffs) {
      if (b === 'kills_upgrade') grows = true;
      else if (FLAG[b]) parts.push(FLAG[b]);
      else if (b === 'poisonStrike') parts.push(`${val}% chance to poison with each hit`);
      else if (b === 'thorns') parts.push(`Melee attackers take ${val} damage`);
      else if (isFlagStat(b)) parts.push(this.statName(b));
      else parts.push(`${val > 0 ? '+' : ''}${val}${isPercentStat(b) ? '%' : ''} ${this.statName(b)}`);
    }
    if (parts.length) {
      const ticks = S.duration > 0 ? Math.round((S.duration * (100 + p.buff('effect_duration'))) / 100) : 0;
      out.push(parts.join(', ') + (ticks ? ` for ${turns(ticks)}` : '') + (grows ? ', growing by 1 with each kill' : '') + (T === 1 && !parts.some((x) => /target/.test(x)) ? ' (on the target)' : ''));
    }
    // how it's used
    if (T === 1) out.push('Throw at a creature you can see');
    else if (T === 4) out.push('Use on a creature next to you');
    else if (T === 6) out.push('Throw at a spot you can see');
    if (T !== 7 && p.buff('energize') > 0) out.push(`Also heals you ${p.buff('energize')} (Energize)`);
    return out;
  }

  // a stat's name: the original's own string when it has one (lower case,
  // as "attack" or "dodge chance"), else its id in words the same way
  statName(k) {
    const s = this.db.strings.get(k);
    return s || prettify(k).toLowerCase();
  }

  showItemPrompt() {
    const g = this.game;
    const pr = g.prompt;
    const it = pr.item;
    const p = g.player;
    const done = () => {
      this.closeOverlay();
      this.updateHud();
      this.flushEvents();
      if (pr.back === 'talents' && !this.overlayOpen) this.showCharacter('talents');
    };
    const sellPrice = g.monetaryValue(it);
    const box = h('div', { class: 'panel prompt' });
    put(box, h('h3', {}, it.kind === 'spell' ? 'New spell' : it.kind === 'potion' ? 'Belt is full' : 'Found ' + this.slotName(it.slot)), this.itemCard(it, 'new'));
    if (it.kind === 'equip') {
      const old = p.equip[it.slot];
      if (old) put(box, this.itemCard(old, 'worn'));
      put(box, this.swapEffectBlock(it));
      put(box, h('div', { class: 'row' },
        h('button', { class: 'big guard', onclick: () => { g.resolveItem('take'); done(); } }, p.equip[it.slot] ? `Equip (sell old for ${g.monetaryValue(p.equip[it.slot])}g)` : 'Equip'),
        h('button', { onclick: () => { g.prompt = null; done(); } }, 'Leave'),
        h('button', { class: 'guard', onclick: () => { g.resolveItem('sell'); done(); } }, `Sell +${sellPrice}g`)));
    } else {
      const list = it.kind === 'spell' ? p.spells : p.belt;
      put(box, h('p', {}, 'Replace which slot?'));
      put(box, h('div', { class: 'slots' }, ...list.map((s, k) => {
        const locked = s && s.locked;
        return h('button', { class: 'slot guard', disabled: locked ? true : null, onclick: () => { g.resolveItem('take', k); done(); } },
          s ? h('img', { src: this.atlas.iconUrl(it.kind === 'spell' ? 'spells' : 'items', s.sprite, 32) }) : '+', h('small', {}, s ? s.name : 'empty'),
          // how many you'd be giving up
          s && s.count > 1 ? h('small', { class: 'count' }, `×${s.count}`) : null);
      })));
      const usable = it.kind === 'potion' && it.row.Target !== 7;
      put(box, h('div', { class: 'row' },
        h('button', { onclick: () => { g.prompt = null; done(); } }, 'Leave'),
        usable ? h('button', { class: 'big guard', onclick: () => {
          const loot = pr.loot;
          g.prompt = null;
          done();
          if (g.srcTargetKind(g.srcFromItem(it)) === 'self') this.doCmd({ type: 'useLoot', loot });
          else {
            this.mode = { type: 'useLoot', loot, hint: `${it.name}: tap a target` };
            this.updateHud();
          }
        } }, 'Use') : null));
    }
    this.openOverlay(box, false);
    this.guardTaps(box);
  }

  // The spyglass panel: the target's numbers, what you notice, and what you gained.
  showSpyglass() {
    const g = this.game;
    const info = g.prompt.info;
    const t = info.sprite;
    const close = () => {
      g.prompt = null;
      this.closeOverlay();
      this.updateHud();
    };
    let src;
    if (t.isPlayer || t.playerLook) {
      const l = t.playerLook || t;
      const sheet = l.shade === 'shadow' && this.atlas.has('player_png__shadow') ? 'player_shadow' : 'player';
      src = this.atlas.iconUrl(sheet, playerFrame(l.sprite, l.female, l.skin, l.weapon || ''), 48);
    } else src = this.atlas.iconUrl('monsters', t.has('polymorph') && t.polySprite ? t.polySprite : t.sprite, 48);
    const box = h('div', { class: 'panel prompt spyglass' },
      h('h3', {}, info.name),
      h('div', { class: 'row' }, h('img', { src, class: 'portrait' }),
        h('table', {}, ...info.stats.map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', { style: 'text-align:right' }, v))))),
      info.line ? h('p', {}, info.line) : '',
      info.effect ? h('p', { style: 'color:#c2ac30' }, info.effect) : '',
      h('div', { class: 'row' }, h('button', { class: 'big', onclick: close }, 'OK')));
    this.openOverlay(box, false);
  }

  // The Alchemist's combine screen (CqAlchemistCombineDialog): pick two belt
  // items, see what they will make and the chance, then "Do it!".
  showCombine() {
    const g = this.game, db = this.db;
    const str = (k, fb) => db.str(k, fb);
    const typeStr = (tier, cls) => {
      const c = cls % 4;
      if (c === 3) return str('ALCHEMIST_COMBINE_USELESS', 'Unuseable');
      return str('ALCHEMIST_COMBINE_TIER', 'Tier') + ' ' + tier + ' (' + str(['ALCHEMIST_COMBINE_DRY', 'ALCHEMIST_COMBINE_PAPER', 'ALCHEMIST_COMBINE_WET'][c], ['Dry', 'Paper', 'Wet'][c]) + ')';
    };
    const pick = [null, null];
    let intro = str('ALCHEMIST_COMBINE_INTRO' + (1 + Math.floor(Math.random() * 3)), 'What should I combine?');
    const close = () => {
      g.prompt = null;
      this.closeOverlay();
      this.updateHud();
    };
    const render = () => {
      const p = g.player;
      const items = pick.map((k) => (k == null ? null : p.belt[k]));
      const both = items[0] && items[1];
      const out = both ? g.combineOutcome(items[0], items[1]) : null;
      const slot = (n) => {
        const it = items[n];
        return h('button', { class: 'slot item combine-slot', onclick: () => { pick[n] = null; render(); } },
          it ? h('img', { src: this.atlas.iconUrl('items', it.sprite, 32) }) : null,
          h('small', {}, it ? typeStr(it.row.CraftTier || 0, it.row.CraftClass || 0) : ''));
      };
      const other = (k) => (pick[0] === k ? p.belt[k] : pick[1] === k ? p.belt[k] : null);
      const box = h('div', { class: 'panel prompt combine' },
        h('h3', {}, str('COMBINE', 'Combine')),
        h('p', {}, intro),
        h('div', { class: 'row' }, slot(0), h('span', {}, '+'), slot(1)),
        out ? h('p', {}, str('ALCHEMIST_COMBINE_RESULT1', 'This will make') + ' ', h('b', { style: 'color:#fde040' }, typeStr(out.tier, out.cls)), h('br'),
          str('ALCHEMIST_COMBINE_RESULT2', 'Chance of success:') + ' ', h('b', { style: 'color:#fde040' }, out.pct + '%')) : h('p', {}, ''),
        h('div', { class: 'belt' }, ...p.belt.map((b, k) => {
          if (!b) return h('div', { class: 'slot empty' });
          const ok = !both && g.combineEligible(b, other(k));
          return h('button', { class: 'slot item', disabled: ok ? null : true, style: ok ? null : 'opacity:0.35', onclick: () => {
            if (pick[0] == null) pick[0] = k;
            else pick[1] = k;
            intro = str('ALCHEMIST_COMBINE_CHOSEN' + (1 + Math.floor(Math.random() * 4)), 'There!');
            this.audio && this.audio.sfx('equipment_armour');
            render();
          } }, h('img', { src: this.atlas.iconUrl('items', b.sprite, 32) }), b.count > 1 ? h('small', { class: 'count' }, b.count) : null);
        })),
        h('div', { class: 'row' },
          h('button', { class: 'big', disabled: both ? null : true, onclick: () => {
            const [a, b] = pick;
            close();
            g.combineResult = null;
            this.doCmd({ type: 'combine', a, b }, false, false, true);
            const r = g.combineResult;
            if (r) this.toast(r.name ? r.name : str('ALCHEMIST_COMBINE_FAILED', 'Total Failure'));
          } }, both ? str('ALCHEMIST_COMBINE_OK', 'Do it!') : str('ALCHEMIST_COMBINE_BLOCKED', 'Hmm...')),
          h('button', { onclick: close }, 'Cancel')));
      this.openOverlay(box, false);
    };
    render();
  }

  slotName(s) {
    return { WEAPON: 'weapon', ARMOR: 'armour', HAT: 'headgear', GLOVES: 'gloves', SHOES: 'boots', JEWELRY: 'jewellery' }[s] || 'item';
  }

  showShop(mer) {
    const g = this.game;
    // CqMerchant.openShop: the shop opens with a clank (EquipmentArmour)
    this.audio && this.audio.sfx('equipment_armour');
    const render = () => {
      const p = g.player;
      const leave = () => h('button', { onclick: () => { g.prompt = null; this.closeOverlay(); } }, 'Leave');
      const box = h('div', { class: 'panel shop' },
        leave(),
        h('h2', {}, 'Merchant'),
        h('p', {}, `You have ${p.gold} gold.`),
        ...mer.stock.map((it, k) => {
          const steal = p.buff('scavenger_steal') > 0;
          const usable = it.kind !== 'equip' || g.canUseItem(it);
          const worn = it.kind === 'equip' ? p.equip[it.slot] : null;
          const buy = h('button', { class: 'guard', disabled: !usable || (!steal && p.gold < g.priceOf(it)) ? true : null, style: usable ? null : 'color:#e34e4e', onclick: () => { g.buy(mer, k); this.closeOverlay(); this.updateHud(); if (g.prompt && g.prompt.type === 'item') this.showItemPrompt(); else if (mer.isMerchant) this.showShop(mer); else g.prompt = null; } }, steal ? this.db.str('UI_STEAL', 'Steal!') : `${g.priceOf(it)}g`);
          // CqShopDialog.updateDialog: gear this hero can't wear says so, in red
          const blocked = usable ? null : h('div', { style: 'color:#e34e4e' }, this.db.str('UI_ITEM_BLOCKED', "You can't equip this."));
          if (it.kind !== 'equip') return h('div', { class: 'shoprow' }, h('div', { class: 'shopitem' }, this.itemCard(it), blocked), buy);
          // gear: the offer with its price, then what you wear now and what
          // the swap would do, framed together so they read as one
          return h('div', { class: 'shopgroup' },
            h('div', { class: 'shoprow' }, this.itemCard(it), buy),
            worn ? h('div', { class: 'worn' }, h('div', { class: 'wornlabel' }, 'Currently equipped'), this.itemCard(worn)) : h('div', { class: 'wornlabel' }, 'Nothing equipped in this slot'),
            usable ? this.swapEffectBlock(it) : null,
            blocked);
        }),
        mer.stock.length ? null : h('p', {}, 'Sold out.'),
        leave(),
      );
      this.openOverlay(box);
      this.guardTaps(box);
    };
    render();
  }

  // A screen that pops up while you walk (a merchant, something on the
  // floor) greys out its buying and taking buttons for a moment, so taps
  // meant for the arrows can't spend gold or swap gear by accident.
  // A press that began before the screen opened (a finger still on the arrow
  // that walked you there) doesn't count either, however long it's held: its
  // release would otherwise land on whatever button opened beneath it.
  guardTaps(box, ms = 700) {
    box.classList.add('arming');
    setTimeout(() => box.classList.remove('arming'), ms);
    const opened = performance.now();
    if (!this.pressTracked) {
      this.pressTracked = true;
      window.addEventListener('pointerdown', () => (this.lastPressAt = performance.now()), true);
    }
    box.addEventListener('click', (e) => {
      if (e.target.closest && e.target.closest('.guard') && (this.lastPressAt || 0) < opened) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, true);
  }

  showCharacter(tab = 'stats') {
    const g = this.game;
    const p = g.player;
    const box = h('div', { class: 'panel char' });
    const tabs = h('div', { class: 'row tabs' },
      h('button', { class: 'chip' + (tab === 'stats' ? ' on' : ''), onclick: () => this.showCharacter('stats') }, 'Hero'),
      h('button', { class: 'chip' + (tab === 'talents' ? ' on' : '') + (p.talentPoints ? ' glow' : ''), onclick: () => this.showCharacter('talents') }, `Talents${p.talentPoints ? ' (' + p.talentPoints + ')' : ''}`),
      h('button', { class: 'chip' + (tab === 'log' ? ' on' : ''), onclick: () => this.showCharacter('log') }, 'Log'));
    // Close at the top as well as the bottom, as the shop's Leave
    put(box, h('button', { onclick: () => this.closeOverlay() }, 'Close'));
    put(box, tabs);
    if (tab === 'stats') {
      const st = (k, label) => h('span', {}, h('b', {}, label), ' ', p.stat(k));
      // inspecting: every stat with what it means now; tap one for the rest
      const STATS = [['life', 'HP'], ['attack', 'Atk'], ['defense', 'Def'], ['speed', 'Spd'], ['stealth', 'Sth'], ['intelligence', 'Int'], ['faith', 'Fth'], ['spellResist', 'Res']];
      const statCards = () => h('div', { class: 'equip statcards inspecting' }, ...STATS.map(([k, label]) => {
        const v = this.statValue(k, true);
        const card = h('div', { class: 'card statcard' },
          h('div', { class: 'statname' }, h('b', {}, label), ' ', k === 'life' ? `${p.totalHp}/${p.totalMaxHp}` : String(v)),
          h('div', {}, ...this.readoutEls(this.statReadout(k, v))));
        card.onclick = () => this.inspectStat(k);
        return card;
      }));
      put(box, 
        h('h3', {}, `${p.name}, level ${p.level}`),
        this.equipInspect ? statCards() : h('div', { class: 'statline' }, h('span', {}, h('b', {}, 'HP'), ` ${p.totalHp}/${p.totalMaxHp}`), st('attack', 'Atk'), st('defense', 'Def'), st('speed', 'Spd'), st('stealth', 'Sth'), st('intelligence', 'Int'), st('faith', 'Fth'), st('spellResist', 'Res')),
        h('p', {}, `XP ${Math.floor(p.xp)} / ${Math.floor(xpForNext(p.level))}   Gold ${p.gold}   Kills ${g.kills}`),
        h('div', { class: 'row talenthead' },
          h('p', {}, this.equipInspect ? 'Tap a stat, perk or gear to read about it.' : 'Perks and equipment'),
          h('button', { class: 'chip lens' + (this.equipInspect ? ' on' : ''), title: 'Inspect', onclick: () => { this.equipInspect = !this.equipInspect; this.showCharacter('stats'); } }, '🔍')),
        // the trait and starting kit picked for this hero
        h('div', { class: 'equip perkrow' + (this.equipInspect ? ' inspecting' : '') }, ...(p.perks || []).map((id) => this.db.perks.find((r) => r.ID === id)).filter(Boolean).map((r) => {
          const card = h('div', { class: 'card' }, h('img', { src: this.atlas.iconUrl('perks', r.Sprite, 32) }),
            h('div', {}, h('div', { class: 'name' }, this.db.str(r.ID, prettify(r.ID))), h('div', { class: 'line' }, String(r.Slot) === '1' ? 'Starting kit' : 'Trait')));
          if (this.equipInspect) card.onclick = () => this.inspectPerk(r);
          return card;
        })),
        h('div', { class: 'equip' + (this.equipInspect ? ' inspecting' : '') }, ...EQUIP_SLOTS.map((s) => {
          if (!p.equip[s]) return h('div', { class: 'card empty' }, `No ${this.slotName(s)}`);
          const card = this.itemCard(p.equip[s]);
          if (this.equipInspect) card.onclick = () => this.inspectItem(p.equip[s], () => this.showCharacter('stats'));
          return card;
        })),
      );
      if (g.dog && g.dog.alive) put(box, h('p', {}, `Dog: ${g.dog.hp}/${g.dog.maxHp} HP, Atk ${g.dog.attack} Def ${g.dog.defense}`));
      const timers = p.timers.filter((t) => t.name);
      if (timers.length) put(box, h('p', {}, 'Effects: ' + timers.map((t) => t.name).join(', ')));
    } else if (tab === 'talents') {
      const list = g.talentList();
      const insp = !!this.talentInspect;
      put(box, h('div', { class: 'row talenthead' },
        h('p', {}, insp ? 'Tap a talent to read about it.' : p.talentPoints ? `You have ${p.talentPoints} talent point${p.talentPoints > 1 ? 's' : ''}.` : 'Gain levels to earn talent points.'),
        h('button', { class: 'chip lens' + (insp ? ' on' : ''), title: 'Inspect', onclick: () => { this.talentInspect = !insp; this.showCharacter('talents'); } }, '🔍')));
      const cols = Math.max(...list.map((t) => t.X), 0) + 1;
      const grid = h('div', { class: 'talents', style: `grid-template-columns: repeat(${cols}, 1fr)` });
      // each talent in its own row and column, as the original lays them out,
      // so the lines between them (drawn once the panel is open) line up
      const rows = [...new Set(list.map((t) => t.Y))].sort((a, b) => a - b);
      const cells = new Map();
      for (const t of list.slice().sort((a, b) => a.Y - b.Y || a.X - b.X)) {
        const have = p.talents[t.Talent] || 0;
        const can = g.canLearnTalent(t);
        const effect = [[t.Buff1, t.Buff1Val], [t.Buff2, t.Buff2Val]].filter(([b]) => b).map(([b, v]) => `${v > 0 ? '+' : ''}${v} ${this.statName(b)}`);
        if (t.NewSkill) effect.push('Learn ' + this.db.str(t.NewSkill, prettify(t.NewSkill)) + (t.OldSkill ? ' (replaces ' + this.db.str(t.OldSkill, prettify(t.OldSkill)) + ')' : ''));
        const pick = () => {
          if (insp) return this.inspectTalent(t, effect);
          g.learnTalent(t);
          // CqCharacterDialog.upgradeTalent's chime
          this.audio && this.audio.sfx('potionequipped');
          this.updateHud();
          // a talent's new skill asks which slot it takes, then back here
          if (g.prompt && g.prompt.type === 'item') return this.showItemPrompt();
          this.showCharacter('talents');
        };
        const cell = h('button', { class: 'talent' + (have ? ' have' : '') + (can ? ' can' : '') + (insp ? ' inspecting' : ''), style: `grid-column:${t.X + 1};grid-row:${rows.indexOf(t.Y) + 1}`, disabled: can || insp ? null : true, onclick: pick },
          h('img', { src: this.atlas.iconUrl('spells', t.Sprite, 32) }),
          h('div', { class: 'tname' }, this.db.str(t.Talent, prettify(t.Talent.replace(/^T_/, '')))),
          h('small', {}, `${have}/${g.talentTiers(t) >= 99 ? '∞' : g.talentTiers(t)} · lvl ${t.MinLevel}`),
          h('small', {}, effect.join(', ')));
        cells.set(t.Index, cell);
        grid.append(cell);
      }
      put(box, grid);
      requestAnimationFrame(() => this.drawTalentLinks(grid, cells, list));
    } else {
      put(box, h('div', { class: 'loglist' }, ...g.log.slice().reverse().map((l) => h('div', {}, l))));
    }
    put(box, h('button', { onclick: () => this.closeOverlay() }, 'Close'));
    this.openOverlay(box);
  }

  // The talent tree's paths, as the original shows them (CqCharacterDialog's
  // arrows and its "OR"), drawn our way: a line from each talent that opens
  // another to the one it opens, gold while that way is open to you, and an
  // "or" between two talents you can't both have.
  drawTalentLinks(grid, cells, list) {
    if (!grid.isConnected) return;
    const p = this.game.player;
    const byIdx = (i) => list.find((x) => x.Index === i);
    const has = (t) => (p.talents[t.Talent] || 0) > 0;
    const ns = 'http://www.w3.org/2000/svg';
    const draw = () => {
      grid.querySelectorAll('.tlinks, .tor').forEach((e) => e.remove());
      const g0 = grid.getBoundingClientRect();
      if (!g0.width) return;
      const at = (el) => {
        const r = el.getBoundingClientRect();
        return { l: r.left - g0.left, r: r.right - g0.left, t: r.top - g0.top, b: r.bottom - g0.top, h: r.height, cx: r.left - g0.left + r.width / 2 };
      };
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('class', 'tlinks');
      svg.setAttribute('width', g0.width);
      svg.setAttribute('height', g0.height);
      // a small arrowhead for each colour
      const defs = document.createElementNS(ns, 'defs');
      for (const [id, col] of [['tl-on', '#ffd84a'], ['tl-off', '#6b6080']]) {
        const m = document.createElementNS(ns, 'marker');
        for (const [k, v] of Object.entries({ id, viewBox: '0 0 6 6', refX: 6, refY: 3, markerWidth: 6, markerHeight: 6, orient: 'auto' })) m.setAttribute(k, v);
        const tip = document.createElementNS(ns, 'path');
        tip.setAttribute('d', 'M0,0 L6,3 L0,6 z');
        tip.setAttribute('fill', col);
        m.append(tip);
        defs.append(m);
      }
      svg.append(defs);
      const lines = [];
      for (const t of list) {
        const to = cells.get(t.Index);
        if (!to) continue;
        const ex = t.Exclusive >= 0 ? byIdx(t.Exclusive) : null;
        const shut = ex && has(ex);
        for (const k of [t.Precursor1, t.Precursor2]) {
          const pre = k >= 0 ? byIdx(k) : null;
          const from = pre && cells.get(pre.Index);
          if (!from) continue;
          const a = at(from), b = at(to);
          // between rows the line leaves low and arrives high (or the
          // reverse), so two lines into one talent don't meet at one point
          const dir = Math.sign(b.t - a.t);
          const y1 = a.t + a.h * (0.5 + 0.28 * dir), y2 = b.t + b.h * (0.5 - 0.28 * dir);
          lines.push({ on: has(pre) && !shut, x1: a.r + 1, y1, x2: b.l - 1, y2 });
        }
      }
      // the open ways drawn last, over any dim one they cross
      for (const L of lines.sort((u, v) => u.on - v.on)) {
        const ln = document.createElementNS(ns, 'line');
        for (const [k, v] of Object.entries({ x1: L.x1, y1: L.y1, x2: L.x2, y2: L.y2, stroke: L.on ? '#ffd84a' : '#6b6080', 'stroke-width': 2, 'stroke-linecap': 'round', 'marker-end': `url(#${L.on ? 'tl-on' : 'tl-off'})` })) ln.setAttribute(k, v);
        svg.append(ln);
      }
      grid.append(svg);
      // "or", once for each pair, on the seam between the two (the original's
      // own word, its "- OR -" trimmed to the word)
      for (const t of list) {
        const ex = t.Exclusive >= 0 ? byIdx(t.Exclusive) : null;
        if (!ex || ex.Index > t.Index || !cells.get(ex.Index) || !cells.get(t.Index)) continue;
        const a = at(cells.get(ex.Index)), b = at(cells.get(t.Index));
        const [up, dn] = a.t <= b.t ? [a, b] : [b, a];
        const y = up.b <= dn.t ? (up.b + dn.t) / 2 : (up.t + up.h / 2 + dn.t + dn.h / 2) / 2;
        grid.append(h('div', { class: 'tor', style: `left:${(a.cx + b.cx) / 2}px;top:${y}px` }, (this.db.str('UI_CHARACTER_OR', 'or').replace(/[^\p{L}]+/gu, ' ').trim() || 'or').toLowerCase()));
      }
    };
    draw();
    // again whenever the panel changes size (a turned phone, a late font)
    if (window.ResizeObserver) {
      let w = grid.offsetWidth, hh = grid.offsetHeight;
      const ro = new ResizeObserver(() => {
        if (!grid.isConnected) return ro.disconnect();
        if (grid.offsetWidth === w && grid.offsetHeight === hh) return;
        w = grid.offsetWidth;
        hh = grid.offsetHeight;
        draw();
      });
      ro.observe(grid);
    }
  }

  showMenu() {
    const box = h('div', { class: 'panel' },
      h('h2', {}, 'Menu'),
      h('button', { class: 'big', onclick: () => this.closeOverlay() }, 'Resume'),
      h('div', { class: 'row' },
        h('button', { onclick: () => this.setZoom(-1) }, 'Zoom −'),
        h('button', { onclick: () => this.setZoom(1) }, 'Zoom +')),
      ...this.optionRows(() => this.showMenu()),
      h('button', { onclick: () => this.showHelp() }, 'How to play'),
      h('button', { onclick: () => { this.closeOverlay(); this.showTitle(); } }, 'Save and quit to title'),
      h('button', { class: 'subtle', onclick: () => this.confirmAbandon() }, 'Abandon run'),
    );
    this.openOverlay(box);
  }

  confirmAbandon() {
    const box = h('div', { class: 'panel' },
      h('h3', {}, 'Abandon this run?'),
      h('p', {}, this.db.str('DELETE_MESSAGE', 'Your hero and their items will be lost.').replace(/\\n/g, '\n')),
      h('div', { class: 'row' },
        h('button', { onclick: () => this.showMenu() }, 'Keep playing'),
        h('button', { class: 'big', onclick: () => { setJson(this.saveSlot(), undefined); this.showTitle(); } }, 'Abandon')));
    this.openOverlay(box);
  }

  setZoom(d) {
    const z = Math.max(1, Math.min(5, this.renderer.zoom + d));
    this.renderer.zoom = z;
    setJson('zoom', z);
  }

  showDeath() {
    const g = this.game;
    // for testing: the save from just before the fatal move is kept, so a
    // refresh (or the button below) picks up from your last move
    const p = g.player;
    const box = h('div', { class: 'panel' },
      h('h2', {}, this.db.str('GAMEOVER_YOUDIED', 'You Died')),
      // ContinueState: a Sampling Vial is lost unless you continue
      p.belt.some((b) => b && b.id === 'POT_SAMPLEVIAL') ? h('p', { class: 'warn' }, this.db.str('GAMEOVER_SAMPLINGVIAL', 'You are holding a Sampling Vial! You will lose it here unless you continue.')) : null,
      this.scoreTable(g, false),
      h('button', { class: 'big', disabled: this.meta.morale < this.continueCost(g), onclick: () => this.doContinue() }, this.continueCost(g) ? `Continue (${this.continueCost(g)} morale)` : 'Continue'),
      h('p', { class: 'sub' }, (this.continueCost(g) ? `You have ${this.meta.morale} morale. ` : '') + 'Continuing puts you back at the start of this level and costs 10% of your score.'),
      this.moraleTable(g, false),
      h('button', { onclick: () => { const at = this.recordHighScore(g, false); setJson(this.saveSlot(g), undefined); this.showHighScores(at); } }, 'Give up'),
      g.startSel ? h('button', { onclick: () => { this.recordHighScore(g, false); setJson(this.saveSlot(g), undefined); this.restartRun(g); } }, this.db.str('UI_RESTART', 'Restart')) : null);
    this.openOverlay(box, false);
  }

  showVictory(chapter) {
    setJson(this.saveSlot(), undefined);
    if (this.game) this.game.metaChapterWon();
    const at = this.game ? this.recordHighScore(this.game, true) : null;
    const boss = { 1: 'C1BOSS', 2: 'DRAGONBOSS', 3: 'FINALBOSS', [ACT4]: 'ASHMOTHER', [ACT5]: 'A5_CHAMPION' }[chapter];
    const text = (chapter === 1 && this.db.descriptions.get('AsterionDefeated')) || (chapter === ACT4 ? this.db.descriptions.get('AshmotherDefeated') + ` You have completed ${actName(ACT4)}.` : chapter === ACT5 ? this.db.descriptions.get('ChampionDefeated') + ` You have completed ${actName(ACT5)}.` : '') || `${this.db.str(boss, 'The boss')} is defeated! You have completed ${this.db.str('ACT' + chapter, 'Act ' + chapter)}.`;
    // ChapterCompleteState's banner
    const clear = { 1: ['ACT 1 CLEAR', 'MINOTAUR DEFEATED -- LOWLANDS LIBERATED'], 2: ['ACT 2 CLEAR', 'DRAGON VANQUISHED -- MOUNTAINS LIBERATED'], 3: ['ACT 3 CLEAR', 'BEAST DESTROYED -- THE WORLD IS SAFE'], [ACT4]: ['ACT 4 CLEAR', 'ASHMOTHER SLAIN -- THE ROOST GOES COLD'], [ACT5]: ['ACT 5 CLEAR', 'CHAMPION BESTED -- THE ORDER BOWS'] }[chapter] || ['VICTORY', ''];
    const g = this.game;
    const box = h('div', { class: 'panel' },
      h('div', { class: 'actclear' }, g ? h('img', { class: 'diffmark', src: this.imgUrl('menu_difficulty_' + ((g.difficulty || 0) + 1) + '_png', 64) }) : null, h('div', { class: 'big' }, clear[0]), h('div', { class: 'sub' }, clear[1])),
      h('p', { class: 'story' }, text),
      g ? this.scoreTable(g, true) : null,
      g ? this.moraleTable(g, true) : null,
      chapter < 3 && this.meta.isUnlocked('ACT' + (chapter + 1), true) ? h('p', {}, `${this.db.str('ACT' + (chapter + 1), 'Act ' + (chapter + 1))} is open.`) : null,
      chapter === 3 ? h('p', {}, `${actName(ACT4)} is open.`) : null,
      h('button', { class: 'big', onclick: () => this.showHighScores(at) }, 'High scores'),
      g && g.startSel ? h('button', { onclick: () => this.restartRun(g) }, this.db.str('UI_RESTART', 'Restart')) : null,
      at ? h('button', { onclick: () => this.shareScore(at) }, this.db.str('UI_SHARE', 'Share')) : null,
      h('button', { onclick: () => this.showTitle() }, 'Title screen'));
    this.openOverlay(box, false);
    // ChapterCompleteState: MenuClear as the banner shows, MenuClear2 as it goes
    this.audio && this.audio.sfx('menu_clear');
    setTimeout(() => this.audio && this.audio.sfx('menu_clear2', 0.8), 700);
  }

  showIntro(introId, title = '', classLine = null) {
    const key = { C1_START: 'AsterionIntro', C5_ASHLANDS: 'AshenIntro' }[introId];
    const text = key && this.db.descriptions.get(key);
    const line = classLine ? classLine.replace(/\\n/g, '\n') : null;
    if (!text && !line) return;
    const box = h('div', { class: 'panel' },
      text ? h('p', { class: 'story' }, text) : null,
      line ? h('h3', {}, title) : null,
      line ? h('p', { class: 'story' }, h('i', {}, line)) : null,
      h('button', { class: 'big', onclick: () => this.closeOverlay() }, 'Onward'));
    this.openOverlay(box);
  }

  // ---------- HUD ----------
  updateHud() {
    const g = this.game;
    if (!g) return;
    this.placeNotices();
    const p = g.player;
    const hpFrac = Math.max(0, p.totalHp / p.totalMaxHp);
    const xp0 = xpForLevel(p.level), xp1 = xpForNext(p.level);
    const xpFrac = Math.max(0, Math.min(1, (p.xp - xp0) / (xp1 - xp0)));
    this.hudTop.innerHTML = '';
    this.hudTop.append(
      h('button', { class: 'portrait' + (p.talentPoints ? ' glow' : ''), onclick: () => this.showCharacter(p.talentPoints ? 'talents' : 'stats') },
        h('img', { src: this.atlas.iconUrl('player', playerFrame(p.sprite, p.female, p.skin, ''), 40) }), h('span', { class: 'lvl' }, p.level)),
      h('div', { class: 'bars' },
        h('div', { class: 'bar hp' }, h('i', { style: `width:${hpFrac * 100}%` }), h('span', {}, `${Math.max(0, p.totalHp)} / ${p.totalMaxHp}`)),
        p.buff('classicist') > 0 ? (() => {
          const [mp, mpMax] = g.manaShown(p);
          return h('div', { class: 'bar mp' }, h('i', { style: `width:${mpMax ? (100 * mp) / mpMax : 0}%` }), h('span', {}, `MP ${mp} / ${mpMax}`));
        })() : null,
        // your experience, as the Hero tab counts it: so far / the next level
        h('div', { class: 'bar xp' }, h('i', { style: `width:${xpFrac * 100}%` }), h('span', {}, `${Math.floor(p.xp)} / ${Math.floor(xp1)}`)),
        h('div', { class: 'where' }, g.isTower ? `Tower · floor ${g.levelIndex + 1}` : `${g.db.str('ACT' + g.chapter, 'Act ' + g.chapter)} · ${g.levelIndex + 1}/${g.plotRows.length}`,
          // every enemy on this level is dead
          g.levelEnemiesLeft() === 0 ? h('span', { class: 'cleared', title: 'Every enemy here is dead', 'aria-label': 'Level cleared' }, ' ✓') : null,
          h('span', { class: 'gold' }, ` ${p.gold}g`), h('span', { class: 'score' }, ` ${g.score()} pts`),
          // Act 5 (experimental), Bell: moves until the toll
          g.isAct5() && g.a5Mode === 'bell' ? h('span', { class: 'bell' }, ` 🔔 ${g.bell || 3}`) : null),
        this.buffList(p)),
      h('div', { class: 'topbtns' },
        // the map button is now the minimap itself
        this.minimap(),
        h('div', { class: 'btnpair' },
          h('button', { class: 'menu' + (this.mode && this.mode.type === 'inspect' ? ' on' : ''), 'aria-label': 'Inspect', onclick: () => this.toggleInspect() }, '🔍'),
          h('button', { class: 'menu', 'aria-label': 'Menu', onclick: () => this.showMenu() }, '☰'))),
    );
    // the final boss's health bar, from its entrance on
    const fb = g.boss && g.boss.alive && g.boss.sprite === 'final_boss' ? g.boss : null;
    if (fb) this.hudTop.append(h('div', { class: 'bossbar' }, h('div', { class: 'bar hp' }, h('i', { style: `width:${Math.max(0, (100 * fb.hp) / fb.maxHp)}%` }), h('span', {}, fb.name))));
    this.hudBottom.innerHTML = '';
    const spells = h('div', { class: 'spells' }, ...p.spells.map((s, k) => {
      if (!s) return h('div', { class: 'slot empty' });
      const frac = this.slotHold && this.slotHold.get(s) > performance.now() ? 0 : Math.min(1, s.points / s.required);
      // CqInventoryProxy: Shadow Walk says FIND COVER while an alert enemy can
      // see you (canShadowWalk), fading in from 60% charge to full
      let cover = 0;
      if (s.id === 'SHADOW_WALK' && !g.canShadowWalk(p)) cover = frac >= 1 ? 1 : Math.max(0, (frac - 0.6) * 2.5);
      const ready = frac >= 1 && cover < 1;
      const active = this.mode && this.mode.type === 'cast' && this.mode.slot === k;
      return h('button', { class: 'slot spell' + (ready ? ' ready' : '') + (active ? ' active' : '') + (cover >= 1 ? ' blocked' : ''), onclick: () => this.tapSpell(k) },
        h('img', { src: this.atlas.iconUrl('spells', s.sprite, 32) }),
        // the original's charge clock: a dark wedge that sweeps away clockwise from 12 o'clock
        frac < 1 ? h('i', { class: 'charge', style: `background:conic-gradient(transparent 0deg ${(Math.min(frac, 0.98) * 360).toFixed(1)}deg, rgba(0,0,24,0.5) ${(Math.min(frac, 0.98) * 360).toFixed(1)}deg 360deg)` }) : null,
        cover > 0 ? h('i', { class: 'cover', style: `opacity:${cover.toFixed(2)}` }, ...String(this.db.str('UI_SHADOW_WALK_BLOCK', 'FIND\\nCOVER')).split(/\\n|\n/).flatMap((t, i) => i ? [h('br'), t] : [t])) : null,
        h('small', { class: 'key' }, k + 1));
    }));
    const belt = h('div', { class: 'belt' }, ...p.belt.map((b, k) => {
      if (!b) return h('div', { class: 'slot empty' });
      const active = this.mode && this.mode.type === 'use' && this.mode.slot === k;
      return h('button', { class: 'slot item' + (active ? ' active' : ''), onclick: () => this.tapBelt(k) },
        h('img', { src: this.atlas.iconUrl('items', b.sprite, 32) }),
        b.count > 1 ? h('small', { class: 'count' }, b.count) : null);
    }));
    const onStairs = g.atExit();
    const actions = h('div', { class: 'actions' },
      onStairs ? h('button', { class: 'act descend', onclick: () => this.descend() }, g.isTower ? 'Climb ▲' : 'Descend ▼') : null,
      h('button', { class: 'act', onclick: () => this.doCmd({ type: 'wait' }) }, 'Wait'),
      g.a5Rules() ? h('button', { class: 'act', onclick: () => this.guardTap('blow') }, 'Parry') : null,
      g.a5Rules() ? h('button', { class: 'act', onclick: () => this.guardTap('spell') }, 'Absorb') : null);
    // Act 5 (experimental): Parry and Absorb on the pad, and a technique
    for (const b of this.padGuards || []) b.classList.toggle('hidden', !g.a5Rules());
    (this.padGuards || []).forEach((b, i) => b.classList.toggle('active', !!(this.mode && this.mode.type === 'guard' && this.mode.kind === (i ? 'spell' : 'blow'))));
    if (this.padTech) {
      const on = g.isAct5() && g.a5Mode === 'tech';
      this.padTech.classList.toggle('hidden', !on);
      const cd = g.player.a5TechCd || 0;
      this.padTech.textContent = cd > 0 ? `Tech ${cd}` : 'Tech';
      this.padTech.classList.toggle('cooling', cd > 0);
      this.padTech.classList.toggle('active', !!(this.mode && this.mode.type === 'tech'));
    }
    this.hudBottom.append(spells, belt, actions);
    this.pad.classList.remove('hidden');
    this.padCenter.textContent = onStairs ? (g.isTower ? 'Up' : 'Down') : 'Wait';
    this.padCenter.classList.toggle('descend', onStairs);
    // while choosing a target the arrows step aside so the map can be tapped
    // (a technique is aimed with the pad's arrows, so the pad stays live)
    // (aiming a guard or a technique keeps the pad live: its arrows pick the way)
    this.root.classList.toggle('targeting', !!this.mode && this.mode.type !== 'tech' && this.mode.type !== 'guard');
    // the banner lets taps through to whatever is under it; a second tap on
    // the skill, item or magnifier that started it cancels (or, for a find
    // used where it lies, a tap on yourself)
    if (this.mode) {
      const how = { inspect: 'tap 🔍 again', cast: 'tap the skill again', use: 'tap the item again', useLoot: 'tap yourself' }[this.mode.type];
      this.banner.textContent = this.mode.hint + (how ? `  (${how} to cancel)` : '');
      this.banner.classList.remove('hidden');
      this.banner.onclick = null;
    } else this.banner.classList.add('hidden');
    this.drawNotes();
  }

  // As the original's CqTextNotification: newest on top, each held for 1.5 s,
  // then faded out over 0.5 s and removed. The full log stays in the menu.
  // (Ours: a longer one is held for as long as it takes to read, at READ_CPS.)
  addNote(text) {
    if (!text) return;
    this.notes = this.notes || [];
    this.notes.unshift({ text, t0: performance.now(), hold: Math.max(1.5, String(text).length / READ_CPS) });
    if (!this.noteTimer) this.noteTimer = setInterval(() => this.drawNotes(), 50);
    this.drawNotes();
  }
  drawNotes() {
    const now = performance.now();
    this.notes = (this.notes || []).filter((n) => now - n.t0 < ((n.hold || 1.5) + 0.5) * 1000);
    this.logEl.innerHTML = '';
    this.fitLog();
    for (const n of this.notes) {
      const age = (now - n.t0) / 1000, hold = n.hold || 1.5;
      const alpha = age <= hold ? 1 : Math.max(0, 1 - (age - hold) / 0.5);
      this.logEl.append(h('div', { style: `opacity:${alpha.toFixed(3)}` }, n.text));
    }
    // whole lines only: the oldest that don't fit go, rather than half a line
    while (this.logEl.lastChild && this.logEl.childElementCount > 1 && this.logEl.scrollHeight > (this.logMax || Infinity) + 1) this.logEl.lastChild.remove();
    if (!this.notes.length && this.noteTimer) {
      clearInterval(this.noteTimer);
      this.noteTimer = null;
    }
  }

  tapSpell(k) {
    const g = this.game;
    const s = g.player.spells[k];
    if (!s) return;
    if (this.mode && this.mode.type === 'inspect') return this.inspectSpell(s, k);
    if (!g.spellReady(s)) {
      const d = this.db.descriptions.get(s.id);
      this.toast(`${s.name}: ${Math.floor((100 * s.points) / s.required)}% charged.${d ? ' ' + d : ''}`);
      return;
    }
    const kind = g.spellTargetKind(s);
    if (kind === 'self') {
      this.doCmd({ type: 'cast', slot: k });
      return;
    }
    if (this.mode && this.mode.type === 'cast' && this.mode.slot === k) return this.cancelMode();
    this.mode = { type: 'cast', slot: k, hint: `${s.name}: tap a target` };
    this.autoPath = null;
    this.updateHud();
  }

  tapBelt(k) {
    const g = this.game;
    const it = g.player.belt[k];
    if (!it) return;
    if (this.mode && this.mode.type === 'inspect') return this.inspectItem(it, null, k);
    if (g.srcTargetKind(g.srcFromItem(it)) !== 'self') {
      if (this.mode && this.mode.type === 'use' && this.mode.slot === k) return this.cancelMode();
      this.mode = { type: 'use', slot: k, hint: `${it.name}: tap a target` };
      this.updateHud();
      return;
    }
    this.doCmd({ type: 'use', slot: k });
  }

  cancelMode() {
    this.mode = null;
    this.updateHud();
  }

  toggleInspect() {
    if (this.mode && this.mode.type === 'inspect') return this.cancelMode();
    this.autoPath = null;
    this.mode = { type: 'inspect', hint: '🔍 Tap anything to learn about it' };
    this.updateHud();
  }

  // CqInventoryProxy's spell popup: what the spell does to its target at
  // your current stats, as "X-Y damage" lines
  spellDamageLines(id) {
    const g = this.game;
    const p = g.player;
    const out = [];
    if (id === 'ORDER_PET' && g.dog && g.dog.alive) {
      const k = 1 + ((p.talentBuffs && p.talentBuffs.dogDamage) || 0);
      out.push(`${Math.floor(g.dog.damageMin * k)}-${Math.floor(g.dog.damageMax * k)} damage`);
    }
    if (id === 'WRATH_OF_GOD') {
      const w = Math.max(1, p.buff('wrathPower'));
      const storm = (100 + p.buff('storm_and_thunder')) / 100;
      out.push(`${Math.round(4 * w * storm)}-${Math.round(10 * w * storm)} damage`, `self: ${2 * w}-${5 * w} damage`);
    } else {
      const r = g.spellDamageRange(id, p);
      if (r.start || r.end) out.push(`${r.start}-${r.end} damage`);
    }
    if (id === 'BOW_POISON') out.push(...this.poisonArrowText(p.buff('poisonArrowDmg'), p.buff('poisonArrowSlow')));
    return out;
  }

  // What Poison Arrow's poison and slow come to (applyEffect's poison_arrow
  // timer: poison -dmg and speed -slow for the skill's duration; ongoing():
  // the poison bites on half its victim's turns, which the slow makes fewer).
  poisonArrowText(dmg, slow) {
    const g = this.game;
    const row = this.db.spellsById.get('BOW_POISON');
    const ticks = Math.floor(((row && row.Duration) || 0) * g.diff.spellDur);
    const out = [];
    if (!ticks || (!dmg && !slow)) return out;
    const turns = Math.round(ticks / 6);
    const eff = effectiveSpeed(10 - slow);
    // a speed 10 monster's turns while it lasts: the timer runs down 60 / speed a turn
    const n = Math.max(0, Math.ceil(ticks / (60 / eff) - 1e-9) - 1);
    if (dmg) out.push(`Poison: ${dmg} damage on about half of its turns for ${turns} turns (about ${Math.round(0.5 * dmg * n)} in all to a speed 10 monster)`);
    if (slow) out.push(`Slow: -${slow} speed for ${turns} turns, so it acts about ${(10 * eff / effectiveSpeed(10)).toFixed(1).replace(/\.0$/, '')} times for every 10`);
    return out;
  }

  // What a skill does, in numbers: its effect, then its stat changes with
  // how long and on whom. Each as the game applies it (spells.js applyEffect,
  // which follows the original's CqActor.applyEffect).
  spellEffectLines(s) {
    const g = this.game;
    const p = g.player;
    const r = s.row;
    const v = r.EffectVal;
    const out = [];
    const turns = (ticks) => {
      const n = Math.max(1, Math.round(ticks / 6));
      return `${n} turn${n === 1 ? '' : 's'}`;
    };
    const span = (lo, hi) => {
      const a = Math.max(1, Math.round(lo / 6)), b = Math.max(1, Math.round(hi / 6));
      return a === b ? turns(lo) : `about ${a} to ${b} turns`;
    };
    let ticks = r.Duration > 0 ? Math.floor(r.Duration * g.diff.spellDur) : 0;
    if ((s.id === 'SHADOW_WALK' || s.id === 'SHADOW_MASTERY') && p.buff('shadowwalk_duration') > 0) ticks = Math.floor((ticks * (100 + p.buff('shadowwalk_duration'))) / 100);
    const hpMax = p.maxHp + p.buff('life');
    const w = p.equip && p.equip.WEAPON;
    switch (r.Effect) {
      case 'heal':
        if (r.Target === 5) out.push(`Heals the ally for ${v}% of its health`);
        else out.push((v >= 100 ? 'Restores all your health' : `Restores ${v}% of your health`) + ` (${Math.ceil((v / 100) * hpMax)} HP)`);
        break;
      case 'blink': out.push('Teleports you to a random spot on this level'); break;
      case 'teleport': out.push(`Teleports you to a spot you can see within ${r.Range} tiles`); break;
      case 'reveal_map': out.push(`Maps the walls and shows the treasure within ${v} tiles of you`); break;
      case 'resurrect_pet': out.push('Brings your dog back to life at full health'); break;
      case 'sweep':
        out.push(`Stuns each enemy beside you (not diagonally) for ${span(Math.round(0.75 * v), Math.round(1.5 * v))}` + (p.buff('sweep_knockback') > 0 ? ' and knocks it back' : ''));
        out.push('+1 attack and +1 defense for each enemy stunned, for 10 turns');
        break;
      case 'aoe_blind': out.push(`Each enemy within 3 tiles has a ${v}% chance to be blinded for ${span(25, 49)}`); break;
      case 'wrath_of_god': out.push('Strikes every creature you can see, your allies included'); break;
      case 'form_wisp': out.push('Summons a Wisp that fights for you until it dies; each cast adds another'); break;
      case 'summon': out.push(`Summons an Elemental that fights for ${turns(v)}`); break;
      case 'elemental_pact': out.push(`Two Elementals fight for you for ${span(150, 250)} each, at ${v} gold apiece (you have ${p.gold})`); break;
      case 'craft_item': {
        const names = g.db.potions.filter((x) => x.Craftable >= 1 && x.Craftable <= v).map((x) => g.db.str(x.ID, prettify(x.ID)));
        out.push(`Makes one at random, at your feet: ${names.join(', ')}`);
        break;
      }
      case 'combine_item': out.push('Combine shows the chance of success for the two items you pick; it rises with Intelligence'); break;
      case 'polymorph': out.push(`Turns the target into a random creature for ${span(Math.floor(0.5 * v), v)}`); break;
      case 'enslave': out.push('A monster below half health becomes your ally for good, healed to full (one at a time)'); break;
      case 'charge': out.push(`Dashes up to ${r.Range} tiles and strikes the target; the blow can't miss`); break;
      case 'teleport_away': out.push(`Throws the target up to ${v} tiles away (usually at least ${Math.floor(v / 2)})`); break;
      case 'judgement': {
        const jp = p.buff('judgementPower');
        out.push(`If the target dies while marked, you heal 1` + (jp ? ` + ${jp}% of its health` : '') + ` (marked for ${turns(ticks)})`);
        break;
      }
      case 'alert_all': out.push(`The noise alerts every monster within ${v} tiles, and the recoil pushes you back a step`); break;
      case 'intimidateNear': out.push(`Every other enemy within ${v} tiles of the target flees in fear for ${span(40, 69)}`); break;
      case 'strikeAdjacent': out.push('The target strikes everything next to it with critical blows'); break;
      case 'recruit': out.push('Hires a smart enough monster as your ally for good, for gold'); break;
      case 'magic_mirror': out.push(`Makes a copy of you at that spot, fighting on your side for ${turns(ticks)}`); break;
      case 'order_pet': out.push(`Sends your dog after the target with +3 speed for ${turns(ticks)}`); break;
      case 'uppercut': {
        const n = 1 + p.buff('uppercut_knockback');
        out.push(`Strikes with your weapon (can't miss) and knocks the target back ${n} tile${n === 1 ? '' : 's'}`);
        break;
      }
      case 'headbutt': out.push(`A critical blow that can't miss, dazing the target for ${span(Math.floor(0.75 * v), Math.floor(2.25 * v))}`, `10% chance to daze yourself for ${turns(v)}`); break;
      case 'leech': out.push('Heals you by the damage it deals'); break;
      case 'dispel': out.push("Ends every magical effect on the target, and drains its Magic skills' charge"); break;
      case 'lifeswap': out.push("Moves health from the healthier of you two to the other, up to the gap between you (up to 6 over full, for a while)"); break;
      case 'riposte': {
        // CqActor riposte: what follows the blow depends on your weapon
        // (lengths against a speed 10 enemy)
        const cls = w ? g.weaponClassOf(w) : '';
        const avg = w ? 0.5 * (w.dmin + w.dmax) : 0;
        out.push("Strikes back at an adjacent enemy; the blow can't miss");
        if (cls === 'dagger') {
          const a = 0.5 * (2.5 + avg);
          out.push(`Dagger: it bleeds for ${span(Math.floor(6 * (0.1 + 1.5 * a)), Math.floor(6 * (0.1 + 2.5 * a)))}`);
        } else if (cls === 'short_sword' || cls === 'long_sword' || cls === 'axe') out.push(`Blade: it bleeds and has -4 speed for ${span(Math.floor(7.8 * (0.1 + 0.5 * avg)), Math.floor(7.8 * (0.1 + 0.75 * avg)))}`);
        else if (cls === 'staff' || cls === 'mace') out.push(`Blunt: it's dazed or put to sleep for ${span(Math.floor(0.75 * v), Math.floor(2.25 * v))}, and loses its next turn`);
        else if (cls === '') out.push(`Unarmed: you throw it over your shoulder, and it has -4 speed for ${span(v, 2 * v - 1)} and loses its next turn`);
        break;
      }
    }
    // the stat changes, for how long and on whom
    const FLAG = {
      invisible: 'Invisible', charm: 'Fights on your side', sleep: 'Asleep', fear: 'Flees in fear', blind: 'Blinded',
      taunt: 'Must fight you', flight: 'Flying', daze: 'Dazed', bleed: 'Bleeding', poison: 'Poisoned',
    };
    const parts = [];
    for (const [b, val] of [[r.Buff1, r.Buff1Val], [r.Buff2, r.Buff2Val], [r.Buff3, r.Buff3Val]]) {
      if (!b) continue;
      if (FLAG[b]) parts.push(FLAG[b]);
      else if (b === 'faith_thorns') {
        const t = g.calcFaithThorns(p);
        parts.push(t > 0 ? `attackers take ${Math.floor(0.5 * t)}-${Math.ceil(1.5 * t)} damage (from your Faith)` : 'thorns that grow with Faith (none yet: it needs 9 Faith)');
      } else if (b === 'frenzyResistFlag') {
        if (p.buff('frenzyResist') > 0) parts.push(`${Math.floor((100 * p.buff('frenzyResist')) / (100 + p.buff('frenzyResist')))}% less damage taken`);
      } else parts.push(`${val > 0 ? '+' : ''}${val}${isPercentStat(b) ? '%' : ''} ${this.statName(b)}`);
    }
    if (parts.length) {
      const who = r.Target === 0 ? '' : r.Target === 5 ? ' (on the ally)' : ' (on the target)';
      const area = s.aoe > 0 ? (r.Target === 0 ? `Everyone within ${s.aoe} tiles but you: ` : `Everything within ${s.aoe} tiles of the impact: `) : '';
      out.push(area + parts.join(', ') + (ticks ? ` for ${turns(ticks)}` : '') + (area ? '' : who));
    }
    return out;
  }

  // Ours: how a skill recharges, in numbers at your stats now (the original
  // only names what it charges from): turns for a timed one, the share of a
  // level's experience for one charged by XP (gainXp gives 3200 points a
  // level's worth, times 1.15 per point of Faith or Intellect over 10),
  // damaging turns for one charged by hits, damage taken for pain, rests
  // for the pistol.
  rechargeLines(s) {
    const g = this.game, p = g.player;
    const owned = p.spells.includes(s);
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    const togo = (full, left) => (owned && left > 0 && left < full ? ` (${left} to go)` : '');
    switch (s.chargeStat) {
      case 'xp': {
        const f = s.holy ? Math.pow(1.15, p.stat('faith') - 10) : s.unholy ? Math.pow(1.15, p.stat('intelligence') - 10) : 1;
        // your XP counts difficulty and XP bonuses; the charge doesn't
        const share = (s.required / (3200 * f)) * g.diff.xp * ((100 + p.buff('xp')) / 100);
        const span = xpForNext(p.level) - xpForLevel(p.level);
        const need = Math.ceil(share * span);
        const left = Math.ceil(((s.required - s.points) / s.required) * need);
        const pct = share >= 0.095 ? Math.round(100 * share) : Math.round(1000 * share) / 10;
        return [`Recharges as you gain experience: a full charge takes ${pct}% of a level's worth (${need} XP at your level now${f !== 1 ? `, with your ${s.holy ? 'Faith' : 'Intellect'}` : ''})` + (owned && left > 0 && left < need ? `; ${left} XP to go` : '')];
      }
      case 'hits': {
        const f = s.holy && s.unholy ? (statFactorUi(p.stat('faith')) + statFactorUi(p.stat('intelligence'))) / 20 : s.holy ? statFactorUi(p.stat('faith')) / 10 : s.unholy ? statFactorUi(p.stat('intelligence')) / 10 : 1;
        const per = 100 * f;
        const full = Math.ceil(s.required / per - 1e-9), left = Math.max(0, Math.ceil((s.required - s.points) / per - 1e-9));
        return [`Recharges as you deal damage: a full charge takes ${plural(full, 'turn')} in which you hurt something${togo(full, left)}`];
      }
      case 'pain': {
        const left = Math.max(0, Math.ceil(s.required - s.points));
        return [`Recharges as you take damage: a full charge takes ${s.required} damage${togo(s.required, left)}`];
      }
      case 'rest': {
        const rate = 60 * (s.id === 'PISTOL' ? (100 + p.buff('gun_reload')) / 100 : 1);
        const full = Math.ceil(s.required / rate);
        const left = Math.max(0, Math.ceil((s.required - s.points) / rate));
        return [`Reloads as you rest: ${plural(full, 'rest')}${togo(full, left)}`];
      }
      default: {
        const rate = g.chargeRate(p, s);
        if (!(rate > 0)) return owned ? ['Not recharging right now'] : [];
        const full = Math.ceil(s.required / rate - 1e-9);
        const left = Math.max(0, Math.ceil((s.required - s.points) / rate - 1e-9));
        return [`Full recharge: ${plural(full, 'turn')} at your stats now${togo(full, left)}`];
      }
    }
  }

  inspectSpell(s, slot = null) {
    const g = this.game;
    const r = s.row;
    const lines = [];
    // the original's skill type line
    lines.push(this.db.str(s.holy && s.unholy ? 'SKILL_DUAL' : s.holy ? 'SKILL_HOLY' : s.unholy ? 'SKILL_MAGICAL' : 'SKILL_PHYSICAL', ''));
    // CqInventoryProxy: Riposte shows its short text (ours lists the weapon effects in numbers)
    const d = (s.id === 'RIPOSTE' && this.db.descriptions.get('RIPOSTE_DETAIL')) || this.db.descriptions.get(s.id);
    if (d) lines.push(d);
    // and a Classicist's XP-charged Magic skill says its mana comes back only with XP
    if (s.unholy && s.chargeStat === 'xp' && g.player && g.player.buff('classicist') > 0) lines.push(this.db.descriptions.get('CLASSICIST_XP') || 'Classicist: The mana used casting this spell will only recover as you gain XP.');
    // what it does, in numbers (green)
    const numbers = [...this.spellDamageLines(s.id), ...this.spellEffectLines(s)];
    const T = r.Target;
    lines.push(T === 0 ? 'Cast on yourself' : T === 2 ? `Target an empty spot within ${r.Range}` : T === 4 ? 'Target an adjacent enemy' : T === 5 ? `Target an ally within ${r.Range}` : `Range ${r.Range}`);
    if (s.magical) lines.push('Magical: can be resisted and dispelled');
    lines.push(`Charge: ${Math.min(100, Math.floor((100 * s.points) / s.required))}%` + (s.chargeStat && s.chargeStat !== 'none' ? ` (charges from ${this.statName(s.chargeStat)})` : ''));
    // how many of your turns a full recharge takes at your current stats
    // a Classicist's Magic spells run on MP instead (refreshMana sets their charge from the pool)
    if (s.unholy && g.player && g.player.buff('classicist') > 0 && g.player.spells.includes(s)) {
      const m = g.manaInfo(g.player, s);
      lines.push(`MP cost: ${m.cost} (you have ${m.have}` + (m.turns === null ? m.cost > m.max ? `, and at most ${m.max})` : ')' : m.turns > 0 ? `: enough in ${m.turns} turn${m.turns === 1 ? '' : 's'})` : ')'));
      if (s.chargeStat === 'xp') lines.push('Casting it lowers your max MP by as much, until you gain XP');
      else lines.push(`MP refills about ${m.perTurn < 1 ? m.perTurn.toFixed(2).replace(/0$/, '') : m.perTurn.toFixed(1)} a turn (more with Intellect)`);
    } else lines.push(...this.rechargeLines(s));
    const box = h('div', { class: 'panel' },
      h('div', { class: 'card' }, h('img', { src: this.atlas.iconUrl('spells', s.sprite, 48) }), h('div', {}, h('div', { class: 'name' }, s.name),
        ...lines.slice(0, d ? 2 : 1).map((l) => h('div', { class: 'line' }, l)),
        ...numbers.map((l) => h('div', { class: 'line' }, h('span', { class: 'effect' }, l))),
        ...lines.slice(d ? 2 : 1).map((l) => h('div', { class: 'line' }, l)))),
      h('div', { class: 'row' },
        h('button', { onclick: () => this.closeOverlay() }, 'Close'),
        slot != null && !s.locked && g.state === 'ready' ? h('button', { onclick: () => { g.dropHere('spell', slot); this.closeOverlay(); this.cancelMode(); this.updateHud(); } }, this.db.str('UI_DROP', 'Drop')) : null));
    this.openOverlay(box);
  }

  // The original's buff panel: each active effect with its icon, a dark wedge
  // for the share of its time already used, its name, and its stat changes.
  buffList(p) {
    const g = this.game;
    const rows = [];
    const line = (k, v) => {
      if (!this.db.strings.has(k)) return null; // the original hides unnamed stats
      const name = this.statName(k);
      const txt = isFlagStat(k) ? name : `${v > 0 ? '+' : ''}${v}${isPercentStat(k) ? '%' : ''} ${name}`;
      const col = isFlagStat(k) || v === 0 ? '#fff' : v > 0 ? '#4ee35c' : '#e34e4e';
      return h('div', { class: 'bfx', style: `color:${col}` }, txt);
    };
    // inspecting: tap an effect to read about it
    const insp = this.mode && this.mode.type === 'inspect';
    const entry = (sheet, sprite, frac, name, buffs, t) => {
      const used = Math.max(0, Math.min(1, 1 - frac));
      // ours: a ring round the icon for the time left, bright on any icon
      // (the original's dark wedge alone is lost on a dark one): green, then
      // yellow under half, red under a quarter; a lasting effect has a full
      // pale ring
      const lasting = !t || t.permanent || !(t.ticks < 1e8);
      const col = lasting ? 'rgba(230,230,240,0.55)' : frac > 0.5 ? '#4ee35c' : frac > 0.25 ? '#f0c848' : '#ff4e4e';
      const deg = lasting ? 360 : Math.max(0, Math.min(1, frac)) * 360;
      const ring = `background:conic-gradient(${col} 0 ${deg}deg, rgba(255,255,255,0.14) ${deg}deg 360deg)`;
      rows.push(h('div', { class: 'bf', onclick: insp ? () => this.inspectEffect(t || { name, buffs, bush: true, icon: sprite, isItem: sheet === 'items' }) : null },
        h('div', { class: 'bficon', style: ring }, h('b', {}, sprite ? h('img', { src: this.atlas.iconUrl(sheet, sprite, 32) }) : null,
          used > 0.005 ? h('i', { style: `background:conic-gradient(from ${360 * (1 - used)}deg, rgba(0,0,0,0.5) 0 ${360 * used}deg, transparent ${360 * used}deg 360deg)` }) : null)),
        h('div', { class: 'bftext' }, h('div', { class: 'bfname' }, name), ...Object.entries(buffs).map(([k, v]) => line(k, v)).filter(Boolean))));
    };
    for (const t of p.timers) {
      const frac = t.permanent || t.total <= 0 ? 1 : t.ticks / t.total;
      let sprite = t.icon || null;
      let sheet = t.isItem ? 'items' : 'spells';
      if (!sprite && t.spellId) {
        const s = g.makeSpell(t.spellId);
        if (s) sprite = s.sprite;
      }
      entry(sheet, sprite, frac, t.name || '', t.buffs, t);
    }
    // standing in bushes is shown as an effect too
    if (g.map && g.map.get(p.x, p.y) === 'bush' && !g.overTerrain(p)) entry('items', 'boots', 1, this.db.str('Bushes', 'Bushes'), { stealth: 2, defense: -2 });
    return h('div', { class: 'bflist' + (insp ? ' inspecting' : '') }, ...rows);
  }

  // Ours: an effect on you, read with the lens: what made it, how long it
  // has left, and what each of its stat changes means now (as the Hero
  // tab's stat pages: your value without it and with it, and the readouts,
  // such as the chance to block, against this level's monsters).
  inspectEffect(t) {
    const g = this.game, p = g.player;
    this.cancelMode();
    const spell = t.spellId ? g.makeSpell(t.spellId) : null;
    const sprite = t.icon || (spell && spell.sprite) || null;
    const desc = t.bush ? '' : (t.spellId && this.db.descriptions.get(t.spellId)) || '';
    const perTurn = 60 / p.speedEff();
    const left = t.permanent || !Number.isFinite(t.ticks) || t.ticks > 1e8 ? null : Math.max(1, Math.ceil(t.ticks / perTurn));
    const total = left == null || !t.total ? null : Math.max(left, Math.ceil(t.total / perTurn));
    const lines = [];
    const scale = (k) => (k === 'metabolic' ? 1 : 1 + p.buff('metabolic'));
    for (const [k, v] of Object.entries(t.buffs || {})) {
      if (!this.db.strings.has(k) && !t.bush) continue; // as the panel: unnamed stats stay hidden
      const name = this.statName(k);
      const col = isFlagStat(k) || v === 0 ? '#fff' : v > 0 ? '#4ee35c' : '#e34e4e';
      lines.push(h('div', { class: 'readout', style: `color:${col};font-weight:600` }, isFlagStat(k) ? name : `${v > 0 ? '+' : ''}${v}${isPercentStat(k) ? '%' : ''} ${name}`));
      if (!isFlagStat(k) && (this.statReadout(k, 0) || k === 'life')) {
        // your value with every effect, and without this one
        const now = this.statValue(k, true);
        const before = now - (t.bush ? v : scale(k) * v);
        const show = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
        // the values in green for a boost, red for a curse
        const vs = `color:${v > 0 ? '#4ee35c' : '#e34e4e'}`;
        lines.push(h('div', { class: 'readout' }, h('span', { class: 'dull' }, `${k === 'life' ? 'Max HP' : name.charAt(0).toUpperCase() + name.slice(1)}: `), h('span', { class: 'val', style: vs }, `${show(before)} → ${show(now)}`)));
        const r0 = this.statReadout(k, before), r1 = this.statReadout(k, now);
        if (r0 && r1) r0.forEach(([label, a], i) => lines.push(h('div', { class: 'readout' }, h('span', { class: 'dull' }, label + ': '), h('span', { class: 'val', style: vs }, `${a} → ${r1[i][1]}`))));
      } else if (['poison', 'fire', 'bleed', 'vampiric'].includes(k) && v < 0) {
        // damage over time, as ongoing() deals it to you
        const n = -v * scale(k);
        const [how, share] = {
          poison: [`${n} damage on about half of your turns`, 0.5],
          fire: [`${n} damage each turn`, 1],
          bleed: [`${n} damage on a third of your turns, ${2 * n} on another third, none on the rest`, 1],
          vampiric: [`${n} damage on about one turn in six`, 0.17],
        }[k];
        lines.push(h('p', { class: 'small' }, how + (left ? `: about ${Math.round(n * share * left)} more before it ends.` : '.')));
      } else {
        const d = this.db.descriptions.get(k);
        if (d) lines.push(h('p', { class: 'small' }, d.replace(/^[A-Z_ ]+:\s*/, '')));
      }
    }
    const box = h('div', { class: 'panel' },
      h('div', { class: 'row', style: 'align-items:center;gap:10px' },
        sprite ? h('img', { src: this.atlas.iconUrl(t.isItem ? 'items' : 'spells', sprite, 40), style: 'width:40px;height:40px;image-rendering:pixelated' }) : null,
        h('h3', { style: 'margin:0' }, t.name || 'Effect')),
      desc ? h('p', { class: 'desc' }, h('i', {}, desc)) : null,
      h('p', { class: 'small' }, t.bush ? 'While you stand in bushes.' : left == null ? 'Lasts until it\'s taken away.' : `${left} turn${left === 1 ? '' : 's'} left${total && total > left ? ` of ${total}` : ''} (at your speed now).`),
      ...lines,
      h('button', { onclick: () => this.closeOverlay() }, 'Close'));
    this.openOverlay(box);
  }


  // As the original's talent popup: what the talent gives now and at the next
  // rank, as damage ranges for the damage talents and running totals with
  // their effect (to hit, turn time and so on) for stat talents.
  // A stat's value as the original counts it. `temp` includes effects that
  // wear off and the ground you stand on (CqActor.getBuff(stat, true), the
  // character sheet's view); without them, as its item and talent popups.
  // Class bonuses and perks count as talents there, so they stay in.
  statValue(k, temp) {
    const g = this.game, p = g.player;
    let v = k === 'life' ? p.totalMaxHp : p.stat(k);
    if (temp) return v;
    const scale = k === 'metabolic' ? 1 : 1 + p.buff('metabolic');
    for (const t of p.timers) if (t.buffs[k]) v -= scale * t.buffs[k];
    if ((k === 'defense' || k === 'stealth') && g.map.get(p.x, p.y) === 'bush' && !g.overTerrain(p)) v -= k === 'defense' ? -2 : 2;
    return v;
  }

  // What a stat's value means against this level's monsters, in the
  // original's words (CqCharacterDialog.addPopupStatEffect): [label, value]
  // pairs, or null for a stat with no readout (hp).
  statReadout(k, v) {
    const g = this.game;
    // the monsters' reference attack and defense: 7 plus the level they're
    // pitched at; in the Tower, its own blend of level and tier
    const ref = g.isTower ? Math.round(7 + 0.4 * g.refLevel() + 3.3 * g.enemyTier()) : 7 + g.refLevel();
    const charge = () => `${Math.trunc(100 * Math.pow(1.15, v - 10))}%`;
    switch (k) {
      case 'attack': return [[`To Hit (vs def ${ref})`, `${Math.trunc(hitChanceUi(v, ref))}%`], [`To Crit (vs def ${ref})`, `${Math.trunc(critChance(v, ref))}%`]];
      case 'defense': return [[`To Block (vs atk ${ref})`, `${100 - Math.trunc(hitChanceUi(ref, v))}%`]];
      case 'speed': {
        const secs = 60 / effectiveSpeed(v) / 6;
        const a = Math.floor(secs), b = Math.floor(secs * 100) - a * 100;
        return [['Turn time', `${a}.${b < 10 ? '0' : ''}${b}s`]];
      }
      case 'intelligence': return [['Magic charge rate', charge()]];
      case 'faith': return [['Holy charge rate', charge()]];
      case 'stealth': {
        // a tougher Tower tier sees through some of it
        const q = Math.pow(0.78, v - Math.floor((g.enemyTier() + 1) / 2) + 1);
        return [['Detection Chance', `${Math.trunc(Math.min(100, 100 * q * q))}-${Math.trunc(Math.min(100, 100 * q))}%`]];
      }
      case 'spellResist': return [['To Resist', `${resistChance(v)}%`]];
      default: return null;
    }
  }

  readoutEls(pairs) {
    return (pairs || []).map(([a, b]) => h('div', { class: 'readout' }, h('span', { class: 'dull' }, a + ': '), h('span', { class: 'val' }, b)));
  }

  // A stat on the Hero tab, as the original's character sheet popup: what it
  // does, what it means now, and where it comes from.
  inspectStat(k) {
    const g = this.game, p = g.player;
    const total = this.statValue(k, true);
    const base = k === 'life' ? p.maxHp : p[k] || 0;
    const talents = ((p.talentBuffs && p.talentBuffs[k]) || 0) + (p.intrinsic[k] || 0);
    let equip = 0;
    for (const s of EQUIP_SLOTS) if (p.equip[s] && p.equip[s].buffs[k]) equip += p.equip[s].buffs[k];
    const buffs = total - base - talents - equip;
    const signed = (n) => (n > 0 ? '+' : '') + n;
    const name = this.statName(k);
    const part = (label, val) => h('div', { class: 'readout' }, h('span', { class: 'dull' }, label + ': '), h('span', { class: 'val' }, val));
    const box = h('div', { class: 'panel' },
      h('h3', {}, k === 'life' ? `HP ${p.totalHp}/${p.totalMaxHp}` : `${name.charAt(0).toUpperCase() + name.slice(1)} ${total}`),
      this.db.descriptions.get(k) ? h('p', { class: 'desc' }, h('i', {}, this.db.descriptions.get(k))) : null,
      ...this.readoutEls(this.statReadout(k, total)),
      h('div', { class: 'breakdown' },
        part(p.name, String(base)),
        talents ? part('Talents', signed(talents)) : null,
        equip ? part('Equipment', signed(equip)) : null,
        buffs ? part('Buffs', signed(buffs)) : null),
      h('button', { onclick: () => this.showCharacter('stats') }, 'Back'));
    this.openOverlay(box);
  }

  talentRanks(t) {
    const g = this.game, p = g.player;
    const have = p.talents[t.Talent] || 0;
    const tiers = g.talentTiers(t);
    const shown = (b) => b && b !== 'none' && STAT_FORMAT[b] !== 'HIDE';
    if (!shown(t.Buff1) && !shown(t.Buff2)) return [];
    const tb = (k) => (p.talentBuffs && p.talentBuffs[k]) || 0;
    const range = (r) => `${r.start}-${r.end} damage`;
    // (as the original's talent popups: without effects that wear off)
    const statEffect = (stat, delta) => {
      const r = this.statReadout(stat, this.statValue(stat, false) + delta);
      return r ? r.map(([a, b]) => `${a}: ${b}`) : null;
    };
    const statText = (extra, stat, val) => {
      const out = [];
      const n = val * (extra + have);
      if (extra + have > 0) {
        const f = STAT_FORMAT[stat] || 'NUMERICAL';
        const num = f === 'NUMERICAL' ? `+${n} ` : f === 'PERCENTAGE' ? `+${n}% ` : f === 'PERCENTAGE_COMPOUND' ? `+${Math.trunc((100 * n) / (100 + n))}% ` : '';
        out.push(num + this.statName(stat));
      }
      const fx = statEffect(stat, val * extra);
      if (fx) out.push(...fx);
      return out;
    };
    const effect = (extra) => {
      switch (t.Talent) {
        case 'T_DOG_TRAIN': {
          let r = null;
          for (const row of this.db.dogStats) if (row.ID === 'DOG' && row.Difficulty === g.difficulty && row.Level <= p.level && (!r || row.Level > r.Level)) r = row;
          if (!r) return [];
          const m = 1 + tb('dogDamage') + extra;
          return [`${Math.trunc(r.DamageMin) * m}-${Math.trunc(r.DamageMax) * m} damage`];
        }
        case 'T_SPELL_DAMAGE': return [range(g.spellDamageRange('FIREBALL', p, extra))];
        case 'T_LEECH': return [range(g.spellDamageRange('LEECH', p, extra))];
        case 'T_POWDER': return [range(g.spellDamageRange('PISTOL', p, extra))];
        case 'T_BOW_POISON': return this.poisonArrowText(t.Buff1Val * (have + extra), t.Buff2Val * (have + extra));
        case 'T_ARCHERY': {
          const out = [range(g.spellDamageRange('BOW', p, extra))];
          if (extra + have !== 0) out.push(`+${Math.round(Math.min(4, extra + have))} bow speed`);
          // the Bow's full recharge (chargeRate: x 7 / (7 - min(4, bowDamage)))
          const bow = p.spells.find((x) => x && x.id === 'BOW') || g.makeSpell('BOW');
          const rate = bow ? g.chargeRate(p, bow) : 0;
          if (rate > 0) {
            const f = (b) => 7 / (7 - Math.min(4, b)), b0 = p.buff('bowDamage');
            const n = Math.ceil(bow.required / ((rate / f(b0)) * f(b0 + extra)) - 1e-9);
            out.push(`Bow recharges in ${n} turn${n === 1 ? '' : 's'}`);
          }
          return out;
        }
        case 'T_WRATH_OF_GOD': {
          const b = p.buff('wrathPower') + extra, m = (100 + p.buff('storm_and_thunder')) / 100;
          return [`${Math.round(4 * b * m)}-${Math.round(10 * b * m)} damage`, `self: ${2 * b}-${5 * b} damage`];
        }
        case 'T_UNARMED': {
          const u = tb('unarmedDamage') + extra;
          let lo = p.damageMin, hi = p.damageMax;
          if (u > 3) {
            lo = Math.round((lo + 3) * Math.pow(1.25, u - 3));
            hi = Math.round((hi + 3 + 0.3) * Math.pow(1.25, u - 3));
          } else {
            lo += u;
            hi += u;
          }
          return [`${lo}-${hi} damage`];
        }
      }
      const out = [];
      if (shown(t.Buff1)) out.push(...statText(extra, t.Buff1, t.Buff1Val));
      if (shown(t.Buff2)) out.push(...statText(extra, t.Buff2, t.Buff2Val));
      return out;
    };
    const lines = [];
    const sec = (title, list) => {
      if (title) lines.push(h('b', {}, title));
      for (const l of list) lines.push(l);
    };
    if (have === 0) {
      if (EFFECT_STATS.has(t.Buff1) || ['T_DOG_TRAIN', 'T_SPELL_DAMAGE', 'T_ARCHERY', 'T_UNARMED'].includes(t.Talent)) sec('Currently:', effect(0));
      sec('First rank:', effect(1));
    } else if (have < tiers) {
      sec('', effect(0));
      sec('Next rank:', effect(1));
    } else sec('', effect(0));
    return lines;
  }

  // A talent's description, its effect per rank, what it needs, and any skill it teaches.
  // A perk (txt_perks): its own description, then the numbers it hides
  inspectPerk(r) {
    const lines = String(this.db.descriptions.get(r.ID) || '').split(/\\n|\n/).filter(Boolean);
    const box = h('div', { class: 'panel' },
      h('div', { class: 'card' }, h('img', { src: this.atlas.iconUrl('perks', r.Sprite, 48) }),
        h('div', {}, h('div', { class: 'name' }, this.db.str(r.ID, prettify(r.ID))),
          h('div', { class: 'line req' }, (String(r.Slot) === '1' ? 'Starting kit' : 'Trait') + ', chosen when this hero began.'),
          ...lines.map((l) => h('div', { class: 'line' }, l)),
          ...this.perkDetailLines(r).map((l) => h('div', { class: 'line' }, h('span', { class: 'effect' }, l))))),
      h('button', { onclick: () => this.showCharacter('stats') }, 'Back'));
    this.openOverlay(box);
  }

  // what a perk's buffs do, where its description leaves the numbers out
  // (each as the game uses them: CqActor kill bonuses, GameState level ends,
  // CqBag gold, the charge rates, CqPlayer.onNewLevel)
  perkDetailLines(r) {
    const out = [];
    if (r.ExtraGold > 0) out.push(`Started you with ${r.ExtraGold} extra gold.`);
    for (const [b, v] of [[r.Buff1, r.Buff1Val], [r.Buff2, r.Buff2Val], [r.Buff3, r.Buff3Val]]) {
      if (!b) continue;
      const line = {
        morale_levelclear: `+${v} morale for each level you clear.`,
        morale_stealthkill: `+${v} morale for each Sneak Attack kill.`,
        morale_fireballkill: `+${v} morale for each kill with Fireball or Ice Blast.`,
        morale_goldbonus: `+${v} morale for each gold coin you pick up.`,
        morale_stunnedkill: `+${v} morale for each kill on an enemy that is asleep, paralysed or dazed.`,
        morale_paladinkill: `+${v} morale for each kill on an enemy under Judgement, or ${2 * v} with Righteous Fury's critical.`,
        morale_combine: `+${v} morale for each successful Combine.`,
        berserk_speed: `Berserk and Frenzy charge ${v}% faster.`,
        sneak_daze: `A Sneak Attack dazes for about ${Math.round(0.35 * v / 6)} to ${Math.round(v / 6)} turns instead of dealing extra damage.`,
        dog_resurrect_speed: `Your dog's resurrection charges ${v === 100 ? 'twice' : (100 + v) / 100 + ' times'} as fast.`,
        vision_boost: `Sight in dark areas grows by ${v / 10} tiles (up to ${Math.round(8.2 * 0.65 * 10) / 10}).`,
        bow_speed: v === -50 ? 'Your Bow charges at half speed.' : `Your Bow charges ${Math.abs(v)}% ${v < 0 ? 'slower' : 'faster'}.`,
        spitting_blood: `-1 attack while at 75% health or more. Below half health, +${v}% chance to crit, and those crits blind for about ${Math.round(v / 6)} to ${Math.round(2 * v / 6)} turns.`,
        legendary_drop: `+${v}% chance that a chest holds a legendary, while legendaries can still turn up.`,
        earn_rent: `+${v} gold on every new level (${Math.round(v / 2)} in the Tower).`,
      }[b];
      if (line) out.push(line);
    }
    return out;
  }

  inspectTalent(t, effect) {
    const g = this.game;
    const p = g.player;
    const have = p.talents[t.Talent] || 0;
    const lines = [];
    // (CqCharacterTalent.updateTalentPopup: the Tower has its own Tinkerer text)
    const d = (t.Talent === 'T_TINKERER' && g.isTower && this.db.descriptions.get('T_TINKERER_TOWER')) || this.db.descriptions.get(t.Talent);
    if (d) lines.push(d);
    // stat gains per rank (a taught skill is described below instead)
    lines.push(...this.talentRanks(t));
    if (t.Talent === 'T_WILLPOWER') lines.push('Your Wisps\' spells get past resistance the same way.');
    // the skill it teaches: only what the description doesn't already say
    const sp = t.NewSkill ? g.makeSpell(t.NewSkill) : null;
    if (sp) {
      const r = sp.row;
      if (t.OldSkill) lines.push('Replaces ' + this.db.str(t.OldSkill, t.OldSkill));
      for (const [b, v] of [[r.Buff1, r.Buff1Val], [r.Buff2, r.Buff2Val], [r.Buff3, r.Buff3Val]]) if (b) lines.push(`${v > 0 ? '+' : ''}${v} ${this.statName(b)}`);
      if (r.Duration > 0) lines.push(`Lasts ${Math.round(Math.floor(r.Duration * g.diff.spellDur) / 6)} turns`);
      const T = r.Target;
      lines.push(T === 0 ? 'Cast on yourself' : T === 2 ? `Target an empty spot within ${r.Range}` : T === 4 ? 'Target an adjacent enemy' : T === 5 ? `Target an ally within ${r.Range}` : `Range ${r.Range}`);
      if (sp.magical) lines.push('Magical: can be resisted and dispelled');
      lines.push(...this.rechargeLines(sp));
    }
    const req = [];
    req.push(`Ranks ${have}/${g.talentTiers(t) >= 99 ? '∞' : g.talentTiers(t)}`);
    req.push(`needs level ${t.MinLevel}`);
    const list = g.talentList();
    const pre = [t.Precursor1, t.Precursor2].filter((k) => k >= 0).map((k) => list.find((x) => x.Index === k)).filter(Boolean);
    if (pre.length) req.push('a rank in ' + pre.map((x) => this.db.str(x.Talent, x.Talent)).join(' or '));
    if (t.OldSkill) req.push(this.db.str(t.OldSkill, t.OldSkill) + ' in your spells');
    const ex = t.Exclusive >= 0 ? list.find((x) => x.Index === t.Exclusive) : null;
    // CqCharacterTalent.updateTalentPopup: what still stands in the way, in red
    const bad = [];
    if (!have) {
      if (p.level < t.MinLevel) bad.push('Minimum level: ' + t.MinLevel);
      if (pre.length && !pre.some((x) => p.talents[x.Talent] > 0)) bad.push('Buy previous talent.');
      const consecrate = t.Buff1 === 'consecrate' || t.Buff2 === 'consecrate';
      if (consecrate && p.buff('unconsecrate') > 0) bad.push('You have forsaken this gift.');
      else if (ex && p.talents[ex.Talent] > 0) bad.push('You cannot have both of these talents.');
      if (t.OldSkill && !p.spells.some((s) => s && s.id === t.OldSkill)) bad.push('You must have the skill this upgrades.');
    }
    const box = h('div', { class: 'panel' },
      h('div', { class: 'card' }, h('img', { src: this.atlas.iconUrl('spells', t.Sprite, 48) }),
        h('div', {}, h('div', { class: 'name' }, this.db.str(t.Talent, prettify(t.Talent.replace(/^T_/, '')))),
          ...lines.map((l) => h('div', { class: 'line' }, l)),
          h('div', { class: 'line req' }, req.join(', ') + '.'),
          ex ? h('div', { class: 'line req' }, "Can't be taken with " + this.db.str(ex.Talent, ex.Talent) + '.') : null,
          ...bad.map((l) => h('div', { class: 'line bad' }, '* ' + l)))),
      h('button', { onclick: () => this.showCharacter('talents') }, 'Back'));
    this.openOverlay(box);
  }

  inspectItem(it, back = null, beltSlot = null) {
    const box = h('div', { class: 'panel' });
    const g = this.game;
    // a belt item can be used or dropped from here, as the original's item dialog
    const belt = beltSlot != null && g && g.state === 'ready';
    put(box, this.itemCard(it, null, null, true), h('div', { class: 'row' },
      h('button', { onclick: () => (back ? back() : this.closeOverlay()) }, back ? 'Back' : 'Close'),
      belt ? h('button', { onclick: () => { g.dropHere('belt', beltSlot); this.closeOverlay(); this.cancelMode(); this.updateHud(); } }, this.db.str('UI_DROP', 'Drop')) : null,
      belt ? h('button', { class: 'big', onclick: () => { this.closeOverlay(); this.cancelMode(); this.tapBelt(beltSlot); } }, this.db.str('UI_USE', 'Use')) : null));
    this.openOverlay(box);
  }

  // Whether the skill or item being aimed can be used on your own tile.
  targetsSelf() {
    const g = this.game, p = g.player, m = this.mode;
    if (!m) return false;
    if (m.type === 'cast') {
      const s = p.spells[m.slot];
      return !!s && g.validTarget(p, s, p.x, p.y);
    }
    const it = m.type === 'useLoot' ? m.loot && m.loot.item : p.belt[m.slot];
    return !!it && !!g.resolvePlayerTarget(g.srcFromItem(it), p.x, p.y, false);
  }

  validTargets() {
    const g = this.game;
    if (!this.mode) return null;
    const p = g.player;
    const out = [];
    if (this.mode.type === 'cast') {
      const s = p.spells[this.mode.slot];
      const r = Math.ceil(s.range) + 1;
      for (let y = p.y - r; y <= p.y + r; y++) for (let x = p.x - r; x <= p.x + r; x++) {
        const kind = g.spellTargetKind(s);
        if ((kind === 'tile' || kind === 'enemyOrTile') && !g.actorAt(x, y)) continue; // don't paint every floor tile
        if (g.validTarget(p, s, x, y)) out.push([x, y]);
      }
    } else {
      // a find used where it lies isn't on the belt; and a tap on yourself cancels it
      const loot = this.mode.type === 'useLoot';
      const it = loot ? this.mode.loot && this.mode.loot.item : p.belt[this.mode.slot];
      if (!it) return out;
      const S = g.srcFromItem(it);
      for (const a of g.allActors()) if (!(loot && a === p) && g.resolvePlayerTarget(S, a.x, a.y, false)) out.push([a.x, a.y]);
    }
    return out;
  }

  // The tiles a targeted spell can reach: in sight and within its range.
  rangeTiles() {
    const g = this.game;
    if (!g || !this.mode || this.mode.type !== 'cast') return null;
    const p = g.player, s = p.spells[this.mode.slot], m = g.map;
    if (!s || !(s.range > 0)) return null;
    const out = [], r = Math.ceil(s.range);
    for (let y = p.y - r; y <= p.y + r; y++)
      for (let x = p.x - r; x <= p.x + r; x++) {
        if (!m.inb(x, y) || (x === p.x && y === p.y) || Math.hypot(x - p.x, y - p.y) > s.range) continue;
        if (!g.visible(x, y) || m.opaque(x, y)) continue;
        out.push([x, y]);
      }
    return out;
  }

  toast(text) {
    const g = this.game;
    if (g) {
      g.log.push(text);
      if (g.log.length > 60) g.log.shift();
    }
    this.addNote(text);
  }

  // GameState's level ending: on the stairs a white flash, "Area Cleared" and
  // the level-up sting; at 1.2 s healing ("Healed", a chime) and its line; at
  // 2.8 s a quarter second fade to black; at 3.4 s the next level.
  descend() {
    const g = this.game;
    if (!g || this.levelEnding) return;
    this.autoPath = null;
    // (a locked Tower door, without its key, says so at once)
    const locked = g.isTower && (g.levelIndex + 1) % 4 === 0 && !g.player.belt.some((b) => b && b.id === 'KEY_TOWER');
    if (!g.atExit() || g.state !== 'ready' || g.prompt || locked) {
      g.playerAct({ type: 'descend' });
      this.snapCam = true;
      this.flushEvents();
      this.updateHud();
      return;
    }
    const p = g.player, s = (id, fb) => g.db.str(id, fb);
    const blocked = p.buff('blockAutoHealing') !== 0;
    this.levelEnding = true;
    this.cutscene = true;
    // (runLevelExit clears the popups first)
    this.renderer.clearFloats();
    // (a level's title card still showing makes way for the banner)
    this.renderer.title = null;
    this.mode = null;
    this.renderer.screenFlash = { color: '255,255,255', base: 128 / 255, t: 0, dur: 0.5 };
    // (it drops in from above the screen over a second, as showLevelEnding(1))
    const el = h('div', { class: 'levelend' }, h('div', { class: 'l1 drop' }, s('UI_LEVELCOMPLETE1', 'Area Cleared')));
    this.root.append(el);
    this.audio && this.audio.sfx('levelup');
    // the level-clear trait's morale, at once (GameState.update, stage 1)
    const mor = p.buff('morale_levelclear');
    if (mor > 0 && g.meta) {
      g.givePerkMoraleBonus(mor, true);
      g.levelClearMoraleGiven = true;
      this.renderer.addFloat(p.x, p.y, `+${mor} Morale`, '#00ffff');
    }
    const still = () => this.game === g;
    setTimeout(() => {
      if (!still()) return el.remove();
      el.append(h('div', { class: 'l3' + (blocked ? ' blocked' : '') }, blocked ? s('UI_LEVELCOMPLETE3X', 'Healing Blocked by Rosary') : s('UI_LEVELCOMPLETE3', 'Health Restored')));
      // (ours) a Classicist's MP bar fills at the same moment
      g.refillManaAtExit();
      if (blocked) this.updateHud();
      if (!blocked) {
        // healed now, as the original (the exit itself heals again, to no effect)
        p.hp = p.maxHp;
        if (g.dog && g.dog.alive) g.dog.hp = g.dog.maxHp;
        this.updateHud();
        this.renderer.addFloat(p.x, p.y, s('POPUP_HEALED', 'Healed'), '#0080ff');
        this.audio && this.audio.sfx('potionequipped');
      }
    }, 1200);
    const black = h('div', { class: 'fadeblack' });
    setTimeout(() => {
      if (!still()) return;
      this.root.append(black);
      requestAnimationFrame(() => black.classList.add('on'));
    }, 2800);
    setTimeout(() => {
      el.remove();
      black.remove();
      this.levelEnding = false;
      this.cutscene = false;
      if (!still()) return;
      this.renderer.clearFloats();
      // the healing and its sound have already been shown
      g.quietExit = true;
      g.playerAct({ type: 'descend' });
      g.quietExit = false;
      g.lastExit = null;
      this.snapCam = true;
      this.flushEvents();
      this.updateHud();
    }, 3400);
  }

  // ---------- input ----------
  bindInput() {
    let start = null;
    // browsers start sound only from a tap or a key; iOS Safari counts the
    // end of a touch (and the click), not its start, so listen for all of them
    const unlock = () => this.audio && this.audio.unlock();
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(ev, unlock, true);
    // coming back to the app: sound picks up again
    document.addEventListener('visibilitychange', () => { if (this.audio) document.hidden ? this.audio.sleep() : this.audio.wake(); });
    window.addEventListener('pagehide', () => this.audio && this.audio.sleep());
    window.addEventListener('blur', () => this.audio && document.hidden && this.audio.sleep());
    window.addEventListener('pageshow', () => this.audio && this.audio.wake());
    this.canvas.addEventListener('pointerdown', (e) => {
      start = { x: e.clientX, y: e.clientY, t: performance.now() };
      clearTimeout(this.pressTimer);
      this.pressTimer = setTimeout(() => {
        if (!start) return;
        const r = this.canvas.getBoundingClientRect();
        const [tx, ty] = this.renderer.screenToTile(start.x - r.left, start.y - r.top);
        start = null;
        this.inspect(tx, ty);
      }, 450);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) clearTimeout(this.pressTimer);
    });
    this.canvas.addEventListener('pointerup', (e) => {
      clearTimeout(this.pressTimer);
      if (!start || !this.game) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      const dist = Math.hypot(dx, dy);
      start = null;
      if (dist > 30) {
        if (Math.abs(dx) > Math.abs(dy)) this.doCmd({ type: 'move', dx: Math.sign(dx), dy: 0 });
        else this.doCmd({ type: 'move', dx: 0, dy: Math.sign(dy) });
        return;
      }
      const r = this.canvas.getBoundingClientRect();
      const [tx, ty] = this.renderer.screenToTile(e.clientX - r.left, e.clientY - r.top);
      this.tapTile(tx, ty);
    });
    window.addEventListener('keydown', (e) => {
      if (!this.game || this.overlayOpen) {
        if (e.key === 'Escape' && this.overlayOpen && this.game) this.closeOverlay();
        return;
      }
      const k = e.key;
      const moves = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0] };
      if (moves[k]) {
        e.preventDefault();
        if (e.repeat && performance.now() < this.nextActionAt) return;
        this.autoPath = null;
        if (this.mode && this.mode.type === 'tech') {
          this.mode = null;
          return this.doCmd({ type: 'tech', dx: moves[k][0], dy: moves[k][1] }, true, false, true);
        }
        if (this.mode && this.mode.type === 'guard') {
          const kind = this.mode.kind;
          this.mode = null;
          return this.doCmd({ type: 'guard', kind, dx: moves[k][0], dy: moves[k][1] }, false, false, true);
        }
        if (this.mode) this.cancelMode();
        this.doCmd({ type: 'move', dx: moves[k][0], dy: moves[k][1] }, false, false, !e.repeat);
      } else if (k === ' ' || k === '.') {
        e.preventDefault();
        this.doCmd({ type: 'wait' }, false, false, !e.repeat);
      } else if (k === 't' && this.game.isAct5() && this.game.a5Mode === 'tech') {
        e.preventDefault();
        this.toggleTech();
      } else if ((k === 'q' || k === 'e') && this.game.a5Rules()) {
        e.preventDefault();
        if (!e.repeat) this.guardTap(k === 'q' ? 'blow' : 'spell');
      } else if (k === 'Enter' || k === '>') this.descend();
      else if (/^[1-5]$/.test(k)) this.tapSpell(+k - 1);
      else if ('zxcvbn'.includes(k) && k.length === 1) this.tapBelt('zxcvbn'.indexOf(k));
      else if (k === 'Escape') this.mode ? this.cancelMode() : this.showMenu();
      else if (k === 'i' || k === 'c') this.showCharacter();
    });
  }

  tapTile(x, y) {
    const g = this.game;
    if (!g || g.state !== 'ready') return;
    const p = g.player;
    if (this.mode && this.mode.type === 'inspect') return this.inspect(x, y, true);
    // a tap on yourself, when you aren't a target for it, cancels; a find used
    // where it lies has no button to tap again, so for it a tap on yourself
    // always cancels, as its banner says (a powder or bomb thrown at your own
    // tile would only catch you in it)
    if (this.mode && x === p.x && y === p.y && (this.mode.type === 'useLoot' || !this.targetsSelf())) return this.cancelMode();
    if (this.mode) {
      if (this.mode.type === 'tech') this.doCmd({ type: 'tech', x, y }, true);
      else if (this.mode.type === 'guard') {
        const f = g.a5FaceToward(x - p.x, y - p.y);
        const kind = this.mode.kind;
        this.mode = null;
        this.doCmd({ type: 'guard', kind, dx: f[0], dy: f[1] });
      }
      else if (this.mode.type === 'cast') this.doCmd({ type: 'cast', slot: this.mode.slot, x, y }, true);
      else if (this.mode.type === 'useLoot') this.doCmd({ type: 'useLoot', loot: this.mode.loot, x, y }, true);
      else this.doCmd({ type: 'use', slot: this.mode.slot, x, y }, true);
      return;
    }
    const d = Math.abs(x - p.x) + Math.abs(y - p.y);
    if (d === 0) {
      if (g.atExit()) return this.descend();
      return this.doCmd({ type: 'wait' });
    }
    if (d === 1) return this.doCmd({ type: 'move', dx: x - p.x, dy: y - p.y });
    // Act 5 (experimental), Facing: a foe on a corner tile can be struck
    if (d === 2 && Math.abs(x - p.x) === 1 && g.a5Facing && g.a5Facing()) {
      const a = g.actorAt(x, y);
      if (a && g.hostile(p, a)) return this.doCmd({ type: 'move', dx: x - p.x, dy: y - p.y });
    }
    // tapping a far tile does nothing unless tap-to-walk is turned on in the menu
    if (!getJson('tapwalk', false)) return;
    if (!g.map.inb(x, y) || !g.map.seen[g.map.i(x, y)]) return;
    const a = g.actorAt(x, y);
    const goal = [x, y];
    this.autoPath = { goal, approach: a && g.hostile(p, a) ? a : null };
  }

  // One step of a multi-tile walk. Walking toward an enemy stops next to it:
  // attacking always takes its own tap.
  autoStep() {
    const g = this.game;
    if (!this.autoPath || g.state !== 'ready' || g.prompt || this.overlayOpen) return;
    const p = g.player;
    const ap = this.autoPath;
    const hostiles = g.mobs.filter((m) => m.alive && g.hostile(p, m) && g.visible(m.x, m.y));
    const visibleIds = hostiles.map((m) => m.id).sort().join(',');
    const stop = () => (this.autoPath = null);
    if (ap.seen == null) ap.seen = visibleIds;
    else if (!ap.approach && visibleIds !== ap.seen && hostiles.length > ap.seen.split(',').filter(Boolean).length) return stop();
    if (ap.hp != null && p.totalHp < ap.hp) return stop();
    ap.hp = p.totalHp;
    const tgt = ap.approach;
    if (tgt && !tgt.alive) return stop();
    // walk only to where the enemy stood when tapped; never chase it
    const goal = ap.goal;
    const adjacentTo = (a) => Math.abs(a.x - p.x) + Math.abs(a.y - p.y) === 1;
    if (tgt && adjacentTo(tgt)) return stop();
    if (!tgt && hostiles.some(adjacentTo)) return stop();
    if (p.x === goal[0] && p.y === goal[1]) return stop();
    if (tgt && Math.abs(goal[0] - p.x) + Math.abs(goal[1] - p.y) === 1 && g.actorAt(goal[0], goal[1])) return stop();
    const path = g.findPath(p, p.x, p.y, goal[0], goal[1], 3000, { known: true, avoidActors: true });
    if (!path || !path.length) return stop();
    const [nx, ny] = path[0];
    const occ = g.actorAt(nx, ny);
    if (occ && occ.kind !== 'dog') return stop();
    const before = [p.x, p.y];
    this.doCmd({ type: 'move', dx: nx - p.x, dy: ny - p.y }, false, true);
    if (p.x === before[0] && p.y === before[1]) return stop();
    if (!tgt && (g.lootAt(p.x, p.y) || g.atExit()) && p.x === ap.goal[0] && p.y === ap.goal[1]) stop();
  }

  // `tap` marks a fresh press: it acts at once, so two quick taps give two
  // turns; only holding is paced at one action per MIN_ACTION_MS.
  // Act 5 (experimental): the rule set a saved run was started with, by name
  // (older saves keep it only inside the full state)
  a5ModeName(sv) {
    let id = sv.a5Mode;
    if (!id && sv.full) {
      const m = JSON.stringify(sv.full).match(/"a5Mode":"(\w+)"/);
      id = m ? m[1] : 'tiles';
    }
    const row = ACT5_MODES.find(([k]) => k === (id || 'tiles'));
    return row ? row[1] : 'Marked Tiles';
  }

  // Parry and Absorb. Facing: the button arms it, an arrow or a tile picks
  // the way to guard, and the button again cancels.
  guardTap(kind) {
    const g = this.game;
    if (!g || !g.a5Rules()) return;
    if (!g.a5Facing()) {
      if (this.mode) this.cancelMode();
      return this.doCmd({ type: 'guard', kind }, false, false, true);
    }
    // (the button again cancels, as Tech's does: guarding the way you
    // already face by a second tap was too easy to do by mistake)
    if (this.mode && this.mode.type === 'guard' && this.mode.kind === kind) return this.cancelMode();
    if (this.mode) this.mode = null;
    const name = kind === 'blow' ? 'Parry' : 'Absorb';
    this.mode = { type: 'guard', kind, hint: `${name}: which way? Tap an arrow or a tile (${name} again cancels)` };
    this.updateHud();
  }

  // Techniques: the button arms it (aim with an arrow or a tile); again cancels
  toggleTech() {
    const g = this.game;
    if (!g || !g.isAct5() || g.a5Mode !== 'tech') return;
    if (this.mode && this.mode.type === 'tech') return this.cancelMode();
    if (!g.a5TechReady()) return this.toast(`Your technique is ready in ${g.player.a5TechCd} moves.`);
    const T = TECHS[g.player.classId] || TECHS.FIGHTER;
    this.mode = { type: 'tech', hint: `${T.name}: ${T.aim === 'dir' ? 'pick a direction with the arrows, or tap a tile next to you' : `tap a tile up to ${T.range} away`}` };
    this.updateHud();
  }

  // Bubbles: build the pattern from the attacks your guard would meet, play
  // it, and guard with the share of it you hit
  guardBubbles(cmd) {
    const g = this.game, p = g.player;
    const incoming = g.a5Incoming(cmd.kind).map((m) => ({ mobId: m.mobId, move: m.windup.move, kind: m.windup.kind === 'mixed' ? cmd.kind : m.windup.kind, dir: [p.x - m.x || 0.01, p.y - m.y] }));
    if (!incoming.length || window.__noBubbles) return this.doCmd({ ...cmd, quality: 1 });
    const r = this.canvas.getBoundingClientRect();
    const box = { cx: r.left + r.width / 2, cy: r.top + r.height * 0.4, unit: Math.min(r.width * 0.42, r.height * 0.3) };
    const objs = buildBubbles(incoming, g.difficulty || 0, box);
    this.bubbling = true;
    new BubbleRunner(document.body).run(objs, g.difficulty || 0).then(({ hits, total }) => {
      this.bubbling = false;
      const q = total ? hits / total : 1;
      this.toast(q >= 1 ? 'Perfect!' : `${hits} of ${total}`);
      this.doCmd({ ...cmd, quality: q }, false, false, true);
    });
  }

  doCmd(cmd, fromTargeting = false, fromAuto = false, tap = false) {
    const g = this.game;
    if (!g || g.state !== 'ready' || this.overlayOpen || this.cutscene || this.bubbling) return;
    // Act 5 (experimental), Bubbles: a guard against what's coming takes
    // its pattern first
    if (cmd.type === 'guard' && g.a5Mode === 'bubbles' && cmd.quality == null) return this.guardBubbles(cmd);
    if (cmd.type === 'use') this.dismissHint('items');
    if (!fromAuto) this.autoPath = null;
    // the Tower's stairs are climbed by stepping up into them: the level
    // ending plays first, as on any other stairs
    if (cmd.type === 'move' && cmd.dx === 0 && cmd.dy === -1 && g.isTower && g.onTowerStairs()) return this.descend();
    const now = performance.now();
    if (tap) this.queued = null;
    else if (now < this.nextActionAt) {
      // too soon: remember the latest request and run it when the cooldown ends
      if (!fromAuto) this.queued = [cmd, fromTargeting];
      return;
    }
    const used = g.playerAct(cmd);
    if (fromTargeting) {
      if (used || g.state !== 'ready') this.mode = null;
      else {
        this.toast('Not a valid target.');
        this.audio && this.audio.sfx('beeps_fail', 0.5);
        return;
      }
    }
    if (used) {
      this.nextActionAt = now + MIN_ACTION_MS;
      g.run();
    }
    this.flushEvents();
    this.updateHud();
  }

  flushEvents() {
    const g = this.game;
    if (!g) return;
    const evs = g.events.splice(0);
    let delay = 0; // seconds until the projectile in flight lands
    // a landing waits for its projectile, unless the run has ended meanwhile
    const later = (e, d) => setTimeout(() => this.game === g && this.playEvent(e), d * 1000);
    for (const e of evs) {
      if (e.type === 'flyStart' || e.type === 'flyBounce') {
        delay += this.renderer.launch(e.a, e.v, e.s, delay);
        continue;
      }
      if (e.type === 'flyEnd') {
        delay = 0;
        continue;
      }
      // a blow that lands a moment after the move that causes it
      if (e.type === 'wait') {
        delay += e.t;
        continue;
      }
      if (e.type === 'death' && e.a) {
        if (delay > 0) this.renderer.linger(e.a, delay);
        // CqMob.doDeathEffect: the act bosses die slowly (2.22 s at 0.45 of
        // the spin) and bleed 15 drops; CqPlayer.doDeathEffect: so does your
        // last death, while one an Ankh will undo is the usual 1 s
        const boss = ['minotaur_boss', 'dragon_boss', 'final_boss'].includes(e.a.sprite);
        const last = e.a.isPlayer && !e.a.alive;
        this.renderer.die(e.a, e.loot, delay, boss || last ? { dur: 2.22, mult: 0.45, at: { x: e.a.x, y: e.a.y } } : {});
        if (boss) setTimeout(() => this.game === g && this.renderer.particles(e.a.x, e.a.y, 15, 0.4, 'injure', 44 / 32), delay * 1000);
      }
      // a drop waits for the blow that caused it, hidden until then
      if (e.type === 'lootFly') {
        this.renderer.flyLoot(e.l, e.from, e.dur, delay, e.orb);
        continue;
      }
      // (some land a set time after the rest: e.after)
      const d = delay + (e.after || 0);
      if (d > 0 && LANDING.has(e.type)) later(e, d);
      else this.playEvent(e);
    }
    this.afterEvents();
  }

  playEvent(e) {
    const g = this.game;
    if (!g) return;
    {
      if (e.type === 'ankh') this.ankhRevival(e);
      if (e.type === 'msg') {
        if (e.delay) setTimeout(() => this.game === g && this.addNote(e.text), e.delay * 1000);
        else this.addNote(e.text);
      }
      else if (e.type === 'injured') this.renderer.injure(e.a);
      else if (e.type === 'actorBurst') this.renderer.actorBurst(g, e.a);
      else if (e.type === 'sparks') this.renderer.shootBall(e.from, e.to, SPARK_COLORS, null);
      else if (e.type === 'ball') this.renderer.shootBall(e.from, e.to, e.colors, null);
      else if (e.type === 'pickupFx') this.renderer.addPickup(e.x, e.y, e.sheet, e.sprite);
      else if (e.type === 'sparkle') this.renderer.particles(e.x, e.y, e.n, 0.2, 'chest');
      else if (e.type === 'smoke') this.renderer.smoke(e.x, e.y, e.n);
      else if (e.type === 'itemFall') this.renderer.itemFall(e.from, e.to, e.sheet, e.sprite);
      else if (e.type === 'actorSlide') this.renderer.slideFrom(e.a, e.from[0], e.from[1]);
      else if (e.type === 'flyIn') (this.renderer.flyIn || (this.renderer.flyIn = new Map())).set(e.a, performance.now() + e.delay * 1000);
      else if (e.type === 'flyOut') this.renderer.flyOut(e.a, e.at, e.face);
      else if (e.type === 'slotHold') {
        // the slot shows empty until the refund lands
        (this.slotHold || (this.slotHold = new Map())).set(e.s, performance.now() + e.t * 1000);
        setTimeout(() => this.game === g && this.updateHud(), e.t * 1000 + 20);
      }
      else if (e.type === 'spellBurst') this.renderer.spellBurst(e.x, e.y, e.s);
      else if (e.type === 'text') this.renderer.addFloat(e.x, e.y, e.text, e.color, e.dmg, e.now);
      else if (e.type === 'hit') {
        // CqActor.attackOther: a blow that lands tints the victim red and
        // knocks it back a step's breadth from the attacker (runDodge)
        this.renderer.flash(e.d);
        this.renderer.bump(e.a, e.d);
        if (e.d && e.a) {
          const dx = e.d.x - e.a.x, dy = e.d.y - e.a.y;
          this.renderer.hop(e.d, Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 1 : 3) : dy > 0 ? 0 : 2);
        }
      } else if (e.type === 'swing' || e.type === 'killBlow') this.sound(e);
      else if (e.type === 'miss' || e.type === 'block' || e.type === 'death' || e.type === 'cast' || e.type === 'levelup' || e.type === 'step') {
        if (e.type === 'miss' || e.type === 'block') {
          this.renderer.bump(e.a, e.d);
          // applyMeleeEffect(..., false): the shield mark on the attacker's side
          if (e.d && e.a) {
            const X = e.a.x - e.d.x, Y = e.a.y - e.d.y;
            this.renderer.blockMark(e.d, Math.abs(X) > Math.abs(Y) ? (X > 0 ? 'r' : 'l') : Y > 0 ? 'd' : 'u');
          }
        }
        this.sound(e);
      }
      else if (e.type === 'sfx') {
        // (some come a moment later, as the original's Actuate timers)
        if (e.delay) setTimeout(() => this.game === g && this.audio && this.audio.sfx(e.name, e.vol || 1), e.delay * 1000);
        else this.audio && this.audio.sfx(e.name, e.vol || 1);
      }
      else if (e.type === 'startle') this.renderer.hop(e.a, 2);
      else if (e.type === 'playerInjured') {
        // as the original's doPlayerInjureEffect: a red flash at 20% health or less
        const p = g.player;
        if (p.totalHp / p.totalMaxHp <= 0.2) this.renderer.screenFlash = { color: '255,0,0', t: 0, dur: 0.2 };
      }
      else if (e.type === 'save') this.autosave(true);
      else if (e.type === 'pan') this.startPan(e);
      // (a change of music due later is dropped if you've left the run by then)
      else if (e.type === 'music') setTimeout(() => this.game === g && this.audio && (e.name ? this.audio.playMusic(e.name) : this.audio.endMusic()), (e.delay || 0) * 1000);
      else if (e.type === 'fadeOut') this.renderer.die(e.a, false, 0, { fade: true, dur: 2 });
      else if (e.type === 'newLevel') {
        this.snapCam = true;
        // the original flashes half-white when a level ends (staged in descend;
        // a level reached any other way still flashes here)
        if (g.levelIndex > 0 && g.lastExit) this.renderer.screenFlash = { color: '255,255,255', base: 128 / 255, t: 0, dur: 0.5 };
        this.renderer.title = g.isTower ? { text: e.title, sub: 'The Tower', t: 0 } : { text: e.title || `Level ${g.levelIndex + 1}`, sub: `${g.db.str('ACT' + g.chapter, 'Act ' + g.chapter)} · ${g.levelIndex + 1} of ${g.plotRows.length}`, t: 0 };
        this.mode = null;
        this.autoPath = null;
        // GameUI.showLevelEnding: what the stairs did for you
        if (g.lastExit) {
          const s = (id, fb) => g.db.str(id, fb);
          const el = h('div', { class: 'levelend' }, h('div', { class: 'l1' }, s('UI_LEVELCOMPLETE1', 'Area Cleared')),
            h('div', { class: 'l3' + (g.lastExit.blocked ? ' blocked' : '') }, g.lastExit.blocked ? s('UI_LEVELCOMPLETE3X', 'Healing Blocked by Rosary') : s('UI_LEVELCOMPLETE3', 'Health Restored')));
          g.lastExit = null;
          this.root.append(el);
          // the original shows this between levels and clears it as the next
          // begins, so the new level's name waits until it has gone
          if (this.renderer.title) this.renderer.title.t = -2.5;
          setTimeout(() => el.classList.add('gone'), 2000);
          setTimeout(() => el.remove(), 2800);
        }
        this.audio && this.audio.playMusic(g.plotRow.Music || 'MainThemeOne');
        // GameUI.showPlotDlg: under a story level's name, a line for your class
        // (<Intro>_<CLASS>), shown as the Tower's floor lines are
        const classLine = e.intro && g.player && ((g.a5Mode === 'classic' && g.db.descriptions.get(e.intro + '_CLASSIC')) || g.db.descriptions.get(e.intro + '_' + g.player.classId) || g.db.descriptions.get(e.intro + '_ALL'));
        if (e.intro) setTimeout(() => this.showIntro(e.intro, e.title, classLine), 50);
        // a tower floor's line of story, under its floor headline
        const twr = e.towerText && g.db.descriptions.get(e.towerText);
        if (twr) setTimeout(() => this.openOverlay(h('div', { class: 'panel' }, h('h3', {}, e.title), h('p', { class: 'story' }, twr.replace(/\\n/g, '\n')), h('button', { class: 'big', onclick: () => this.closeOverlay() }, 'Onward'))), 50);
      } else if (e.type === 'levelup') this.levelUpPending = true;
    }
  }

  // A boss's entrance (the original's panToActor): input waits, the HUD
  // hides, the camera goes to the actor with sight around it, its name shows
  // after a second and a half, and then everything comes back.
  startPan(e) {
    const g = this.game;
    this.cutscene = true;
    this.mode = null;
    this.autoPath = null;
    setTimeout(() => {
      this.renderer.camFocus = e.a;
      g.panView = e.at;
      g.updateFov();
      this.hudTop.style.visibility = this.hudBottom.style.visibility = this.pad.style.visibility = 'hidden';
      setTimeout(() => {
        if (e.name) this.renderer.bossName = { text: e.name.toUpperCase(), t: 0, hold: Math.max(0, e.dur - 1.2) };
      }, 1500);
      setTimeout(() => {
        this.renderer.camFocus = null;
        g.panView = null;
        g.inCutscene = false;
        g.updateFov();
        this.cutscene = false;
        this.hudTop.style.visibility = this.hudBottom.style.visibility = this.pad.style.visibility = '';
        this.updateHud();
      }, e.dur * 1000);
    }, e.delay * 1000);
  }

  afterEvents() {
    const g = this.game;
    if (g.state === 'dead') {
      this.autoPath = null;
      // the death screen and its sting belong to this death: not if you've
      // left for the title meanwhile, nor once a continue has you back up
      const still = () => this.game === g && g.state === 'over' && !g.player.alive;
      // CqPlayer.doDeathEffect: the music stops; at 1.7 s the HUD goes, the
      // losing sting plays and the game over screen opens; each monster in
      // sight has an 80% chance to take one more turn 2 to 6 s in
      this.audio && (this.audio.endMusic(), setTimeout(() => still() && this.audio.sfx('lose'), 1700));
      setTimeout(() => {
        if (!still()) return;
        this.hudTop.style.visibility = this.hudBottom.style.visibility = this.pad.style.visibility = 'hidden';
        this.showDeath();
      }, 1700);
      for (const mo of g.mobs) {
        if (!mo.alive || !g.visible(mo.x, mo.y) || !(Math.random() < 0.8)) continue;
        setTimeout(() => {
          if (!still() || !mo.alive) return;
          g.advanceMob(mo);
          this.flushEvents();
        }, (2 + 4 * Math.random()) * 1000);
      }
      g.state = 'over';
    } else if (g.state === 'won') {
      this.autoPath = null;
      this.mode = null;
      // GameState.onCompleteFinalLevel: the HUD goes at 1.7 s and the win
      // sting plays at 2.2; every monster in sight that isn't asleep takes
      // fright at 2.5 to 3.5 s, turns to you and keeps fleeing; the act's
      // clear screen comes at 7.7 s
      this.cutscene = true;
      const still = () => this.game === g;
      const END = 7.7;
      this.audio && (this.audio.endMusic(), setTimeout(() => still() && this.audio.sfx('win', 0.75), 2200));
      setTimeout(() => {
        if (still()) this.hudTop.style.visibility = this.hudBottom.style.visibility = this.pad.style.visibility = 'hidden';
      }, 1700);
      const step = (fn) => () => {
        if (!still()) return;
        fn();
        this.flushEvents();
      };
      for (const m of g.mobs) {
        if (!m.alive || m.kind !== 'mob' || m.faction !== 'monster' || m.has('sleep') || !g.visible(m.x, m.y)) continue;
        let t = 2.5 + Math.random();
        setTimeout(step(() => g.scareMob(m)), t * 1000);
        t += 0.25 + 0.75 * Math.random();
        while (t < END) {
          setTimeout(step(() => g.advanceMob(m)), t * 1000);
          t += 0.5 + 0.75 * Math.random();
        }
      }
      setTimeout(() => {
        if (!still()) return;
        this.cutscene = false;
        this.hudTop.style.visibility = this.hudBottom.style.visibility = this.pad.style.visibility = '';
        this.showVictory(g.chapter);
      }, END * 1000);
      g.state = 'over';
    }
    if (g.turns !== this.savedTurn || g.levelIndex !== this.savedLevel) {
      this.savedTurn = g.turns;
      this.savedLevel = g.levelIndex;
      this.autosave(true);
    }
    this.updateHints();
    if (g.prompt && !this.overlayOpen) {
      this.autoPath = null;
      if (g.prompt.type === 'item') this.showItemPrompt();
      else if (g.prompt.type === 'shop') this.showShop(g.prompt.merchant);
      else if (g.prompt.type === 'spyglass') this.showSpyglass();
      else if (g.prompt.type === 'combine') this.showCombine();
    }
  }

  sound(e) {
    const A = this.audio;
    if (!A) return;
    const g = this.game;
    const seen = (a) => a && (a.isPlayer || (g && g.visible(a.x, a.y)));
    // CqActor.attackOther's volume: full for your blows; 70% for anyone
    // else's, and when you're not in it, less with distance beyond 3 tiles
    // (heard whether or not you can see it)
    const blowVol = (a, d) => {
      let v = 1;
      if (!a.isPlayer) {
        v *= 0.7;
        const p = g && g.player;
        if (p && !d.isPlayer) {
          const dist = Math.hypot(a.x - p.x, a.y - p.y);
          if (dist > 3) v *= 3 / dist;
        }
      }
      return v;
    };
    const unarmedPlayer = (a) => a.isPlayer && !(a.equip && a.equip.WEAPON);
    if (e.type === 'swing') {
      // yours: unarmed, or a metal crit on a sneak attack or critical, or a
      // metal hit; anyone else's: the other two metal hits
      const v = blowVol(e.a, e.d);
      if (!e.a.isPlayer) A.sfx(['combat_metal_hit1', 'combat_metal_hit2'], v);
      else if (unarmedPlayer(e.a)) A.sfx(['combat_unarmed_hit1', 'combat_unarmed_hit2', 'combat_unarmed_hit3'], v);
      else if (e.hard) A.sfx(['combat_metal_crit1', 'combat_metal_crit2'], v);
      else A.sfx(['combat_metal_hit3', 'combat_metal_hit4', 'combat_metal_hit5'], v);
    } else if (e.type === 'killBlow') {
      A.sfx(e.a.isPlayer ? 'enemyhit' : 'playerhit', blowVol(e.a, e.d));
    } else if (e.type === 'miss' || e.type === 'block') {
      // a miss: unarmed for you bare-handed or the dog, a metal block for
      // anyone else; half as loud again from others
      if (!e.a || !e.d) return;
      // Act 5: a wound-up move that met nobody (yours or theirs): the
      // original's miss sounds, which it otherwise never plays here
      // (full volume near you: a dodge is yours, as a parry is)
      if (e.a === e.d) return A.sfx(e.a.isPlayer ? 'playermiss' : 'enemymiss', e.a.isPlayer ? 1 : Math.min(1, g.farVol(e.a.x, e.a.y) / 0.7));
      // (your parry turning a blow aside: as loud as your own blow)
      const v = e.parry ? 1 : blowVol(e.a, e.d) * (e.a.isPlayer ? 1 : 0.5);
      if (e.a.kind === 'dog' || unarmedPlayer(e.a)) A.sfx(['combat_unarmed_miss1', 'combat_unarmed_miss2', 'combat_unarmed_miss3'], v);
      else A.sfx(['combat_metal_blocked1', 'combat_metal_blocked2', 'combat_metal_blocked3', 'combat_metal_blocked4', 'combat_metal_blocked5', 'combat_metal_blocked6'], v);
    } else if (e.type === 'death') {
      // CqPlayer and CqMob.doDeathEffect: yours (half as loud when an Ankh
      // saves you), and the act bosses' at half; no other death cries
      if (e.a && e.a.isPlayer) A.sfx('death', e.a.alive ? 0.5 : 1);
      else if (e.a && ['minotaur_boss', 'dragon_boss', 'final_boss'].includes(e.a.sprite)) A.sfx('death', 0.5);
    } else if (e.type === 'cast') {
      // (the skill's own sound, bow, gunshot or spellCast, comes with its
      // charge being spent: CqItem.activate); a monster's casting adds
      // spellCastNegative, except a plain bow (CqActor.tryToCastSpell)
      if (e.a && e.a.kind === 'mob' && e.s.id !== 'BOW') A.sfx('spellcastnegative');
    } else if (e.type === 'levelup') A.sfx('levelup');
    else if (e.type === 'step' && !e.flying) A.sfx(e.bush ? ['movement_footstepbushes1', 'movement_footstepbushes2', 'movement_footstepbushes3'] : ['footstep1', 'footstep2', 'footstep3', 'footstep4', 'footstep5', 'footstep6'], 0.25); // ours: a quarter of the original's volume
  }

  // A monster skill's name: the original's, or ours for the few it never
  // names (null if neither, so no ID shows)
  skillName(s) {
    if (this.db.strings.has(s.id)) return s.name;
    return (MONSTER_SKILLS[s.id] && MONSTER_SKILLS[s.id][0]) || null;
  }

  inspect(x, y, tapped = false) {
    const g = this.game;
    if (!g || !g.map.inb(x, y)) return;
    const seenTile = g.map.seen[g.map.i(x, y)];
    if (!g.visible(x, y) && !(tapped && seenTile)) return;
    let a = g.visible(x, y) ? g.actorAt(x, y) : null;
    if (a && a.kind === 'mob' && a.faction === 'monster' && a.has('invisible') && !(g.player.buff('detectDanger') > 0)) a = null;
    const l = g.lootAt(x, y);
    const box = h('div', { class: 'panel' });
    if (a) {
      const spr = a.isPlayer ? this.atlas.iconUrl('player', playerFrame(a.sprite, a.female, a.skin, ''), 48) : this.atlas.iconUrl('monsters', a.sprite, 48);
      const st = (k, label) => h('span', {}, h('b', {}, label), ' ', a.stat(k));
      put(box, 
        h('div', { class: 'card' }, h('img', { src: spr }), h('div', {}, h('div', { class: 'name' }, a.name || 'Unknown'),
          h('div', { class: 'line' }, a.kind === 'mob' ? (a.faction === 'monster' && !a.has('charm') ? (a.aware > 0 ? 'Hunting you' : 'Has not noticed you') : a.isMerchant ? 'Merchant' : 'Friendly') : a.kind === 'dog' ? 'Your loyal dog' : 'You'))),
        h('div', { class: 'statline' }, h('span', {}, h('b', {}, 'HP'), ` ${Math.max(0, a.totalHp)}/${a.totalMaxHp}`), st('attack', 'Atk'), st('defense', 'Def'), st('speed', 'Spd'), st('spellResist', 'Res'), h('span', {}, h('b', {}, 'Dmg'), ` ${(a.equip ? g.weaponDamageRange(a) : [a.damageMin, a.damageMax]).join('-')}`)),
        a.spells && a.spells.some((s) => this.skillName(s)) && !a.isPlayer ? h('p', {}, 'Skills: ' + a.spells.map((s) => this.skillName(s)).filter(Boolean).join(', ')) : null);
      if (a.kind === 'mob' && a.faction === 'monster' && !a.isPlayer) {
        const p = g.player;
        put(box, h('p', { class: 'small' }, `Your chance to hit: ${Math.round(Math.min(100, hitChanceUi(p.stat('attack'), a.stat('defense'))))}%. Its chance to hit you: ${Math.round(hitChanceUi(a.stat('attack'), p.stat('defense')))}%.`));
        // with Recruit: what hiring it would cost you now (recruitmentCost,
        // as the skill charges it), or why it can't be hired
        if (p.spells.some((s) => s && s.id === 'RECRUIT')) {
          const cost = a.has('charm') ? 0 : g.recruitmentCost(a);
          let line;
          if (a.has('charm')) line = 'Recruit: it already fights for you.';
          else if (cost > 0) line = `Recruit: ${cost} gold now (you have ${p.gold}${cost > p.gold ? ', not enough' : ''}). Half price at half health or less, and cheaper while it's afraid, blind, dazed, paralysed, poisoned, burning or bleeding; it joins you at full health.`;
          else if (a.has('sleep')) line = 'Recruit: not while it sleeps.';
          else line = 'Recruit: it can\'t be recruited (not clever or loyal enough).';
          put(box, h('p', { class: 'small', style: 'color:#c2ac30' }, line));
        }
      }
    } else if (l && l.kind === 'item') put(box, this.itemCard(l.item));
    else if (l) put(box, h('p', {}, l.kind === 'chest' ? (l.sprite === 'chest_legendary' ? 'A gilded chest. Something legendary is inside. Bump it to break it open.' : 'A chest. Bump it to break it open.') : l.kind === 'gold' ? `${l.amount} gold` : `A health orb. Restores ${g.orbHeal ? g.orbHeal(l) : ''} health when you or your dog step on it.`));
    else if (tapped) {
      const t = g.map.get(x, y);
      const what = {
        stairs: 'The way down. Stand on it and tap Down to go to the next level.',
        doorClosed: 'A closed door. Walk into it to open it.',
        doorOpen: 'An open door.',
        bush: 'Bushes. Standing here gives +2 stealth but -2 defense.',
      }[t] || (g.map.passable(x, y) ? 'Open ground.' : 'A wall. Nothing gets through.');
      put(box, h('p', {}, what));
    } else return;
    if (a && a.timers && a.timers.some((t) => t.name)) {
      put(box, h('div', { class: 'small' }, ...a.timers.filter((t) => t.name).map((t) => h('div', {}, `${t.name}: ${Object.entries(t.buffs).map(([k, v]) => (typeof v === 'number' && v !== 1 ? `${v > 0 ? '+' : ''}${v} ` : '') + this.statName(k)).join(', ')}` + (t.permanent ? '' : ` (${Math.max(1, Math.ceil(t.ticks / (60 / a.speedEff())))} turns)`)))));
    }
    if (a && a.kind === 'mob' && !a.isPlayer) {
      const beh = { Normal: 'Charges straight at its foes.', Cautious: 'Keeps its distance until it has the upper hand.', Ranged: 'Keeps its distance and attacks from afar.', Boss: 'A boss. Waits in its lair until disturbed.', Trap: 'Stays put and strikes whatever comes near.', Tentacle: 'Rooted in place; lashes out at anything adjacent.', Civilian: 'Harmless; runs away from trouble.' }[a.behaviour];
      if (beh) put(box, h('p', { class: 'small' }, beh));
      // Act 4 (beta)'s monsters' own tricks
      const trait = (a.trait || (a.a5 && g.a5Rules())) && g.traitText(a);
      // (one line to a row, its name in bold, as a spell's is)
      if (trait) for (const line of String(trait).split('\n')) {
        const m = /^([^:]{1,40}): (.*)$/.exec(line);
        put(box, h('p', { class: 'small trait' }, m ? [h('b', {}, m[1] + ': '), m[2]] : line));
      }
      for (const s of a.spells) {
        // (said of the monster: the original's own lines speak to the caster
        // as you; your Shadow, being you, keeps them)
        const mine = a.trait === 'shadow' || a.shadowEcho;
        const d = mine ? this.db.descriptions.get(s.id) : MONSTER_SKILLS[s.id] && MONSTER_SKILLS[s.id][1];
        const n = this.skillName(s);
        if (d && n) put(box, h('p', { class: 'small' }, h('b', {}, n + ': '), d));
      }
    }
    put(box, h('button', { onclick: () => this.closeOverlay() }, 'Close'));
    this.openOverlay(box);
  }

  // The map's tiles from (x0, y0), w by h of them, s pixels each: what you've
  // seen, loot, the monsters in sight, and you.
  drawMapArea(ctx, x0, y0, w, hgt, s) {
    const g = this.game;
    const m = g.map;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w * s, hgt * s);
    const inWin = (x, y) => x >= x0 && y >= y0 && x < x0 + w && y < y0 + hgt;
    for (let y = Math.max(0, y0); y < Math.min(m.h, y0 + hgt); y++)
      for (let x = Math.max(0, x0); x < Math.min(m.w, x0 + w); x++) {
        const i = m.i(x, y);
        if (!m.seen[i]) continue;
        const t = m.type[i];
        // the way on: the stairs, or in the Tower the stairs set in the wall
        // (which are wall to walk on, so they mustn't be drawn as wall)
        const stairs = t === 'stairs' || (g.isTower && (t === 'stairUp' || t === 'stairLocked'));
        ctx.fillStyle = stairs ? '#ffd84a' : !m.passable(x, y) ? '#5a5060' : t === 'doorClosed' || t === 'doorOpen' ? '#a06a30' : m.vis[i] ? '#9a9090' : '#5c5658';
        if (!stairs && !m.passable(x, y) && t !== 'doorClosed') {
          // only draw walls that touch known floor
          ctx.fillStyle = '#3a3340';
        }
        ctx.fillRect((x - x0) * s, (y - y0) * s, s, s);
      }
    for (const l of g.loot) if (inWin(l.x, l.y) && m.seen[m.i(l.x, l.y)]) {
      ctx.fillStyle = l.kind === 'chest' ? '#c9822a' : l.kind === 'health' ? '#e33' : l.kind === 'gold' ? '#fd4' : '#7cf';
      ctx.fillRect((l.x - x0) * s + s * 0.2, (l.y - y0) * s + s * 0.2, s * 0.6, s * 0.6);
    }
    const inset = s >= 4 ? 1 : 0;
    for (const a of g.mobs) if (a.alive && inWin(a.x, a.y) && g.visible(a.x, a.y)) {
      ctx.fillStyle = a.faction === 'monster' ? '#ff4040' : '#5f5';
      ctx.fillRect((a.x - x0) * s + inset, (a.y - y0) * s + inset, s - 2 * inset, s - 2 * inset);
    }
    ctx.fillStyle = '#fff';
    ctx.fillRect((g.player.x - x0) * s, (g.player.y - y0) * s, s, s);
  }

  // The minimap (ours; the original's CqMiniMapPanel was a window of the
  // level around you too): a square window centred on you, kept inside the
  // level. Tap it for the whole map.
  minimap() {
    const g = this.game;
    const btn = h('button', { class: 'minimap', 'aria-label': 'Map', onclick: () => this.showMap() });
    if (!g || !g.map || !g.player) return btn;
    const m = g.map;
    const big = window.matchMedia && window.matchMedia('(min-width: 700px) and (min-height: 700px)').matches;
    const px = big ? 156 : 100;
    const tile = big ? 5 : 4;
    const n = Math.floor(px / tile);
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const c = document.createElement('canvas');
    c.width = c.height = Math.round(n * tile * dpr);
    const clampWin = (p, size) => (size <= n ? Math.floor((size - n) / 2) : Math.max(0, Math.min(size - n, p - Math.floor(n / 2))));
    const x0 = clampWin(g.player.x, m.w), y0 = clampWin(g.player.y, m.h);
    this.drawMapArea(c.getContext('2d'), x0, y0, n, n, tile * dpr);
    btn.append(c);
    return btn;
  }

  showMap() {
    const g = this.game;
    const m = g.map;
    const c = document.createElement('canvas');
    const s = Math.max(4, Math.floor(Math.min((window.innerWidth - 60) / m.w, (window.innerHeight * 0.65) / m.h)));
    c.width = m.w * s;
    c.height = m.h * s;
    c.style.width = '100%';
    c.style.imageRendering = 'pixelated';
    this.drawMapArea(c.getContext('2d'), 0, 0, m.w, m.h, s);
    const box = h('div', { class: 'panel' }, h('h3', {}, g.levelTitle()), c, h('button', { onclick: () => this.closeOverlay() }, 'Close'));
    this.openOverlay(box);
  }

  // The message log grows up from above the pad; on a short or narrow screen
  // a burst of lines stops below the top bar and any notice beside it, the
  // newest lines kept.
  fitLog() {
    const L = this.logEl;
    if (!L || !L.isConnected) return;
    L.style.maxWidth = '';
    const lr = L.getBoundingClientRect();
    let top = 0;
    const btns = this.hudTop && this.hudTop.querySelector('.topbtns');
    if (this.hudTop) for (const el of this.hudTop.children) if (el !== btns) top = Math.max(top, el.getBoundingClientRect().bottom);
    if (this.notices) for (const el of this.notices.children) {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.right > lr.left && r.left < lr.right) top = Math.max(top, r.bottom);
    }
    // the level's or a boss's name across the middle, while it shows
    const cv = this.renderer.canvas && this.renderer.canvas.getBoundingClientRect();
    if (this.renderer.title === null) this.renderer.titleBox = null;
    if (this.renderer.bossName === null) this.renderer.bossBox = null;
    for (const b of cv ? [this.renderer.titleBox, this.renderer.bossBox] : []) {
      if (!b || cv.left + b.right <= lr.left || cv.left + b.left >= lr.right) continue;
      // above the log's foot it caps the height; level with it (a wide,
      // short screen), the lines stop short of it instead
      if (cv.top + b.bottom < lr.bottom - 20) top = Math.max(top, cv.top + b.bottom);
      else if (cv.top + b.top < lr.bottom) L.style.maxWidth = `${Math.max(80, Math.floor(cv.left + b.left - lr.left - 8))}px`;
    }
    this.logMax = Math.max(0, Math.floor(lr.bottom - top - 6));
    L.style.maxHeight = `${this.logMax}px`;
  }

  // The level's name, a boss's name and the Area Cleared lines sit below the
  // notice column when it grows down to them.
  avoidNotices() {
    let nb = 0;
    if (this.notices && this.notices.isConnected)
      for (const el of this.notices.children) {
        const r = el.getBoundingClientRect();
        if (r.height > 0) nb = Math.max(nb, r.bottom);
      }
    const cv = this.renderer.canvas && this.renderer.canvas.getBoundingClientRect();
    this.renderer.noticeBottom = nb && cv ? nb - cv.top : 0;
    for (const el of this.root.querySelectorAll('.levelend')) el.style.top = nb ? `${Math.round(Math.max(window.innerHeight * 0.24, nb + 8))}px` : '';
  }

  frame(t) {
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    // Act 5 (experimental): a lost turn holds the screen for a moment, then passes
    const sg = this.game;
    if (sg && sg.state === 'stunned') {
      if (this.stunUntil == null) {
        this.stunUntil = t + STUN_MS;
        this.root.classList.add('stunned');
      } else if (t >= this.stunUntil && !this.overlayOpen && !this.cutscene) {
        this.stunUntil = null;
        this.root.classList.remove('stunned');
        sg.a5PassStun();
        this.flushEvents();
        this.updateHud();
      }
    } else if (this.stunUntil != null) {
      this.stunUntil = null;
      this.root.classList.remove('stunned');
    }
    if (this.game && t >= this.nextActionAt) {
      if (this.queued) {
        const [cmd, fromTargeting] = this.queued;
        this.queued = null;
        this.doCmd(cmd, fromTargeting);
      } else if (this.held) this.doCmd({ type: 'move', dx: this.held[0], dy: this.held[1] });
      else this.autoStep();
    }
    if (this.renderer.title || this.renderer.bossName || this.root.querySelector('.levelend')) this.avoidNotices();
    else this.renderer.noticeBottom = 0;
    const aim = this.mode && this.mode.type === 'cast' && this.game.player.spells[this.mode.slot];
    this.renderer.draw(this.game, dt, { snap: this.snapCam, targets: this.mode && this.mode.type !== 'inspect' ? this.validTargets() : null, range: this.rangeTiles(), pathGoal: this.autoPath ? this.autoPath.goal : null, recruit: !!(aim && aim.id === 'RECRUIT') });
    this.snapCam = false;
    requestAnimationFrame((tt) => this.frame(tt));
  }
}
