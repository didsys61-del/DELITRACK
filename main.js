import './style.css';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { io } from 'socket.io-client';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { LocalNotifications } from '@capacitor/local-notifications';
import { API_URL } from './config.js';

const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');
const $ = (s) => document.querySelector(s);
const app = $('#app');

/* ---------- i18n ---------- */
const I = {
  ar: { sub: 'نظام إدارة أسطول التوصيل', welcome: 'مرحباً بعودتك', login: 'تسجيل الدخول', username: 'اسم المستخدم', password: 'كلمة المرور',
    bad: 'اسم المستخدم أو كلمة المرور غير صحيحة', err: 'حدث خطأ، حاول مرة أخرى', logout: 'خروج', start: 'بدء الدوام', end: 'إنهاء الدوام',
    confirmEnd: 'هل تريد إنهاء الدوام؟', hours: 'ساعات الدوام', outside: 'لا يمكن بدء الدوام خارج ساعات العمل', onShift: 'أنت في الدوام',
    offShift: 'خارج الدوام', gpsTitle: 'الموقع مطلوب', gpsMsg: 'فعّل صلاحية الموقع (السماح طوال الوقت) وشغّل GPS للمتابعة.',
    settings: 'الإعدادات', openSettings: 'فتح الإعدادات', tracking: 'تتبع الموقع يعمل أثناء الدوام', noGps: 'لا توجد إشارة GPS، تأكد من تشغيل الموقع',
    home: 'الرئيسية', drivers: 'السائقون', connected: 'المتصلون الآن', of: 'من', onS: 'في الدوام', offS: 'خارج الدوام', alerts: 'تنبيهات',
    noAlerts: 'كل شيء سليم ✓', s_online: 'متصل', s_off: 'خارج الدوام', s_gps: 'GPS مفقود', s_bat: 'بطارية منخفضة', s_late: 'لم يبدأ الدوام', s_idle: 'متوقف منذ مدة',
    add: 'إضافة سائق', name: 'الاسم', phone: 'الهاتف', save: 'حفظ', cancel: 'إغلاق', showMap: 'عرض على الخريطة', trail: 'مسار اليوم',
    endAdmin: 'إنهاء وردية السائق', reset: 'تغيير كلمة المرور', disable: 'تعطيل الحساب', enable: 'تفعيل الحساب', fit: 'عرض الكل',
    newPw: 'كلمة المرور الجديدة', saved: 'تم الحفظ', none: 'لا يوجد سائقون بعد، أضف أول سائق', taken: 'اسم المستخدم مستخدم', battery: 'البطارية',
    seen: 'آخر تحديث', ago: 'منذ', sec: 'ث', min: 'د', call: 'اتصال', noTrail: 'لا يوجد مسار', photo: 'الصورة', changePhoto: 'تغيير الصورة',
    shifts: 'آخر الورديات', byDriver: 'السائق', byAdmin: 'المالك', byAuto: 'تلقائي', open: 'مفتوحة', s_stopped: 'متوقف',
    tip: 'للحفاظ على التتبع: اسمح للتطبيق بالعمل في الخلفية وأوقف توفير البطارية له.',
    hoursTitle: 'ساعات الدوام', from: 'من الساعة', to: 'إلى الساعة', hoursNote: 'يستطيع السائق بدء الدوام داخل هذه الفترة فقط، وينتهي دوامه تلقائياً بعدها. إذا اخترت نفس الساعتين يصبح الدوام مفتوحاً 24 ساعة.',
    alertBtn: 'تنبيه السائق', alertTitle: 'إرسال تنبيه', customMsg: 'رسالة مخصصة', send: 'إرسال', sent: 'تم إرسال التنبيه', ack: 'تم الاستلام ✓', notAck: 'لم يُستلم بعد',
    msg1: 'تأخرت، أين أنت؟', msg2: 'الرجاء الإسراع بالتوصيل', msg3: 'الرجاء العودة إلى المطعم', follow: 'تتبع مباشر', unfollow: 'إيقاف التتبع',
    kmToday: 'كم اليوم', km: 'كم', speed: 'كم/س', supervisors: 'المشرفون', addSup: 'إضافة مشرف', alertFromMgr: 'تنبيه من الإدارة', ok: 'حسناً',
    alertsLog: 'آخر التنبيهات', noLoc: 'لا يوجد موقع لهذا السائق الآن', myRoute: 'مسارك اليوم', supNone: 'لا يوجد مشرفون',
    movement: 'وقت الحركة', stopping: 'وقت التوقف', averageSpeed: 'متوسط السرعة', stopCount: 'عدد التوقفات',
    dailyReport: 'تقرير المسار اليومي', center: 'موقعي الآن', gpsGood: 'إشارة GPS جيدة', gpsWaiting: 'بانتظار إشارة GPS',
    shiftStarted: 'بدء الدوام', movementPeriod: 'فترة حركة', stopPeriod: 'فترة توقف', currentLocation: 'عرض موقع السائق على الخريطة', firstGpsPoint: 'أول نقطة GPS مسجلة',
    messages: 'الرسائل', chatTitle: 'المحادثات', chooseChat: 'اختر محادثة', noContacts: 'لا توجد جهات اتصال متاحة', record: 'تسجيل صوتي',
    typeMessage: 'اكتب رسالة', loadEarlier: 'تحميل رسائل أقدم', uploading: 'جارٍ رفع الملف...', uploadFailed: 'فشل الرفع؛ بقي سجل الرسالة محفوظاً',
    mediaUnavailable: 'تعذر تحميل الملف؛ بقي سجل الرسالة محفوظاً', loadMedia: 'تحميل الملف', attachMedia: 'إرفاق صورة/فيديو', recording: 'جارٍ التسجيل',
    stopRecord: 'إيقاف وإرسال', cancelRecord: 'إلغاء التسجيل', voiceUnsupported: 'تسجيل الصوت غير مدعوم على هذا الجهاز',
    micDenied: 'تعذر الوصول إلى الميكروفون', sentStatus: 'مرسلة', deliveredStatus: 'تم التسليم', readStatus: 'تمت القراءة',
    storedStatus: 'تم الحفظ على الخادم', disabledContact: 'الحساب غير مفعل', chatError: 'تعذر تحميل المحادثة', back: 'رجوع',
    noSamples: 'لا توجد نقاط GPS مسجلة اليوم', account: 'الحساب', totalDistance: 'المسافة المقطوعة اليوم',     acknowledge: 'حسناً', loading: 'جارٍ التحميل...' },
  en: { sub: 'Delivery Fleet Management', welcome: 'Welcome back', login: 'Sign in', username: 'Username', password: 'Password',
    bad: 'Wrong username or password', err: 'Something went wrong', logout: 'Logout', start: 'Start shift', end: 'End shift',
    confirmEnd: 'End your shift?', hours: 'Shift hours', outside: 'Cannot start a shift outside working hours', onShift: 'You are on shift',
    offShift: 'Off shift', gpsTitle: 'Location required', gpsMsg: 'Allow location "all the time" and turn on GPS to continue.',
    settings: 'Settings', openSettings: 'Open settings', tracking: 'Location tracking is active during your shift', noGps: 'No GPS signal, make sure location is on',
    home: 'Home', drivers: 'Drivers', connected: 'Connected now', of: 'of', onS: 'On shift', offS: 'Off shift', alerts: 'Alerts',
    noAlerts: 'All good ✓', s_online: 'Online', s_off: 'Off shift', s_gps: 'GPS lost', s_bat: 'Low battery', s_late: 'Shift not started', s_idle: 'Stopped for a while',
    add: 'Add driver', name: 'Name', phone: 'Phone', save: 'Save', cancel: 'Close', showMap: 'Show on map', trail: "Today's trail",
    endAdmin: 'End driver shift', reset: 'Change password', disable: 'Disable account', enable: 'Enable account', fit: 'Fit all',
    newPw: 'New password', saved: 'Saved', none: 'No drivers yet, add your first one', taken: 'Username already taken', battery: 'Battery',
    seen: 'Last seen', ago: '', sec: 's ago', min: 'm ago', call: 'Call', noTrail: 'No trail', photo: 'Photo', changePhoto: 'Change photo',
    shifts: 'Recent shifts', byDriver: 'Driver', byAdmin: 'Admin', byAuto: 'Auto', open: 'Open', s_stopped: 'Stopped',
    tip: 'To keep tracking alive: allow the app to run in background and disable battery saving for it.',
    hoursTitle: 'Working hours', from: 'From', to: 'To', hoursNote: 'Drivers can start a shift only within this period and shifts end automatically after it. Same hour for both means open 24h.',
    alertBtn: 'Alert driver', alertTitle: 'Send alert', customMsg: 'Custom message', send: 'Send', sent: 'Alert sent', ack: 'Received ✓', notAck: 'Not received yet',
    msg1: 'You are late, where are you?', msg2: 'Please speed up the delivery', msg3: 'Please come back to the restaurant', follow: 'Follow live', unfollow: 'Stop following',
    kmToday: 'km today', km: 'km', speed: 'km/h', supervisors: 'Supervisors', addSup: 'Add supervisor', alertFromMgr: 'Alert from management', ok: 'OK',
    alertsLog: 'Recent alerts', noLoc: 'No location for this driver right now', myRoute: 'Your route today', supNone: 'No supervisors',
    movement: 'Moving time', stopping: 'Stopped time', averageSpeed: 'Average speed', stopCount: 'Stops',
    dailyReport: 'Daily route report', center: 'Current location', gpsGood: 'GPS signal is good', gpsWaiting: 'Waiting for GPS signal',
    shiftStarted: 'Shift started', movementPeriod: 'Movement', stopPeriod: 'Stop', currentLocation: 'View driver on map', firstGpsPoint: 'First recorded GPS point',
    messages: 'Messages', chatTitle: 'Conversations', chooseChat: 'Choose a conversation', noContacts: 'No available contacts', record: 'Record voice',
    typeMessage: 'Write a message', loadEarlier: 'Load older messages', uploading: 'Uploading...', uploadFailed: 'Upload failed; message record retained',
    mediaUnavailable: 'Could not load media; message record retained', loadMedia: 'Load media', attachMedia: 'Attach photo/video', recording: 'Recording',
    stopRecord: 'Stop and send', cancelRecord: 'Cancel recording', voiceUnsupported: 'Audio recording is not supported on this device',
    micDenied: 'Could not access the microphone', sentStatus: 'Sent', deliveredStatus: 'Delivered', readStatus: 'Read',
    storedStatus: 'Stored on server', disabledContact: 'Account disabled', chatError: 'Could not load conversation', back: 'Back',
    noSamples: 'No GPS points recorded today', account: 'Account', totalDistance: 'Distance today', acknowledge: 'OK', loading: 'Loading...' },
};
let lang = localStorage.getItem('lang') || 'ar';
const t = (k) => I[lang][k] || k;
function applyLang() { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; }
function applyTheme() { document.documentElement.dataset.theme = localStorage.getItem('theme') || 'light'; }
applyLang(); applyTheme();
const toast = (m) => { const e = $('#toast'); e.textContent = m; e.style.display = 'block'; clearTimeout(toast._t); toast._t = setTimeout(() => (e.style.display = 'none'), 2500); };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const p2 = (n) => String(n).padStart(2, '0');
const avatar = (d, cls = '') => `<div class="av ${cls}" style="${d.photo ? `background-image:url(${d.photo})` : ''}">${d.photo ? '' : esc((d.name || '?')[0])}</div>`;
const ICON_PATHS = {
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
  home: '<path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9M9 21v-7h6v7"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z"/>',
  locate: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  battery: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M23 11v2"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h5.5a3.5 3.5 0 0 0 0-7H9.5a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.8L7.7 9.6a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 1.8-.6l2.8.5a2 2 0 0 1 1.7 2Z"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>',
};
const icon = (name, size = 20) => `<svg class="icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
const fmtT = (ts) => new Date(ts).toLocaleString(lang === 'ar' ? 'ar-IQ' : 'en-GB', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const km1 = (n) => (n || 0).toFixed(1);
const durationLabel = (seconds) => {
  const mins = Math.max(0, Math.round(seconds / 60));
  return lang === 'ar' ? `${Math.floor(mins / 60)} س ${mins % 60} د` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
};
function summarizeRoute(points) {
  const periods = [];
  let movingSeconds = 0, stoppedSeconds = 0;
  for (let i = 1; i < points.length; i++) {
    const previous = points[i - 1], current = points[i];
    const seconds = (current.ts - previous.ts) / 1000;
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 300) continue;
    const distance = hav(previous, current);
    const moving = distance >= 0.01 && distance / (seconds / 3600) <= 150;
    const kind = moving ? 'move' : 'stop';
    const last = periods[periods.length - 1];
    if (last?.kind === kind) {
      last.end = current.ts;
      last.seconds += seconds;
      last.endLocation = current;
    } else {
      periods.push({ kind, start: previous.ts, end: current.ts, seconds, startLocation: previous, endLocation: current });
    }
    if (moving) movingSeconds += seconds;
    else stoppedSeconds += seconds;
  }
  const stops = periods.filter((period) => period.kind === 'stop' && period.seconds >= 60).length;
  return { periods, movingSeconds, stoppedSeconds, stops };
}
function hav(a, b) {
  const R = 6371, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
function pickPhoto(cb) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
  i.onchange = () => {
    const f = i.files[0]; if (!f) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 192; const m = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 192, 192);
      URL.revokeObjectURL(img.src); cb(c.toDataURL('image/jpeg', 0.7));
    };
    img.src = URL.createObjectURL(f);
  };
  i.click();
}
const TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const BAGHDAD = [33.3152, 44.3661];
function glide(m, to, ms = 900) { // smooth marker movement
  const from = m.getLatLng(), t0 = performance.now();
  cancelAnimationFrame(m._raf);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    m.setLatLng([from.lat + (to[0] - from.lat) * k, from.lng + (to[1] - from.lng) * k]);
    if (m._follow && m._map) m._map.panTo(m.getLatLng(), { animate: false });
    if (k < 1) m._raf = requestAnimationFrame(step);
  };
  m._raf = requestAnimationFrame(step);
}
const riderIcon = (d, color, active = false) => L.divIcon({ className: '', iconSize: [46, 46], iconAnchor: [23, 23],
  html: `<div class="mk${active ? ' mk-active' : ''}" style="--mk-color:${color};border-color:${color}"><div class="mkimg" style="${d.photo ? `background-image:url(${d.photo})` : ''}">${d.photo ? '' : esc((d.name || '?')[0])}</div></div>` });

/* ---------- API ---------- */
let token = localStorage.getItem('token');
let user = JSON.parse(localStorage.getItem('user') || 'null');
async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(API_URL + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { logout(true); throw new Error('unauthorized'); }
  if (!r.ok) throw Object.assign(new Error(d.error || 'error'), { code: d.error });
  return d;
}
function logout(force) {
  if (chatSocket) disposeChat();
  localStorage.removeItem('token'); localStorage.removeItem('user');
  token = null; user = null; if (force) location.reload(); else boot();
}
function header(extra = '') {
  const loggedIn = !!user;
  const count = user?.role === 'driver' ? (me?.alerts?.length || 0) : (drivers?.filter((d) => ['gps', 'bat', 'late', 'idle'].includes(status(d))).length || 0);
  return `<div class="hdr"><div class="brand"><div class="logo">D</div><div>DELITRACK</div></div>
  <div class="row">${loggedIn ? `<button class="ib" id="bChat" aria-label="${t('messages')}" title="${t('messages')}">${icon('chat')}</button><button class="ib bell" id="bNotify" aria-label="${t('alerts')}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>${count ? `<i>${count}</i>` : ''}</button>
  <button class="profile-button" id="bAccount">${avatar(user)}<span>${esc(user.name || user.username)}</span></button>` : ''}
  ${extra}<button class="ib" id="bTheme">◐</button><button class="ib" id="bLang">${lang === 'ar' ? 'EN' : 'ع'}</button></div></div>`;
}
function bindHeader(rerender) {
  $('#bLang').onclick = () => { lang = lang === 'ar' ? 'en' : 'ar'; localStorage.setItem('lang', lang); applyLang(); rerender(); };
  if ($('#bChat')) $('#bChat').onclick = openChat;
  $('#bTheme').onclick = () => {
    localStorage.setItem('theme', document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    applyTheme();
  };
  if ($('#bNotify')) $('#bNotify').onclick = () => {
    if (user?.role === 'driver') {
      if (me?.alerts?.length) document.querySelector('.driver-alert')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      else toast(t('noAlerts'));
    } else {
      setTab('home');
      $('#alerts')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };
  if ($('#bAccount')) $('#bAccount').onclick = () => {
    sheet(`<b>${esc(user.name || user.username)}</b><div class="muted">@${esc(user.username)} · ${esc(user.role)}</div>
      <button class="btn sm out" id="accountLogout">${t('logout')}</button><button class="ib" id="accountClose">${t('cancel')}</button>`);
    $('#accountLogout').onclick = () => { closeSheet(); logout(); };
    $('#accountClose').onclick = closeSheet;
  };
}

let chatReturnTo = null, chatSocket = null, chatPeerId = null, chatContacts = [], chatMessages = [];
let chatHasMore = false, chatRecorder = null, chatRecordChunks = [], chatRecordStream = null;
let chatRecordStarted = 0, chatCancelRecording = false, chatRecordTimer = null;
const chatMediaUrls = new Map(), chatMediaErrors = new Map();
function releaseChatMedia() {
  chatMediaUrls.forEach((url) => URL.revokeObjectURL(url));
  chatMediaUrls.clear();
  chatMediaErrors.clear();
}
function disposeChat() {
  if (chatRecordTimer) clearInterval(chatRecordTimer);
  chatRecordTimer = null;
  if (chatRecorder && chatRecorder.state !== 'inactive') {
    chatCancelRecording = true;
    chatRecorder.stop();
  }
  chatRecordStream?.getTracks().forEach((track) => track.stop());
  chatRecordStream = null;
  if (chatSocket) chatSocket.close();
  chatSocket = null;
  releaseChatMedia();
}
function leaveChat() {
  disposeChat();
  chatPeerId = null;
  const returnTo = chatReturnTo;
  chatReturnTo = null;
  if (returnTo) returnTo();
}
function openChat() {
  if (chatSocket) disposeChat();
  if (user.role === 'driver') chatReturnTo = paintDriver;
  else { destroyAdmin(); chatReturnTo = startAdmin; }
  chatPeerId = null;
  chatSocket = io(API_URL, { auth: { token }, transports: ['websocket', 'polling'] });
  chatSocket.on('chat:message', async (message) => {
    if (message.recipient_id === user.id) {
      try { await api(`/api/chat/messages/${message.id}/delivered`, { method: 'POST' }); } catch { toast(t('err')); }
    }
    if (chatPeerId === message.sender_id || chatPeerId === message.recipient_id) {
      await loadChatMessages();
    } else {
      refreshChatContacts();
    }
  });
  chatSocket.on('chat:status', (status) => {
    const message = chatMessages.find((item) => item.id === status.id);
    if (!message) {
      if (chatPeerId === status.sender_id || chatPeerId === status.recipient_id) loadChatMessages();
      return;
    }
    Object.assign(message, status);
    renderChatMessages();
  });
  showChat();
}
async function showChat(requestedPeerId = chatPeerId) {
  document.documentElement.dataset.role = user.role === 'driver' ? 'driver' : 'admin';
  document.documentElement.dataset.theme = localStorage.getItem('theme') || (user.role === 'driver' ? 'dark' : 'light');
  app.innerHTML = header() + `<main class="chat-page">
    <div class="chat-heading"><h2>${t('chatTitle')}</h2><button class="ib" id="chatBack">${t('back')}</button></div>
    <div class="chat-layout"><aside class="card chat-contacts" id="chatContacts">${t('loading')}</aside>
      <section class="card chat-pane" id="chatPane"><div class="chat-empty">${t('chooseChat')}</div></section></div>
  </main><div id="modal"></div>`;
  bindHeader(showChat);
  $('#chatBack').onclick = leaveChat;
  await refreshChatContacts(requestedPeerId);
}
async function refreshChatContacts(requestedPeerId = chatPeerId) {
  try {
    const result = await api('/api/chat/contacts');
    chatContacts = result.contacts || [];
    const selected = chatContacts.find((contact) => contact.id === +requestedPeerId) || chatContacts[0];
    $('#chatContacts').innerHTML = chatContacts.length ? chatContacts.map((contact) => `
      <button class="chat-contact${selected?.id === contact.id ? ' active' : ''}" data-chat-peer="${contact.id}">
        ${avatar(contact)}<span class="grow"><b>${esc(contact.name)}</b><small>${esc(contact.role)}${contact.last_message ? ` · ${esc(contact.last_message.kind === 'text' ? contact.last_message.body : contact.last_message.kind)}` : ''}</small></span>
        ${contact.unread ? `<i class="chat-unread">${contact.unread}</i>` : ''}
      </button>`).join('') : `<div class="muted">${t('noContacts')}</div>`;
    document.querySelectorAll('[data-chat-peer]').forEach((button) => {
      button.onclick = () => showChat(+button.dataset.chatPeer);
    });
    if (!selected) {
      chatPeerId = null;
      $('#chatPane').innerHTML = `<div class="chat-empty">${t('noContacts')}</div>`;
      return;
    }
    const switched = chatPeerId !== selected.id;
    if (switched) {
      releaseChatMedia();
      chatMessages = [];
      chatHasMore = false;
    }
    chatPeerId = selected.id;
    renderChatPane(selected);
    if (switched || !chatMessages.length) await loadChatMessages();
    else renderChatMessages();
  } catch {
    $('#chatContacts').textContent = t('chatError');
    $('#chatPane').innerHTML = `<div class="chat-empty">${t('chatError')}</div>`;
  }
}
function renderChatPane(contact) {
  const disabled = !contact.active;
  $('#chatPane').innerHTML = `<div class="chat-peer">${avatar(contact)}<div class="grow"><b>${esc(contact.name)}</b>
    <div class="muted">${esc(contact.role)}${disabled ? ` · ${t('disabledContact')}` : ''}</div></div></div>
    <div class="chat-log" id="chatLog">${t('loading')}</div>
    <form class="chat-composer" id="chatForm">
      <textarea id="chatText" rows="1" maxlength="5000" placeholder="${t('typeMessage')}" ${disabled ? 'disabled' : ''}></textarea>
      <div class="chat-tools" id="chatTools"></div>
    </form><div class="chat-connection" id="chatConnection"></div>`;
  $('#chatForm').onsubmit = sendChatText;
  renderChatTools(disabled);
}
function renderChatTools(disabled) {
  const tools = $('#chatTools');
  if (!tools) return;
  if (chatRecorder && chatRecorder.state === 'recording') {
    tools.innerHTML = `<span class="recording-label">${t('recording')} <b id="recordDuration">0:00</b></span>
      <button class="ib" type="button" id="cancelRecording">${t('cancelRecord')}</button>
      <button class="btn sm" type="button" id="stopRecording">${t('stopRecord')}</button>`;
    $('#cancelRecording').onclick = () => stopVoiceRecording(true);
    $('#stopRecording').onclick = () => stopVoiceRecording(false);
    chatRecordTimer = setInterval(updateRecordingClock, 250);
    updateRecordingClock();
    return;
  }
  tools.innerHTML = `<label class="ib chat-file">${t('attachMedia')}<input id="chatFile" type="file" accept="image/*,video/*" hidden ${disabled ? 'disabled' : ''}></label>
    <button class="ib" type="button" id="recordVoice" ${disabled ? 'disabled' : ''}>${t('record')}</button>
    <button class="btn sm" type="submit" id="sendChat" ${disabled ? 'disabled' : ''}>${t('send')}</button>`;
  $('#chatFile').onchange = () => {
    const file = $('#chatFile').files?.[0];
    if (file) sendChatFile(file);
  };
  $('#recordVoice').onclick = startVoiceRecording;
}
async function loadChatMessages(before = null) {
  if (!chatPeerId) return;
  const peerId = chatPeerId;
  const query = before ? `?before=${before}` : '';
  try {
    const result = await api(`/api/chat/${peerId}/messages${query}`);
    if (chatPeerId !== peerId) return;
    const incoming = result.messages || [];
    chatMessages = before ? [...incoming, ...chatMessages] : incoming;
    chatHasMore = !!result.hasMore;
    renderChatMessages();
  } catch {
    const log = $('#chatLog');
    if (log) log.textContent = t('chatError');
  }
}
function messageStatus(message) {
  if (message.upload_status === 'pending') return t('uploading');
  if (message.upload_status === 'failed') return t('uploadFailed');
  if (message.sender_id !== user.id) return t('storedStatus');
  if (message.read_at) return t('readStatus');
  if (message.delivered_at) return t('deliveredStatus');
  return t('sentStatus');
}
function audioTime(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(value / 60)}:${p2(value % 60)}`;
}
function renderChatMessages(preserveScroll = false) {
  const log = $('#chatLog');
  if (!log) return;
  const previousHeight = log.scrollHeight;
  const previousTop = log.scrollTop;
  log.innerHTML = `${chatHasMore ? `<button class="ib chat-older" id="loadOlder">${t('loadEarlier')}</button>` : ''}
    ${chatMessages.map((message) => {
      const mine = message.sender_id === user.id;
      const status = messageStatus(message);
      const url = chatMediaUrls.get(message.id);
      const failed = chatMediaErrors.has(message.id);
      let content = message.kind === 'text' ? `<div class="chat-text">${esc(message.body)}</div>` : '';
      if (message.kind === 'voice') {
        content = url
          ? `<audio controls preload="metadata" data-chat-audio="${message.id}" src="${url}"></audio><div class="chat-progress"><progress data-audio-progress="${message.id}" max="1" value="0"></progress><span data-audio-time="${message.id}">${audioTime(message.media_duration)}</span></div>`
          : `<button class="ib" data-load-media="${message.id}">${t('loadMedia')} · ${audioTime(message.media_duration)}</button><div class="chat-media-error" id="mediaError${message.id}">${failed ? t('mediaUnavailable') : ''}</div>`;
      } else if (message.kind === 'image' || message.kind === 'video') {
        content = url
          ? (message.kind === 'image' ? `<img class="chat-image" src="${url}" alt="">` : `<video class="chat-video" controls preload="metadata" src="${url}"></video>`)
          : `<button class="ib" data-load-media="${message.id}">${t('loadMedia')}</button><div class="chat-media-error" id="mediaError${message.id}">${failed ? t('mediaUnavailable') : ''}</div>`;
      }
      return `<article class="chat-message${mine ? ' mine' : ''}">
        <div>${content}</div><div class="chat-meta">${fmtT(message.created_at)}${mine ? ` · ${esc(status)}` : ''}</div></article>`;
    }).join('')}`;
  if ($('#loadOlder')) $('#loadOlder').onclick = () => {
    const oldest = chatMessages[0]?.id;
    if (oldest) loadChatMessages(oldest).then(() => { log.scrollTop = log.scrollHeight - previousHeight + previousTop; });
  };
  document.querySelectorAll('[data-load-media]').forEach((button) => {
    button.onclick = () => loadChatMedia(+button.dataset.loadMedia);
  });
  document.querySelectorAll('audio[data-chat-audio]').forEach((audio) => {
    audio.ontimeupdate = () => {
      const id = audio.dataset.chatAudio;
      const progress = document.querySelector(`[data-audio-progress="${id}"]`);
      const time = document.querySelector(`[data-audio-time="${id}"]`);
      if (progress) progress.value = audio.duration ? audio.currentTime / audio.duration : 0;
      if (time) time.textContent = `${audioTime(audio.currentTime)} / ${audioTime(audio.duration || 0)}`;
    };
  });
  if (preserveScroll) log.scrollTop = log.scrollHeight - previousHeight + previousTop;
  else log.scrollTop = log.scrollHeight;
}
async function loadChatMedia(id) {
  const message = chatMessages.find((item) => item.id === id);
  const status = $(`#mediaError${id}`);
  if (!message || !status) return;
  status.textContent = t('loading');
  try {
    const response = await fetch(`${API_URL}/api/chat/messages/${id}/media`, {
      headers: { Authorization: 'Bearer ' + token },
    });
    if (!response.ok) throw new Error('media_unavailable');
    chatMediaUrls.set(id, URL.createObjectURL(await response.blob()));
    renderChatMessages(true);
  } catch {
    chatMediaErrors.set(id, true);
    status.textContent = t('mediaUnavailable');
  }
}
async function sendChatText(event) {
  event.preventDefault();
  const input = $('#chatText');
  const text = input.value.trim();
  if (!text || !chatPeerId) return;
  $('#sendChat').disabled = true;
  try {
    const result = await api(`/api/chat/${chatPeerId}/messages`, { method: 'POST', body: { text } });
    chatMessages.push(result.message);
    input.value = '';
    renderChatMessages();
    refreshChatContacts(chatPeerId);
  } catch { toast(t('err')); } finally {
    if ($('#sendChat')) $('#sendChat').disabled = false;
  }
}
async function uploadChatMedia(blob, kind, duration) {
  const peerId = chatPeerId;
  const status = $('#chatConnection');
  if (!peerId) return;
  if (status) status.textContent = t('uploading');
  try {
    const response = await fetch(`${API_URL}/api/chat/${peerId}/attachments`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/octet-stream',
        'X-Chat-Kind': kind,
        'X-Media-Mime': blob.type || 'application/octet-stream',
        ...(duration ? { 'X-Media-Duration': String(duration) } : {}),
      },
      body: blob,
    });
    const result = await response.json().catch(() => ({}));
    if (result.message && chatPeerId === peerId) {
      chatMessages.push(result.message);
      renderChatMessages();
    }
    if (!response.ok) throw Object.assign(new Error(result.error || 'error'), { code: result.error });
    if (status) status.textContent = '';
    refreshChatContacts(peerId);
  } catch (error) {
    if ($('#chatConnection')) $('#chatConnection').textContent =
      error.code === 'attachment_too_large' ? t('uploadFailed') : t('err');
  }
}
async function sendChatFile(file) {
  const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : '';
  if (!kind) { toast(t('err')); return; }
  await uploadChatMedia(file, kind, null);
}
async function startVoiceRecording() {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    toast(t('voiceUnsupported'));
    return;
  }
  try {
    chatRecordStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const options = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']
      .find((type) => MediaRecorder.isTypeSupported?.(type));
    chatRecorder = options ? new MediaRecorder(chatRecordStream, { mimeType: options }) : new MediaRecorder(chatRecordStream);
    chatRecordChunks = [];
    chatCancelRecording = false;
    chatRecordStarted = Date.now();
    chatRecorder.ondataavailable = (event) => { if (event.data.size) chatRecordChunks.push(event.data); };
    chatRecorder.onstop = async () => {
      if (chatRecordTimer) clearInterval(chatRecordTimer);
      chatRecordTimer = null;
      chatRecordStream?.getTracks().forEach((track) => track.stop());
      chatRecordStream = null;
      const recorder = chatRecorder;
      chatRecorder = null;
      const cancelled = chatCancelRecording;
      chatCancelRecording = false;
      const duration = Math.max(0.1, (Date.now() - chatRecordStarted) / 1000);
      const blob = new Blob(chatRecordChunks, { type: recorder.mimeType || 'audio/webm' });
      chatRecordChunks = [];
      if ($('#chatTools')) renderChatTools(false);
      if (!cancelled) await uploadChatMedia(blob, 'voice', duration);
    };
    chatRecorder.start();
    renderChatTools(false);
  } catch {
    chatRecordStream?.getTracks().forEach((track) => track.stop());
    chatRecordStream = null;
    toast(t('micDenied'));
  }
}
function stopVoiceRecording(cancelled) {
  if (!chatRecorder || chatRecorder.state === 'inactive') return;
  chatCancelRecording = cancelled;
  chatRecorder.stop();
}
function updateRecordingClock() {
  const el = $('#recordDuration');
  if (el) el.textContent = audioTime((Date.now() - chatRecordStarted) / 1000);
}

