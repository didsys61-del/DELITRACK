const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const Database = require('better-sqlite3');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const password = 'test-password-123';
const secret = 'test-jwt-secret-that-is-long-enough-for-delitrack';

async function unusedPort() {
  const listener = net.createServer();
  await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function startServer(env) {
  const child = spawn(process.execPath, ['server.cjs'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (data) => { output += data; });
  child.stderr.on('data', (data) => { output += data; });
  const base = `http://127.0.0.1:${env.PORT}`;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error(`Server exited during startup:\n${output}`);
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) return { child, base, output: () => output };
    } catch { }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  child.kill('SIGTERM');
  throw new Error(`Server did not start:\n${output}`);
}

async function stopServer(child) {
  if (child.exitCode !== null) return;
  child.kill('SIGTERM');
  await new Promise((resolve) => child.once('exit', resolve));
}

async function jsonRequest(base, route, token, method = 'GET', body) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { response, data: await response.json() };
}

async function login(base, username) {
  const { response, data } = await jsonRequest(base, '/api/login', null, 'POST', { username, password });
  assert.equal(response.status, 200);
  return data.token;
}

async function waitForBackup(base) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const response = await fetch(`${base}/api/health`);
    const result = await response.json();
    if (result.chat_backup.status === 'ok') return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('Chat backup did not complete');
}

