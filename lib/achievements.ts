import type { Ticket } from './cinema';
export type StoredTicket = Ticket & {
  mode: 'Duel' | 'Rush' | 'Rollback' | 'Guest' | 'Booking';
  issued: number;
};
export function achievements(tickets: StoredTicket[]) {
  const oldest = [...tickets].reverse();
  return [
    { name: 'First Blood', hint: 'Win your first ticket.', win: oldest[0] },
    {
      name: 'Against All Odds',
      hint: 'Win a 20-buyer Rush.',
      win: oldest.find((t) => t.mode === 'Rush'),
    },
    {
      name: 'Front Row',
      hint: 'Book a seat in row A.',
      win: oldest.find((t) => t.seat.startsWith('A')),
    },
    {
      name: 'Comeback',
      hint: 'Win after a payment rollback.',
      win: oldest.find((t) => t.mode === 'Rollback'),
    },
    {
      name: 'Cinephile',
      hint: 'Collect ten tickets.',
      win: oldest[9],
      progress: Math.min(tickets.length, 10),
    },
  ];
}
