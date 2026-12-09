// Prop sets, as the original's PropSet and its Props* tables. Each entry is
// [width, height, kind, flags]: kind is a PropType bit mask, flags are tile
// flags (1 walkable, 256 blocks sight, 512 partial cover, 32768 flyable,
// 65536 room). A sheet has `cols` props per row; a prop wider or taller than
// one tile takes the slots to its right and below, which can't be picked.
export const PROPSETS = {"Academy":{"img":"tilesets_props_academy_png","cols":5,"entries":[[1,1,512,0],[1,1,512,0],[1,1,2064,1],[1,1,2080,1],[1,1,2112,1],[2,1,512,0],[2,1,512,0],[1,1,0,0],[1,2,512,0],[1,2,512,0],[1,2,512,0],[1,2,512,0],[1,2,512,0],[1,1,512,0]]},"City":{"img":"tilesets_props_city_png","cols":5,"entries":[[1,1,256,0],[1,1,256,0],[1,1,2064,1],[1,1,2080,1],[1,1,2112,1],[1,1,1024,1],[1,1,512,0],[1,1,512,0],[1,1,512,0],[1,1,512,0],[1,1,33792,0],[1,1,32768,512],[1,1,32768,512],[1,1,32768,512],[1,1,16384,33024],[1,1,8192,512],[1,1,8192,512],[1,1,65552,512],[1,1,65568,512],[1,1,0,0],[1,1,512,0],[1,1,512,0],[1,1,512,0]]},"Default":{"img":"tilesets_props_default_png","cols":8,"entries":[[1,1,0,1],[1,1,512,0],[1,1,1024,1],[1,1,256,0],[1,1,256,0],[1,1,8192,512],[1,2,512,0],[1,1,0,0],[2,1,512,0],[1,1,4112,0],[1,1,2064,1],[1,1,2080,1],[1,1,2112,1],[1,1,0,0],[1,1,33792,0],[1,1,32768,512],[1,1,32768,512],[1,1,32768,512],[1,1,16384,33024],[1,1,65552,512],[1,1,65568,512]]},"Keep":{"img":"tilesets_props_keep_png","cols":9,"entries":[[1,1,512,0],[1,1,512,0],[2,1,512,0],[1,2,512,0],[1,2,512,0],[1,2,512,0],[1,2,512,0],[1,2,512,0],[1,1,2064,1],[1,1,2080,1],[1,1,2112,1],[1,1,0,0]]},"Mountain":{"img":"tilesets_props_mountain_png","cols":5,"entries":[[1,1,512,0],[1,1,512,0],[1,1,2064,1],[1,1,2080,1],[1,1,2112,1],[2,1,512,0],[2,1,512,0],[1,1,0,0],[1,2,512,0],[1,2,512,0],[1,2,512,0],[1,2,512,0],[1,2,512,0],[1,1,512,0],[1,1,512,0]]},"Palace":{"img":"tilesets_props_palace_png","cols":4,"entries":[[1,1,512,0],[1,1,512,0],[1,1,512,0],[1,1,512,0]]},"Town1":{"img":"tilesets_props_town1_png","cols":4,"entries":[[1,1,256,0],[1,1,256,0],[1,1,256,0],[1,1,256,0],[1,1,1024,1],[1,1,1024,1],[1,1,512,0],[1,1,0,0],[1,1,33792,0],[1,1,32768,512],[1,1,32768,512],[1,1,32768,512],[1,1,8192,512],[1,1,16384,33024],[1,1,65552,512],[1,1,65568,512]]},"Town2":{"img":"tilesets_props_town2_png","cols":6,"entries":[[1,1,256,0],[1,1,256,0],[1,1,256,0],[1,1,256,0],[1,1,1024,1],[1,1,512,0],[1,1,33792,0],[1,1,32768,512],[1,1,32768,512],[1,1,32768,512],[1,1,16384,33024],[1,1,0,0],[1,1,8192,512]]}};

export class PropSet {
  constructor(name) {
    const def = PROPSETS[name] || PROPSETS.Default;
    this.name = PROPSETS[name] ? name : 'Default';
    this.img = def.img;
    this.cols = def.cols;
    this.entries = [];
    this.insert = 0;
    for (const [w, h, kind, flags] of def.entries) this.add(w, h, kind, flags);
  }
  // Lays a prop into the next free slot, as the original's addProp.
  add(w, h, kind, flags) {
    const c = this.cols;
    while (this.entries.length <= this.insert + (h - 1) * c + (w - 1)) this.entries.push({ w: 1, h: 1, kind: 0, flags: 0 });
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) {
        const e = this.entries[this.insert + dy * c + dx];
        if (dx === 0 && dy === 0) Object.assign(e, { w, h, kind });
        else e.kind = 1; // part of a bigger prop
        e.flags = flags;
      }
    this.insert += w;
    while (this.insert < this.entries.length && this.entries[this.insert].kind !== 0) this.insert++;
  }
  // A w x h prop having every bit of `kind` and none of `notKind`, picked
  // evenly (reservoir style, as the original); -1 when there is none.
  randomProp(w, h, kind, notKind, R) {
    let pick = -1, n = 0;
    for (let i = 0; i < this.insert; i++) {
      const e = this.entries[i];
      if (e.w === w && e.h === h && (e.kind & kind) === kind && (e.kind & notKind) === 0 && R.float() <= 1 / ++n) pick = i;
    }
    return pick;
  }
  offset(p, dx, dy) {
    return p + dy * this.cols + dx;
  }
  flags(off) {
    return this.entries[off].flags;
  }
}
