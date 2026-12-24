import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
const base = process.env.BASE_URL || 'http://127.0.0.1:'+(process.env.APP_PORT||8080);
const rounds = Number(process.argv[2] || 6);
assert.ok(Number.isInteger(rounds) && rounds >= 1 && rounds <= 100);
const counts = {};
for (let i = 0; i < rounds; i++) {
  const screening = 'run-' + randomUUID();
  async function send(seat, client = 'A', simulateFailure = false) {
    const r = await fetch(base + '/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ screening, seat, client, simulateFailure }),
      signal: AbortSignal.timeout(6000),
    });
    const { id } = await r.json();
    counts[r.status] = (counts[r.status] || 0) + 1;
    if (i === 0) console.log(r.status, id);
    return r.status;
  }
  const race = await Promise.all([send('D6'), send('D6', 'B')]);
  assert.deepEqual(race.sort(), [201, 409]);
  assert.equal(await send('Z1'), 400);
  if (!process.env.SKIP_DRILL) assert.equal(await send('B5', 'A', true), 503);
  assert.equal(await send('B5'), 201);
  if (i + 1 < rounds) await wait(850);
}
console.log({ rounds, counts });
