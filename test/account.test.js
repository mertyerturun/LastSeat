import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { staff } from '../src/staff.js';
import { application } from '../src/server.js';
import { achievements } from '../lib/achievements.ts';

const credentials = { username: 'Test_User', password: 'example-only-123' };
const scanToken = (code) => createHash('sha256').update(code).digest('hex').slice(0, 32);
test('only the owner can cancel an individual admission and resale cannot reactivate a QR', async (t) => {
  const { book, send, signup } = await open(t);
  const a = await signup(),
    b = await signup('other_user');
  const order = await book(a.cookie, {
    action: 'checkout',
    member: a.account.id,
    items: [
      { seat: 'D5', fare: 'Standard' },
      { seat: 'D6', fare: 'Child' },
    ],
    extras: { Combo: 1 },
  });
  const [first, second] = order.tickets;
  const token = scanToken(first.code);
  const verify = () => send({ token }, '', '/api/verify');
  assert.equal((await verify()).status, 'valid');
  const cancel = { action: 'cancel', member: a.account.id, code: first.code };
  assert.equal((await send({ ...cancel, member: b.account.id }, b.cookie)).status, 404);
  assert.equal((await send({ ...cancel, member: null })).status, 404);
  assert.equal((await send({ ...cancel, code: token }, a.cookie)).status, 400);
  const cancelled = await send(cancel, a.cookie);
  assert.deepEqual(
    cancelled.account.tickets.map((t) => t.code),
    [second.code],
  );
  assert.equal((await book('', { seat: 'D6' })).status, 409);
  const replacement = await book('', { seat: 'D5' });
  assert.equal(replacement.status, 201);
  assert.equal((await send(cancel, a.cookie)).status, 404);
  assert.equal((await verify()).status, 'cancelled');
  assert.equal(
    (await send({ token: scanToken(replacement.ticket) }, '', '/api/verify')).status,
    'valid',
  );
});
test('a guest can release a race ticket by its private code', async (t) => {
  const { book, send } = await open(t);
  const { ticket } = await book('');
  assert.equal((await send({ action: 'cancel', member: null, code: ticket })).status, 200);
  assert.equal((await book('')).status, 201);
});
async function open(t, file) {
  const logs = [];
  const server = application({ file, drills: true, output: (line) => logs.push(line) });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const close = () => new Promise((resolve) => server.close(resolve));
  t.after(() => (server.listening ? close() : undefined));
  async function send(body, cookie = '', path = '/api/account', origin) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      headers: { cookie, 'Content-Type': 'application/json', ...(origin ? { origin } : {}) },
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    const set = response.headers.get('set-cookie');
    const data = await response.json();
    return {
      ...data,
      status: path === '/api/verify' ? data.status : response.status,
      set,
      cookie: set?.split(';')[0],
    };
  }
  return {
    logs,
    send,
    close,
    signup: (username = credentials.username) =>
      send({ action: 'register', ...credentials, username }),
    book: (cookie, extra) =>
      send(
        { screening: 'account-test', client: 'A', seat: 'D6', ...extra },
        cookie,
        '/api/bookings',
      ),
  };
}
test('registration, validation, logout and login never log credentials', async (t) => {
  const { send, signup, logs } = await open(t);
  assert.equal((await send({ action: 'register', ...credentials, password: 'short' })).status, 400);
  assert.equal(
    (await send({ action: 'register', ...credentials }, '', '/api/account', 'https://example.org'))
      .status,
    403,
  );
  const { account, cookie, set } = await signup();
  assert.match(set, /HttpOnly; SameSite=Strict/);
  assert.equal(account.username, 'test_user');
  assert.equal((await signup('TEST_USER')).status, 409);
  assert.equal(
    (await send({ action: 'login', ...credentials, password: 'a-different-password' })).status,
    401,
  );
  assert.equal((await send({ action: 'logout' }, cookie)).status, 200);
  assert.equal((await send(null, cookie)).account, null);
  const login = await send({ action: 'login', ...credentials });
  assert.equal(login.account.id, account.id);
  assert.notEqual(login.cookie, cookie);
  for (const value of [
    account.id,
    account.username,
    credentials.username,
    credentials.password,
    cookie.split('=')[1],
  ])
    assert.ok(!logs.join('').includes(value));
});
test('old schema migrates in place and saves member preferences and passes across restart', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'lastseat-club-'));
  const file = join(dir, 'demo.sqlite');
  const db = new DatabaseSync(file);
  db.exec(
    'CREATE TABLE tickets(screening TEXT NOT NULL,seat TEXT NOT NULL,ticket TEXT UNIQUE NOT NULL,PRIMARY KEY(screening,seat)) STRICT',
  );
  const code = randomUUID();
  db.prepare("INSERT INTO tickets VALUES('old','A1',?)").run(code);
  db.close();
  const a = await open(t, file);
  const { account, cookie } = await a.signup();
  const member = account.id;
  const edit = { action: 'edit', member, name: 'Çağrı', favorite: 'B1', avatar: 3 };
  assert.equal((await a.send({ ...edit, favorite: 'Z4' }, cookie)).status, 400);
  assert.equal((await a.send({ ...edit, favorite: 'A3' }, cookie)).status, 400);
  await a.send(edit, cookie);
  assert.deepEqual(
    (await a.send({ action: 'import', member, codes: [code, code] }, cookie)).claimed,
    [code],
  );
  assert.equal((await a.book(cookie, { member })).status, 201);
  await a.close();
  const b = await open(t, file);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { account: saved } = await b.send(null, cookie);
  assert.equal(saved.name, edit.name);
  assert.equal(saved.avatar, 3);
  assert.equal(saved.favorite, 'B1');
  assert.deepEqual(
    saved.tickets.map((x) => x.seat),
    ['D6', 'A1'],
  );
  assert.equal((await b.book('', { screening: 'old', seat: 'A1' })).status, 409);
});
test('guest tickets can be transferred once and stale sessions cannot book for a different account', async (t) => {
  const { book, send, signup } = await open(t);
  const guest = await book('', { member: null });
  const a = await signup(),
    b = await signup('second_user');
  const claim = { action: 'import', member: a.account.id, codes: [guest.ticket] };
  assert.equal((await send(claim, '')).status, 401);
  assert.equal((await send(claim, b.cookie)).status, 409);
  assert.deepEqual((await send(claim, a.cookie)).claimed, claim.codes);
  assert.deepEqual((await send({ ...claim, member: b.account.id }, b.cookie)).claimed, []);
  assert.equal(
    (await book(b.cookie, { seat: 'A1', member: a.account.id })).error,
    'session_changed',
  );
  assert.equal((await book('', { seat: 'A1', member: a.account.id })).error, 'session_changed');
  assert.equal((await send(null, b.cookie)).account.tickets.length, 0);
  assert.equal((await send(null, a.cookie)).account.tickets.length, 1);
});
test('only committed tickets and completed race outcomes unlock achievements', async (t) => {
  const { book, send, signup } = await open(t);
  const { cookie } = await signup();
  const read = async () => (await send(null, cookie)).account.tickets;
  const rollback = randomUUID();
  assert.equal((await book(cookie, { race: rollback, simulateFailure: true })).status, 503);
  assert.equal((await read()).length, 0);
  await book(cookie, { race: rollback, client: 'B' });
  const race = randomUUID();
  const rush = (i) => book(cookie, { seat: 'A1', race, client: 'P' + String(i).padStart(2, '0') });
  await rush(1);
  assert.equal(achievements(await read())[1].win, undefined);
  await Promise.all(Array.from({ length: 19 }, (_, i) => rush(i + 2)));
  const unlocked = () =>
    read().then((tickets) => achievements(tickets).filter((a) => a.win).length);
  assert.equal(await unlocked(), 4);
  for (let i = 0; i < 8; i++) await book(cookie, { screening: 'show-' + i });
  assert.equal(await unlocked(), 5);
  assert.equal((await read()).length, 10);
});

