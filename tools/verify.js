import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

const ports = {
  8080: process.env.APP_PORT,
  3000: process.env.GRAFANA_PORT,
  9090: process.env.PROM_PORT,
  3100: process.env.LOKI_PORT,
  16686: process.env.JAEGER_PORT,
};
const local = (port, path) => 'http://127.0.0.1:' + (ports[port] || port) + path;
const read = async (port, path, opts = {}) => {
  const r = await fetch(local(port, path), { signal: AbortSignal.timeout(4000), ...opts });
  if (!r.ok) throw Error(port + ': HTTP ' + r.status + ' ' + (await r.text()).slice(0, 160));
  return r.json();
};
async function until(name, check) {
  let reason = 'no result';
  for (let n = 0; n < 45; n++) {
    try {
      if (await check()) {
        console.log('PASS', name);
        return;
      }
    } catch (e) {
      reason = e.message;
    }
    await sleep(1500);
  }
  throw Error(name + ': ' + reason);
}
const metric = async (expr) =>
  (await read(9090, '/api/v1/query?query=' + encodeURIComponent(expr))).data.result;
await until('app and database', async () => (await read(8080, '/health')).status === 'ok');
await until(
  'Grafana dashboard',
  async () => (await read(3000, '/api/dashboards/uid/lastseat')).dashboard.panels.length >= 7,
);
await until(
  'Grafana availability dashboard and alert rule',
  async () => {
    const board = await read(3000, '/api/dashboards/uid/lastseat-health');
    const rules = await read(3000, '/api/prometheus/grafana/api/v1/rules');
    return board.dashboard.panels.some((panel) => panel.type === 'alertlist') &&
      rules.data.groups.some((group) => group.rules.some((rule) =>
        rule.name === 'Booking API is unreachable' && rule.health === 'ok' && rule.state === 'inactive'
      ));
  },
);
await until(
  'Loki ready',
  async () => (await fetch(local(3100, '/ready'), { signal: AbortSignal.timeout(3000) })).ok,
);
await until(
  'Prometheus target',
  async () => (await metric('up{job="lastseat"}'))[0]?.value[1] === '1',
);
const baseline = Number(
  (await metric('lastseat_requests_total{route="/api/bookings",status="409"}'))[0]?.value[1] || 0,
);
const screening = randomUUID();
async function send(client, seat = 'D6', simulateFailure = false) {
  const r = await fetch(local(8080, '/api/bookings'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ screening, seat, client, simulateFailure }),
    signal: AbortSignal.timeout(5000),
  });
  return { traceId: r.headers.get('x-trace-id'), status: r.status, ...(await r.json()) };
}
const group = await Promise.all(Array.from({ length: 20 }, (_, i) => send(i % 2 ? 'A' : 'B')));
assert.equal(group.filter((r) => r.status === 201).length, 1);
assert.equal(group.filter((r) => r.status === 409).length, 19);
const conflict = group.find((r) => r.status === 409);
const failed = await send('A', 'D7', true);
assert.equal(failed.status, 503);
assert.equal((await send('A', 'D7')).status, 201);
console.log('PASS 1 / 20 issued, 19 conflicts, 503 rollback and 201 retry');
await until(
  'Prometheus saw at least 19 new conflicts',
  async () =>
    Number(
      (await metric('lastseat_requests_total{route="/api/bookings",status="409"}'))[0]?.value[1],
    ) >=
    baseline + 19,
);
for (const [level, id] of [
  ['warning', conflict.id],
  ['error', failed.id],
]) {
  const q = '{app="lastseat"} |= "' + id + '" | json | level="' + level + '"';
  await until(
    'Loki ' + level + ' ' + id,
    async () =>
      (await read(3100, '/loki/api/v1/query_range?query=' + encodeURIComponent(q))).data.result
        .length > 0,
  );
}
assert.match(conflict.traceId, /^[a-f0-9]{32}$/);
await until('Jaeger request and SQLite child span', async () => {
  const response = await read(16686, '/api/traces/' + conflict.traceId);
  const spans = response.data?.[0]?.spans ?? [];
  const parent = spans.find((span) => span.operationName === 'POST /api/bookings');
  return (
    parent &&
    spans.some(
      (span) =>
        span.operationName === 'sqlite.reserve' &&
        span.references.some((ref) => ref.spanID === parent.spanID),
    )
  );
});
