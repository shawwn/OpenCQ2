// Recursive shadowcasting field of view.
const OCTANTS = [
  [1, 0, 0, 1], [0, 1, 1, 0], [0, -1, 1, 0], [-1, 0, 0, 1],
  [-1, 0, 0, -1], [0, -1, -1, 0], [0, 1, -1, 0], [1, 0, 0, -1],
];

export function computeFov(map, ox, oy, radius, mark) {
  mark(ox, oy);
  const r2 = radius * radius;
  for (const [xx, xy, yx, yy] of OCTANTS) castLight(map, ox, oy, 1, 1.0, 0.0, radius, r2, xx, xy, yx, yy, mark);
}

function castLight(map, cx, cy, row, start, end, radius, r2, xx, xy, yx, yy, mark) {
  if (start < end) return;
  let newStart = 0;
  for (let j = row; j <= Math.ceil(radius); j++) {
    let dx = -j - 1;
    const dy = -j;
    let blocked = false;
    while (dx <= 0) {
      dx++;
      const X = cx + dx * xx + dy * xy;
      const Y = cy + dx * yx + dy * yy;
      const lSlope = (dx - 0.5) / (dy + 0.5);
      const rSlope = (dx + 0.5) / (dy - 0.5);
      if (start < rSlope) continue;
      if (end > lSlope) break;
      if (dx * dx + dy * dy <= r2 && map.inb(X, Y)) mark(X, Y);
      const opaque = map.opaque(X, Y);
      if (blocked) {
        if (opaque) {
          newStart = rSlope;
          continue;
        }
        blocked = false;
        start = newStart;
      } else if (opaque && j < radius) {
        blocked = true;
        castLight(map, cx, cy, j + 1, start, lSlope, radius, r2, xx, xy, yx, yy, mark);
        newStart = rSlope;
      }
    }
    if (blocked) break;
  }
}