function pair(file) {
  const db = new DatabaseSync(file);
  try {
    return staff(db).issue();
  } finally {
    db.close();
  }
}

test('staff login is separate from members, single-use, rate limited and revocable', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'lastseat-staff-'));
  const file = join(dir, 'gate.sqlite');
  const { send, book, signup, logs } = await open(t, file);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const member = await signup();
  const token = scanToken((await book('')).ticket);
  const admit = (cookie) => send({ token }, cookie, '/api/check-in');
  assert.equal((await admit('')).status, 403);
  assert.equal((await admit(member.cookie)).status, 403);
  assert.equal((await send({ token }, '', '/api/verify')).status, 'valid');
  const login = (code) => send({ action: 'login', code }, '', '/api/staff');
  const blocked = pair(file);
  const wrong = blocked === '00000000' ? '00000001' : '00000000';
  for (let i = 0; i < 5; i++) assert.equal((await login(wrong)).status, 401);
  assert.equal((await login(blocked)).status, 401);
  const code = pair(file);
  const { cookie, set } = await login(code);
  assert.match(set, /HttpOnly/);
  assert.equal((await login(code)).status, 401);
  assert.equal((await send({ token }, cookie, '/api/verify')).staff, true);
  await send({ action: 'logout' }, cookie, '/api/staff');
  assert.equal((await admit(cookie)).status, 403);
  assert.equal((await send({ token }, '', '/api/verify')).status, 'valid');
  assert.ok(!logs.join('').includes(cookie.split('=')[1]));
  assert.ok(!logs.join('').includes(code));
});

