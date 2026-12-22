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
export function recommend(open: string[], profile: number, current?: string) {
  const score = (seat: string) => {
    const v = geometry(seat);
    return Math.abs(v.angle - profiles[profile].target) + 1.3 * v.offset;
  };
  return open
    .slice()
    .sort(
      (a, b) =>
        score(a) - score(b) || Number(b === current) - Number(a === current) || a.localeCompare(b),
    )[0];
}
