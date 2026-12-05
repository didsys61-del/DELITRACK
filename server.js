// DELITRACK server — Express + Socket.io + SQLite
const express = require('express');
const http = require('http');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET;
const ADMIN_USER = process.env.ADMIN_USER;
const ADMIN_PASS = process.env.ADMIN_PASS;
const TZ = process.env.TZ_NAME || 'Asia/Baghdad';
const SHIFT_START = +(process.env.SHIFT_START || 13); // 1 PM
const SHIFT_END = +(process.env.SHIFT_END || 1);      // 1 AM

if (!SECRET || SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set to at least 32 characters');
}
if (!ADMIN_USER || !ADMIN_PASS) {
  throw new Error('ADMIN_USER and ADMIN_PASS must be set');
}

const DB_FILE = process.env.DB_PATH || 'delitrack.db';
fs.mkdirSync(path.dirname(path.resolve(DB_FILE)), { recursive: true });
const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'driver',
  name TEXT NOT NULL,
  phone TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS shifts(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  ended_by TEXT
);
CREATE TABLE IF NOT EXISTS positions(
  user_id INTEGER PRIMARY KEY,
  lat REAL, lng REAL, speed REAL, battery INTEGER, gps_ok INTEGER DEFAULT 1, ts INTEGER
);
CREATE TABLE IF NOT EXISTS trail(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL, lat REAL, lng REAL, ts INTEGER
);
CREATE INDEX IF NOT EXISTS idx_trail ON trail(user_id, ts);
CREATE INDEX IF NOT EXISTS idx_shift_open ON shifts(user_id, ended_at);
`);
try { db.exec('ALTER TABLE users ADD COLUMN photo TEXT'); } catch {}
const okPhoto = (p) => typeof p === 'string' && /^data:image\/jpeg;base64,/.test(p) && p.length < 150000;

// First admin
if (!db.prepare("SELECT 1 FROM users WHERE role='admin'").get()) {
  db.prepare('INSERT INTO users(username,password_hash,role,name,created_at) VALUES(?,?,?,?,?)')
    .run(ADMIN_USER, bcrypt.hashSync(ADMIN_PASS, 10), 'admin', 'المدير', Date.now());
  console.log('Initial admin account created');
}

// ---- time window helpers
function hourNow() {
  const h = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: TZ }).format(new Date());
  return parseInt(h, 10) % 24;
}
function inWindow() {
  const h = hourNow();
  return SHIFT_START < SHIFT_END ? h >= SHIFT_START && h < SHIFT_END : h >= SHIFT_START || h < SHIFT_END;
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// ---- auth
function userFromToken(token) {
  try {
    const { id } = jwt.verify(token, SECRET);
    const u = db.prepare('SELECT * FROM users WHERE id=?').get(id);
    return u && u.active ? u : null;
  } catch { return null; }
}
function auth(req, res, next) {
  const u = userFromToken((req.headers.authorization || '').replace('Bearer ', ''));
  if (!u) return res.status(401).json({ error: 'unauthorized' });
  req.user = u; next();
}
const adminOnly = (req, res, next) => req.user.role === 'admin' ? next() : res.status(403).json({ error: 'forbidden' });
const openShift = (uid) => db.prepare('SELECT * FROM shifts WHERE user_id=? AND ended_at IS NULL').get(uid);
const pub = (u) => ({ id: u.id, name: u.name, username: u.username, role: u.role, phone: u.phone, photo: u.photo || null });

io.use((socket, next) => {
  const u = userFromToken(socket.handshake.auth && socket.handshake.auth.token);
  if (!u || u.role !== 'admin') return next(new Error('unauthorized'));
  next();
});
io.on('connection', (s) => s.join('admins'));

app.get('/', (_, res) => res.json({ app: 'DELITRACK', ok: true }));

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE username=?').get(String(username || '').trim());
  if (!u || !u.active || !bcrypt.compareSync(String(password || ''), u.password_hash))
    return res.status(403).json({ error: 'bad_credentials' });
  const token = jwt.sign({ id: u.id }, SECRET, { expiresIn: '30d' });
  res.json({ token, user: pub(u) });
});

app.get('/api/me', auth, (req, res) => {
  res.json({
    user: pub(req.user),
    shift: openShift(req.user.id) || null,
    window: { start: SHIFT_START, end: SHIFT_END, open: inWindow() },
    now: Date.now(),
  });
});

// ---- driver endpoints
app.post('/api/shift/start', auth, (req, res) => {
  if (req.user.role !== 'driver') return res.status(403).json({ error: 'forbidden' });
  if (!inWindow()) return res.status(403).json({ error: 'outside_hours' });
  let s = openShift(req.user.id);
  if (!s) {
    const r = db.prepare('INSERT INTO shifts(user_id,started_at) VALUES(?,?)').run(req.user.id, Date.now());
    s = db.prepare('SELECT * FROM shifts WHERE id=?').get(r.lastInsertRowid);
    io.to('admins').emit('shift', { user_id: req.user.id, on_shift: true });
  }
  res.json({ shift: s });
});

app.post('/api/shift/end', auth, (req, res) => {
  db.prepare("UPDATE shifts SET ended_at=?, ended_by='driver' WHERE user_id=? AND ended_at IS NULL").run(Date.now(), req.user.id);
  io.to('admins').emit('shift', { user_id: req.user.id, on_shift: false });
  res.json({ ok: true });
});

app.post('/api/location', auth, (req, res) => {
  if (!openShift(req.user.id)) return res.status(409).json({ error: 'no_shift' });
  const { lat, lng, speed, battery, gps_ok } = req.body || {};
  if (typeof lat !== 'number' || typeof lng !== 'number') return res.status(400).json({ error: 'bad_data' });
  const ts = Date.now();
  const bat = Number.isFinite(battery) ? Math.round(battery) : null;
  db.prepare(`INSERT INTO positions(user_id,lat,lng,speed,battery,gps_ok,ts) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET lat=excluded.lat,lng=excluded.lng,speed=excluded.speed,
    battery=excluded.battery,gps_ok=excluded.gps_ok,ts=excluded.ts`)
    .run(req.user.id, lat, lng, speed || 0, bat, gps_ok === false ? 0 : 1, ts);
  db.prepare('INSERT INTO trail(user_id,lat,lng,ts) VALUES(?,?,?,?)').run(req.user.id, lat, lng, ts);
  io.to('admins').emit('location', { user_id: req.user.id, lat, lng, speed: speed || 0, battery: bat, gps_ok: gps_ok !== false, ts });
  res.json({ ok: true });
});

// queued points sent after an offline period (trail only)
app.post('/api/location/batch', auth, (req, res) => {
  if (!openShift(req.user.id)) return res.status(409).json({ error: 'no_shift' });
  const pts = Array.isArray(req.body && req.body.points) ? req.body.points.slice(0, 300) : [];
  const now = Date.now();
  const ins = db.prepare('INSERT INTO trail(user_id,lat,lng,ts) VALUES(?,?,?,?)');
  db.transaction(() => pts.forEach((p) => {
    if (typeof p.lat === 'number' && typeof p.lng === 'number' && p.ts <= now && p.ts >= now - 24 * 3600 * 1000) ins.run(req.user.id, p.lat, p.lng, p.ts);
  }))();
  res.json({ ok: true });
});

// ---- admin endpoints
app.get('/api/drivers', auth, adminOnly, (req, res) => {
  const rows = db.prepare(`
    SELECT u.id,u.name,u.username,u.phone,u.active,u.photo,
           p.lat,p.lng,p.speed,p.battery,p.gps_ok,p.ts,
           (SELECT started_at FROM shifts s WHERE s.user_id=u.id AND s.ended_at IS NULL) AS shift_started
    FROM users u LEFT JOIN positions p ON p.user_id=u.id
    WHERE u.role='driver' ORDER BY u.name`).all();
  res.json({ now: Date.now(), drivers: rows.map(r => ({ ...r, on_shift: !!r.shift_started })) });
});

app.post('/api/drivers', auth, adminOnly, (req, res) => {
  const { name, username, password, phone, photo } = req.body || {};
  if (!name || !username || !password || String(password).length < 4) return res.status(400).json({ error: 'bad_data' });
  try {
    db.prepare('INSERT INTO users(username,password_hash,role,name,phone,photo,created_at) VALUES(?,?,?,?,?,?,?)')
      .run(String(username).trim(), bcrypt.hashSync(String(password), 10), 'driver', name, phone || null, okPhoto(photo) ? photo : null, Date.now());
    res.json({ ok: true });
  } catch { res.status(409).json({ error: 'username_taken' }); }
});

app.patch('/api/drivers/:id', auth, adminOnly, (req, res) => {
  const { name, phone, password, active, photo } = req.body || {};
  const id = +req.params.id;
  if (okPhoto(photo)) db.prepare('UPDATE users SET photo=? WHERE id=? AND role=?').run(photo, id, 'driver');
  if (name !== undefined) db.prepare('UPDATE users SET name=? WHERE id=? AND role=?').run(name, id, 'driver');
  if (phone !== undefined) db.prepare('UPDATE users SET phone=? WHERE id=? AND role=?').run(phone, id, 'driver');
  if (password) db.prepare('UPDATE users SET password_hash=? WHERE id=? AND role=?').run(bcrypt.hashSync(String(password), 10), id, 'driver');
  if (active !== undefined) {
    db.prepare('UPDATE users SET active=? WHERE id=? AND role=?').run(active ? 1 : 0, id, 'driver');
    if (!active) db.prepare('UPDATE shifts SET ended_at=?, ended_by=? WHERE user_id=? AND ended_at IS NULL').run(Date.now(), 'admin', id);
  }
  res.json({ ok: true });
});

app.post('/api/drivers/:id/end-shift', auth, adminOnly, (req, res) => {
  db.prepare("UPDATE shifts SET ended_at=?, ended_by='admin' WHERE user_id=? AND ended_at IS NULL").run(Date.now(), +req.params.id);
  io.to('admins').emit('shift', { user_id: +req.params.id, on_shift: false });
  res.json({ ok: true });
});

app.get('/api/drivers/:id/shifts', auth, adminOnly, (req, res) => {
  res.json(db.prepare('SELECT started_at,ended_at,ended_by FROM shifts WHERE user_id=? ORDER BY id DESC LIMIT 7').all(+req.params.id));
});

app.get('/api/drivers/:id/trail', auth, adminOnly, (req, res) => {
  const from = +req.query.from || Date.now() - 24 * 3600 * 1000;
  res.json(db.prepare('SELECT lat,lng,ts FROM trail WHERE user_id=? AND ts>=? ORDER BY ts').all(+req.params.id, from));
});

// ---- housekeeping: auto-end shifts outside the allowed hours, purge old trail
setInterval(() => {
  if (!inWindow()) {
    const open = db.prepare('SELECT user_id FROM shifts WHERE ended_at IS NULL').all();
    if (open.length) {
      db.prepare("UPDATE shifts SET ended_at=?, ended_by='auto' WHERE ended_at IS NULL").run(Date.now());
      open.forEach(o => io.to('admins').emit('shift', { user_id: o.user_id, on_shift: false }));
    }
  }
  db.prepare('DELETE FROM trail WHERE ts<?').run(Date.now() - 30 * 24 * 3600 * 1000);
}, 60 * 1000);

server.listen(PORT, () => console.log('DELITRACK server on :' + PORT));
