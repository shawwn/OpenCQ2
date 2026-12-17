// Sprite atlas descriptors (which cell of each sheet holds which sprite) and
// image loading. The images themselves come from the player's SWF.

const MONSTER_ROWS = [
  'kobold_spear kobold_knives kobold_mage merchant',
  'werewolf_gray werewolf_blue werewolf_purple squire',
  'bandit_long_swords bandit_short_swords bandit_single_long_sword bandit_knives',
  'minotaur minotaur_axe minotaur_sword minotaur_boss',
  'succubus succubus_staff succubus_whip succubus_scepter',
  'spider_yellow spider_red spider_gray spider_green',
  'ape_blue ape_black ape_red ape_white',
  'elemental_green elemental_white elemental_red elemental_blue',
  'dog bandit_archer chicken chicken_rooster',
  'goblin_1 goblin_mage goblin_2 goblin_dark',
  'ogre ogre_mace ogre_1 ogre_2',
  'blob_green blob_red blob_blue blob_purple',
  'cockatrice_1 cockatrice_2 incubus_crop incubus_staff',
  'mage_red mage_purple mage_black mage_blue',
  'troll_1 troll_2 troll_3 troll_4',
  'villager villager_archer hidden_1 hidden_2',
  'wolf_1 wolf_2 dire_wolf hellhound',
  'mirka',
  'raider_1 raider_2 raider_3 raider_4',
  'darkpaladin_1 darkpaladin_2 darkpaladin_3 darkpaladin_4',
  'wisp',
  'jumpspider_1 jumpspider_2 jumpspider_3 jumpspider_4',
  'spiderling_1 spiderling_2 spiderling_3 spiderling_4',
  'spider_boss spider_bossbaby_1 spider_bossbaby_2',
  'burrower_pickaxe burrower_sword burrower_axe burrower_shield',
  'knight_puncher knight_broadsword knight_polearm knight_shield',
  'dragonling_1',
  'guard_1 guard_2 guard_shield_1 guard_shield_2',
  'guard_shield_3 guard_captain guard_crossbow_1 guard_crossbow_2',
  'townciv_1 townciv_2 townciv_3 townciv_4',
  'golem_1 golem_2 golem_3 golem_broken',
  'eyeball_1 eyeball_2 gemtrap',
  'raptor_1 raptor_2 raptor_3 raptor_4',
  'walker_1 walker_2 walker_armed_1 walker_mage',
  'horror_1 horror_2 horror_3 horror_4',
  'palaceguard_1 palaceguard_2 palaceguard_3 palaceguard_4',
  'dragonpriest_1 dragonpriest_2 dragonpriest_3 dragonpriest_4',
  'dragonknight_1 dragonknight_2 dragonknight_3 dragonknight_4',
  'final_boss_eye_1 final_boss_eye_2 final_boss_eye_3 final_boss_eye_4',
  'large_evil_tree large_blank dragon_boss final_boss',
  'large_finalbossten1 large_finalbossten2 large_finalbossten3 large_finalbossten4',
  'tb_kobold tb_guard tb_ogre tb_werewolf',
  'tb_mage tb_horror tb_palaceguard tb_spiderboss',
  'tb_minotaur tb_dragonling',
];

const ITEM_ROWS = [
  'blank_1 gold health_small health_large arrow key_1 key_2 keys ankh junk_dry junk_wet key_tower',
  'chest_1 chest_2 chest_3 chest_4 chest_5 chest_6 chest_legendary chest_squire',
  'whetstone armour_patch feather powder_blinding powder_sleep powder_poison powder_bomb orb_clarity spyglass orb_renewal chakram',
  'scroll_blood scroll_teleport scroll_summon scroll_map scroll_loot scroll_wisdom scroll_calm tome spellbook scroll_nova',
  'pot_health_small antivenom pot_rage pot_speed pot_health pot_mana pot_freeze pot_invisibility pot_reflect pot_invincibility pot_thorns pot_carapace pot_samplevial pot_metabolic',
  'amulet ring gemmed_amulet gemmed_ring glass_amulet glass_brooch spider_brooch ruby_ring token ring_xp ring_blood ring_whispers dark_rosary destrids_ax lovers_necklace',
  'fancy_hat_f fancy_hat_m battered_helm cap helm full_helm blue_helm solid_helm golden_helm samurai_helm goggles shades carapace_hat',
  'shirt leather_armor breastplate full_plate_mail cloak sneaking_cape solid_plate golden_plate samurai_armour labcoat carapace_chest cloak_shadows',
  'glove leather_bracer mail_glove gauntlet bracelet blue_glove solid_glove golden_glove samurai_glove hand_wraps carapace_gloves',
  'boots shoes mail_boots tundra_boots winged_sandals blue_boots solid_boots golden_boots samurai_boots boxer_boots carapace_boots windrunners',
  'staff dagger short_sword long_sword axe battle_axe claymore mace broad_sword rune_sword stiletto hunters_barb dash_dagger polystaff blood_sword shock_staff',
  'golden_axe bludgeon jewelled_sword hammer sceptre double_sceptre little_hammer big_stick holy_staff athame gouge_axe maelstrom wrathsong',
];