/* ---------- LOGIN ---------- */
function showLogin() {
  app.innerHTML = `<div class="login"><div class="top"><div class="row" style="justify-content:space-between">
    <div class="brand"><div class="logo">D</div><div style="font-size:22px">DELITRACK</div></div><button class="ib" id="bLang" style="color:#fff;background:none">${lang === 'ar' ? 'EN' : 'ع'}</button></div>
    <small>${t('sub')}</small></div>
    <form id="f"><div style="color:var(--gold)">${t('welcome')}</div><h2 style="margin:0 0 8px">${t('login')}</h2>
    <label>${t('username')}</label><input id="u" autocomplete="username" autocapitalize="none" required />
    <label>${t('password')}</label><input id="p" type="password" autocomplete="current-password" required />
    <div class="err" id="e"></div><button class="btn">${t('login')}</button></form></div>`;
  $('#bLang').onclick = () => { lang = lang === 'ar' ? 'en' : 'ar'; localStorage.setItem('lang', lang); applyLang(); showLogin(); };
  $('#f').onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const d = await api('/api/login', { method: 'POST', body: { username: $('#u').value, password: $('#p').value } });
      token = d.token; user = d.user;
      localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify(user)); boot();
    } catch (e) { $('#e').textContent = e.code === 'bad_credentials' ? t('bad') : t('err'); }
  };
}

