// Each process owns its counters. Do not label series by ticket, seat or request ID.
const bounds = [0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, Infinity];
export function telemetry(loki, output) {
  const counts = new Map();
  const buckets = bounds.map(() => 0);
  let total = 0,
    seconds = 0,
    dropped = 0;
  const queue = [];
  let sending = false;
  async function flush() {
    if (sending || !queue.length) return;
    sending = true;
    const values = queue.splice(0, 100);
    try {
      const r = await fetch(loki + '/loki/api/v1/push', {
        method: 'POST',
        signal: AbortSignal.timeout(2500),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ streams: [{ stream: { app: 'lastseat' }, values }] }),
      });
      if (!r.ok) throw new Error('Loki HTTP ' + r.status);
    } catch {
      dropped += values.length; // stdout remains available during a Loki outage
    } finally {
      sending = false;
    }
  }
  const timer = loki && setInterval(flush, 500).unref();
  function log(level, event, fields = {}) {
    const now = Date.now();
    const line = JSON.stringify({ time: new Date(now).toISOString(), level, event, ...fields });
    output(line);
    if (loki && queue.length < 1000) queue.push([String(now) + '000000', line]);
    else if (loki) dropped++;
  }
  function observe(route, status, duration) {
    const key = 'route="' + route + '",status="' + status + '"';
    counts.set(key, (counts.get(key) || 0) + 1);
    if (route !== '/api/bookings') return;
    total++;
    seconds += duration;
    bounds.forEach((b, i) => {
      if (duration <= b) buckets[i]++;
    });
  }
  function render() {
    const name = 'lastseat_booking_duration_seconds';
    return [
      '# HELP lastseat_requests_total API responses by normalized path and HTTP status.',
      '# TYPE lastseat_requests_total counter',
      ...Array.from(counts, ([key, n]) => 'lastseat_requests_total{' + key + '} ' + n),
      '# HELP ' + name + ' Time to process a booking request on the server.',
      '# TYPE ' + name + ' histogram',
      ...bounds.map(
        (b, i) => name + '_bucket{le="' + (isFinite(b) ? b : '+Inf') + '"} ' + buckets[i],
      ),
      name + '_sum ' + seconds,
      name + '_count ' + total,
      '# TYPE lastseat_log_dropped_total counter',
      'lastseat_log_dropped_total ' + dropped,
      '',
    ].join('\n');
  }
  return {
    log,
    observe,
    render,
    close() {
      clearInterval(timer);
      return flush();
    },
  };
}