const SPELL_ROWS = [
  'freeze fireball berserk enfeeble_monster bless_weapon haste shadow_walk elemental_pact',
  'charm_monster polymorph sleep fear magic_mirror stone_skin blink mind_blast',
  'magic_armor pass_wall teleport reveal_map heal lightning eyeball craft',
  'orange_man blue_man pong spiral spikes minecraft lens_flare construct',
  'bow blood idiot_dog dead_idiot_dog frenzy charge intimidate combine',
  'leech icebolt dispel explosion enslave teleport_away tumble pistol',
  'flashbomb pickpocket satisfaction shadow_mastery unknown dog_distract bow_poison sewing',
  'petrify venom camouflage holy_light sanctuary wrath_of_god judgement powder',
  'righteous consecrate headbutt_m taunt chi_mastery dodge ring_out dagger_mastery',
  'fatality headbutt_f magic_burn form_wisp riposte flight chicken flurry',
  'mania recruit lifeswap wrathsong',
];

function indexRows(rows, perRow) {
  const m = new Map();
  rows.forEach((row, r) => row.split(' ').forEach((n, c) => m.set(n, r * perRow + c)));
  return m;
}

export const SHEETS = {
  monsters: { img: 'monsters_png', size: 16, cols: 4, index: indexRows(MONSTER_ROWS, 4) },
  items: { img: 'items_png', size: 16, cols: 16, index: indexRows(ITEM_ROWS, 16) },
  spells: { img: 'spells_png', size: 16, cols: 8, index: indexRows(SPELL_ROWS, 8) },
  player: { img: 'player_png', size: 16, cols: 16, index: null },
  perks: { img: 'perks_png', size: 16, cols: 8, index: indexRows('f t w r p c a'.split(' ').flatMap((c) => [c + 't', c + 'g']).map((p) => [0, 1, 2, 3, 4, 5, 6].map((n) => p + n).join(' ')), 8) },
  large: { img: 'monsters_large_png', size: 32, cols: 4, index: indexRows(['large_spider_boss hidden_1 large_finalbossten1 large_finalbossten2', 'large_evil_tree large_blank_1 large_finalbossten3 large_finalbossten4'], 4) },
  dragon: { img: 'dragon_png', size: 64, cols: 5, index: indexRows(['dragon_u dragon_d dragon_l dragon_r dragon_hidden'], 5) },
  finalboss: { img: 'finalboss_png', size: 96, cols: 2, index: indexRows(['finalboss finalboss_hidden'], 2) },
  // ours, for Act 4 (beta): the dragon recoloured for the Ashmother, and a
  // sheet of small sprites drawn in code (act4.js)
  dragon_ash: { img: 'dragon_png__ash', size: 64, cols: 5, index: indexRows(['dragon_u dragon_d dragon_l dragon_r dragon_hidden'], 5) },
  custom: { img: 'act4_custom', size: 16, cols: 4, index: indexRows(['act4_egg act4_egg_cracked'], 4) },
  // Act 4's own monsters, recoloured from sprites the original uses (or from
  // near twins of them), so no new kind looks like an old one
  recolour: { img: 'act4_recolour', size: 16, cols: 8, index: null },
  // your Shadow: the hero sheet, darkened to violet
  player_shadow: { img: 'player_png__shadow', size: 16, cols: 16, index: null },
};

