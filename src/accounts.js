import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { showInfo } from './boxoffice.js';

const derive = promisify(scrypt);
const lifetime = 7 * 24 * 60 * 60;
const digest = (token) => createHash('sha256').update(token).digest('hex');
const tokenOf = (req) =>
  req.headers.cookie?.match(/(?:^|;\s*)ls_session=([a-f0-9]{64})(?:;|$)/)?.[1];
const handle = /^[a-z0-9_]{3,24}$/;
const code = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export const validCode = (value) => typeof value === 'string' && code.test(value);
export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const bad = (reason) => {
  throw new RequestError(400, reason);
};
export function accounts(db, blocked) {
  // A public scan ID cannot be used to claim or cancel the private receipt.
  db.function('scan_id', { deterministic: true }, (code) => digest(code).slice(0, 32));
  // Additional tables preserve the original ticket layout and its uniqueness constraint.
  db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS members(
 id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 salt TEXT NOT NULL, verifier BLOB NOT NULL, avatar INTEGER NOT NULL DEFAULT 0,
 favorite TEXT, joined INTEGER NOT NULL) STRICT;
 CREATE TABLE IF NOT EXISTS sessions(
 digest TEXT PRIMARY KEY, member TEXT NOT NULL REFERENCES members(id), expires INTEGER NOT NULL) STRICT;
 CREATE TABLE IF NOT EXISTS passes(
 ticket TEXT PRIMARY KEY REFERENCES tickets(ticket), member TEXT REFERENCES members(id),
 buyer TEXT NOT NULL, issued INTEGER NOT NULL, race TEXT) STRICT;
 CREATE INDEX IF NOT EXISTS passes_by_member ON passes(member,issued);
 CREATE TABLE IF NOT EXISTS scans(
 id TEXT PRIMARY KEY,ticket TEXT UNIQUE REFERENCES tickets(ticket) ON DELETE SET NULL
 ) STRICT;
 INSERT INTO scans(id,ticket)
 SELECT scan_id(t.ticket),t.ticket FROM tickets t LEFT JOIN scans s ON s.ticket=t.ticket WHERE s.ticket IS NULL;
 DROP TRIGGER IF EXISTS scan_on_sale;
 CREATE TABLE IF NOT EXISTS checkins(
 ticket TEXT PRIMARY KEY REFERENCES tickets(ticket) ON DELETE RESTRICT, used_at INTEGER NOT NULL
 ) STRICT;
 CREATE TABLE IF NOT EXISTS orders(
 id TEXT PRIMARY KEY, extras TEXT NOT NULL,total INTEGER NOT NULL) STRICT;
 CREATE TABLE IF NOT EXISTS admissions(
 ticket TEXT PRIMARY KEY REFERENCES tickets(ticket), order_id TEXT NOT NULL REFERENCES orders(id),fare TEXT NOT NULL,price INTEGER NOT NULL) STRICT;
 CREATE TABLE IF NOT EXISTS race_steps(
 race TEXT NOT NULL,screening TEXT NOT NULL,seat TEXT NOT NULL,client TEXT NOT NULL,outcome INTEGER NOT NULL,
 PRIMARY KEY(race,screening,seat,client)) STRICT;`);
  const identify = db.prepare('SELECT member FROM sessions WHERE digest=? AND expires>?');
  const profile = db.prepare(
    'SELECT id,username,name,avatar,favorite,joined FROM members WHERE id=?',
  );
  const collection =
    db.prepare(`SELECT t.ticket AS code,t.screening,t.seat,p.buyer,p.issued,a.fare,a.price,a.order_id AS orderId,o.extras,o.total,
 (SELECT used_at FROM checkins WHERE ticket=t.ticket) AS usedAt,
 CASE WHEN p.buyer='B' AND EXISTS (SELECT 1 FROM race_steps r WHERE r.race=p.race AND r.screening=t.screening AND r.seat=t.seat AND r.client='A' AND r.outcome=503) THEN 'Rollback'
 WHEN p.buyer LIKE 'P%' AND (SELECT count(*) FROM race_steps r WHERE r.race=p.race AND r.screening=t.screening AND r.seat=t.seat AND r.client LIKE 'P%' AND r.outcome IN (201,409))=20 THEN 'Rush'
 WHEN a.ticket IS NOT NULL THEN 'Booking'
 WHEN p.buyer='Guest' THEN 'Guest' ELSE 'Duel' END AS mode
 FROM passes p JOIN tickets t ON t.ticket=p.ticket LEFT JOIN admissions a ON a.ticket=p.ticket LEFT JOIN orders o ON o.id=a.order_id WHERE p.member=? ORDER BY p.issued DESC,p.rowid DESC`);
  const insertPass = db.prepare(
    'INSERT INTO passes(ticket,member,buyer,issued,race) VALUES (?,?,?,?,?)',
  );
  const insertScan = db.prepare('INSERT INTO scans(id,ticket) VALUES(scan_id(?),?)');
  function issue(ticket, owner, buyer, issued, race) {
    insertPass.run(ticket, owner, buyer, issued, race);
    insertScan.run(ticket, ticket);
  }
  const record = db.prepare('INSERT OR IGNORE INTO race_steps VALUES (?,?,?,?,?)');
  const expired = db.prepare('DELETE FROM sessions WHERE expires<=?');
  const revoke = db.prepare('DELETE FROM sessions WHERE digest=?');
  const member = (req) => {
    const token = tokenOf(req);
    return token ? (identify.get(digest(token), Date.now())?.member ?? null) : null;
  };
  function data(id) {
    if (!id) return null;
    return { ...profile.get(id), blocked, tickets: collection.all(id),
      manager: !!db.prepare('SELECT 1 FROM managers WHERE member=?').get(id) };
  }
  function rotate(req, res, id) {
    const prior = tokenOf(req);
    if (prior) revoke.run(digest(prior));
    expired.run(Date.now());
    const token = id ? randomBytes(32).toString('hex') : '';
    if (id)
      db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(
        digest(token),
        id,
        Date.now() + lifetime * 1000,
      );
    res.setHeader(
      'Set-Cookie',
      'ls_session=' +
        token +
        '; Path=/api; HttpOnly; SameSite=Strict; Max-Age=' +
        (id ? lifetime : 0) +
        (req.socket.encrypted ? '; Secure' : ''),
    );
  }
  let active = 0;
  const attempts = new Map();
  async function authenticate(req, res, body) {
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = body.password;
    if (!handle.test(username)) bad('invalid_username');
    if (
      typeof password !== 'string' ||
      password.length < 12 ||
      password.length > 128 ||
      !password.trim()
    )
      bad('invalid_password');
    const now = Date.now();
    for (const [key, b] of attempts) if (b.until <= now) attempts.delete(key);
    const key = req.socket.remoteAddress;
    const bucket = attempts.get(key) || { count: 0, until: now + 60000 };
    if (active >= 2 || bucket.count >= 18) throw new RequestError(429, 'try_later');
    bucket.count++;
    attempts.set(key, bucket);
    active++;
    try {
      const signup = body.action === 'register';
      const existing = db
        .prepare('SELECT id,salt,verifier FROM members WHERE username=?')
        .get(username);
      const salt = (!signup && existing?.salt) || randomBytes(16).toString('hex');
      const hash = await derive(password, salt, 64, {
        N: 131072,
        r: 8,
        p: 1,
        maxmem: 192 * 1024 * 1024,
      });
      let id = existing?.id;
      if (signup) {
        id = randomUUID();
        const insert = db.prepare(
          'INSERT INTO members(id,username,name,salt,verifier,joined) VALUES (?,?,?,?,?,?) ON CONFLICT(username) DO NOTHING',
        );
        if (!insert.run(id, username, body.username.trim(), salt, hash, Date.now()).changes)
          throw new RequestError(409, 'username_taken');
      } else if (!existing || !timingSafeEqual(hash, existing.verifier)) {
        throw new RequestError(401, 'invalid_login');
      }
      rotate(req, res, id);
      return { account: data(id) };
    } finally {
      active--;
    }
  }
  const adopt = db.prepare(`INSERT INTO passes(ticket,member,buyer,issued,race)
 SELECT ticket,?,'Guest',?,NULL FROM tickets WHERE ticket=?
 ON CONFLICT(ticket) DO UPDATE SET member=excluded.member WHERE passes.member IS NULL`);
  const lookup = db.prepare(
    'SELECT t.screening,t.seat,c.used_at AS usedAt FROM scans s LEFT JOIN tickets t ON t.ticket=s.ticket LEFT JOIN checkins c ON c.ticket=s.ticket WHERE s.id=?',
  );
  function verify(token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{32}$/.test(token)) bad('invalid_scan');
    const row = lookup.get(token);
    if (!row) return { status: 'unknown' };
    if (!row.screening) return { status: 'cancelled' };
    if (row.usedAt) return { ...row, status: 'used' };
    const show = showInfo(row.screening);
    return { ...row, status: show && show.start <= Date.now() ? 'expired' : 'valid' };
  }
  const admitOnce = db.prepare('INSERT INTO checkins(ticket,used_at) SELECT ticket,? FROM scans WHERE id=?');
  function checkIn(token) {
    // Serialize with cancellation before reading the current ticket state.
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = verify(token);
      if (result.status === 'valid') {
        result.usedAt = Date.now();
        admitOnce.run(result.usedAt, token);
        result.status = 'admitted';
      }
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const used = db.prepare('SELECT 1 FROM checkins WHERE ticket=?');
  const owned = db.prepare(
    'SELECT t.screening,t.seat,p.member FROM tickets t LEFT JOIN passes p ON t.ticket=p.ticket WHERE t.ticket=?',
  );
  function cancel(code, id) {
    if (!validCode(code)) bad('invalid_ticket');
    db.exec('BEGIN IMMEDIATE');
    try {
      const row = owned.get(code);
      if (!row || row.member !== id) throw new RequestError(404, 'ticket_unavailable');
      if (used.get(code)) throw new RequestError(409, 'ticket_used');
      const show = showInfo(row.screening);
      if (show && show.start <= Date.now()) throw new RequestError(409, 'show_started');
      db.prepare('DELETE FROM admissions WHERE ticket=?').run(code);
      db.prepare('DELETE FROM passes WHERE ticket=?').run(code);
      db.prepare('DELETE FROM tickets WHERE ticket=?').run(code);
      db.exec('COMMIT');
      return { screening: row.screening, seat: row.seat };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  async function change(req, res, body) {
    if (!body || typeof body !== 'object') bad('invalid_request');
    if (body.action === 'register' || body.action === 'login') return authenticate(req, res, body);
    const id = member(req);
    if (body.action === 'cancel') {
      if (body.member !== id) throw new RequestError(409, 'session_changed');
      return { cancelled: cancel(body.code, id), account: data(id) };
    }
    if (body.action === 'logout') {
      rotate(req, res, null);
      return { account: null };
    }
    if (!id) throw new RequestError(401, 'sign_in');
    if (body.member !== id) throw new RequestError(409, 'session_changed');
    if (body.action === 'edit') {
      const { name, avatar, favorite } = body;
      if (
        typeof name !== 'string' ||
        !name.trim() ||
        name.trim().length > 32 ||
        /[\x00-\x1f]/.test(name)
      )
        bad('invalid_name');
      if (!Number.isInteger(avatar) || avatar < 0 || avatar > 5) bad('invalid_avatar');
      if (
        favorite !== null &&
        (typeof favorite !== 'string' ||
          blocked.includes(favorite) ||
          !/^[A-F](?:[1-9]|10)$/.test(favorite))
      )
        bad('invalid_seat');
      db.prepare('UPDATE members SET name=?,avatar=?,favorite=? WHERE id=?').run(
        name.trim(),
        avatar,
        favorite,
        id,
      );
      return { account: data(id) };
    }
    // A guest must present the full random ticket code. Ownership cannot be reassigned.
    if (body.action === 'import') {
      if (
        !Array.isArray(body.codes) ||
        !body.codes.length ||
        body.codes.length > 50 ||
        !body.codes.every(validCode)
      )
        bad('invalid_codes');
      const claimed = [];
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const ticket of body.codes)
          if (adopt.run(id, Date.now(), ticket).changes) claimed.push(ticket);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      return { account: data(id), claimed };
    }
    bad('invalid_action');
  }
  return { member, data, change, issue, record, verify, checkIn };
}
