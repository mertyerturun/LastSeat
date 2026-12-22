const url = new URL(location.href);
let key = url.searchParams.get('screening');
if (!key || !/^[a-z0-9-]{1,48}$/.test(key)) {
  key = crypto.randomUUID().slice(0, 8);
  url.searchParams.set('screening', key);
  history.replaceState(null, '', url);
}
export const screening = key;
export type Inventory = { seats: string[]; taken: string[] };
export interface Result {
  client: string;
  id: string;
  status: number;
  ms: string;
  ticket?: string;
}
export type Ticket = { seat: string; screening: string; code: string; buyer: string };
export async function inventory(): Promise<Inventory> {
  const r = await fetch('/api/seats?screening=' + screening, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw Error('Inventory unavailable');
  return r.json();
}
export async function book(seat: string, client: string): Promise<Result> {
  const start = performance.now();
  const r = await fetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ seat, client, screening }),
    signal: AbortSignal.timeout(7500),
  });
  return {
    ...(await r.json()),
    client,
    status: r.status,
    ms: (performance.now() - start).toFixed(1),
  };
}
export function historyList(): Ticket[] {
  try {
    return JSON.parse(sessionStorage.getItem('tickets') || '[]');
  } catch {
    return [];
  }
}