// Pixel art for the custom sheet: one character per pixel, '.' clear.
const CUSTOM_ART = {
  act4_egg: [
    '................',
    '................',
    '......kkkk......',
    '.....khhmmk.....',
    '....khmmmmmk....',
    '....kmmsmmmk....',
    '...khmmmmmsmk...',
    '...kmmsmmmmmk...',
    '...kmmmmmsmmk...',
    '...kmmmmmmmmk...',
    '...kdmsmmmmdk...',
    '...kddmmmmsdk...',
    '....kddmmddk....',
    '....kddddddk....',
    '.....kkkkkk.....',
    '................',
  ],
  act4_egg_cracked: [
    '................',
    '................',
    '......kkkk......',
    '.....khhmmk.....',
    '....khmcmmmk....',
    '....kmmcmmmk....',
    '...khmmccmsmk...',
    '...kmmsmcmmmk...',
    '...kmmmmccmmk...',
    '...kmmmmmcmmk...',
    '...kdmsmmcmdk...',
    '...kddmmcmsdk...',
    '....kddcmddk....',
    '....kddddddk....',
    '.....kkkkkk.....',
    '................',
  ],
};
const CUSTOM_COLORS = { k: '#2a1020', h: '#c8687a', m: '#9a3b4a', d: '#6b2a3a', s: '#f0a040', c: '#ffd060' };

function drawCustomSheet() {
  const names = ['act4_egg', 'act4_egg_cracked'];
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 16;
  const g = c.getContext('2d');
  names.forEach((n, k) => {
    CUSTOM_ART[n].forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle = CUSTOM_COLORS[ch];
      g.fillRect(16 * k + x, y, 1, 1);
    }));
  });
  return c;
}

// The dragon sheet with its reds turned to the violet of the cult's robes.
function ashDragon(img) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const r = px[i], gr = px[i + 1], b = px[i + 2];
    // only the red scales: the green eyes and the dark outline stay
    if (r < 60 || r < gr * 1.6 || r < b * 1.6) continue;
    const v = r / 255;
    px[i] = Math.round(150 * v + 30 * (gr / 255));
    px[i + 1] = Math.round(70 * v * 0.6 + gr * 0.5);
    px[i + 2] = Math.round(230 * v);
  }
  g.putImageData(d, 0, 0);
  return c;
}