/* ======================= DRIVER ======================= */
let me = null, tracking = false, watcherId = null, lastFix = null, lastFixAt = 0, hb = null, gpsBlocked = false, tick = null, deviceBattery = null;
let dSocket = null, dMapEl = null, dMap = null, dMarker = null, dLine = null, dRoutePins = null, routeLoaded = false, kmToday = 0, lastPt = null;
let routeSummary = { periods: [], movingSeconds: 0, stoppedSeconds: 0, stops: 0 }, routeLoadedAt = 0;
const shownAlerts = new Set();

/* alerts from the supervisor */
async function notify(title, body, id) {
  try { await LocalNotifications.schedule({ notifications: [{ id: id % 2147483647, title, body, schedule: { at: new Date(Date.now() + 300) } }] }); } catch {}
}
function showAlert(a) {
  if (shownAlerts.has(a.id)) return;
  shownAlerts.add(a.id);
  try { navigator.vibrate && navigator.vibrate([400, 200, 400, 200, 800]); } catch {}
  notify(t('alertFromMgr'), a.message, a.id);
  if (me) {
    me.alerts = [a, ...(me.alerts || []).filter((item) => item.id !== a.id)];
    paintDriver();
  }
}
async function acknowledgeAlert(id) {
  try {
    await api(`/api/alerts/${id}/ack`, { method: 'POST' });
    if (me) me.alerts = (me.alerts || []).filter((alert) => alert.id !== id);
    paintDriver();
  } catch { toast(t('err')); }
}

