// سيرفر "الفجر يصنع أهله": يحفظ النقاط للكل ويبعت إشعار يومي الساعة ١٢ الظهر
const express = require('express');
const fs = require('fs');
const path = require('path');
const webpush = require('web-push');

const PORT = process.env.PORT || 3000;
const ADMIN_PIN = String(process.env.ADMIN_PIN || '1234');   // رمز المشرفة
const TZ_NAME = process.env.TZ_NAME || 'Asia/Amman';          // المنطقة الزمنية للإشعار
const SEND_HOUR = 12;                                          // ١٢ الظهر
const MESSAGE = 'لا تنسي تسجيل النقاط يا وردة 🌹';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const POINTS = [20, 10, 10, 10, 10, 10, 5, 15, 5];            // لازم تطابق TASKS بالصفحة
const GIRLS = 16;

fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'data.json');
const VAPID_FILE = path.join(DATA_DIR, 'vapid.json');

let db = { girls: {}, subs: {}, lastSent: '' };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); } catch (e) {}

let writing = false, again = false;
function persist() {
  if (writing) { again = true; return; }
  writing = true;
  const tmp = DB_FILE + '.tmp';
  fs.writeFile(tmp, JSON.stringify(db), err => {
    if (!err) { try { fs.renameSync(tmp, DB_FILE); } catch (e) {} }
    writing = false;
    if (again) { again = false; persist(); }
  });
}

// مفاتيح الإشعارات: تنولّد مرة وحدة وتنحفظ
let vapid;
if (process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE) {
  vapid = { publicKey: process.env.VAPID_PUBLIC, privateKey: process.env.VAPID_PRIVATE };
} else {
  try { vapid = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8')); }
  catch (e) { vapid = webpush.generateVAPIDKeys(); fs.writeFileSync(VAPID_FILE, JSON.stringify(vapid)); }
}
webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', vapid.publicKey, vapid.privateKey);

function total(g) {
  let s = 0;
  for (const k in g.days || {}) for (const i of (g.days[k].c || [])) s += POINTS[i] || 0;
  return s + (g.adj || 0);
}

const ORIGIN = process.env.ALLOWED_ORIGIN || '*';   // مثال: https://username.github.io
const app = express();
app.use((req, res, next) => {
  res.set({
    'Access-Control-Allow-Origin': ORIGIN,
    'Access-Control-Allow-Methods': 'GET,PUT,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400'
  });
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '100kb' }));

const isPin = p => typeof p === 'string' && p === ADMIN_PIN;

app.get('/api/girls', (req, res) => res.json({ girls: db.girls }));

app.put('/api/girls/:i', (req, res) => {
  const i = Number(req.params.i);
  if (!Number.isInteger(i) || i < 0 || i >= GIRLS) return res.status(400).json({ error: 'bad girl' });
  const b = req.body || {};
  const g = db.girls['g' + i] || { days: {}, adj: 0, total: 0 };
  if (b.date !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date) || !b.rec) return res.status(400).json({ error: 'bad day' });
    const c = Array.isArray(b.rec.c) ? [...new Set(b.rec.c.map(Number))].filter(x => Number.isInteger(x) && x >= 0 && x < POINTS.length).sort((a, z) => a - z) : [];
    const e = [0, 1, 2].includes(Number(b.rec.e)) ? Number(b.rec.e) : 0;
    g.days[b.date] = { c, e };
  }
  if (b.adj !== undefined) {
    if (!isPin(b.pin)) return res.status(403).json({ error: 'pin' });
    const a = Number(b.adj);
    if (!Number.isFinite(a) || Math.abs(a) > 100000) return res.status(400).json({ error: 'bad adj' });
    g.adj = Math.round(a);
  }
  g.total = total(g);
  db.girls['g' + i] = g;
  persist();
  res.json({ ok: true, total: g.total });
});

app.post('/api/admin', (req, res) => isPin((req.body || {}).pin) ? res.json({ ok: true }) : res.status(403).json({ error: 'pin' }));

app.get('/api/vapid', (req, res) => res.json({ key: vapid.publicKey }));

app.post('/api/subscribe', (req, res) => {
  const sub = (req.body || {}).sub;
  if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://') || !sub.keys || !sub.keys.p256dh || !sub.keys.auth)
    return res.status(400).json({ error: 'bad sub' });
  db.subs[sub.endpoint] = { sub: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, girl: String((req.body || {}).girl || '').slice(0, 40) };
  persist();
  res.json({ ok: true });
});

async function sendAll() {
  const payload = JSON.stringify({ title: 'الفجر يصنع أهله', body: MESSAGE });
  let sent = 0;
  for (const ep of Object.keys(db.subs)) {
    try { await webpush.sendNotification(db.subs[ep].sub, payload); sent++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) delete db.subs[ep]; }
  }
  persist();
  return sent;
}

app.post('/api/test-push', async (req, res) => {
  if (!isPin((req.body || {}).pin)) return res.status(403).json({ error: 'pin' });
  res.json({ sent: await sendAll() });
});

function nowIn() {
  const o = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ_NAME, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date()).forEach(p => { o[p.type] = p.value; });
  return o;
}
setInterval(() => {
  const t = nowIn(), day = `${t.year}-${t.month}-${t.day}`;
  if (Number(t.hour) % 24 === SEND_HOUR && Number(t.minute) < 5 && db.lastSent !== day) {
    db.lastSent = day; persist(); sendAll();
  }
}, 30000);

app.listen(PORT, () => console.log(`الفجر يصنع أهله شغّال على المنفذ ${PORT} (الإشعار ${SEND_HOUR}:00 بتوقيت ${TZ_NAME})`));