// ---------- Act 4 (beta): recoloured monsters ----------
function rgb2hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hsl2rgb(h, s, l) {
  h = (((h % 360) + 360) % 360) / 360;
  if (!s) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => {
    t = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const hueIn = (h, a, b) => (a <= b ? h >= a && h <= b : h >= a || h <= b);
// One recipe: which pixels (a hue range, with some colour to them) and what
// to do to them; the dark outline is always kept.
function recolourPixel(r, g, b, ops) {
  if (Math.max(r, g, b) < 40) return null;
  let [h, s, l] = rgb2hsl(r, g, b);
  for (const o of ops) {
    if (o.hues && !(s >= (o.minSat ?? 0.15) && hueIn(h, o.hues[0], o.hues[1]))) continue;
    if (o.grey && !(s < o.grey)) continue;
    if (o.invert) {
      const c = [255 - r, 255 - g, 255 - b];
      [h, s, l] = rgb2hsl(c[0], c[1], c[2]);
    }
    if (o.hue != null) h = o.setHue ? o.hue : h + o.hue;
    if (o.setHue != null) h = o.setHue;
    if (o.sat != null) s = clamp01(s * o.sat);
    if (o.setSat != null) s = o.setSat;
    if (o.light != null) l = clamp01(l * o.light + (o.lift || 0));
    break;
  }
  return hsl2rgb(h, s, l);
}
export const RECOLOURS = {
  // Ash Zealots: the armed walker set alight
  act4_zealot: ['monsters', 'walker_armed_1', [{ hues: [0, 70], setHue: 18, sat: 2.4, light: 1.15 }, { grey: 0.15, setHue: 10, setSat: 0.35, light: 0.9 }]],
  // the four priests: the cult's purple turned to each one's colour
  act4_flame_priest: ['monsters', 'dragonpriest_1', [{ hues: [240, 330], hue: 100, sat: 1.2, light: 1.05 }]],
  act4_ash_priest: ['monsters', 'dragonpriest_2', [{ hues: [240, 330], setSat: 0.06, light: 1.3, lift: 0.05 }]],
  act4_blood_priest: ['monsters', 'dragonpriest_3', [{ hues: [240, 330], setHue: 352, sat: 1.3, light: 0.85 }]],
  act4_martyr: ['monsters', 'dragonpriest_4', [{ hues: [240, 330], setHue: 45, sat: 1.1, light: 1.35, lift: 0.05 }]],
  // the Scale Captain in bronze, over the knights' teal
  act4_scale_captain: ['monsters', 'dragonknight_4', [{ hues: [140, 210], setHue: 36, sat: 1.4, light: 1.1 }]],
  // the Standard Bearer: a palace guard in the cult's violet
  act4_standard_bearer: ['monsters', 'palaceguard_4', [{ hues: [100, 220], setHue: 285, sat: 1.2, light: 1.0 }]],
  // the Cutpurse: the dark goblin in a thief's green
  act4_cutpurse: ['monsters', 'goblin_dark', [{ grey: 0.2, setHue: 135, setSat: 0.45, light: 0.95 }, { hues: [330, 30], setHue: 50, sat: 1.0, light: 1.1 }]],
  // Magma Slimes: the red blob glowing orange
  act4_magma_slime: ['monsters', 'blob_red', [{ hues: [320, 60], setHue: 26, sat: 1.25, light: 1.3, lift: 0.04 }]],
  // Wyrmlings: the dragonling in their mother's violet (still "dragonling")
  dragonling_ash: ['monsters', 'dragonling_1', [{ hues: [330, 40], setHue: 275, sat: 1.0, light: 1.05 }]],
  // a sprung Mimic: the chest it was, gone a raw, fleshy red
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => ['mimic_' + n, ['items', 'chest_' + n, [{ setHue: 348, setSat: 0.75, light: 1.2, lift: 0.04 }]]])),
  // Act 5 (experimental): the Silver Order, in silver and royal blue
  act5_initiate: ['monsters', 'guard_2', [{ hues: [140, 220], setSat: 0.06, light: 1.45, lift: 0.04 }, { hues: [221, 300], setHue: 222, sat: 1.3, light: 1.1 }]],
  act5_adept: ['monsters', 'mage_blue', [{ hues: [180, 270], setSat: 0.05, light: 1.55, lift: 0.08 }]],
  act5_bowman: ['monsters', 'bandit_archer', [{ hues: [345, 12], minSat: 0.45, setHue: 218, sat: 1.1, light: 1.15 }, { grey: 0.12, light: 1.5, lift: 0.04 }]],
  act5_duelist: ['monsters', 'bandit_long_swords', [{ hues: [190, 270], setSat: 0.05, light: 1.6, lift: 0.06 }, { hues: [345, 12], minSat: 0.45, setHue: 222, sat: 1.2, light: 1.1 }]],
  act5_brute: ['monsters', 'ogre_mace', [{ setHue: 212, setSat: 0.16, light: 1.25, lift: 0.03 }]],
  act5_battlemage: ['monsters', 'mage_purple', [{ hues: [250, 330], setHue: 186, sat: 1.25, light: 0.85 }]],
  act5_warden: ['monsters', 'knight_shield', [{ hues: [345, 12], minSat: 0.45, setHue: 222, sat: 1.1, light: 1.2 }, { grey: 0.15, light: 2.1, lift: 0.08 }]],
  act5_spellblade: ['monsters', 'darkpaladin_2', [{ hues: [345, 12], minSat: 0.45, setHue: 268, sat: 1.1, light: 1.3 }, { grey: 0.15, light: 1.9, lift: 0.06 }]],
  act5_lancer: ['monsters', 'knight_polearm', [{ hues: [345, 12], minSat: 0.45, setHue: 222, sat: 1.1, light: 1.2 }, { grey: 0.15, light: 2.0, lift: 0.08 }]],
  act5_sentry: ['monsters', 'guard_crossbow_2', [{ hues: [140, 220], setSat: 0.06, light: 1.5, lift: 0.05 }, { hues: [221, 300], setHue: 228, sat: 1.2, light: 1.0 }]],
  act5_mirror: ['monsters', 'darkpaladin_3', [{ invert: true, setSat: 0.12, light: 1.05 }]],
  act5_hexer: ['monsters', 'incubus_staff', [{ hues: [170, 260], setHue: 285, sat: 1.1, light: 0.9 }]],
  act5_juggernaut: ['monsters', 'golem_1', [{ setHue: 216, setSat: 0.22, light: 1.35, lift: 0.04 }]],
  act5_champion: ['monsters', 'guard_captain', [{ hues: [180, 280], setSat: 0.04, light: 1.65, lift: 0.08 }, { hues: [30, 70], setHue: 46, sat: 1.3, light: 1.15 }]],
};
SHEETS.recolour.index = new Map(Object.keys(RECOLOURS).map((n, k) => [n, k]));

