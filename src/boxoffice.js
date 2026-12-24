export const times = [
  ['11:00', '14:15', '17:30', '20:30'],
  ['12:15', '15:45', '19:15', '22:45'],
  ['10:30', '13:45', '17:15', '20:00'],
];
export const fares = { Standard: 220, Student: 155, Child: 130 };
export const snacks = { Popcorn: 85, Drink: 55, Combo: 120 };
export const maxTickets = 8;
export function showKey(date, slot, screen) {
  return 'cinema-' + date + '-s' + slot + (screen === '01' ? '' : '-ls' + screen);
}
export function calendar(now = Date.now()) {
  return Array.from({ length: 7 }, (_, i) =>
    new Date(now + 3 * 3600000 + i * 86400000).toISOString().slice(0, 10),
  );
}
export function showInfo(key) {
  const match = /^cinema-(\d{4}-\d\d-\d\d)-s([0-3])(?:-ls(0[23]))?$/.exec(key);
  if (!match) return null;
  const [, date, raw, screen = '01'] = match;
  const slot = Number(raw),
    time = times[Number(screen) - 1][slot];
  const start = Date.parse(date + 'T' + time + ':00+03:00');
  return { date, slot, screen, time, start };
}
export function available(key, now = Date.now()) {
  const show = showInfo(key);
  if (!show) return !key.startsWith('cinema-20');
  return calendar(now).includes(show.date) && show.start > now;
}
// Each sofa spans two individually ticketed seats on one side of the aisle.
const pairs = { F3: 'F4', F4: 'F3', F7: 'F8', F8: 'F7', F9: 'F10', F10: 'F9' };
export const partner = (seat) => (Object.hasOwn(pairs, seat) ? pairs[seat] : null);
export const category = (seat) =>
  partner(seat) ? 'Duo' : seat.startsWith('E') ? 'VIP' : 'Classic';
export const priceFor = (seat, fare) =>
  fares[fare] + { Classic: 0, VIP: 90, Duo: 40 }[category(seat)];
export function quote(items, extras) {
  return (
    items.reduce((sum, item) => sum + priceFor(item.seat, item.fare), 0) +
    Object.keys(snacks).reduce((sum, key) => sum + snacks[key] * (extras[key] ?? 0), 0)
  );
}
