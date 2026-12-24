import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const rounds = Number(process.argv[2] || 5);
assert(Number.isInteger(rounds) && rounds >= 1 && rounds <= 25);
const samples = [],
  counts = {};
const start = performance.now();
for (let i = 0; i < rounds; i++) {
  const screening = 'load-' + randomUUID();
  const codes = await Promise.all(
    Array.from({ length: 20 }, async (_, index) => {
      const then = performance.now();
      const res = await fetch(
        'http://127.0.0.1:' + (process.env.APP_PORT || 8080) + '/api/bookings',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ seat: 'D6', client: index % 2 ? 'A' : 'B', screening }),
          signal: AbortSignal.timeout(8000),
        },
      );
      await res.json();
      samples.push(performance.now() - then);
      counts[res.status] = (counts[res.status] || 0) + 1;
      return res.status;
    }),
  );
  assert.equal(codes.filter((c) => c === 201).length, 1);
  assert.equal(codes.filter((c) => c === 409).length, 19);
}
samples.sort((a, b) => a - b);
const p = (n) => samples[Math.ceil(samples.length * n) - 1].toFixed(1);
const result = [
  '# LastSeat performance report',
  '',
  new Date().toISOString(),
  '',
  rounds +
    ' isolated screenings, 20 concurrent requests per screening. Each round produced one sale and 19 conflicts.',
  '',
  '|Requests|201|409|p50 (ms)|p95 (ms)|p99 (ms)|Requests/s|',
  '|---:|---:|---:|---:|---:|---:|---:|',
  [
    '',
    samples.length,
    counts[201],
    counts[409],
    p(0.5),
    p(0.95),
    p(0.99),
    ((1000 * samples.length) / (performance.now() - start)).toFixed(1),
    '',
  ].join('|'),
  '',
  'Client round-trip time includes response decoding. Results describe the local runner only.',
  '',
].join('\n');
writeFileSync('performance.md', result);
console.log(result);