function drawRecolourSheet(images) {
  const names = Object.keys(RECOLOURS);
  const cols = SHEETS.recolour.cols;
  const c = document.createElement('canvas');
  c.width = 16 * cols;
  c.height = 16 * Math.ceil(names.length / cols);
  const g = c.getContext('2d', { willReadFrequently: true });
  names.forEach((n, k) => {
    const [sheetKey, base, ops] = RECOLOURS[n];
    const sh = SHEETS[sheetKey];
    const img = images[sh.img];
    const f = sh.index.get(base);
    if (!img || f == null) return;
    const dx = 16 * (k % cols), dy = 16 * Math.floor(k / cols);
    g.drawImage(img, (f % sh.cols) * sh.size, Math.floor(f / sh.cols) * sh.size, sh.size, sh.size, dx, dy, 16, 16);
    const d = g.getImageData(dx, dy, 16, 16);
    const px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      if (!px[i + 3]) continue;
      const out = recolourPixel(px[i], px[i + 1], px[i + 2], ops);
      if (!out) continue;
      px[i] = Math.round(out[0]);
      px[i + 1] = Math.round(out[1]);
      px[i + 2] = Math.round(out[2]);
    }
    g.putImageData(d, dx, dy);
  });
  return c;
}

// Your Shadow: every hero frame darkened to a deep violet, the outline kept.
function shadowPlayer(img) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const [, , l] = rgb2hsl(px[i], px[i + 1], px[i + 2]);
    const out = hsl2rgb(268, 0.55, 0.1 + 0.5 * l);
    px[i] = Math.round(out[0]);
    px[i + 1] = Math.round(out[1]);
    px[i + 2] = Math.round(out[2]);
  }
  g.putImageData(d, 0, 0);
  return c;
}

const PLAYER_CLASSES = ['ranger', 'cleric', 'pugilist', 'fighter', 'wizard', 'thief', 'alchemist', 'carapace'];
const PLAYER_WEAPONS = ['', '_long_sword', '_short_sword', '_staff', '_dagger', '_axe', '_mace'];

export function playerFrame(cls, female, skin, weaponKind) {
  const c = Math.max(0, PLAYER_CLASSES.indexOf(cls));
  const w = Math.max(0, PLAYER_WEAPONS.indexOf(weaponKind ? '_' + weaponKind : ''));
  return (skin * 7 + w) * 16 + c * 2 + (female ? 1 : 0);
}

// CqPlayer.getWeaponClass: the weapon's family by its sprite, as the original
// lists them; anything else is a mace. It picks your pose (idle_<class>) and
// what Vital Strike does.
const WEAPON_CLASS = {
  dagger: 'dagger', stiletto: 'dagger', athame: 'dagger', hunters_barb: 'dagger', dash_dagger: 'dagger',
  short_sword: 'short_sword', rune_sword: 'short_sword',
  long_sword: 'long_sword', claymore: 'long_sword', broad_sword: 'long_sword', jewelled_sword: 'long_sword', blood_sword: 'long_sword', wrathsong: 'long_sword',
  staff: 'staff', holy_staff: 'staff', sceptre: 'staff', polystaff: 'staff', shock_staff: 'staff',
  axe: 'axe', battle_axe: 'axe', golden_axe: 'axe', gouge_axe: 'axe',
};
export function weaponKindFor(sprite) {
  if (!sprite) return '';
  return WEAPON_CLASS[sprite] || 'mace';
}

export class Atlas {
  constructor() {
    this.images = {};
  }