test('only one gate can admit a guest and the used seat cannot be released, even after restart', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'lastseat-entry-'));
  const file = join(folder, 'test.sqlite');
  const app = await open(t, file);
  const { ticket } = await app.book('');
  const token = scanToken(ticket);
  const { cookie } = await app.send({ action: 'login', code: pair(file) }, '', '/api/staff');
  const results = await Promise.all(
    Array.from({ length: 12 }, () => app.send({ token }, cookie, '/api/check-in')),
  );
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(results.filter((r) => r.status === 409).length, 11);
  const usedAt = results.find((r) => r.status === 200).usedAt;
  assert.ok(usedAt);
  await app.close();
  const { send, book } = await open(t, file);
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const check = await send({ token }, '', '/api/verify');
  assert.equal(check.status, 'used');
  assert.equal(check.usedAt, usedAt);
  assert.equal((await send({ token }, cookie, '/api/check-in')).status, 409);
  assert.equal((await send({ action: 'cancel', member: null, code: ticket })).error, 'ticket_used');
  assert.equal((await book('')).status, 409);
});

test('check-in and cancellation never both succeed and used member tickets remain in the wallet', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'lastseat-race-'));
  const file = join(dir, 'race.sqlite');
  const { send, book, signup } = await open(t, file);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const gate = await send({ action: 'login', code: pair(file) }, '', '/api/staff');
  const { cookie, account } = await signup();
  const { ticket } = await book(cookie, { member: account.id });
  const admit = (code) => send({ token: scanToken(code) }, gate.cookie, '/api/check-in');
  const cancel = (code) => send({ action: 'cancel', member: account.id, code }, cookie);
  assert.equal((await admit(ticket)).status, 200);
  assert.equal((await cancel(ticket)).error, 'ticket_used');
  assert.ok((await send(null, cookie)).account.tickets[0].usedAt);
  const other = await book(cookie, { member: account.id, seat: 'D5' });
  const results = await Promise.all([cancel(other.ticket), admit(other.ticket)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await admit(other.ticket)).status, 409);
  assert.equal((await admit('unknown')).status, 409);
});
import { calendar, showKey } from '../src/boxoffice.js';
test('review holds are atomic across checkouts and races, release and timeout free the seat', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'lastseat-hold-'));
  const file = join(dir, 'stock.sqlite');
  const { book, send, logs } = await open(t, file);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const hold = () => book('', { action: 'hold', selection: ['D5', 'D6'] });
  const pair = await Promise.all([hold(), hold()]);
  assert.deepEqual(pair.map((r) => r.status).sort(), [200, 409]);
  const { token, remaining } = pair.find((r) => r.status === 200);
  assert.ok(remaining > 299000 && remaining <= 300000);
  const stock = await send(null, '', '/api/seats?screening=account-test');
  assert.equal(stock.held.length, 2);
  assert.ok(!JSON.stringify(stock).includes(token));
  assert.equal((await book('')).status, 409);
  const order = {
    member: null,
    action: 'checkout',
    items: ['D5', 'D6'].map((seat) => ({ seat, fare: 'Standard' })),
    extras: {},
  };
  assert.equal((await book('', order)).status, 409);
  assert.equal((await book('', { ...order, hold: randomUUID() })).status, 409);
  assert.equal(
    (await book('', { ...order, hold: token, items: order.items.slice(1) })).status,
    409,
  );
  assert.equal((await book('', { action: 'hold', release: token })).released, true);
  const second = await hold();
  const db = new DatabaseSync(file);
  db.exec('UPDATE holds SET expires=0');
  db.close();
  assert.equal((await book('', { ...order, hold: second.token })).error, 'hold_expired');
  const third = await hold();
  assert.equal((await book('', { ...order, hold: third.token })).status, 201);
  assert.ok(!logs.join('').includes(token));
});
test('VIP and Duo pricing are enforced by the server, remaining sofa tickets can be reissued', async (t) => {
  const { book, send } = await open(t);
  const order = (...seats) =>
    book('', {
      member: null,
      action: 'checkout',
      items: seats.map((seat) => ({ seat, fare: 'Standard' })),
      extras: {},
      total: 1,
    });
  assert.equal((await order('F3')).error, 'pair_required');
  const sale = await order('F3', 'F4', 'E5');
  assert.equal(sale.total, 830);
  assert.deepEqual(
    sale.tickets.map((r) => r.price),
    [260, 260, 310],
  );
  assert.equal(
    (await send({ action: 'cancel', member: null, code: sale.tickets[0].code })).status,
    200,
  );
  assert.equal((await order('F3')).total, 260);
});
test('manager role is granted locally; pause respects holds and sales reports omit cancelled prices', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'lastseat-ops-'));
  const file = join(folder, 'room.sqlite');
  const { send, book, signup } = await open(t, file);
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const { account, cookie } = await signup();
  const manage = (body = {}) => send(body, cookie, '/api/manager');
  assert.equal((await manage()).status, 403);
  const db = new DatabaseSync(file);
  db.prepare('INSERT INTO managers VALUES(?)').run(account.id);
  const date = calendar()[1],
    screening = showKey(date, 0, '03');
  const toggle = (paused) => manage({ date, screening, action: 'sales', paused });
  const hold = await book('', { action: 'hold', screening, selection: ['D6'] });
  assert.equal((await toggle(true)).error, 'active_holds');
  await book('', { action: 'hold', screening, release: hold.token });
  assert.ok((await toggle(true)).shows.find((r) => r.key === screening).paused);
  assert.equal((await book('', { screening })).error, 'show_closed');
  await toggle(false);
  const sale = await book('', {
    action: 'checkout',
    screening,
    items: [{ seat: 'D6', fare: 'Student' }],
    extras: { Drink: 1 },
    member: null,
  });
  const result = await manage();
  assert.equal(result.daily.at(-1).revenue, 155);
  assert.equal(result.films[2], 1);
  assert.equal(result.heat.D6, 1);
  await send({ action: 'cancel', member: null, code: sale.tickets[0].code });
  const after = await manage();
  assert.equal(after.daily.at(-1).revenue, 0);
  assert.equal(after.cancelled, 1);
  db.exec('DELETE FROM managers');
  db.close();
  assert.equal((await manage()).status, 403);
});
