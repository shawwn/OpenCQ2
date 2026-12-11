// Parser for the whitespace separated data tables shipped inside the game SWF,
// and a small database built from them.

function tokenize(line) {
  const out = [];
  let i = 0;
  while (i < line.length) {
    const c = line[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    if (c === ';') break;
    if (c === '"') {
      let j = i + 1;
      let s = '';
      while (j < line.length && line[j] !== '"') {
        if (line[j] === '\\' && line[j + 1] === 'n') { s += '\n'; j += 2; continue; }
        if (line[j] === '\\' && line[j + 1] === '"') { s += '"'; j += 2; continue; }
        s += line[j++];
      }
      out.push({ s, q: true });
      i = j + 1;
      continue;
    }
    let j = i;
    while (j < line.length && line[j] !== ' ' && line[j] !== '\t') j++;
    out.push({ s: line.slice(i, j), q: false });
    i = j;
  }
  return out;
}

export function parseTable(text) {
  const fields = [];
  const rows = [];
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line || line[0] === ';') continue;
    if (/^field\s/i.test(line)) {
      const parts = line.split(/\s+/);
      fields.push({ type: parts[1].toLowerCase(), name: parts[2] });
      continue;
    }
    const toks = tokenize(line);
    if (!toks.length) continue;
    const row = {};
    fields.forEach((f, k) => {
      const t = toks[k];
      if (f.type === 'int') row[f.name] = t ? parseInt(t.s, 10) || 0 : 0;
      else row[f.name] = t ? t.s : '';
    });
    rows.push(row);
  }
  return rows;
}

const groupBy = (rows, key) => {
  const m = new Map();
  for (const r of rows) {
    const k = typeof key === 'function' ? key(r) : r[key];
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  return m;
};

export function buildDb(texts) {
  const t = (n) => parseTable(texts['txt_' + n + '_txt'] || '');
  // the first entry wins, as Resources.getString's lookup
  const strings = new Map();
  for (const r of t('strings')) if (!strings.has(r.ID)) strings.set(r.ID, r.Data);
  const descriptions = new Map(t('descriptions').map((r) => [r.ID, r.Data]));
  const classes = t('classes').map((r) => ({
    ...r,
    items: [r.Item1, r.Item2, r.Item3, r.Item4, r.Item5, r.Item6, r.Item7, r.Item8].filter(Boolean),
  }));
  const classStats = groupBy(t('classstats'), 'ID');
  const mobs = t('mobs');
  const mobsById = groupBy(mobs, 'MobID');
  const mobsBySprite = new Map(mobs.map((r) => [r.Sprite, r]));
  const mobpacks = groupBy(t('mobpacks'), 'PackID');
  const plotpacks = groupBy(t('plotpacks'), (r) => r.Chapter + ':' + r.Level);
  const items = t('items');
  const itemsById = new Map(items.map((r) => [r.ID, r]));
  const potions = t('potions');
  const potionsById = new Map(potions.map((r) => [r.ID, r]));
  const spells = t('spells');
  const spellsById = new Map();
  for (const s of spells) if (!spellsById.has(s.ID)) spellsById.set(s.ID, s);
  const spellDamage = groupBy(t('spelldamage'), 'ID');
  const legendaries = t('legendaries');
  const talents = groupBy(t('talents'), 'Class');
  const plot = t('plot');
  const dogStats = t('dogstats');
  const perks = t('perks');
  const towerpacks = t('towerpacks');
  const towerboss = t('towerboss');
  const achievements = t('achievements');
  const achievementRanks = t('achievementranks');
  return {
    strings, descriptions, classes, classStats, mobs, mobsById, mobsBySprite, mobpacks, plotpacks,
    items, itemsById, potions, potionsById, spells, spellsById, spellDamage, legendaries, talents,
    plot, dogStats, perks, towerpacks, towerboss, achievements, achievementRanks,
    str(id, fallback) {
      if (id == null || id === '') return fallback || '';
      return strings.get(id) ?? fallback ?? prettify(id);
    },
    chapters() {
      return [...new Set(plot.map((p) => p.Chapter))].sort((a, b) => a - b);
    },
    levelsOf(ch) {
      return plot.filter((p) => p.Chapter === ch).sort((a, b) => a.Level - b.Level);
    },
  };
}

export function prettify(id) {
  return String(id)
    // camelCase words apart first (unarmedDamage: Unarmed Damage)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