test('direct chats and voice media persist across restart and are included in backups', { timeout: 30000 }, async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'delitrack-chat-'));
  const port = await unusedPort();
  const env = {
    ...process.env,
    PORT: String(port),
    DB_PATH: path.join(directory, 'delitrack.db'),
    CHAT_MEDIA_DIR: path.join(directory, 'chat-media'),
    CHAT_BACKUP_DIR: path.join(directory, 'chat-backups'),
    JWT_SECRET: secret,
    ADMIN_USER: 'admin',
    ADMIN_PASS: password,
  };
  let server = await startServer(env);
  t.after(async () => {
    await stopServer(server.child);
    await fs.rm(directory, { recursive: true, force: true });
  });

  const adminToken = await login(server.base, 'admin');
  for (const [role, username] of [['supervisor', 'sup1'], ['driver', 'driver1'], ['driver', 'driver2']]) {
    const route = role === 'supervisor' ? '/api/supervisors' : '/api/drivers';
    const { response } = await jsonRequest(server.base, route, adminToken, 'POST', {
      name: username, username, password, phone: '',
    });
    assert.equal(response.status, 200);
  }
  const supervisorToken = await login(server.base, 'sup1');
  const driverToken = await login(server.base, 'driver1');
  const otherDriverToken = await login(server.base, 'driver2');
  const driverContacts = await jsonRequest(server.base, '/api/chat/contacts', driverToken);
  assert.deepEqual(new Set(driverContacts.data.contacts.map((contact) => contact.role)), new Set(['admin', 'supervisor']));

  const sent = await jsonRequest(server.base, '/api/chat/2/messages', driverToken, 'POST', { text: 'Persistent hello' });
  assert.equal(sent.response.status, 201);
  const denied = await jsonRequest(server.base, '/api/chat/4/messages', driverToken, 'POST', { text: 'Not permitted' });
  assert.equal(denied.response.status, 403);

  const voice = Buffer.from('fake-webm-voice-payload');
  const voiceResponse = await fetch(`${server.base}/api/chat/2/attachments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${driverToken}`,
      'Content-Type': 'application/octet-stream',
      'X-Chat-Kind': 'voice',
      'X-Media-Mime': 'audio/webm',
      'X-Media-Duration': '1.5',
    },
    body: voice,
  });
  assert.equal(voiceResponse.status, 201);
  const voiceMessage = (await voiceResponse.json()).message;
  assert.equal(voiceMessage.upload_status, 'stored');
  assert.equal(voiceMessage.media_duration, 1.5);

  const history = await jsonRequest(server.base, '/api/chat/3/messages', supervisorToken);
  assert.deepEqual(history.data.messages.map((message) => message.kind), ['text', 'voice']);
  assert.ok(history.data.messages.every((message) => message.delivered_at && message.read_at));
  const mediaResponse = await fetch(`${server.base}/api/chat/messages/${voiceMessage.id}/media`, {
    headers: { Authorization: `Bearer ${supervisorToken}` },
  });
  assert.equal(mediaResponse.status, 200);
  assert.deepEqual(Buffer.from(await mediaResponse.arrayBuffer()), voice);
  const forbiddenMedia = await fetch(`${server.base}/api/chat/messages/${voiceMessage.id}/media`, {
    headers: { Authorization: `Bearer ${otherDriverToken}` },
  });
  assert.equal(forbiddenMedia.status, 404);
  const reply = await jsonRequest(server.base, '/api/chat/3/messages', supervisorToken, 'POST', { text: 'Reply received' });
  assert.equal(reply.response.status, 201);
  const repliedHistory = await jsonRequest(server.base, '/api/chat/2/messages', driverToken);
  assert.equal(repliedHistory.data.messages.at(-1).body, 'Reply received');
  const deleteAttempt = await jsonRequest(server.base, '/api/chat/1/messages', driverToken, 'DELETE');
  assert.equal(deleteAttempt.response.status, 404);
  const protectedDb = new Database(env.DB_PATH);
  assert.throws(
    () => protectedDb.prepare('DELETE FROM chat_messages WHERE id=?').run(voiceMessage.id),
    /chat message history is permanent/,
  );
  protectedDb.close();

  await waitForBackup(server.base);
  const backupResponse = await jsonRequest(server.base, '/api/chat/backup', adminToken, 'POST', {});
  assert.equal(backupResponse.response.status, 200);
  assert.equal(backupResponse.data.status.status, 'ok');
  const backupDbPath = path.join(env.CHAT_BACKUP_DIR, 'latest', 'delitrack.db');
  const backupDb = new Database(backupDbPath, { readonly: true });
  const backedUpMessage = backupDb.prepare('SELECT media_key FROM chat_messages WHERE id=?').get(voiceMessage.id);
  backupDb.close();
  assert.ok(backedUpMessage);
  assert.deepEqual(
    await fs.readFile(path.join(env.CHAT_BACKUP_DIR, 'latest', 'chat-media', backedUpMessage.media_key)),
    voice,
  );

  await stopServer(server.child);
  server = await startServer(env);
  await waitForBackup(server.base);
  const restartedDriverToken = await login(server.base, 'driver1');
  const restartedHistory = await jsonRequest(server.base, '/api/chat/2/messages', restartedDriverToken);
  assert.deepEqual(restartedHistory.data.messages.map((message) => message.kind), ['text', 'voice', 'text']);
  const restartedMedia = await fetch(`${server.base}/api/chat/messages/${voiceMessage.id}/media`, {
    headers: { Authorization: `Bearer ${restartedDriverToken}` },
  });
  assert.equal(restartedMedia.status, 200);
  assert.deepEqual(Buffer.from(await restartedMedia.arrayBuffer()), voice);
  const refreshedBackup = await jsonRequest(server.base, '/api/chat/backup', adminToken, 'POST', {});
  assert.equal(refreshedBackup.response.status, 200);
  await fs.unlink(path.join(env.CHAT_MEDIA_DIR, backedUpMessage.media_key));
  const missingMedia = await fetch(`${server.base}/api/chat/messages/${voiceMessage.id}/media`, {
    headers: { Authorization: `Bearer ${restartedDriverToken}` },
  });
  assert.equal(missingMedia.status, 503);
  assert.equal((await missingMedia.json()).record_retained, true);
  const retainedHistory = await jsonRequest(server.base, '/api/chat/2/messages', restartedDriverToken);
  assert.ok(retainedHistory.data.messages.some((message) => message.id === voiceMessage.id));
  const failedBackup = await jsonRequest(server.base, '/api/chat/backup', adminToken, 'POST', {});
  assert.equal(failedBackup.response.status, 500);
});
