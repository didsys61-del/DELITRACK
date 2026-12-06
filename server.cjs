
// DELITRACK server v2 — Express + Socket.io + SQLite
// Roles: admin (manager) / supervisor / driver
const express = require('express');
const http = require('http');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const { Server } = require('socket.io');
const path = require('path');
const fsSync = require('node:fs');
const fs = require('node:fs/promises');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { randomUUID } = require('node:crypto');

const PORT = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 32) throw new Error('JWT_SECRET must be set to at least 32 characters');
if (!process.env.ADMIN_PASS || process.env.ADMIN_PASS.length < 8) throw new Error('ADMIN_PASS must be set to at least 8 characters');
const TZ = process.env.TZ_NAME || 'Asia/Baghdad';
const SHIFT_START = +(process.env.SHIFT_START || 13);
const SHIFT_END = +(process.env.SHIFT_END || 1);
const LATE_MIN = 15; // minutes after shift opens before a driver is flagged "late"

const DB_PATH = process.env.DB_PATH || 'delitrack.db';
const DB_FILE = path.resolve(DB_PATH);
const DATA_DIR = path.dirname(DB_FILE);
const CHAT_MEDIA_DIR = path.resolve(process.env.CHAT_MEDIA_DIR || path.join(DATA_DIR, 'chat-media'));
const CHAT_BACKUP_DIR = path.resolve(process.env.CHAT_BACKUP_DIR || path.join(DATA_DIR, 'chat-backups'));
const CHAT_MAX_MEDIA_BYTES = Number(process.env.CHAT_MAX_MEDIA_BYTES || 100 * 1024 * 1024);
if (!Number.isSafeInteger(CHAT_MAX_MEDIA_BYTES) || CHAT_MAX_MEDIA_BYTES < 1) throw new Error('CHAT_MAX_MEDIA_BYTES must be a positive integer');
fsSync.mkdirSync(DATA_DIR, { recursive: true });
fsSync.mkdirSync(CHAT_MEDIA_DIR, { recursive: true });
const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'driver', name TEXT NOT NULL, phone TEXT, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS shifts(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER, ended_by TEXT);
CREATE TABLE IF NOT EXISTS positions(
  user_id INTEGER PRIMARY KEY, lat REAL, lng REAL, speed REAL, battery INTEGER, gps_ok INTEGER DEFAULT 1, ts INTEGER);
CREATE TABLE IF NOT EXISTS trail(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, lat REAL, lng REAL, ts INTEGER);
CREATE TABLE IF NOT EXISTS alerts(
  id INTEGER PRIMARY KEY AUTOINCREMENT, driver_id INTEGER NOT NULL, from_id INTEGER NOT NULL, message TEXT NOT NULL,
  created_at INTEGER NOT NULL, ack_at INTEGER);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS chat_messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT, sender_id INTEGER NOT NULL, recipient_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('text','voice','image','video')), body TEXT,
  media_key TEXT, media_mime TEXT, media_size INTEGER, media_duration REAL,
  upload_status TEXT NOT NULL DEFAULT 'stored' CHECK(upload_status IN ('pending','stored','failed')),
  created_at INTEGER NOT NULL, delivered_at INTEGER, read_at INTEGER,
  CHECK(sender_id <> recipient_id));
CREATE INDEX IF NOT EXISTS idx_trail ON trail(user_id, ts);
CREATE INDEX IF NOT EXISTS idx_shift_open ON shifts(user_id, ended_at);
CREATE INDEX IF NOT EXISTS idx_alerts ON alerts(driver_id, ack_at);
CREATE INDEX IF NOT EXISTS idx_chat_pair ON chat_messages(sender_id, recipient_id, id);
CREATE INDEX IF NOT EXISTS idx_chat_recipient_unread ON chat_messages(recipient_id, read_at, id);
CREATE TRIGGER IF NOT EXISTS prevent_chat_message_delete
BEFORE DELETE ON chat_messages
BEGIN
  SELECT RAISE(ABORT, 'chat message history is permanent');
