import { tracing } from './tracing.js';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { extname, join, sep } from 'node:path';
import { telemetry } from './telemetry.js';
import { fares, snacks, quote, maxTickets, available, priceFor, calendar } from './boxoffice.js';
import { accounts, RequestError, validCode } from './accounts.js';
import { house } from './house.js';
import { staff } from './staff.js';

// Only paths in the production bundle can be requested over HTTP.
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};
const assets = new Map();
for (const file of readdirSync(dist, { recursive: true })) {
  const type = types[extname(file)];
  if (!type) continue;
  const path = file === 'index.html' ? '/' : '/' + file.split(sep).join('/');
  assets.set(path, { type, data: readFileSync(join(dist, file)) });
}
const seats = Array.from('ABCDEF', (r) => Array.from({ length: 10 }, (_, i) => r + (i + 1))).flat();
const blocked = [
  'A3',
  'A4',
  'A8',
  'B2',
  'B6',
  'B7',
  'C4',
  'C5',
  'C8',
  'C9',
  'D2',
  'D3',
  'D8',
  'E4',
  'E7',
  'E8',
  'F1',
  'F2',
  'F6',
];
const validShow = (s) => typeof s === 'string' && /^[a-z0-9-]{1,48}$/.test(s);
async function payload(req) {
  const origin = req.headers.origin;
  if (origin && !['http://' + req.headers.host, 'https://' + req.headers.host].includes(origin))
    throw new RequestError(403, 'invalid_origin');
  req.setEncoding('utf8');
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new RequestError(415, 'json_required');
  let raw = '';
  for await (const part of req) {
    raw += part;
    if (raw.length > 4096) throw new RequestError(413, 'payload_too_large');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new RequestError(400, 'invalid_json');
  }
}
export function application({
  file = ':memory:',
  loki = '',
  output = console.log,
  drills = false,
  coreOnly = false,
} = {}) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS tickets (
      screening TEXT NOT NULL, seat TEXT NOT NULL, ticket TEXT NOT NULL UNIQUE,
      PRIMARY KEY(screening,seat)
    ) STRICT;`);

  const claim = db.prepare(
    'INSERT INTO tickets VALUES(?,?,?) ON CONFLICT(screening,seat) DO NOTHING',
  );
  const traces = tracing(process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT);
  const signals = telemetry(loki, output);
  const club = accounts(db, blocked);
  const gate = staff(db);
  const venue = house(db, seats, blocked);
  const newOrder = db.prepare('INSERT INTO orders VALUES (?,?,?)');
  const admit = db.prepare('INSERT INTO admissions VALUES (?,?,?,?)');
  function checkout(body, owner) {
    const { screening, items, extras, member } = body;
    if (member !== owner) throw new RequestError(409, 'session_changed');
    if (
      !validShow(screening) ||
      !Array.isArray(items) ||
      !items.length ||
      items.length > maxTickets ||
      items.some(
        (i) =>
          !i ||
          !seats.includes(i.seat) ||
          blocked.includes(i.seat) ||
          typeof i.fare !== 'string' ||
          !Object.hasOwn(fares, i.fare),
      ) ||
      new Set(items.map((i) => i.seat)).size !== items.length ||
      !extras ||
      typeof extras !== 'object' ||
      Array.isArray(extras) ||
      Object.entries(extras).some(
        ([k, n]) => !Object.hasOwn(snacks, k) || !Number.isInteger(n) || n < 0 || n > maxTickets,
      )
    )
      throw new RequestError(400, 'invalid_order');
    if (!available(screening)) throw new RequestError(409, 'show_closed');
    const orderId = randomUUID(),
      total = quote(items, extras),
      issued = Date.now();
    db.exec('BEGIN IMMEDIATE');
    try {
      venue.check(
        screening,
        items.map((t) => t.seat),
        body.hold,
      );
      newOrder.run(orderId, JSON.stringify(extras), total);
      const tickets = items.map(({ seat, fare }) => {
        const code = randomUUID();
        if (!claim.run(screening, seat, code).changes) throw new RequestError(409, 'seat_taken');
        club.issue(code, owner, 'Box office', issued, null);
        admit.run(code, orderId, fare, priceFor(seat, fare));
        return {
          seat,
          screening,
          code,
          fare,
          price: priceFor(seat, fare),
          orderId,
          issued,
          buyer: 'Box office',
          extras: JSON.stringify(extras),
          total,
        };
      });
      db.exec('COMMIT');
      return { tickets, total, orderId };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function reserve(screening, seat, fault, mark, owner, race, client) {
    const ticket = randomUUID();
    // A single writer decides the winner. Never read availability before the insert.
    db.exec('BEGIN IMMEDIATE');
    try {
      mark('Lock');
      venue.check(screening, [seat], undefined, true);
      const result = claim.run(screening, seat, ticket);
      mark(result.changes ? 'Insert' : 'Conflict');
      if (!result.changes) throw new RequestError(409, 'seat_taken');
      if (fault) {
        mark('Payment failed');
        throw new RequestError(503, 'payment_drill');
      }
      club.issue(ticket, owner, client, Date.now(), race);
      if (race) club.record.run(race, screening, seat, client, 201);
      db.exec('COMMIT');
      mark('Commit');
      return ticket;
    } catch (error) {
      db.exec('ROLLBACK');
      mark('Rollback');
      if (race && error instanceof RequestError)
        club.record.run(race, screening, seat, client, error.status);
      throw error;
    }
  }
  const server = createServer(async (req, res) => {
    const id = randomUUID(),
      start = performance.now();
    let route = 'other',
      fields = {};
    const events = [];
    const span =
      req.method === 'POST' && req.url?.split('?')[0] === '/api/bookings'
        ? traces?.request('POST /api/bookings', id)
        : null;
    const sql = (name, fn) => (span ? span.transaction(name, fn) : fn());
    if (span) res.setHeader('X-Trace-Id', span.id);
    function mark(step) {
      events.push({ step, at: performance.now() });
    }
    res.setHeader('X-Request-Id', id);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    function reply(status, event, data = {}) {
      const duration = (performance.now() - start) / 1000;
      span?.finish(status, event);
      if (span) fields.traceId = span.id;
      signals.observe(route, status, duration);
      const level = status >= 500 ? 'error' : status >= 400 ? 'warning' : 'info';
      if (route !== '/health' || status !== 200)
        signals.log(level, event, {
          id,
          route,
          status,
          ...fields,
          ms: +(1000 * duration).toFixed(3),
        });
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id, ...data, ...(events.length ? { events } : {}) }));
    }
    try {
      const url = new URL(req.url, 'http://localhost');
      const path = url.pathname;
      if (coreOnly && !['/health', '/metrics', '/api/seats', '/api/bookings'].includes(path))
        throw new RequestError(404, 'not_found');
      if (req.method === 'GET' && assets.has(path)) {
        const { type, data } = assets.get(path);
        if (path.startsWith('/assets/'))
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.writeHead(200, {
          'Content-Type': type + (type.startsWith('text/') ? '; charset=utf-8' : ''),
          'Content-Security-Policy':
            "default-src 'self'; connect-src 'self' http://127.0.0.1:8089 https://prod.spline.design blob:; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
        });
        return res.end(data);
      }
      if (path === '/metrics' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
        return res.end(signals.render());
      }
      if (path === '/api/manager') {
        route = path;
        if (req.method !== 'POST') throw new RequestError(405, 'method_not_allowed');
        const body = await payload(req);
        return reply(200, 'management', venue.manage(club.member(req), body));
      }
      if (path === '/api/programme' && req.method === 'GET') {
        route = path;
        const date = url.searchParams.get('date'),
          screen = url.searchParams.get('screen');
        if (!calendar().includes(date) || !['01', '02', '03'].includes(screen))
          throw new RequestError(400, 'invalid_show');
        return reply(200, 'programme', { shows: venue.programme(date, screen) });
      }
      if (path === '/api/account') {
        route = path;
        if (req.method === 'GET')
          return reply(200, 'session', { account: club.data(club.member(req)) });
        if (req.method !== 'POST') throw new RequestError(405, 'method_not_allowed');
        const result = await club.change(req, res, await payload(req));
        if (result.cancelled) fields = result.cancelled;
        return reply(200, result.cancelled ? 'ticket_cancelled' : 'account_updated', result);
      }
      if (path === '/api/staff') {
        route = path;
        if (req.method === 'GET') return reply(200, 'gate_session', { staff: gate.active(req) });
        if (req.method !== 'POST') throw new RequestError(405, 'method_not_allowed');
        const staff = gate.change(req, res, await payload(req));
        return reply(200, staff ? 'gate_login' : 'gate_logout', { staff });
      }
      if (path === '/api/check-in') {
        route = path;
        if (req.method !== 'POST') throw new RequestError(405, 'method_not_allowed');
        const { token } = (await payload(req)) ?? {};
        if (!gate.active(req)) throw new RequestError(403, 'staff_required');
        const result = club.checkIn(token);
        result.staff = true;
        return result.status === 'admitted'
          ? reply(200, 'entry_confirmed', result)
          : reply(409, 'entry_refused', result);
      }
      if (path === '/api/verify') {
        route = path;
        if (req.method !== 'POST') throw new RequestError(405, 'method_not_allowed');
        return reply(200, 'ticket_checked', {
          ...club.verify((await payload(req))?.token),
          staff: gate.active(req),
        });
      }
      if (!['/health', '/api/bookings', '/api/seats'].includes(path))
        throw new RequestError(404, 'not_found');
      route = path;
      if (req.method !== (path === '/api/bookings' ? 'POST' : 'GET'))
        throw new RequestError(405, 'method_not_allowed');
      if (path === '/health') {
        db.prepare('SELECT seat FROM tickets LIMIT 1').get();
        return reply(200, 'ready', { status: 'ok' });
      }
      if (path === '/api/seats') {
        const screening = url.searchParams.get('screening');
        if (!validShow(screening)) throw new RequestError(400, 'invalid_screening');
        fields = { screening };
        return reply(200, 'inventory', {
          screening,
          seats,
          ...venue.stock(screening),
        });
      }
      const body = (await payload(req)) ?? {};
      if (body.action === 'hold') {
        if (!validShow(body.screening)) throw new RequestError(400, 'invalid_screening');
        return reply(
          200,
          'hold_updated',
          sql('hold', () => venue.hold(body)),
        );
      }
      if (body.action === 'checkout') {
        const order = sql('checkout', () => checkout(body, club.member(req)));
        fields = { screening: body.screening, count: order.tickets.length };
        return reply(201, 'order_issued', order);
      }
      const { screening, seat, client, simulateFailure = false, race = null, member } = body;
      const owner = club.member(req);
      if (member !== undefined && member !== owner) throw new RequestError(409, 'session_changed');
      if (
        (race !== null && !validCode(race)) ||
        !validShow(screening) ||
        !seats.includes(seat) ||
        typeof client !== 'string' ||
        !/^(?:A|B|P(?:0[1-9]|1\d|20))$/.test(client) ||
        typeof simulateFailure !== 'boolean'
      )
        throw new RequestError(400, 'invalid_booking');
      fields = { screening, seat, client };
      if (!available(screening)) throw new RequestError(409, 'show_closed');
      if (simulateFailure && !drills) throw new RequestError(403, 'drill_disabled');
      if (blocked.includes(seat)) throw new RequestError(409, 'seat_taken');
      const ticket = sql('reserve', () =>
        reserve(screening, seat, simulateFailure, mark, owner, race, client),
      );
      return reply(201, 'ticket_issued', { screening, seat, client, ticket });
    } catch (e) {
      const status = e.status || (route === '/health' ? 503 : 500);
      const error = e instanceof RequestError ? e.message : 'service_error';
      if (!(e instanceof RequestError)) fields.reason = e.code || e.name;
      reply(status, error, { error });
    }
  });
  server.once('close', () => {
    db.close();
    signals.close();
    void traces?.close();
  });
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = application({
    file: process.env.DB_FILE || 'cinema.sqlite',
    loki: process.env.LOKI_URL,
    coreOnly: process.env.CORE_ONLY === '1',
    drills: process.env.DRILLS === '1',
  });
  server.listen(8080, process.env.HOST || '127.0.0.1', () =>
    console.log(JSON.stringify({ level: 'info', event: 'listening', port: 8080 })),
  );
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close());
}