  async load(imageBlobs) {
    const jobs = Object.entries(imageBlobs).map(async ([name, blob]) => {
      let img;
      try {
        img = await createImageBitmap(blob);
      } catch (e) {
        img = new Image();
        img.src = URL.createObjectURL(blob);
        await img.decode().catch(() => {});
      }
      this.images[name] = keyMagenta(img);
    });
    await Promise.all(jobs);
    try {
      if (this.images.dragon_png) this.images.dragon_png__ash = ashDragon(this.images.dragon_png);
      this.images.act4_custom = drawCustomSheet();
      this.images.act4_recolour = drawRecolourSheet(this.images);
      if (this.images.player_png) this.images.player_png__shadow = shadowPlayer(this.images.player_png);
    } catch (e) {
      /* the stand-in glyphs cover for them */
    }
  }

  has(name) {
    return !!this.images[name];
  }

  // Draws one frame of a sheet; falls back to a coloured glyph when the image is missing.
  drawFrame(ctx, sheetKey, frame, dx, dy, dsize, opts = {}) {
    const sh = SHEETS[sheetKey];
    const img = this.images[sh.img];
    if (!img || frame == null || frame < 0) {
      standIn(ctx, opts.glyph || '?', opts.color || '#ccc', dx, dy, dsize);
      return;
    }
    const sx = (frame % sh.cols) * sh.size;
    const sy = Math.floor(frame / sh.cols) * sh.size;
    const cut = this.cutOut(img, sx, sy, sh.size);
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    if (opts.flip) {
      ctx.translate(dx + dsize, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(cut, 1, 1, sh.size, sh.size, 0, 0, dsize, dsize);
    } else {
      ctx.drawImage(cut, 1, 1, sh.size, sh.size, dx, dy, dsize, dsize);
    }
    ctx.restore();
  }

  // One frame cut out of its sheet onto a canvas of its own with a clear
  // pixel all round. Drawn scaled by a fraction, Safari reads a little past
  // a sub-rectangle of a sheet and smears in the edge of the sprite next to
  // it (an item's glow then turns that sliver into a bright line).
  cutOut(img, sx, sy, size) {
    this._cuts = this._cuts || new WeakMap();
    let m = this._cuts.get(img);
    if (!m) this._cuts.set(img, (m = new Map()));
    const k = sx + ',' + sy + ',' + size;
    let c = m.get(k);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = size + 2;
      c.getContext('2d').drawImage(img, sx, sy, size, size, 1, 1, size, size);
      m.set(k, c);
    }
    return c;
  }

  drawNamed(ctx, sheetKey, name, dx, dy, dsize, opts = {}) {
    if (sheetKey === 'monsters' && !SHEETS.monsters.index.has(name)) {
      // (ours: Act 4 (beta)'s egg, drawn in code, and its mimics, which are chests)
      if (SHEETS.custom.index.has(name)) sheetKey = 'custom';
      else if (SHEETS.recolour.index.has(name)) sheetKey = 'recolour';
      else if (SHEETS.items.index.has(name)) sheetKey = 'items';
    }
    const sh = SHEETS[sheetKey];
    const frame = sh.index ? sh.index.get(name) : undefined;
    this.drawFrame(ctx, sheetKey, frame == null ? -1 : frame, dx, dy, dsize, { glyph: (name || '?')[0].toUpperCase(), ...opts });
  }

  // Returns a small canvas with the sprite, for use in DOM icons.
  iconUrl(sheetKey, name, px = 32) {
    const key = sheetKey + ':' + name + ':' + px;
    this._icons = this._icons || new Map();
    if (this._icons.has(key)) return this._icons.get(key);
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    if (sheetKey === 'player' || sheetKey === 'player_shadow') this.drawFrame(g, sheetKey, name, 0, 0, px);
    else this.drawNamed(g, sheetKey, name, 0, 0, px);
    const url = c.toDataURL();
    this._icons.set(key, url);
    return url;
  }
}

// Some sheets use pure magenta as a transparency key.
function keyMagenta(img) {
  const w = img.width, h = img.height;
  if (!w || !h) return img;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, w, h);
  const px = d.data;
  let hit = false;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i] === 255 && px[i + 1] === 0 && px[i + 2] === 255) {
      px[i + 3] = 0;
      hit = true;
    }
  }
  if (!hit) return img;
  g.putImageData(d, 0, 0);
  return c;
}

export function standIn(ctx, glyph, color, x, y, s) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x + s * 0.1, y + s * 0.1, s * 0.8, s * 0.8);
  ctx.fillStyle = color;
  ctx.font = `bold ${Math.floor(s * 0.7)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyph, x + s / 2, y + s / 2 + 1);
  ctx.restore();
}
