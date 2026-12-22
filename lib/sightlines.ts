export const rows = 'ABCDEF';
export const width = 10.6;
export const profiles = [
  {
    title: 'Immersive',
    target: 76,
    description: 'Close to the action, with the screen filling your view.',
  },
  {
    title: 'Balanced',
    target: 52,
    description: 'A centered view with room to take in the entire frame.',
  },
  {
    title: 'Relaxed',
    target: 42,
    description: 'Further back, with a wider view of the auditorium.',
  },
];
// All dimensions in metres. The seat map, recommendation and camera share one model.
export function geometry(code: string) {
  const row = rows.indexOf(code[0]);
  const col = Number(code.slice(1)) - 5.5;
  const x = col * 0.92 + Math.sign(col) * 0.45,
    y = row * 0.26,
    z = 6.45 + row * 1.48;
  const angle = ((Math.atan2(width / 2 - x, z) + Math.atan2(width / 2 + x, z)) * 180) / Math.PI;
  const offset = (Math.atan2(Math.abs(x), z) * 180) / Math.PI;
  return { row, x, y, z, angle, offset, distance: Math.hypot(z, x, 3.48 - y - 1.24) };
}
function preferenceScore(seat: string, profile: number) {
  const v = geometry(seat);
  return Math.abs(v.angle - profiles[profile].target) + 1.3 * v.offset;
}
export function together(open: string[], count: number, profile: number) {
  if (!Number.isInteger(count) || count < 2 || count > 5) return [];
  const free = new Set(open);
  let result: string[] = [],
    best = Infinity;
  for (const row of rows)
    for (const start of [1, 6]) {
      for (let col = start; col <= start + 5 - count; col++) {
        const group = Array.from({ length: count }, (_, i) => row + (col + i));
        if (!group.every((s) => free.has(s))) continue;
        const cost = group.reduce((sum, s) => sum + preferenceScore(s, profile), 0);
        if (cost < best) {
          best = cost;
          result = group;
        }
      }
    }
  return result;
}
export function recommend(open: string[], profile: number, current?: string) {
  const score = (s: string) => preferenceScore(s, profile);
  return open
    .slice()
    .sort(
      (a, b) =>
        score(a) - score(b) || Number(b === current) - Number(a === current) || a.localeCompare(b),
    )[0];
}
