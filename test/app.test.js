import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { application } from '../src/server.js';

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
test('health and static frontend', async (t) => {
  const { get } = await setup(t);
  assert.equal((await (await get('/health')).json()).status, 'ok');
  assert.match(await (await get('/')).text(), /Afterlight/);
  assert.equal((await get('/src/server.js')).status, 404);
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