END;
`);
try { db.exec('ALTER TABLE users ADD COLUMN photo TEXT'); } catch {}
try { db.exec('ALTER TABLE positions ADD COLUMN moved_at INTEGER'); } catch {}
const okPhoto = (p) => typeof p === 'string' && /^data:image\/jpeg;base64,/.test(p) && p.length < 150000;

const getSetting = (k, d) => { const r = db.prepare('SELECT value FROM settings WHERE key=?').get(k); return r ? +r.value : d; };
const shiftStart = () => getSetting('shift_start', SHIFT_START);
const shiftEnd = () => getSetting('shift_end', SHIFT_END);

if (!db.prepare("SELECT 1 FROM users WHERE role='admin'").get()) {
  const u = process.env.ADMIN_USER || 'admin', p = process.env.ADMIN_PASS;
  db.prepare('INSERT INTO users(username,password_hash,role,name,created_at) VALUES(?,?,?,?,?)')
    .run(u, bcrypt.hashSync(p, 10), 'admin', 'المدير', Date.now());
  console.log(`Admin created: ${u} (set ADMIN_USER / ADMIN_PASS env vars!)`);
}

// ---- time helpers (all in the restaurant's time zone)
function hm() {
  const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ }).formatToParts(new Date());
  const g = (t) => parseInt(parts.find((p) => p.type === t).value, 10);
  return { h: g('hour') % 24, m: g('minute') };
}
function inWindow() {
  const { h } = hm(), a = shiftStart(), b = shiftEnd();
  return a < b ? h >= a && h < b : h >= a || h < b; // start == end → open 24h
}
const minsSinceStart = () => { const { h, m } = hm(); return (h * 60 + m - shiftStart() * 60 + 1440) % 1440; };
const workStartTs = () => Date.now() - minsSinceStart() * 60000; // start of the current work day

// ---- distance
function hav(a, b) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
function distanceKm(uid, since) {
  const rows = db.prepare('SELECT lat,lng,ts FROM trail WHERE user_id=? AND ts>=? ORDER BY ts').all(uid, since);
  let km = 0, prev = null;
  for (const r of rows) {
    if (!prev) { prev = r; continue; }
    const d = hav(prev, r);
    if (d < 0.01) continue;                       // GPS jitter
    const hrs = (r.ts - prev.ts) / 3600000;
    if (hrs > 0 && d / hrs > 150) { prev = r; continue; } // impossible jump
    km += d; prev = r;
  }
  return Math.round(km * 100) / 100;
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'dist')));
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

let chatBackupStatus = { status: 'pending', lastSuccessfulAt: null };
let backupRunning = false;
async function backupChatData() {
  if (backupRunning) return;
  backupRunning = true;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const stage = path.join(CHAT_BACKUP_DIR, `.stage-${stamp}-${randomUUID()}`);
  const latest = path.join(CHAT_BACKUP_DIR, 'latest');
  const previous = path.join(CHAT_BACKUP_DIR, 'previous');
  let movedLatest = false;
  try {
    await fs.mkdir(CHAT_BACKUP_DIR, { recursive: true });
    const hasCompleteSnapshot = async (directory) => {
      try { await fs.access(path.join(directory, 'complete.json')); return true; } catch { return false; }
    };
    const latestComplete = await hasCompleteSnapshot(latest);
    const previousComplete = await hasCompleteSnapshot(previous);
    if (!latestComplete && previousComplete) {
      await fs.rm(latest, { recursive: true, force: true });
      await fs.rename(previous, latest);
    } else if (!latestComplete) {
      await fs.rm(latest, { recursive: true, force: true });
      await fs.rm(previous, { recursive: true, force: true });
    }
    await fs.mkdir(stage, { recursive: false });
    const snapshotDbPath = path.join(stage, path.basename(DB_FILE));
    await db.backup(snapshotDbPath);
    const snapshotDb = new Database(snapshotDbPath, { readonly: true });
    const mediaKeys = snapshotDb.prepare("SELECT media_key FROM chat_messages WHERE upload_status='stored' AND media_key IS NOT NULL").all();
    snapshotDb.close();
    await fs.cp(CHAT_MEDIA_DIR, path.join(stage, 'chat-media'), { recursive: true });
    for (const { media_key: key } of mediaKeys) await fs.access(path.join(stage, 'chat-media', key));
    await fs.writeFile(path.join(stage, 'complete.json'), JSON.stringify({ completed_at: Date.now() }));
    await fs.rm(previous, { recursive: true, force: true });
    try { await fs.rename(latest, previous); movedLatest = true; } catch (e) { if (e.code !== 'ENOENT') throw e; }
    await fs.rename(stage, latest);
    await fs.rm(previous, { recursive: true, force: true });
    chatBackupStatus = { status: 'ok', lastSuccessfulAt: Date.now() };
  } catch (e) {
    if (movedLatest) {
      try { await fs.rename(previous, latest); } catch (restoreError) { console.error('Chat backup rollback failed:', restoreError); }
    }
    try { await fs.rm(stage, { recursive: true, force: true }); } catch (cleanupError) { console.error('Chat backup staging cleanup failed:', cleanupError); }
    chatBackupStatus = { status: 'failed', lastSuccessfulAt: chatBackupStatus.lastSuccessfulAt };
    console.error('Chat backup failed:', e);
    throw e;
  } finally {
    backupRunning = false;
  }
}

// ---- auth
function userFromToken(token) {
  try {
    const { id } = jwt.verify(token, SECRET);
    const u = db.prepare('SELECT * FROM users WHERE id=?').get(id);
    return u && u.active ? u : null;
  } catch { return null; }
}
const auth = (req, res, next) => {
  const u = userFromToken((req.headers.authorization || '').replace('Bearer ', ''));
  if (!u) return res.status(401).json({ error: 'unauthorized' });
  req.user = u; next();
};
const adminOnly = (req, res, next) => req.user.role === 'admin' ? next() : res.status(403).json({ error: 'forbidden' });
const staff = (req, res, next) => ['admin', 'supervisor'].includes(req.user.role) ? next() : res.status(403).json({ error: 'forbidden' });
const openShift = (uid) => db.prepare('SELECT * FROM shifts WHERE user_id=? AND ended_at IS NULL').get(uid);
const pub = (u) => ({ id: u.id, name: u.name, username: u.username, role: u.role, phone: u.phone, photo: u.photo || null });
const pendingAlerts = (uid) => db.prepare('SELECT id,message,created_at FROM alerts WHERE driver_id=? AND ack_at IS NULL ORDER BY id DESC LIMIT 5').all(uid);

io.use((socket, next) => {
  const u = userFromToken(socket.handshake.auth && socket.handshake.auth.token);
  if (!u) return next(new Error('unauthorized'));
  socket.data.user = u; next();
});
io.on('connection', (s) => {
  const u = s.data.user;
  s.join('u:' + u.id);
  if (u.role !== 'driver') s.join('admins');
});

app.get('/api/health', (_, res) => res.json({ app: 'DELITRACK', ok: true, chat_backup: chatBackupStatus }));

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE username=?').get(String(username || '').trim());
  if (!u || !u.active || !bcrypt.compareSync(String(password || ''), u.password_hash))
    return res.status(403).json({ error: 'bad_credentials' });
  res.json({ token: jwt.sign({ id: u.id }, SECRET, { expiresIn: '30d' }), user: pub(u) });
});

app.get('/api/me', auth, (req, res) => {
  res.json({
    user: pub(req.user), shift: openShift(req.user.id) || null,
    window: { start: shiftStart(), end: shiftEnd(), open: inWindow() },
    alerts: req.user.role === 'driver' ? pendingAlerts(req.user.id) : [], now: Date.now(),
  });
});

// ---- driver endpoints
app.get('/api/me/trail', auth, (req, res) => {
  const since = workStartTs();
  res.json({ points: db.prepare('SELECT lat,lng,ts FROM trail WHERE user_id=? AND ts>=? ORDER BY ts').all(req.user.id, since), km: distanceKm(req.user.id, since) });
});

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
  const prev = db.prepare('SELECT lat,lng,moved_at FROM positions WHERE user_id=?').get(req.user.id);
  const moved_at = !prev || !prev.moved_at || hav(prev, { lat, lng }) > 0.03 ? ts : prev.moved_at; // moved > 30 m
  db.prepare(`INSERT INTO positions(user_id,lat,lng,speed,battery,gps_ok,ts,moved_at) VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET lat=excluded.lat,lng=excluded.lng,speed=excluded.speed,battery=excluded.battery,
    gps_ok=excluded.gps_ok,ts=excluded.ts,moved_at=excluded.moved_at`)
    .run(req.user.id, lat, lng, speed || 0, bat, gps_ok === false ? 0 : 1, ts, moved_at);
  db.prepare('INSERT INTO trail(user_id,lat,lng,ts) VALUES(?,?,?,?)').run(req.user.id, lat, lng, ts);
  io.to('admins').emit('location', { user_id: req.user.id, lat, lng, speed: speed || 0, battery: bat, gps_ok: gps_ok !== false, ts, moved_at });
  res.json({ ok: true, alerts: pendingAlerts(req.user.id) });
});

app.post('/api/location/batch', auth, (req, res) => {
  if (!openShift(req.user.id)) return res.status(409).json({ error: 'no_shift' });
  const pts = Array.isArray(req.body && req.body.points) ? req.body.points.slice(0, 300) : [];
  const now = Date.now(), ins = db.prepare('INSERT INTO trail(user_id,lat,lng,ts) VALUES(?,?,?,?)');
  db.transaction(() => pts.forEach((p) => {
    if (typeof p.lat === 'number' && typeof p.lng === 'number' && p.ts <= now && p.ts >= now - 24 * 3600 * 1000) ins.run(req.user.id, p.lat, p.lng, p.ts);
  }))();
  res.json({ ok: true });
});

app.post('/api/alerts/:id/ack', auth, (req, res) => {
  db.prepare('UPDATE alerts SET ack_at=? WHERE id=? AND driver_id=? AND ack_at IS NULL').run(Date.now(), +req.params.id, req.user.id);
  res.json({ ok: true });
});

// ---- permanent direct messages
const CHAT_ROLES = {
  admin: ['supervisor', 'driver'],
  supervisor: ['admin', 'driver'],
  driver: ['admin', 'supervisor'],
};
const chatAllowed = (sender, recipient) => !!recipient && recipient.id !== sender.id &&
  (CHAT_ROLES[sender.role] || []).includes(recipient.role);
const chatMessage = (row) => ({
  id: row.id, sender_id: row.sender_id, recipient_id: row.recipient_id, kind: row.kind,
  body: row.body, media_mime: row.media_mime, media_size: row.media_size,
  media_duration: row.media_duration, upload_status: row.upload_status,
  created_at: row.created_at, delivered_at: row.delivered_at, read_at: row.read_at,
});
const findChatPeer = (sender, peerId, { requireActive = false } = {}) => {
  const peer = db.prepare('SELECT id,name,username,role,photo,active FROM users WHERE id=?').get(peerId);
  if (!chatAllowed(sender, peer) || (requireActive && !peer.active)) return null;
  return peer;
};
const emitChatStatus = (row) => {
  const status = {
    id: row.id, sender_id: row.sender_id, recipient_id: row.recipient_id,
    delivered_at: row.delivered_at, read_at: row.read_at,
  };
  io.to('u:' + row.sender_id).emit('chat:status', status);
};

app.get('/api/chat/contacts', auth, (req, res) => {
  const roles = CHAT_ROLES[req.user.role] || [];
  const candidates = db.prepare(`SELECT id,name,username,role,photo,active FROM users WHERE role IN (${roles.map(() => '?').join(',')}) ORDER BY name`).all(...roles);
  const contacts = candidates.filter((peer) => peer.active || db.prepare(`
    SELECT 1 FROM chat_messages WHERE (sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?) LIMIT 1
  `).get(req.user.id, peer.id, peer.id, req.user.id));
  res.json({ contacts: contacts.map((peer) => {
    const last = db.prepare(`SELECT * FROM chat_messages WHERE
      (sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?) ORDER BY id DESC LIMIT 1`)
      .get(req.user.id, peer.id, peer.id, req.user.id);
    const unread = db.prepare('SELECT COUNT(*) AS count FROM chat_messages WHERE sender_id=? AND recipient_id=? AND read_at IS NULL')
      .get(peer.id, req.user.id).count;
    return { ...pub(peer), active: !!peer.active, last_message: last ? chatMessage(last) : null, unread };
  }) });
});

app.get('/api/chat/:peerId/messages', auth, (req, res) => {
  const peer = findChatPeer(req.user, +req.params.peerId);
  if (!peer) return res.status(403).json({ error: 'forbidden' });
  const before = Number(req.query.before);
  const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 50));
  const rows = db.prepare(`SELECT * FROM chat_messages WHERE
    ((sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?)) AND (? IS NULL OR id<?)
    ORDER BY id DESC LIMIT ?`).all(req.user.id, peer.id, peer.id, req.user.id,
    Number.isSafeInteger(before) && before > 0 ? before : null, Number.isSafeInteger(before) && before > 0 ? before : null, limit);
  const received = rows.filter((row) => row.recipient_id === req.user.id && row.upload_status === 'stored' && !row.delivered_at && !row.read_at);
  const now = Date.now();
  for (const row of received) {
    db.prepare('UPDATE chat_messages SET delivered_at=COALESCE(delivered_at,?), read_at=COALESCE(read_at,?) WHERE id=?')
      .run(now, now, row.id);
    row.delivered_at ||= now;
    row.read_at ||= now;
    emitChatStatus(row);
  }
  res.json({ messages: rows.reverse().map(chatMessage), hasMore: rows.length === limit });
});

app.post('/api/chat/:peerId/messages', auth, (req, res) => {
  const peer = findChatPeer(req.user, +req.params.peerId, { requireActive: true });
  if (!peer) return res.status(403).json({ error: 'forbidden' });
  const body = String((req.body && req.body.text) || '').trim();
  if (!body || body.length > 5000) return res.status(400).json({ error: 'bad_message' });
  const now = Date.now();
  const result = db.prepare(`INSERT INTO chat_messages(sender_id,recipient_id,kind,body,created_at)
    VALUES(?,?,'text',?,?)`).run(req.user.id, peer.id, body, now);
  const row = db.prepare('SELECT * FROM chat_messages WHERE id=?').get(result.lastInsertRowid);
  const message = chatMessage(row);
  io.to('u:' + peer.id).emit('chat:message', message);
  res.status(201).json({ message });
});

const mediaTypes = {
  voice: new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/wav', 'audio/x-wav']),
  image: new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  video: new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/3gpp']),
};
app.post('/api/chat/:peerId/attachments', auth, async (req, res) => {
  const peer = findChatPeer(req.user, +req.params.peerId, { requireActive: true });
  if (!peer) return res.status(403).json({ error: 'forbidden' });
  const kind = String(req.get('x-chat-kind') || '');
  const mime = String(req.get('x-media-mime') || '').split(';', 1)[0].toLowerCase();
  const duration = Number(req.get('x-media-duration'));
  if (!mediaTypes[kind]?.has(mime) ||
      (kind === 'voice' && (!Number.isFinite(duration) || duration <= 0 || duration > 3600))) {
    return res.status(400).json({ error: 'bad_attachment' });
  }
  const key = randomUUID();
  const now = Date.now();
  const result = db.prepare(`INSERT INTO chat_messages(sender_id,recipient_id,kind,media_key,media_mime,media_size,media_duration,upload_status,created_at)
    VALUES(?,?,?,?,?,NULL,?,'pending',?)`).run(req.user.id, peer.id, kind, key, mime,
    kind === 'voice' ? duration : null, now);
  const id = result.lastInsertRowid;
  const mediaPath = path.join(CHAT_MEDIA_DIR, key);
  let mediaSize = 0;
  const uploadFailure = async (error) => {
    db.prepare("UPDATE chat_messages SET upload_status='failed',media_size=? WHERE id=?").run(mediaSize, id);
    const failed = chatMessage(db.prepare('SELECT * FROM chat_messages WHERE id=?').get(id));
    io.to('u:' + peer.id).emit('chat:message', failed);
    if (error.code === 'CHAT_MEDIA_TOO_LARGE') {
      if (!res.headersSent && !res.destroyed) res.status(413).json({ error: 'attachment_too_large', message: failed });
      return;
    }
    console.error(`Chat attachment ${id} could not be stored:`, error);
    if (!res.headersSent && !res.destroyed) res.status(500).json({ error: 'attachment_store_failed', message: failed });
  };
  const declaredSize = Number(req.get('content-length'));
  if (Number.isFinite(declaredSize) && declaredSize > CHAT_MAX_MEDIA_BYTES) {
    mediaSize = declaredSize;
    await uploadFailure(Object.assign(new Error('Attachment exceeds configured size limit'), { code: 'CHAT_MEDIA_TOO_LARGE' }));
    return;
  }
  const limit = new Transform({
    transform(chunk, encoding, callback) {
      mediaSize += chunk.length;
      if (mediaSize > CHAT_MAX_MEDIA_BYTES) {
        callback(Object.assign(new Error('Attachment exceeds configured size limit'), { code: 'CHAT_MEDIA_TOO_LARGE' }));
      } else callback(null, chunk);
    },
  });
  try {
    await pipeline(req, limit, fsSync.createWriteStream(mediaPath, { flags: 'wx' }));
    if (!mediaSize) throw new Error('Empty attachment');
    db.prepare("UPDATE chat_messages SET upload_status='stored',media_size=? WHERE id=?").run(mediaSize, id);
  } catch (e) {
    await uploadFailure(e);
    return;
  }
  const message = chatMessage(db.prepare('SELECT * FROM chat_messages WHERE id=?').get(id));
  io.to('u:' + peer.id).emit('chat:message', message);
  res.status(201).json({ message });
});

app.get('/api/chat/messages/:id/media', auth, async (req, res) => {
  const row = db.prepare('SELECT * FROM chat_messages WHERE id=?').get(+req.params.id);
  if (!row || (row.sender_id !== req.user.id && row.recipient_id !== req.user.id)) {
    return res.status(404).json({ error: 'not_found' });
  }
  if (!row.media_key || row.upload_status !== 'stored') {
    return res.status(503).json({ error: 'media_unavailable', record_retained: true });
  }
  const mediaPath = path.join(CHAT_MEDIA_DIR, row.media_key);
  try { await fs.access(mediaPath); } catch { return res.status(503).json({ error: 'media_unavailable', record_retained: true }); }
  res.set('Cache-Control', 'private, no-store');
  res.type(row.media_mime);
  res.sendFile(mediaPath, (error) => {
    if (error && !res.headersSent) res.status(503).json({ error: 'media_unavailable', record_retained: true });
  });
});

app.post('/api/chat/messages/:id/delivered', auth, (req, res) => {
  const row = db.prepare('SELECT * FROM chat_messages WHERE id=?').get(+req.params.id);
  if (!row || row.recipient_id !== req.user.id || row.upload_status !== 'stored') {
    return res.status(404).json({ error: 'not_found' });
  }
  const now = Date.now();
  db.prepare('UPDATE chat_messages SET delivered_at=COALESCE(delivered_at,?) WHERE id=?').run(now, row.id);
  const updated = db.prepare('SELECT * FROM chat_messages WHERE id=?').get(row.id);
  emitChatStatus(updated);
  res.json({ delivered_at: updated.delivered_at });
});

app.post('/api/chat/backup', auth, adminOnly, async (req, res) => {
  if (backupRunning) return res.status(409).json({ error: 'backup_in_progress' });
  try {
    await backupChatData();
    res.json({ status: chatBackupStatus });
  } catch {
    res.status(500).json({ error: 'backup_failed', status: chatBackupStatus });
  }
});

// ---- staff (manager + supervisor) endpoints
app.get('/api/drivers', auth, staff, (req, res) => {
  const since = workStartTs(), open = inWindow();
  const late = open && shiftStart() !== shiftEnd() && minsSinceStart() >= LATE_MIN;
  const rows = db.prepare(`
    SELECT u.id,u.name,u.username,u.phone,u.active,u.photo, p.lat,p.lng,p.speed,p.battery,p.gps_ok,p.ts,p.moved_at,
      (SELECT started_at FROM shifts s WHERE s.user_id=u.id AND s.ended_at IS NULL) AS shift_started,
      (SELECT COUNT(*) FROM shifts s WHERE s.user_id=u.id AND s.started_at>=?) AS shifts_today
    FROM users u LEFT JOIN positions p ON p.user_id=u.id WHERE u.role='driver' ORDER BY u.name`).all(since);
  res.json({ now: Date.now(), drivers: rows.map((r) => ({
    ...r, on_shift: !!r.shift_started, late: !!(late && r.active && !r.shift_started && !r.shifts_today),
    km_today: distanceKm(r.id, since),
  })) });
});

app.get('/api/drivers/:id/trail', auth, staff, (req, res) => {
  const from = +req.query.from || workStartTs();
  res.json({ points: db.prepare('SELECT lat,lng,ts FROM trail WHERE user_id=? AND ts>=? ORDER BY ts').all(+req.params.id, from), km: distanceKm(+req.params.id, from) });
});
app.get('/api/drivers/:id/shifts', auth, staff, (req, res) => {
  res.json(db.prepare('SELECT started_at,ended_at,ended_by FROM shifts WHERE user_id=? ORDER BY id DESC LIMIT 7').all(+req.params.id));
});
app.get('/api/drivers/:id/alerts', auth, staff, (req, res) => {
  res.json(db.prepare('SELECT message,created_at,ack_at FROM alerts WHERE driver_id=? ORDER BY id DESC LIMIT 5').all(+req.params.id));
});
app.post('/api/drivers/:id/alert', auth, staff, (req, res) => {
  const message = String((req.body && req.body.message) || '').trim().slice(0, 200);
  const id = +req.params.id;
  if (!message || !db.prepare("SELECT 1 FROM users WHERE id=? AND role='driver'").get(id)) return res.status(400).json({ error: 'bad_data' });
  const r = db.prepare('INSERT INTO alerts(driver_id,from_id,message,created_at) VALUES(?,?,?,?)').run(id, req.user.id, message, Date.now());
  io.to('u:' + id).emit('alert', { id: r.lastInsertRowid, message, from: req.user.name });
  res.json({ ok: true });
});

// ---- manager-only endpoints
app.get('/api/settings', auth, adminOnly, (req, res) => res.json({ start: shiftStart(), end: shiftEnd() }));
app.put('/api/settings', auth, adminOnly, (req, res) => {
  const { start, end } = req.body || {};
  const ok = (n) => Number.isInteger(n) && n >= 0 && n <= 23;
  if (!ok(start) || !ok(end)) return res.status(400).json({ error: 'bad_data' });
  const up = db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  up.run('shift_start', String(start)); up.run('shift_end', String(end));
  res.json({ start, end });
});

function createUser(role) {
  return (req, res) => {
    const { name, username, password, phone, photo } = req.body || {};
    if (!name || !username || !password || String(password).length < 4) return res.status(400).json({ error: 'bad_data' });
    try {
      db.prepare('INSERT INTO users(username,password_hash,role,name,phone,photo,created_at) VALUES(?,?,?,?,?,?,?)')
        .run(String(username).trim(), bcrypt.hashSync(String(password), 10), role, name, phone || null, okPhoto(photo) ? photo : null, Date.now());
      res.json({ ok: true });
    } catch { res.status(409).json({ error: 'username_taken' }); }
  };
}
function patchUser(role) {
  return (req, res) => {
    const { name, phone, password, active, photo } = req.body || {};
    const id = +req.params.id;
    if (okPhoto(photo)) db.prepare('UPDATE users SET photo=? WHERE id=? AND role=?').run(photo, id, role);
    if (name !== undefined) db.prepare('UPDATE users SET name=? WHERE id=? AND role=?').run(name, id, role);
    if (phone !== undefined) db.prepare('UPDATE users SET phone=? WHERE id=? AND role=?').run(phone, id, role);
    if (password) db.prepare('UPDATE users SET password_hash=? WHERE id=? AND role=?').run(bcrypt.hashSync(String(password), 10), id, role);
    if (active !== undefined) {
      db.prepare('UPDATE users SET active=? WHERE id=? AND role=?').run(active ? 1 : 0, id, role);
      if (!active) db.prepare('UPDATE shifts SET ended_at=?, ended_by=? WHERE user_id=? AND ended_at IS NULL').run(Date.now(), 'admin', id);
    }
    res.json({ ok: true });
  };
}
app.post('/api/drivers', auth, adminOnly, createUser('driver'));
app.patch('/api/drivers/:id', auth, adminOnly, patchUser('driver'));
app.get('/api/supervisors', auth, adminOnly, (req, res) =>
  res.json(db.prepare("SELECT id,name,username,phone,active,photo FROM users WHERE role='supervisor' ORDER BY name").all()));
app.post('/api/supervisors', auth, adminOnly, createUser('supervisor'));
app.patch('/api/supervisors/:id', auth, adminOnly, patchUser('supervisor'));

app.post('/api/drivers/:id/end-shift', auth, adminOnly, (req, res) => {
  db.prepare("UPDATE shifts SET ended_at=?, ended_by='admin' WHERE user_id=? AND ended_at IS NULL").run(Date.now(), +req.params.id);
  io.to('admins').emit('shift', { user_id: +req.params.id, on_shift: false });
  res.json({ ok: true });
});

app.use('/api', (_, res) => res.status(404).json({ error: 'not_found' }));
app.get(/.*/, (_, res) => res.sendFile(path.join(__dirname, 'dist', 'index.html')));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'attachment_too_large' });
  console.error('Unhandled request error:', err);
  res.status(500).json({ error: 'server_error' });
});

// ---- housekeeping
setInterval(() => {
  if (!inWindow()) {
    const open = db.prepare('SELECT user_id FROM shifts WHERE ended_at IS NULL').all();
    if (open.length) {
      db.prepare("UPDATE shifts SET ended_at=?, ended_by='auto' WHERE ended_at IS NULL").run(Date.now());
      open.forEach((o) => io.to('admins').emit('shift', { user_id: o.user_id, on_shift: false }));
    }
  }
  db.prepare('DELETE FROM trail WHERE ts<?').run(Date.now() - 30 * 24 * 3600 * 1000);
}, 60 * 1000);

server.listen(PORT, () => {
  console.log('DELITRACK server on :' + PORT);
  setTimeout(() => backupChatData().catch(() => {}), 1000);
  setInterval(() => backupChatData().catch(() => {}), 24 * 60 * 60 * 1000).unref();
});
