import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { RequestError } from './accounts.js';

const digest = value => createHash('sha256').update(value).digest();
const lifetime = 4 * 60 * 60;
const session = req => req.headers.cookie?.match(/(?:^|;\s*)ls_gate=([a-f0-9]{64})(?:;|$)/)?.[1];

export function staff(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS gate_code(
    id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, hash BLOB NOT NULL,
    expires INTEGER NOT NULL, tries INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS gate_sessions(hash BLOB PRIMARY KEY, expires INTEGER NOT NULL) STRICT;`);
  const find = db.prepare('SELECT expires FROM gate_sessions WHERE hash=? AND expires>?');
  const remove = db.prepare('DELETE FROM gate_sessions WHERE hash=? OR expires<=?');
  const insert = db.prepare('INSERT INTO gate_sessions VALUES (?,?)');
  const attempt = db.prepare('UPDATE gate_code SET tries=tries-1 WHERE tries>0 AND expires>? RETURNING salt,hash');
  const clear = db.prepare('DELETE FROM gate_code');
  function active(req) {
    const key = session(req);
    return Boolean(key && find.get(digest(key), Date.now()));
  }
  function rotate(req,res,key) {
    remove.run(digest(session(req) || ''), Date.now());
    if (key) insert.run(digest(key), Date.now()+lifetime*1000);
    res.setHeader('Set-Cookie', 'ls_gate='+key+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+(key?lifetime:0));
  }
  function change(req,res,body) {
    if (body?.action === 'logout') {
      rotate(req,res,'');
      return false;
    }
    if (body?.action !== 'login' || typeof body.code !== 'string' || !/^\d{8}$/.test(body.code))
      throw new RequestError(400,'invalid_gate_code');
    db.exec('BEGIN IMMEDIATE');
    let ok = false;
    try {
      const row = attempt.get(Date.now());
      if (row && timingSafeEqual(row.hash,digest(row.salt+body.code))) {
        clear.run();
        rotate(req,res,randomBytes(32).toString('hex'));
        ok = true;
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    if (!ok) throw new RequestError(401,'invalid_gate_code');
    return true;
  }
  // Only the local operator CLI has access to pairing. No HTTP route issues codes.
  function issue() {
    const code = randomInt(100000000).toString().padStart(8,'0');
    const salt = randomBytes(16).toString('hex');
    db.prepare('INSERT OR REPLACE INTO gate_code VALUES(1,?,?,?,5)').run(salt,digest(salt+code),Date.now()+600000);
    return code;
  }
  return {active,change,issue};
}

if (import.meta.main) {
  const db = new DatabaseSync(process.env.DB_FILE || 'cinema.sqlite');
  db.exec('PRAGMA busy_timeout=3000');
  const gate = staff(db);
  if (process.argv[2] === '--revoke') {
    db.exec('BEGIN IMMEDIATE; DELETE FROM gate_code; DELETE FROM gate_sessions; COMMIT');
    console.log('All staff sessions and codes revoked.');
  } else {
    console.log('LastSeat | Gorevli giris kodu  '+gate.issue()+'  (10 dakika, tek kullanim)');
  }
  db.close();
}
