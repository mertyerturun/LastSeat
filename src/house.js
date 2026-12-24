import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { RequestError, validCode } from './accounts.js';
import { available, showInfo, maxTickets, calendar, times, showKey, partner } from './boxoffice.js';

function reject(error) {
  throw new RequestError(409, error);
}
export function house(db, seats, blocked, now = Date.now) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS managers(member TEXT PRIMARY KEY REFERENCES members(id)) STRICT;
 CREATE TABLE IF NOT EXISTS holds(screening TEXT,seat TEXT,token TEXT NOT NULL,expires INTEGER NOT NULL,PRIMARY KEY(screening,seat)) STRICT;
 CREATE INDEX IF NOT EXISTS hold_expiry ON holds(expires);
 CREATE TABLE IF NOT EXISTS paused(screening TEXT PRIMARY KEY) STRICT;
 CREATE TABLE IF NOT EXISTS cancellations(screening TEXT NOT NULL,seat TEXT NOT NULL,at INTEGER NOT NULL) STRICT;
 CREATE TRIGGER IF NOT EXISTS cancelled AFTER DELETE ON tickets BEGIN
 INSERT INTO cancellations VALUES(OLD.screening,OLD.seat,unixepoch()*1000); END;`);
  const closed = db.prepare('SELECT 1 FROM paused WHERE screening=?');
  const sold = db.prepare('SELECT seat FROM tickets WHERE screening=?');
  const locks = db.prepare('SELECT seat,token,expires FROM holds WHERE screening=? AND expires>?');
  const drop = db.prepare('DELETE FROM holds WHERE token=?');
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  function stock(key) {
    const held = locks.all(key, now()).map((r) => r.seat);
    const taken = [...blocked, ...sold.all(key).map((r) => r.seat), ...held];
    return { held, taken, paused: !!closed.get(key) };
  }
  function check(key, selection, token, lab = false) {
    if (!available(key, now()) || closed.get(key)) reject('show_closed');
    const active = locks.all(key, now());
    if (token !== undefined) {
      if (
        !validCode(token) ||
        active.filter((r) => r.token === token).length !== selection.length ||
        !selection.every((s) => active.some((r) => r.seat === s && r.token === token))
      )
        reject('hold_expired');
    }
    if (active.some((r) => selection.includes(r.seat) && r.token !== token)) reject('seat_taken');
    // A previously validated hold remains valid if a neighbouring ticket is cancelled.
    if (!lab && !token) {
      const booked = sold.all(key).map((r) => r.seat);
      if (selection.some((s) => booked.includes(s))) reject('seat_taken');
      if (
        selection.some(
          (s) => partner(s) && !selection.includes(partner(s)) && !booked.includes(partner(s)),
        )
      )
        reject('pair_required');
    }
    if (token) drop.run(token);
  }
  function hold({ screening, selection, release }) {
    if (validCode(release)) {
      drop.run(release);
      return { released: true };
    }
    if (
      !Array.isArray(selection) ||
      !selection.length ||
      selection.length > maxTickets ||
      new Set(selection).size !== selection.length ||
      selection.some((s) => !seats.includes(s) || blocked.includes(s))
    )
      throw new RequestError(400, 'invalid_selection');
    return transaction(() => {
      db.prepare('DELETE FROM holds WHERE expires<=?').run(now());
      check(screening, selection);
      const token = randomUUID(),
        expires = Math.min(now() + 300000, showInfo(screening)?.start ?? Infinity);
      const insert = db.prepare('INSERT INTO holds VALUES(?,?,?,?)');
      for (const seat of selection) insert.run(screening, seat, token, expires);
      return { token, expires, remaining: expires - now() };
    });
  }
  const manager = (id) => !!id && !!db.prepare('SELECT 1 FROM managers WHERE member=?').get(id);
  function programme(date, screen) {
    return times[Number(screen) - 1].map((time, i) => {
      const key = showKey(date, i, screen),
        { taken, paused, held } = stock(key);
      return { time, key, paused, held: held.length, free: seats.length - taken.length };
    });
  }
  function manage(id, body) {
    if (!manager(id)) throw new RequestError(403, 'manager_required');
    const days = calendar(now());
    const date = body?.date ?? days[0];
    if (!days.includes(date)) throw new RequestError(400, 'invalid_day');
    if (body?.action === 'sales') {
      const key = body.screening;
      if (
        typeof body.paused !== 'boolean' ||
        typeof key !== 'string' ||
        showInfo(key)?.date !== date ||
        !available(key, now())
      )
        throw new RequestError(400, 'invalid_show');
      transaction(() => {
        if (body.paused && locks.all(key, now()).length) reject('active_holds');
        db.prepare(
          body.paused
            ? 'INSERT OR IGNORE INTO paused VALUES(?)'
            : 'DELETE FROM paused WHERE screening=?',
        ).run(key);
      });
    }
    const history = Array.from({ length: 7 }, (_, i) => calendar(now() - (6 - i) * 86400000)[0]);
    const since = Date.parse(history[0] + 'T00:00:00+03:00');
    const rows = db
      .prepare(
        `SELECT p.issued,t.screening,t.seat,a.price FROM admissions a JOIN passes p USING(ticket) JOIN tickets t USING(ticket) WHERE p.issued>=?`,
      )
      .all(since);
    const daily = history.map((day) => ({ day, count: 0, revenue: 0 })),
      films = [0, 0, 0],
      heat = {};
    for (const r of rows) {
      const info = showInfo(r.screening);
      if (!info) continue;
      const bucket = daily.find((d) => d.day === calendar(r.issued)[0]);
      if (!bucket) continue;
      bucket.count++;
      bucket.revenue += r.price;
      films[+info.screen - 1]++;
      heat[r.seat] = (heat[r.seat] ?? 0) + 1;
    }
    const today = Date.parse(days[0] + 'T00:00:00+03:00');
    const entries = db.prepare('SELECT count(*) AS n FROM checkins WHERE used_at>=?').get(today).n;
    const cancelled = db
      .prepare('SELECT count(*) AS n FROM cancellations WHERE at>=?')
      .get(today).n;
    return {
      entries,
      cancelled,
      daily,
      films,
      heat,
      shows: ['01', '02', '03'].flatMap((screen) => programme(date, screen)),
    };
  }
  return { check, hold, stock, manage, programme };
}
if (import.meta.main) {
  const db = new DatabaseSync(process.env.DB_FILE || 'cinema.sqlite');
  const [handle, op] = process.argv.slice(2);
  const row = db
    .prepare('SELECT id FROM members WHERE username=?')
    .get((handle || '').toLowerCase());
  if (!row || !['grant', 'revoke'].includes(op))
    throw Error('Use an existing account: node src/house.js username grant|revoke');
  db.prepare(
    op === 'grant'
      ? 'INSERT OR IGNORE INTO managers VALUES(?)'
      : 'DELETE FROM managers WHERE member=?',
  ).run(row.id);
  db.close();
  console.log('Manager access updated. Reload the profile.');
}