/* driver's own map */
function ensureDriverMap() {
  if (dMap) return;
  dMapEl = document.createElement('div'); dMapEl.id = 'dmap';
  dMap = L.map(dMapEl, { zoomControl: false }).setView(BAGHDAD, 13);
  L.tileLayer(TILES, { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(dMap);
  dLine = L.polyline([], { color: '#d9b872', weight: 5 }).addTo(dMap);
  dRoutePins = L.layerGroup().addTo(dMap);
}
function updateDriverRoutePins(points) {
  if (!dRoutePins) return;
  dRoutePins.clearLayers();
  if (!points.length) return;
  const first = points[0], last = points[points.length - 1];
  L.circleMarker([first.lat, first.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#43845f', fillOpacity: 1 })
    .addTo(dRoutePins).bindTooltip(t('shiftStarted'));
  if (points.length > 1) {
    L.circleMarker([last.lat, last.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#c0504d', fillOpacity: 1 })
      .addTo(dRoutePins).bindTooltip(t('currentLocation'));
  }
}
async function refreshDeviceBattery() {
  try {
    const info = await Device.getBatteryInfo();
    if (info.batteryLevel != null) deviceBattery = Math.round(info.batteryLevel * 100);
    const batteryEl = $('#battery');
    if (batteryEl) batteryEl.textContent = deviceBattery == null ? '—' : `${deviceBattery}%`;
  } catch {}
}
function resetDriverRoute() {
  routeLoaded = false; kmToday = 0; lastPt = null;
  routeLoadedAt = 0; routeSummary = { periods: [], movingSeconds: 0, stoppedSeconds: 0, stops: 0 };
  if (dLine) dLine.setLatLngs([]);
  if (dRoutePins) dRoutePins.clearLayers();
  if (dMarker && dMap) { dMap.removeLayer(dMarker); dMarker = null; }
}
async function loadRoute(force = false) {
  if (routeLoaded && !force) return; routeLoaded = true;
  try {
    const r = await api('/api/me/trail');
    ensureDriverMap(); dLine.setLatLngs(r.points.map((p) => [p.lat, p.lng])); updateDriverRoutePins(r.points); kmToday = r.km;
    routeSummary = summarizeRoute(r.points); routeLoadedAt = Date.now();
    lastPt = r.points.length ? r.points[r.points.length - 1] : null; updKm();
  } catch { routeLoaded = false; }
}
function updKm() {
  const distance = $('#km'), movement = $('#movement'), speed = $('#speed');
  if (distance) distance.textContent = routeLoaded ? km1(kmToday) : '—';
  if (movement) movement.textContent = routeLoaded ? durationLabel(routeSummary.movingSeconds) : '—';
  if (speed) speed.textContent = lastFix && Date.now() - lastFixAt < 300000 ? Math.round(lastFix.speed * 3.6) : '—';
}
function driverMove(p) {
  if (!me || !me.shift) return;
  ensureDriverMap();
  lastFix = p;
  const ll = [p.lat, p.lng];
  if (lastPt) { const d = hav(lastPt, p); if (d >= 0.01 && d < 5) { kmToday += d; dLine.addLatLng(ll); lastPt = { lat: p.lat, lng: p.lng }; } }
  else { lastPt = { lat: p.lat, lng: p.lng }; dLine.addLatLng(ll); }
  updateDriverRoutePins(dLine.getLatLngs().map(([lat, lng]) => ({ lat, lng })));
  if (!dMarker) { dMarker = L.marker(ll, { icon: riderIcon(me.user, '#3f8f5f', true) }).addTo(dMap); dMap.setView(ll, 16); }
  else { glide(dMarker, ll); dMap.panTo(ll, { animate: true }); }
  updKm();
}

/* tracking */
async function startTracking() {
  if (tracking) return;
  tracking = true; gpsBlocked = false;
  if (!dSocket) { dSocket = io(API_URL, { auth: { token }, transports: ['websocket', 'polling'] }); dSocket.on('alert', showAlert); }
  const onFix = (p) => { lastFix = p; lastFixAt = Date.now(); if (gpsBlocked) { gpsBlocked = false; paintDriver(); } driverMove(p); sendLoc(); };
  try {
    if (Capacitor.isNativePlatform()) {
      watcherId = await BackgroundGeolocation.addWatcher(
        { backgroundTitle: 'DELITRACK', backgroundMessage: t('tracking'), requestPermissions: true, stale: false, distanceFilter: 15 },
        (loc, err) => {
          if (err) { if (err.code === 'NOT_AUTHORIZED') { gpsBlocked = true; paintDriver(); } return; }
          onFix({ lat: loc.latitude, lng: loc.longitude, speed: loc.speed || 0 });
        });
    } else {
      watcherId = navigator.geolocation.watchPosition(
        (p) => onFix({ lat: p.coords.latitude, lng: p.coords.longitude, speed: p.coords.speed || 0 }),
        () => { gpsBlocked = true; paintDriver(); }, { enableHighAccuracy: true });
    }
  } catch { gpsBlocked = true; }
  hb = setInterval(sendLoc, 30000);
}
async function stopTracking() {
  tracking = false; clearInterval(hb);
  if (dSocket) { dSocket.close(); dSocket = null; }
  if (watcherId !== null) {
    try { Capacitor.isNativePlatform() ? await BackgroundGeolocation.removeWatcher({ id: watcherId }) : navigator.geolocation.clearWatch(watcherId); } catch {}
    watcherId = null;
  }
  lastFix = null; resetDriverRoute();
}
const getQ = () => { try { return JSON.parse(localStorage.getItem('locq') || '[]'); } catch { return []; } };
const setQ = (q) => localStorage.setItem('locq', JSON.stringify(q.slice(-300)));
async function sendLoc() {
  if (!lastFix) return;
  let battery = null;
  try {
    const b = await Device.getBatteryInfo();
    if (b.batteryLevel != null) battery = deviceBattery = Math.round(b.batteryLevel * 100);
    const batteryEl = $('#battery'); if (batteryEl) batteryEl.textContent = battery == null ? '—' : `${battery}%`;
  } catch {}
  try {
    const r = await api('/api/location', { method: 'POST', body: { ...lastFix, battery, gps_ok: Date.now() - lastFixAt < 300000 } });
    (r.alerts || []).forEach(showAlert);
    if (Date.now() - routeLoadedAt > 60000) loadRoute(true);
    const q = getQ();
    if (q.length) { try { await api('/api/location/batch', { method: 'POST', body: { points: q } }); setQ([]); } catch {} }
  } catch (e) {
    if (e.code === 'no_shift') { if (me && me.shift) { await stopTracking(); await loadDriver(); } return; }
    if (e.message !== 'unauthorized') { const q = getQ(); q.push({ lat: lastFix.lat, lng: lastFix.lng, ts: Date.now() }); setQ(q); }
  }
}
async function loadDriver() {
  try { me = await api('/api/me'); } catch { return; }
  (me.alerts || []).forEach(showAlert);
  if (me.shift && !tracking) startTracking();
  if (!me.shift && tracking) await stopTracking();
  loadRoute();
  paintDriver();
}
function paintDriver() {
  if (!me) return;
  document.documentElement.dataset.role = 'driver';
  document.documentElement.dataset.theme = localStorage.getItem('theme') || 'dark';
  const on = !!me.shift;
  const noSignal = on && tracking && (!lastFix || Date.now() - lastFixAt > 300000) && Date.now() - (me.shift.started_at || 0) > 60000;
  app.innerHTML = header(on ? '' : `<button class="ib" id="bOut">${t('logout')}</button>`) + `
  <main class="driver-main"><div class="driver-panel">
    <div class="driver-profile">${avatar(me.user)}<div class="grow"><b>${esc(me.user.name)}</b>
      <div class="muted"><span class="dot" style="background:${on ? 'var(--green)' : 'var(--gray)'}"></span>${on ? t('onShift') : t('offShift')}</div></div>
      <span class="shift-hours">${p2(me.window.start)}:00 – ${p2(me.window.end)}:00</span></div>
    ${on ? `<div class="shift-clock">${t('hours')}</div><div class="timer" id="el">--:--:--</div>
      <div class="stats driver-stats">
        <div class="stat"><b id="speed">${lastFix && Date.now() - lastFixAt < 300000 ? Math.round(lastFix.speed * 3.6) : '—'}</b><span>${t('speed')}</span></div>
        <div class="stat"><b id="movement">${routeLoaded ? durationLabel(routeSummary.movingSeconds) : '—'}</b><span>${t('movement')}</span></div>
        <div class="stat"><b id="km">${routeLoaded ? km1(kmToday) : '—'}</b><span>${t('kmToday')}</span></div>
      </div>
      ${me.alerts?.length ? `<div class="driver-alert"><span>🔔 ${esc(me.alerts[0].message)}</span><button class="ib" id="bAck">${t('acknowledge')}</button></div>` : ''}
      <div class="gps-status"><span class="dot" style="background:${noSignal || gpsBlocked ? 'var(--red)' : 'var(--green)'}"></span>
        ${gpsBlocked || noSignal ? t('noGps') : lastFix && Date.now() - lastFixAt < 300000 ? t('gpsGood') : t('gpsWaiting')}</div>
      <div class="tracking-status">${icon('pin', 17)} ${tracking ? t('tracking') : t('gpsWaiting')}<span class="battery-status">${icon('battery', 17)}<b id="battery">${deviceBattery == null ? '—' : `${deviceBattery}%`}</b></span></div>`
    : `<div class="center driver-off">${avatar(me.user, 'lg')}<h2>${t('offShift')}</h2>
      <button class="big" id="bStart" ${me.window.open ? '' : 'disabled'}>${t('start')}</button>
      ${me.window.open ? '' : `<div class="muted">${t('outside')}</div>`}
      <button class="ib" id="bReport">${t('dailyReport')}</button></div>`}
    </div>
    ${on ? `<div class="driver-map-card"><div id="dmapHost"></div>
      <div class="map-actions"><button class="ib" id="bCenter" aria-label="${t('center')}">${icon('locate')}</button>
        <button class="ib" id="bZoomIn" aria-label="Zoom in">${icon('plus')}</button><button class="ib" id="bZoomOut" aria-label="Zoom out">${icon('minus')}</button></div></div>
      <div class="driver-actions"><button class="btn" id="bReport">${t('dailyReport')}</button><button class="btn out" id="bEnd">${t('end')}</button></div>
      <div class="muted driver-tip">${t('tip')}</div>` : ''}</main><div id="modal"></div>
  ${on && gpsBlocked ? `<div class="block"><div style="font-size:48px">📍</div><h2>${t('gpsTitle')}</h2><div>${t('gpsMsg')}</div>
     <button class="btn" id="bSet">${t('openSettings')}</button></div>` : ''}`;
  bindHeader(paintDriver);
  if ($('#bOut')) $('#bOut').onclick = () => logout();
  if ($('#bStart')) $('#bStart').onclick = startShift;
  if ($('#bEnd')) $('#bEnd').onclick = endShift;
  if ($('#bAck')) $('#bAck').onclick = () => acknowledgeAlert(me.alerts[0].id);
  if ($('#bReport')) $('#bReport').onclick = () => renderDailyReport({ id: me.user.id, own: true });
  if ($('#bCenter')) $('#bCenter').onclick = () => { if (dMarker) dMap.flyTo(dMarker.getLatLng(), 16); else if (lastFix) dMap.flyTo([lastFix.lat, lastFix.lng], 16); };
  if ($('#bZoomIn')) $('#bZoomIn').onclick = () => dMap.zoomIn();
  if ($('#bZoomOut')) $('#bZoomOut').onclick = () => dMap.zoomOut();
  if ($('#bSet')) $('#bSet').onclick = () => (Capacitor.isNativePlatform() ? BackgroundGeolocation.openSettings() : location.reload());
  const host = $('#dmapHost');
  if (host) { ensureDriverMap(); host.appendChild(dMapEl); setTimeout(() => dMap.invalidateSize(), 60); }
  if (on) refreshDeviceBattery();
  clearInterval(tick);
  if (on) {
    const upd = () => { const s = Math.max(0, Math.floor((Date.now() - me.shift.started_at) / 1000)); const e = $('#el');
      if (e) e.textContent = `${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}`; };
    upd(); tick = setInterval(upd, 1000);
  }
}
async function startShift() {
  try { LocalNotifications.requestPermissions().catch(() => {}); await startTracking(); await api('/api/shift/start', { method: 'POST' }); await loadDriver(); }
  catch (e) { await stopTracking(); toast(e.code === 'outside_hours' ? t('outside') : t('err')); }
}
async function endShift() {
  if (!confirm(t('confirmEnd'))) return;
  try { await api('/api/shift/end', { method: 'POST' }); await stopTracking(); await loadDriver(); } catch { toast(t('err')); }
}
function startDriver() { loadDriver(); setInterval(loadDriver, 60000); }

/* ======================= MANAGER / SUPERVISOR ======================= */
const isAdmin = () => user && user.role === 'admin';
const COLOR = { online: '#3f8f5f', stopped: '#c6a657', bat: '#d9a441', gps: '#c0504d', off: '#9aa39d', late: '#c0504d', idle: '#6b7fa8' };
const SLABEL = { online: 's_online', stopped: 's_stopped', bat: 's_bat', gps: 's_gps', off: 's_off', late: 's_late', idle: 's_idle' };
let map, layer, trailLayer, markers = {}, drivers = [], skew = 0, socket = null, followId = null, selId = null, fitted = false, timers = [];
const routeMetrics = new Map();
const routeMetricTimes = new Map();
function drawAdminRoute(points, id) {
  if (!trailLayer || selId !== id) return;
  trailLayer.clearLayers();
  for (let i = 1; i < points.length; i++) {
    const previous = points[i - 1], current = points[i], seconds = (current.ts - previous.ts) / 1000;
    if (seconds <= 0 || seconds > 300) continue;
    const distance = hav(previous, current);
    const moving = distance >= 0.01 && distance / (seconds / 3600) <= 150;
    L.polyline([[previous.lat, previous.lng], [current.lat, current.lng]], moving
      ? { color: '#c6a657', weight: 5, opacity: 0.95 }
      : { color: '#829087', weight: 4, opacity: 0.8, dashArray: '5 7' }).addTo(trailLayer);
  }
  const metrics = summarizeRoute(points);
  metrics.periods.filter((period) => period.kind === 'stop' && period.seconds >= 60).forEach((period) => {
    L.circleMarker([period.startLocation.lat, period.startLocation.lng], { radius: 5, color: '#fff', weight: 2, fillColor: '#c6a657', fillOpacity: 1 })
      .addTo(trailLayer).bindTooltip(t('s_stopped'));
  });
  if (points.length) {
    const first = points[0], last = points[points.length - 1];
    L.circleMarker([first.lat, first.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#43845f', fillOpacity: 1 })
      .addTo(trailLayer).bindTooltip(t('shiftStarted'));
    if (points.length > 1) {
      L.circleMarker([last.lat, last.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#c0504d', fillOpacity: 1 })
        .addTo(trailLayer).bindTooltip(t('currentLocation'));
    }
  }
}
function refreshRouteMetrics(id) {
  if (Date.now() - (routeMetricTimes.get(id) || 0) < 60000) {
    if (routeMetrics.has(id)) drawAdminRoute(routeMetrics.get(id).points, id);
    return;
  }
  routeMetricTimes.set(id, Date.now());
  api(`/api/drivers/${id}/trail`)
    .then((route) => {
      routeMetrics.set(id, { ...summarizeRoute(route.points), km: route.km, points: route.points });
      routeMetricTimes.set(id, Date.now());
      drawAdminRoute(route.points, id);
      if (selId === id) paintAdmin();
    })
    .catch(() => { routeMetricTimes.delete(id); if (selId === id) toast(t('err')); });
}
const status = (d) => {
  if (!d.on_shift) return d.late ? 'late' : 'off';
  const now = Date.now() + skew;
  if (!d.ts || !d.gps_ok || now - d.ts > 90000) return 'gps';
  if (d.battery != null && d.battery <= 20) return 'bat';
  if (d.moved_at && now - d.moved_at > 15 * 60000) return 'idle';
  if (d.moved_at && now - d.moved_at > 2 * 60000) return 'stopped';
  return 'online';
};
function ago(ts) {
  if (!ts) return '—';
  const s = Math.max(0, Math.floor((Date.now() + skew - ts) / 1000));
  const v = s < 90 ? s + ' ' + (lang === 'ar' ? t('sec') : t('sec')) : Math.floor(s / 60) + ' ' + t('min');
  return lang === 'ar' ? `${t('ago')} ${v}` : v;
}
const HOURS = [...Array(24).keys()].map((h) => `<option value="${h}">${p2(h)}:00</option>`).join('');

function startAdmin() {
  const adm = isAdmin();
  document.documentElement.dataset.role = 'admin';
  document.documentElement.dataset.theme = localStorage.getItem('theme') || 'light';
  routeMetrics.clear(); routeMetricTimes.clear();
  app.innerHTML = header() + `
  <main>
    <section id="s-home">
      <div class="card hero" id="hero" style="margin-bottom:10px"></div>
      <div class="stats" id="stats"></div>
      <div class="strip" id="strip"></div>
      <div class="map-frame"><div id="map"></div>
        <div class="map-controls"><button class="ib" id="bFit">${icon('users')}<span>${t('fit')}</span></button>
          <button class="ib" id="bCenter" aria-label="${t('center')}">${icon('locate')}</button></div>
      </div>
      <div class="card" id="mini" hidden></div>
      <div class="card" id="alerts"></div>
    </section>
    <section id="s-drivers" hidden>
      ${adm ? `<div class="row" style="margin:12px 16px"><button class="btn sm" id="bAdd">+ ${t('add')}</button></div>` : ''}
      <div class="card" id="list"></div>
    </section>
    ${adm ? `<section id="s-settings" hidden>
      <div class="card"><b>${t('hoursTitle')}</b>
        <label style="display:block;margin-top:12px">${t('from')}</label><select id="hFrom">${HOURS}</select>
        <label style="display:block;margin-top:12px">${t('to')}</label><select id="hTo">${HOURS}</select>
        <div class="muted" style="margin:12px 0">${t('hoursNote')}</div>
        <button class="btn" id="hSave">${t('save')}</button></div>
      <div class="card"><div class="row" style="justify-content:space-between"><b>${t('supervisors')}</b><button class="ib" id="bAddSup">+ ${t('addSup')}</button></div>
        <div id="sups" style="margin-top:8px"></div></div>
    </section>` : ''}
  </main>
  <nav><button id="nHome" class="on">${icon('home')}<span>${t('home')}</span></button><button id="nDrv">${icon('users')}<span>${t('drivers')}</span></button>${adm ? `<button id="nSet">${icon('settings')}<span>${t('settings')}</span></button>` : ''}</nav><div id="modal"></div>`;
  bindHeader(() => { destroyAdmin(); startAdmin(); });
  $('#nHome').onclick = () => setTab('home'); $('#nDrv').onclick = () => setTab('drivers');
  if (adm) {
    $('#nSet').onclick = () => { setTab('settings'); loadSups(); };
    $('#bAdd').onclick = () => personSheet('driver');
    $('#bAddSup').onclick = () => personSheet('supervisor');
    api('/api/settings').then((r) => { $('#hFrom').value = r.start; $('#hTo').value = r.end; }).catch(() => {});
    $('#hSave').onclick = async () => {
      try { await api('/api/settings', { method: 'PUT', body: { start: +$('#hFrom').value, end: +$('#hTo').value } }); toast(t('saved')); } catch { toast(t('err')); }
    };
  }
  $('#bFit').onclick = () => { followId = null; selId = null; fitAll(true); paintAdmin(); };
  $('#bCenter').onclick = () => {
    const selected = drivers.find((driver) => driver.id === selId);
    if (selected?.lat != null) map.flyTo([selected.lat, selected.lng], 16);
    else fitAll(true);
  };

  map = L.map('map').setView(BAGHDAD, 11);
  L.tileLayer(TILES, { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  layer = L.layerGroup().addTo(map); trailLayer = L.layerGroup().addTo(map);
  markers = {}; fitted = false; followId = null; selId = null;
  map.on('dragstart', () => { if (followId) { followId = null; Object.values(markers).forEach((m) => (m._follow = false)); paintAdmin(); } });

  socket = io(API_URL, { auth: { token }, transports: ['websocket', 'polling'] });
  socket.on('location', (d) => {
    const x = drivers.find((q) => q.id === d.user_id);
    if (!x) return refreshDrivers();
    if (x.lat != null) { const dd = hav(x, d); if (dd >= 0.01 && dd < 5) x.km_today = (x.km_today || 0) + dd; }
    Object.assign(x, { lat: d.lat, lng: d.lng, speed: d.speed, battery: d.battery, gps_ok: d.gps_ok ? 1 : 0, ts: d.ts, moved_at: d.moved_at, on_shift: true });
    paintAdmin();
  });
  socket.on('shift', () => refreshDrivers());
  refreshDrivers();
  timers = [setInterval(refreshDrivers, 30000), setInterval(paintAdmin, 10000)];
}
function destroyAdmin() { timers.forEach(clearInterval); if (socket) socket.close(); socket = null; if (map) map.remove(); map = null; }
function setTab(x) {
  [['home', 'nHome'], ['drivers', 'nDrv'], ['settings', 'nSet']].forEach(([k, n]) => {
    const sec = $('#s-' + k), btn = $('#' + n);
    if (sec) sec.hidden = x !== k; if (btn) btn.classList.toggle('on', x === k);
  });
  if (x === 'home') setTimeout(() => map.invalidateSize(), 50);
}
async function refreshDrivers() {
  try { const d = await api('/api/drivers'); skew = d.now - Date.now(); drivers = d.drivers; paintAdmin(); } catch {}
}
function focusDriver(id, follow = true) {
  const d = drivers.find((x) => x.id === id); if (!d) return;
  selId = id;
  if (trailLayer) trailLayer.clearLayers();
  refreshRouteMetrics(id);
  if (d.lat == null || !d.on_shift) { paintAdmin(); toast(t('noLoc')); return; }
  setTab('home'); followId = follow ? id : null;
  Object.entries(markers).forEach(([k, m]) => (m._follow = followId === +k));
  setTimeout(() => { map.invalidateSize(); map.flyTo([d.lat, d.lng], 17, { duration: 0.8 }); }, 60);
  paintAdmin();
}
function paintAdmin() {
  if (!map) return;
  const act = drivers.filter((d) => d.active);
  const st = act.map((d) => ({ d, s: status(d) }));
  const connected = st.filter((x) => ['online', 'stopped', 'bat', 'idle'].includes(x.s)).length;
  const onS = st.filter((x) => x.d.on_shift).length;
  const al = st.filter((x) => ['gps', 'bat', 'late', 'idle'].includes(x.s));
  const totalDistance = act.reduce((total, driver) => total + (driver.km_today || 0), 0);
  const notifyButton = $('#bNotify');
  if (notifyButton) notifyButton.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>${al.length ? `<i>${al.length}</i>` : ''}`;
  $('#hero').innerHTML = `<div class="muted">${t('connected')}</div><b>${connected}</b> <span class="muted">${t('of')} ${act.length} · ${onS} ${t('onS')}</span>
    <div class="bar"><i style="width:${act.length ? (connected / act.length) * 100 : 0}%"></i></div>`;
  $('#stats').innerHTML = [
    [connected, t('connected')],
    [al.length, t('alerts')],
    [`${km1(totalDistance)} ${t('km')}`, t('totalDistance')],
  ].map(([value, label]) => `<div class="stat"><b>${value}</b><span>${label}</span></div>`).join('');
  $('#alerts').innerHTML = `<b>${t('alerts')}</b>` + (al.length ? al.map(({ d, s }) =>
    `<div class="item" data-id="${d.id}"><span class="dot" style="background:${COLOR[s]}"></span><div class="grow">${esc(d.name)}</div><span class="muted">${t(SLABEL[s])}</span></div>`).join('')
    : `<div class="muted" style="margin-top:8px">${t('noAlerts')}</div>`);
  // quick strip
  $('#strip').innerHTML = st.filter((x) => x.d.on_shift).map(({ d, s }) =>
    `<div class="sc ${selId === d.id ? 'on' : ''}" data-f="${d.id}">${avatar(d)}<span><b>${esc(d.name.split(' ')[0])}</b> <span class="muted">${km1(d.km_today)} ${t('km')}</span></span><i class="dot" style="background:${COLOR[s]};margin:0"></i></div>`).join('');
  document.querySelectorAll('[data-f]').forEach((e) => (e.onclick = () => focusDriver(+e.dataset.f)));
  // markers (smooth movement)
  const seen = new Set();
  st.forEach(({ d, s }) => {
    if (!d.on_shift || d.lat == null) return;
    seen.add(d.id);
    const ll = [d.lat, d.lng];
    if (markers[d.id]) { markers[d.id].setIcon(riderIcon(d, COLOR[s], s === 'online')); const cur = markers[d.id].getLatLng(); if (cur.lat !== ll[0] || cur.lng !== ll[1]) glide(markers[d.id], ll); }
    else markers[d.id] = L.marker(ll, { icon: riderIcon(d, COLOR[s], s === 'online') }).addTo(layer).bindTooltip(esc(d.name), { direction: 'top', offset: [0, -24] }).on('click', () => focusDriver(d.id, false));
    markers[d.id]._follow = followId === d.id;
  });
  Object.keys(markers).forEach((id) => { if (!seen.has(+id)) { layer.removeLayer(markers[id]); delete markers[id]; } });
  if (!fitted && seen.size) { fitAll(); fitted = true; }
  // mini card for selected driver
  const sd = drivers.find((x) => x.id === selId), mini = $('#mini');
  if (sd) {
    refreshRouteMetrics(sd.id);
    const s = status(sd);
    const activity = routeMetrics.get(sd.id);
    mini.hidden = false;
    mini.innerHTML = `<div class="row">${avatar(sd)}<div class="grow"><b>${esc(sd.name)}</b>
      <div class="muted">${t('seen')}: ${ago(sd.ts)} · ${t(SLABEL[s])}${sd.battery != null ? ' · 🔋' + sd.battery + '%' : ''}</div></div>
      <span class="chip" style="background:${COLOR[s]}">${t(SLABEL[s])}</span></div>
      <div class="stats mini-stats">
        <div class="stat"><b>${sd.on_shift ? Math.round((sd.speed || 0) * 3.6) : '—'}</b><span>${t('speed')}</span></div>
        <div class="stat"><b>${activity ? durationLabel(activity.movingSeconds) : '—'}</b><span>${t('movement')}</span></div>
        <div class="stat"><b>${km1(sd.km_today)}</b><span>${t('kmToday')}</span></div>
      </div>
      <div class="row" style="flex-wrap:wrap">
        <button class="btn sm" style="flex:1" id="mFollow">${followId === sd.id ? t('unfollow') : t('follow')}</button>
        <button class="btn sm" style="flex:1" id="mAlert">${icon('bell', 17)} ${t('alertBtn')}</button>
        <button class="ib" id="mTrail">${t('trail')}</button>
        ${sd.phone ? `<a class="ib call-link" href="tel:${esc(sd.phone)}">${t('call')}</a>` : ''}
        <button class="ib" id="mMore">⋯</button></div>`;
    $('#mAlert').onclick = () => alertSheet(sd.id);
    $('#mTrail').onclick = () => showTrail(sd.id);
    $('#mFollow').onclick = () => { if (followId === sd.id) { followId = null; Object.values(markers).forEach((m) => (m._follow = false)); paintAdmin(); } else focusDriver(sd.id); };
    $('#mMore').onclick = () => driverSheet(sd.id);
  } else mini.hidden = true;
  // list
  $('#list').innerHTML = drivers.length ? drivers.map((d) => {
    const s = d.active ? status(d) : 'off';
    return `<div class="item" data-id="${d.id}" style="${d.active ? '' : 'opacity:.5'}">${avatar(d)}
      <div class="grow"><b>${esc(d.name)}</b><div class="muted">${d.on_shift ? ago(d.ts) : '@' + esc(d.username)}${d.battery != null && d.on_shift ? ' · 🔋' + d.battery + '%' : ''}${d.km_today ? ' · 🛵 ' + km1(d.km_today) + ' ' + t('km') : ''}</div></div>
      <span class="chip" style="background:${COLOR[s]}">${t(SLABEL[s])}</span></div>`;
  }).join('') : `<div class="muted center">${t('none')}</div>`;
  document.querySelectorAll('.item[data-id]').forEach((e) => (e.onclick = () => driverSheet(+e.dataset.id)));
}
function fitAll(force) {
  const pts = Object.values(markers).map((m) => m.getLatLng());
  trailLayer.clearLayers();
  if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.3), { maxZoom: 16 });
  else if (force) map.setView(BAGHDAD, 11);
}
async function renderDailyReport({ id, own = false }) {
  const load = () => own ? api('/api/me/trail') : api(`/api/drivers/${id}/trail`);
  const backToReport = () => renderDailyReport({ id, own });
  document.documentElement.dataset.role = own ? 'driver-report' : 'report';
  document.documentElement.dataset.theme = localStorage.getItem('theme') || 'light';
  app.innerHTML = header() + `<main class="report-main"><div class="card center">${t('loading') || '…'}</div></main><div id="modal"></div>`;
  bindHeader(backToReport);
  closeSheet();

  let route;
  let shifts = [];
  try {
    route = await load();
    if (!own) shifts = await api(`/api/drivers/${id}/shifts`);
  } catch {
    toast(t('err'));
    if (own) paintDriver();
    else { destroyAdmin(); startAdmin(); }
    return;
  }
  const points = route.points || [];
  const metrics = summarizeRoute(points);
  const span = points.length ? { start: points[0].ts, end: points[points.length - 1].ts } : {};
  const shift = own ? me?.shift : shifts.find((item) =>
    item.started_at <= (span.end || Date.now()) && (item.ended_at || Date.now()) >= (span.start || Date.now()));
  const shiftStart = shift?.started_at;
  const distance = points.length ? `${km1(route.km)} ${t('km')}` : '—';
  const average = metrics.movingSeconds && points.length
    ? `${km1(route.km / (metrics.movingSeconds / 3600))} ${t('speed')}` : '—';
  const timeline = [
    ...(shiftStart ? [{ kind: 'start', start: shiftStart, end: shiftStart, seconds: 0 }]
      : span.start ? [{ kind: 'point', start: span.start, end: span.start, seconds: 0 }] : []),
    ...metrics.periods,
  ];

  app.innerHTML = header() + `<main class="report-main">
    <div class="report-heading"><button class="ib" id="bReportBack">‹</button><div><h2>${t('dailyReport')}</h2>
      <div class="muted">${esc(own ? me.user.name : (drivers.find((d) => d.id === id)?.name || ''))}</div></div></div>
    ${points.length ? `<div id="reportMap" class="report-map"></div>` : `<div class="report-map report-empty">${t('noSamples')}</div>`}
    <div class="stats report-stats">
      <div class="stat"><b>${distance}</b><span>${t('totalDistance')}</span></div>
      <div class="stat"><b>${points.length ? durationLabel(metrics.movingSeconds) : '—'}</b><span>${t('movement')}</span></div>
      <div class="stat"><b>${points.length ? durationLabel(metrics.stoppedSeconds) : '—'}</b><span>${t('stopping')}</span></div>
      <div class="stat"><b>${average}</b><span>${t('averageSpeed')}</span></div>
      <div class="stat"><b>${points.length ? metrics.stops : '—'}</b><span>${t('stopCount')}</span></div>
      <div class="stat"><b>${shiftStart ? fmtT(shiftStart) : '—'}</b><span>${t('shiftStarted')}<br>${shift?.ended_at ? fmtT(shift.ended_at) : shift ? t('onShift') : '—'}</span></div>
    </div>
    <section class="card report-timeline"><h3>${t('trail')}</h3>
      ${timeline.length ? timeline.map((period) => `<div class="timeline-row">
        <i class="timeline-dot ${period.kind === 'start' ? 'start' : period.kind}"></i>
        <div class="grow"><b>${period.kind === 'start' ? t('shiftStarted') : period.kind === 'point' ? t('firstGpsPoint') : period.kind === 'move' ? t('movementPeriod') : t('stopPeriod')}</b>
          <div class="muted">${fmtT(period.start)}${period.end !== period.start ? ` – ${fmtT(period.end)}` : ''}</div></div>
        ${period.seconds ? `<span class="muted">${durationLabel(period.seconds)}</span>` : ''}</div>`).join('')
        : `<div class="muted">${t('noSamples')}</div>`}
    </section>
  </main><div class="report-bottom"><button class="btn" id="bReportBackMap">${t('currentLocation')}</button></div><div id="modal"></div>`;
  bindHeader(backToReport);

  let reportMap;
  if (points.length) {
    reportMap = L.map('reportMap', { zoomControl: true }).setView([points[0].lat, points[0].lng], 14);
    L.tileLayer(TILES, { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(reportMap);
      for (let i = 1; i < points.length; i++) {
        const previous = points[i - 1], current = points[i], seconds = (current.ts - previous.ts) / 1000;
        if (seconds <= 0 || seconds > 300) continue;
        const moving = hav(previous, current) >= 0.01 && hav(previous, current) / (seconds / 3600) <= 150;
        L.polyline([[previous.lat, previous.lng], [current.lat, current.lng]], moving
          ? { color: '#c6a657', weight: 5, opacity: 0.95 }
          : { color: '#b86b60', weight: 4, opacity: 0.75, dashArray: '5 7' }).addTo(reportMap);
      }
      metrics.periods.filter((period) => period.kind === 'stop' && period.seconds >= 60).forEach((period) => {
        L.circleMarker([period.startLocation.lat, period.startLocation.lng], { radius: 6, color: '#fff', weight: 2, fillColor: '#b86b60', fillOpacity: 1 }).addTo(reportMap);
      });
    const first = points[0], last = points[points.length - 1];
    L.circleMarker([first.lat, first.lng], { radius: 8, color: '#fff', weight: 2, fillColor: '#3f8f5f', fillOpacity: 1 })
      .addTo(reportMap).bindTooltip(t('shiftStarted'));
    L.circleMarker([last.lat, last.lng], { radius: 8, color: '#fff', weight: 2, fillColor: '#c0504d', fillOpacity: 1 })
      .addTo(reportMap).bindTooltip(t('currentLocation'));
    if (points.length > 1) reportMap.fitBounds(L.latLngBounds(points.map((point) => [point.lat, point.lng])).pad(0.2));
  }
  const goBack = () => {
    if (reportMap) reportMap.remove();
    if (own) {
      paintDriver();
      setTimeout(() => { if (dMarker && dMap) dMap.flyTo(dMarker.getLatLng(), 16); }, 100);
    } else {
      destroyAdmin(); startAdmin();
      setTimeout(async () => { await refreshDrivers(); focusDriver(id); }, 250);
    }
  };
  $('#bReportBack').onclick = goBack;
  $('#bReportBackMap').onclick = goBack;
}
async function showTrail(id) {
  closeSheet();
  await renderDailyReport({ id });
}
function sheet(html) {
  $('#modal').innerHTML = `<div class="sheet" id="sh"><div>${html}</div></div>`;
  $('#sh').onclick = (e) => { if (e.target.id === 'sh') closeSheet(); };
}
const closeSheet = () => ($('#modal').innerHTML = '');

function alertSheet(id) {
  const d = drivers.find((x) => x.id === id); if (!d) return;
  const send = async (msg) => {
    if (!msg.trim()) return;
    try { await api(`/api/drivers/${id}/alert`, { method: 'POST', body: { message: msg } }); closeSheet(); toast(t('sent')); } catch { toast(t('err')); }
  };
  sheet(`<b>${t('alertTitle')}: ${esc(d.name)}</b>
    ${['msg1', 'msg2', 'msg3'].map((k, i) => `<button class="btn sm" data-m="${t(k)}">${t(k)}</button>`).join('')}
    <input id="cm" placeholder="${t('customMsg')}" maxlength="200" /><button class="btn sm" id="cs">${t('send')}</button><button class="ib" id="cl">${t('cancel')}</button>`);
  document.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => send(b.dataset.m)));
  $('#cs').onclick = () => send($('#cm').value); $('#cl').onclick = closeSheet;
}
function driverSheet(id) {
  const d = drivers.find((x) => x.id === id); if (!d) return;
  const adm = isAdmin(), s = d.active ? status(d) : 'off';
  sheet(`<div class="row">${avatar(d)}<div class="grow"><b>${esc(d.name)}</b><div class="muted">@${esc(d.username)}</div></div>
    <span class="chip" style="background:${COLOR[s]}">${t(SLABEL[s])}</span></div>
    <div class="muted">${t('seen')}: ${ago(d.ts)}${d.battery != null ? ' · ' + t('battery') + ' ' + d.battery + '%' : ''} · 🛵 ${km1(d.km_today)} ${t('kmToday')}</div>
    ${d.on_shift && d.lat != null ? `<button class="btn sm" id="a1">${t('showMap')}</button>` : ''}
    <button class="btn sm" id="a7">🔔 ${t('alertBtn')}</button>
    <button class="btn sm" id="a2">${t('trail')}</button>
    ${d.phone ? `<a class="btn sm" style="text-align:center;text-decoration:none" href="tel:${esc(d.phone)}">${t('call')} ${esc(d.phone)}</a>` : ''}
    ${adm && d.on_shift ? `<button class="btn sm out" id="a3">${t('endAdmin')}</button>` : ''}
    ${adm ? `<button class="btn sm out" id="a6">${t('changePhoto')}</button><button class="btn sm out" id="a4">${t('reset')}</button>
    <button class="btn sm out" id="a5">${d.active ? t('disable') : t('enable')}</button>` : ''}
    <div><b>${t('alertsLog')}</b><div id="all" class="muted"></div></div>
    <div><b>${t('shifts')}</b><div id="shl" class="muted"></div></div>
    <button class="ib" id="a0">${t('cancel')}</button>`);
  $('#a0').onclick = closeSheet;
  api(`/api/drivers/${id}/shifts`).then((r) => {
    const el = $('#shl'); if (!el) return; const by = { driver: t('byDriver'), admin: t('byAdmin'), auto: t('byAuto') };
    el.innerHTML = r.map((x) => `<div style="padding:4px 0">${fmtT(x.started_at)} → ${x.ended_at ? fmtT(x.ended_at) + ' (' + (by[x.ended_by] || '') + ')' : t('open')}</div>`).join('') || '—';
  }).catch(() => {});
  api(`/api/drivers/${id}/alerts`).then((r) => {
    const el = $('#all'); if (!el) return;
    el.innerHTML = r.map((x) => `<div style="padding:4px 0">${fmtT(x.created_at)} — ${esc(x.message)} · ${x.ack_at ? t('ack') : t('notAck')}</div>`).join('') || '—';
  }).catch(() => {});
  $('#a7').onclick = () => alertSheet(id);
  $('#a2').onclick = () => showTrail(id);
  if ($('#a1')) $('#a1').onclick = () => { closeSheet(); focusDriver(id); };
  if (adm) {
    if ($('#a3')) $('#a3').onclick = async () => { await api(`/api/drivers/${id}/end-shift`, { method: 'POST' }); closeSheet(); refreshDrivers(); };
    $('#a6').onclick = () => pickPhoto(async (ph) => { await api(`/api/drivers/${id}`, { method: 'PATCH', body: { photo: ph } }); closeSheet(); toast(t('saved')); refreshDrivers(); });
    $('#a4').onclick = async () => { const pw = prompt(t('newPw')); if (!pw || pw.length < 4) return; await api(`/api/drivers/${id}`, { method: 'PATCH', body: { password: pw } }); toast(t('saved')); };
    $('#a5').onclick = async () => { await api(`/api/drivers/${id}`, { method: 'PATCH', body: { active: !d.active } }); closeSheet(); refreshDrivers(); };
  }
}
function personSheet(role) { // add driver or supervisor
  let newPhoto = null;
  sheet(`<b>${role === 'driver' ? t('add') : t('addSup')}</b>
    <button class="ib" id="ph0">📷 ${t('photo')}</button>
    <input id="n" placeholder="${t('name')}" /><input id="ph" placeholder="${t('phone')}" inputmode="tel" />
    <input id="un" placeholder="${t('username')}" autocapitalize="none" /><input id="pw" placeholder="${t('password')}" />
    <div class="err" id="e"></div><button class="btn" id="sv">${t('save')}</button><button class="ib" id="cl">${t('cancel')}</button>`);
  $('#cl').onclick = closeSheet;
  $('#ph0').onclick = () => pickPhoto((ph) => { newPhoto = ph; $('#ph0').textContent = '✓ ' + t('photo'); });
  $('#sv').onclick = async () => {
    try {
      await api(role === 'driver' ? '/api/drivers' : '/api/supervisors', { method: 'POST',
        body: { name: $('#n').value.trim(), phone: $('#ph').value.trim(), username: $('#un').value.trim(), password: $('#pw').value, photo: newPhoto } });
      closeSheet(); toast(t('saved')); role === 'driver' ? refreshDrivers() : loadSups();
    } catch (e) { $('#e').textContent = e.code === 'username_taken' ? t('taken') : t('err'); }
  };
}
async function loadSups() {
  try {
    const r = await api('/api/supervisors');
    $('#sups').innerHTML = r.length ? r.map((x) => `<div class="item" data-s="${x.id}" style="${x.active ? '' : 'opacity:.5'}">${avatar(x)}<div class="grow"><b>${esc(x.name)}</b><div class="muted">@${esc(x.username)}</div></div></div>`).join('') : `<div class="muted">${t('supNone')}</div>`;
    document.querySelectorAll('[data-s]').forEach((e) => (e.onclick = () => {
      const x = r.find((q) => q.id === +e.dataset.s);
      sheet(`<b>${esc(x.name)}</b><button class="btn sm out" id="s1">${t('reset')}</button><button class="btn sm out" id="s2">${x.active ? t('disable') : t('enable')}</button><button class="ib" id="s0">${t('cancel')}</button>`);
      $('#s0').onclick = closeSheet;
      $('#s1').onclick = async () => { const pw = prompt(t('newPw')); if (!pw || pw.length < 4) return; await api(`/api/supervisors/${x.id}`, { method: 'PATCH', body: { password: pw } }); toast(t('saved')); };
      $('#s2').onclick = async () => { await api(`/api/supervisors/${x.id}`, { method: 'PATCH', body: { active: !x.active } }); closeSheet(); loadSups(); };
    }));
  } catch {}
}

/* ---------- boot ---------- */
function boot() {
  if (!token || !user) return showLogin();
  if (user.role === 'driver') startDriver(); else startAdmin();
}
boot();
