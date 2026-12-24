import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { application } from '../src/server.js';
import { filmFor, films, programme } from '../lib/films.ts';
import { geometry, recommend, together } from '../lib/sightlines.ts';
test('group recommendations stay together on one side of the aisle', () => {
  assert.deepEqual(together(['D5', 'D6', 'D7'], 2, 1), ['D6', 'D7']);
  assert.deepEqual(together(['D5', 'D6'], 2, 1), []);
  assert.deepEqual(together(['D1', 'D2', 'D4', 'D5'], 3, 1), []);
  assert.deepEqual(together(['A4', 'A5', 'F4', 'F5'], 2, 2), ['F4', 'F5']);
});
import { calendar, showKey, showInfo } from '../src/boxoffice.js';

async function setup(t, options = {}) {
  const logs = [];
  const s = application({ output: (line) => logs.push(JSON.parse(line)), ...options });
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  t.after(() => new Promise((resolve) => s.close(resolve)));
  const get = (path, opts) => fetch('http://127.0.0.1:' + s.address().port + path, opts);
  const book = (extra = {}) =>
    get('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ screening: 'demo', client: 'A', seat: 'D6', ...extra }),
    });
  return { get, book, logs };
}
test('core mode exposes only the four deployment experiment routes', async (t) => {
  const { get, book } = await setup(t, { coreOnly: true });
  for (const path of ['/health', '/metrics', '/api/seats?screening=demo'])
    assert.equal((await get(path)).status, 200);
  assert.equal((await book()).status, 201);
  assert.equal((await book()).status, 409);
  for (const path of ['/', '/api/programme', '/api/account', '/api/verify', '/api/staff', '/api/check-in', '/api/manager']) {
    assert.equal((await get(path)).status, 404);
    assert.equal((await get(path, { method: 'POST' })).status, 404);
  }
});
test('health and static frontend', async (t) => {
  const { get } = await setup(t);
  assert.equal((await (await get('/health')).json()).status, 'ok');
  assert.match(await (await get('/')).text(), /Afterlight/);
  assert.equal((await get('/src/server.js')).status, 404);
});
test('group checkout is all-or-nothing even with overlapping simultaneous orders', async (t) => {
  const { book, get } = await setup(t);
  const screening = showKey(calendar()[1], 1, '02');
  const order = { screening, action: 'checkout', member: null, extras: { Combo: 1 }, total: 1 };
  const seats = (a, b) => [
    { seat: a, fare: 'Standard' },
    { seat: b, fare: 'Student' },
  ];
  const replies = await Promise.all([
    book({ ...order, items: seats('A1', 'D5') }),
    book({ ...order, items: seats('A2', 'D5') }),
  ]);
  assert.deepEqual(replies.map((r) => r.status).sort(), [201, 409]);
  const result = await replies.find((r) => r.ok).json();
  assert.equal(result.total, 495);
  assert.equal(new Set(result.tickets.map((t) => t.code)).size, 2);
  const stock = await (await get('/api/seats?screening=' + screening)).json();
  assert.equal(stock.taken.length, 21);
  assert.ok(stock.taken.includes('D5'));
  assert.equal(
    (await book({ screening: showKey(calendar()[1], 2, '02'), seat: 'D5' })).status,
    201,
  );
});
test('order rejects invalid types, duplicate seats, excess quantities and expired sessions', async (t) => {
  const { book } = await setup(t);
  const order = {
    action: 'checkout',
    items: [{ seat: 'A2', fare: 'Child' }],
    member: null,
    extras: {},
  };
  for (const patch of [
    { items: [] },
    { items: [...order.items, ...order.items] },
    { items: [{ seat: 'D6', fare: 'Free' }] },
    { extras: { Drink: -1 } },
    { extras: { Combo: 9 } },
    { extras: { Fake: 1 } },
  ]) {
    assert.equal((await book({ ...order, ...patch })).status, 400);
  }
  assert.equal((await book({ ...order, screening: 'cinema-2020-02-03-s1' })).status, 409);
  assert.equal((await book(order)).status, 201);
  assert.equal(showInfo(showKey(calendar()[1], 3, '02')).time, '22:45');
});
test('twenty concurrent requests across two database connections issue one ticket', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'lastseat-'));
  const file = join(dir, 'test.sqlite');
  try {
    await t.test('contention', async (sub) => {
      const a = await setup(sub, { file }),
        b = await setup(sub, { file });
      const responses = await Promise.all(
        Array.from({ length: 20 }, (_, i) => (i % 2 ? a : b).book()),
      );
      assert.equal(responses.filter((r) => r.status === 201).length, 1);
      assert.equal(responses.filter((r) => r.status === 409).length, 19);
      const stock = await (await a.get('/api/seats?screening=demo')).json();
      assert.equal(stock.taken.filter((s) => s === 'D6').length, 1);
      assert.equal((await b.book({ screening: 'tomorrow' })).status, 201);
    });
    await t.test('survives reopen', async (sub) =>
      assert.equal((await (await setup(sub, { file })).book()).status, 409),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('an injected payment failure rolls back before retry', async (t) => {
  const { book, logs } = await setup(t, { drills: true });
  const r = await book({ simulateFailure: true });
  assert.equal(r.status, 503);
  assert.equal(logs[0].level, 'error');
  assert.equal(logs[0].id, r.headers.get('x-request-id'));
  assert.equal((await book()).status, 201);
});
test('rejects invalid inputs, pre-booked seats and disabled drills', async (t) => {
  const { book, get } = await setup(t);
  for (const data of [{ seat: 'Z9' }, { screening: '../' }, { client: 'C' }, { seat: null }])
    assert.equal((await book(data)).status, 400);
  assert.equal((await book({ seat: 'A3' })).status, 409);
  assert.equal((await book({ simulateFailure: true })).status, 403);
  assert.equal((await get('/api/bookings')).status, 405);
  assert.equal(
    (
      await get('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{',
      })
    ).status,
    400,
  );
});
test('conflicts are warnings and identities stay out of metrics', async (t) => {
  const { book, get, logs } = await setup(t);
  await book();
  await book();
  assert.equal(logs[1].level, 'warning');
  const metrics = await (await get('/metrics')).text();
  assert.match(metrics, /status="409"} 1/);
  assert.match(metrics, /duration_seconds_count 2/);
  assert.ok(!metrics.includes(logs[0].id) && !metrics.includes('demo'));
});
test('server events distinguish a rolled-back payment, a sale and a duplicate', async (t) => {
  const { book } = await setup(t, { drills: true });
  const eventLists = [];
  for (const extra of [{ simulateFailure: true }, { client: 'P01' }, { client: 'P20' }]) {
    const data = await (await book(extra)).json();
    eventLists.push(data.events);
  }
  assert.deepEqual(
    eventLists.map((list) => list.map((e) => e.step)),
    [
      ['Lock', 'Insert', 'Payment failed', 'Rollback'],
      ['Lock', 'Insert', 'Commit'],
      ['Lock', 'Conflict', 'Rollback'],
    ],
  );
  const times = eventLists.flat().map((e) => e.at);
  assert.ok(times.every(Number.isFinite));
  assert.deepEqual(
    times,
    times.toSorted((a, b) => a - b),
  );
  assert.equal((await book({ client: 'P21' })).status, 400);
});
test('sightlines respect symmetry, preferences and inventory', () => {
  const open = ['A5', 'A6', 'D5', 'D6', 'F5', 'E10'];
  assert.equal(geometry('D5').angle, geometry('D6').angle);
  assert.ok(geometry('A5').angle > geometry('F5').angle);
  assert.equal(recommend(open, 0), 'A5');
  assert.equal(recommend(open, 1, 'D6'), 'D6');
  assert.equal(recommend(open, 2), 'F5');
  assert.equal(recommend(['D5'], 1, 'D6'), 'D5');
  assert.equal(recommend([], 0), undefined);
});
test('switching screens preserves legacy links and separates inventory by film', async (t) => {
  const { book } = await setup(t);
  const shows = programme('876de934');
  assert.equal(shows[0], '876de934');
  assert.equal(filmFor('old-show').title, 'Afterlight');
  assert.deepEqual(shows.map(filmFor), films);
  for (const screening of shows) {
    assert.deepEqual(programme(screening), shows);
    assert.equal((await book({ screening })).status, 201);
    assert.equal((await book({ screening })).status, 409);
  }
});
test('each viewing preference selects an available seat with matching readings', () => {
  const open = ['A5', 'D5', 'D6', 'F5'];
  let seat = 'D6';
  const readings = [0, 1, 2].map((preset) => {
    seat = recommend(open, preset, seat);
    const { distance, angle, offset } = geometry(seat);
    return [seat, distance.toFixed(1), Math.round(angle), Math.round(offset)];
  });
  assert.deepEqual(readings, [
    ['A5', '6.9', 78, 8],
    ['D5', '11.0', 52, 5],
    ['F5', '13.9', 42, 4],
  ]);
  assert.equal(recommend(['F5'], 0, 'D6'), 'F5');
});
