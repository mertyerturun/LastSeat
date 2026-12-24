import { upcoming } from './schedule';
const url = new URL(location.href);
let key = url.searchParams.get('screening');
if (!key || !/^[a-z0-9-]{1,48}$/.test(key)) {
  key = upcoming('01');
  url.searchParams.set('screening', key);
  if (!url.searchParams.has('verify')) history.replaceState(null, '', url);
}
export const initialScreening = key;
export type Inventory = { seats: string[]; taken: string[]; held?: string[]; paused?: boolean };
export interface Result {
  error?: string;
  client: string;
  id: string;
  status: number;
  traceId?:string;
  ms: string;
  ticket?: string;
  events?: { step: string; at: number }[];
}
export type Ticket = {
  usedAt?: number | null;
  seat: string;
  screening: string;
  code: string;
  buyer: string;
  fare?: string;
  price?: number;
  orderId?: string;
  extras?: string;
  total?: number;
};
export async function inventory(screening: string): Promise<Inventory> {
  const r = await fetch('/api/seats?screening=' + screening, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw Error('Inventory unavailable');
  return r.json();
}
export async function book(
  screening: string,
  seat: string,
  client: string,
  simulateFailure = false,
  member: string | null = null,
  race = crypto.randomUUID(),
): Promise<Result> {
  const start = performance.now();
  const r = await fetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ seat, client, screening, simulateFailure, member, race }),
    signal: AbortSignal.timeout(7500),
  });
  return {
    ...(await r.json()),
    client,
    status: r.status,
    traceId:r.headers.get('x-trace-id')??undefined,
    ms: (performance.now() - start).toFixed(1),
  };
}
export const modes = [
  { name: 'Duel', hint: 'Two buyers race for a single seat. Only one transaction can commit.' },
  { name: 'Rush', hint: 'Send 20 requests at once. Watch one ticket survive the rush.' },
  {
    name: 'Rollback',
    hint: 'A simulated payment fails for A. Buyer B tries the same seat after the rollback.',
  },
];
export async function runRace(
  screening: string,
  seat: string,
  mode: number,
  member: string | null,
): Promise<Result[]> {
  const race = crypto.randomUUID();
  const attempt = async (client: string, drill = false) => {
    try {
      return await book(screening, seat, client, drill, member, race);
    } catch {
      return { client, status: 0, id: '', ms: '' };
    }
  };
  if (mode === 2) {
    const a = await attempt('A', true);
    return a.status === 503 ? [a, await attempt('B')] : [a];
  }
  const clients =
    mode === 1
      ? Array.from({ length: 20 }, (_, i) => 'P' + String(i + 1).padStart(2, '0'))
      : ['A', 'B'];
  return Promise.all(clients.map((c) => attempt(c)));
}
export function historyList(): Ticket[] {
  try {
    return JSON.parse(sessionStorage.getItem('tickets') || '[]');
  } catch {
    return [];
  }
}
