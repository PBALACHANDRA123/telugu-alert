/**
 * తెలుగు అలర్ట్ — Telugu Alert
 * Verified AP / Telangana / central government job, exam, result and scholarship
 * notifications, in Telugu, with deadlines and reminders.
 *
 * Single-file Cloudflare Worker + D1. No dependencies, no build step.
 */

const CAT_TE = { job: 'ఉద్యోగాలు', exam: 'పరీక్షలు', result: 'ఫలితాలు', scholarship: 'స్కాలర్‌షిప్‌లు' };
const STATE_TE = { AP: 'ఆంధ్రప్రదేశ్', TS: 'తెలంగాణ', central: 'కేంద్రం' };
const MONTHS_TE = ['జనవరి', 'ఫిబ్రవరి', 'మార్చి', 'ఏప్రిల్', 'మే', 'జూన్', 'జూలై', 'ఆగస్టు', 'సెప్టెంబర్', 'అక్టోబర్', 'నవంబర్', 'డిసెంబర్'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ---------- small helpers ---------- */

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function dateTe(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_TE[m - 1]} ${y}`;
}
function dateEn(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_EN[m - 1]} ${y}`;
}
/** Category-aware chip text: an exam shows days to the exam, a result shows that it is out. */
function displayCd(n) {
  if (n.category === 'result' && !n.deadline) return { text: 'ఫలితం విడుదలైంది', cls: 'soon' };
  const nDays = daysLeft(n.deadline);
  if (n.category === 'exam' && n.deadline) {
    if (nDays === null) return { text: 'తేదీ ప్రకటించలేదు', cls: 'soon' };
    if (nDays < 0) return { text: 'పరీక్ష ముగిసింది', cls: 'past' };
    if (nDays === 0) return { text: 'పరీక్ష ఈరోజే', cls: 'urgent' };
    if (nDays === 1) return { text: 'పరీక్ష రేపే', cls: 'urgent' };
    return { text: `పరీక్షకు ఇంకా ${nDays} రోజులు`, cls: nDays <= 5 ? 'urgent' : 'soon' };
  }
  return countdownTe(n.deadline);
}
const deadlineLabel = (n) => (n.category === 'exam' ? 'పరీక్ష తేదీ' : 'చివరి తేదీ');

function daysLeft(iso) {
  if (!iso) return null;
  const end = Date.parse(iso + 'T23:59:59+05:30');
  if (Number.isNaN(end)) return null;
  return Math.floor((end - Date.now()) / 86400000);
}
function countdownTe(iso) {
  const n = daysLeft(iso);
  if (n === null) return { text: 'తేదీ ప్రకటించలేదు', cls: 'soon' };
  if (n < 0) return { text: 'గడువు ముగిసింది', cls: 'past' };
  if (n === 0) return { text: 'ఈరోజే చివరి రోజు', cls: 'urgent' };
  if (n === 1) return { text: 'రేపే చివరి రోజు', cls: 'urgent' };
  if (n <= 5) return { text: `ఇంకా ${n} రోజులు మాత్రమే`, cls: 'urgent' };
  return { text: `ఇంకా ${n} రోజులు`, cls: 'soon' };
}
const b64urlDecode = (s) => {
  const p = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(p + '==='.slice((p.length + 3) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
};
const b64urlEncode = (bytes) => btoa(String.fromCharCode(...bytes))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/* ---------- page shell ---------- */

const CSS = `
:root{--ink:#14110f;--muted:#5f5852;--line:#e6e0d8;--bg:#fbf9f6;--card:#fff;--accent:#9a3412;--accent-soft:#fdf0e7;--urgent:#b91c1c;--ok:#166534}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font-family:"Noto Sans Telugu","Nirmala UI","Gautami",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:17px;line-height:1.65}
a{color:var(--accent);text-decoration:none}
.wrap{max-width:640px;margin:0 auto;padding:0 16px 56px}
header{background:#fff;border-bottom:1px solid var(--line);padding:14px 0 12px;position:sticky;top:0;z-index:5}
header .wrap{padding-bottom:0;display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.brand{font-size:21px;font-weight:700;letter-spacing:-.2px}
.brand span{color:var(--accent)}
.tag{font-size:13px;color:var(--muted)}
.hero{padding:18px 0 6px}
.hero h1{font-size:19px;line-height:1.45;margin:0 0 6px;font-weight:700}
.hero p{margin:0;color:var(--muted);font-size:14.5px}
.filters{margin:14px 0 6px}
.frow{display:flex;flex-wrap:wrap;gap:8px;padding:4px 0}
.chip{flex:0 0 auto;border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:999px;padding:7px 14px;font-size:14.5px;font-family:inherit;white-space:nowrap}
.chip.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:15px 15px 13px;margin:12px 0}
.card h2{font-size:17.5px;line-height:1.45;margin:6px 0 2px;font-weight:700}
.card h2 a{color:var(--ink)}
.meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12.5px;color:var(--muted)}
.badge{background:var(--accent-soft);color:var(--accent);border-radius:6px;padding:2px 8px;font-weight:600}
.badge.state{background:#eef2ff;color:#3730a3}
.org{font-size:14px;color:var(--muted);margin:0 0 8px}
.lines{list-style:none;margin:8px 0 0;padding:0}
.lines li{position:relative;padding-left:18px;margin:0 0 6px;font-size:15.5px}
.lines li::before{content:"";position:absolute;left:2px;top:.62em;width:6px;height:6px;border-radius:50%;background:var(--accent);opacity:.55}
.deadline{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;border-top:1px dashed var(--line);margin-top:11px;padding-top:10px}
.dl{font-size:14px;color:var(--muted)}
.dl b{color:var(--ink);font-weight:600}
.cd{font-size:13.5px;font-weight:700;border-radius:999px;padding:3px 11px}
.cd.urgent{background:#fee2e2;color:var(--urgent)}
.cd.soon{background:#fef3c7;color:#92400e}
.cd.past{background:#eee;color:#666}
.src{font-size:13.5px;color:var(--muted);margin-top:8px}
.posts{font-size:14px;color:var(--ink);margin:0 0 6px}
.posts b{font-weight:700}
.btn{display:inline-block;background:var(--ink);color:#fff;border-radius:10px;padding:11px 16px;font-size:15px;font-weight:600;border:0;font-family:inherit}
.btn.ghost{background:#fff;color:var(--ink);border:1px solid var(--line)}
.note{background:#fff;border:1px solid var(--line);border-radius:12px;padding:13px 14px;margin:16px 0;font-size:14px;color:var(--muted)}
.note b{color:var(--ink)}
footer{margin-top:26px;padding-top:14px;border-top:1px solid var(--line);font-size:13px;color:var(--muted)}
.empty{background:#fff;border:1px dashed var(--line);border-radius:12px;padding:26px 16px;text-align:center;color:var(--muted);font-size:15px}
.detail h1{font-size:21px;line-height:1.45;margin:10px 0 4px}
.sect{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px;margin:12px 0}
.sect h3{margin:0 0 6px;font-size:13px;letter-spacing:.02em;color:var(--muted);font-weight:600}
.sect p{margin:0;font-size:16px}
.row{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
input,select,textarea{font-family:inherit;font-size:16px;width:100%;padding:10px 11px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink)}
label{display:block;font-size:13.5px;color:var(--muted);margin:12px 0 4px;font-weight:600}
.f2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
table{width:100%;border-collapse:collapse;font-size:14px}
td,th{text-align:left;padding:9px 6px;border-bottom:1px solid var(--line);vertical-align:top}
.adminbar{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:14px 0}
`;

function page({ title, body, head = '' }) {
  return `<!doctype html><html lang="te"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="ఏపీ, తెలంగాణ, కేంద్ర ప్రభుత్వ ఉద్యోగ, పరీక్ష, ఫలిత, స్కాలర్‌షిప్ నోటిఫికేషన్లు — అధికారిక మూలం నుంచి ధృవీకరించిన తెలుగు సమాచారం.">
<meta name="theme-color" content="#ffffff">
<style>${CSS}</style>${head}</head><body>
<header><div class="wrap"><a class="brand" href="/">తెలుగు <span>అలర్ట్</span></a><span class="tag">ధృవీకరించినవి</span></div></header>
<div class="wrap">${body}</div>
<footer class="wrap">
  <p><b>తెలుగు అలర్ట్</b> — ప్రతి నోటిఫికేషన్ అధికారిక వెబ్‌సైట్‌లో చూసి ధృవీకరించి పెడతాము. ఏదైనా తేడా కనిపిస్తే అధికారిక నోటిఫికేషన్‌దే అంతిమం.</p>
  <p><a href="/deadlines.ics">గడువుల క్యాలెండర్</a> · <a href="/admin">అడ్మిన్</a></p>
</footer></body></html>`;
}

function card(n, opts = {}) {
  const cd = displayCd(n);
  const lines = [n.line1_te, n.line2_te, n.line3_te].filter(Boolean);
  return `<article class="card">
  <div class="meta"><span class="badge">${esc(CAT_TE[n.category] || n.category)}</span><span class="badge state">${esc(STATE_TE[n.state] || n.state)}</span>${n.status === 'upcoming' ? '<span class="badge state">రాబోతోంది</span>' : ''}</div>
  <h2><a href="/n/${encodeURIComponent(n.id)}">${esc(n.title_te)}</a></h2>
  <p class="org">${esc(n.org)}${n.notice_no ? ' · ' + esc(n.notice_no) : ''}</p>
  ${n.posts ? `<p class="posts">పోస్టులు: <b>${Number(n.posts).toLocaleString('en-IN')}</b></p>` : ''}
  <ul class="lines">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
  <div class="deadline">
    <span class="dl">${n.deadline ? `${deadlineLabel(n)}: <b>${esc(dateTe(n.deadline))}</b>` : (n.category === 'result' ? 'ఫలితం విడుదలైంది' : 'తేదీ ఇంకా ప్రకటించలేదు')}</span>
    <span class="cd ${cd.cls}">${esc(cd.text)}</span>
  </div>
  <p class="src">మూలం: <a href="${esc(n.source_url)}" rel="nofollow noopener" target="_blank">${esc(n.source_name)}</a> · ధృవీకరణ ${esc(dateEn(n.verified_on))}</p>
  </article>`;
}

/* ---------- auth ---------- */

let jwksCache = { at: 0, keys: [] };
async function googleKeys() {
  if (Date.now() - jwksCache.at < 3600000 && jwksCache.keys.length) return jwksCache.keys;
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs', { cf: { cacheTtl: 3600 } });
  const j = await r.json();
  jwksCache = { at: Date.now(), keys: j.keys || [] };
  return jwksCache.keys;
}

async function verifyGoogleIdToken(token, env) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('bad token');
  const header = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0])));
  const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1])));
  if (header.alg !== 'RS256') throw new Error('bad alg');
  const keys = await googleKeys();
  const jwk = keys.find((k) => k.kid === header.kid) || keys[0];
  if (!jwk) throw new Error('no key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlDecode(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) throw new Error('bad signature');
  const now = Math.floor(Date.now() / 1000);
  if (!(payload.exp > now)) throw new Error('expired');
  if (payload.aud !== env.GOOGLE_CLIENT_ID) throw new Error('bad audience');
  if (payload.email_verified !== true && payload.email_verified !== 'true') throw new Error('email unverified');
  if ((payload.email || '').toLowerCase() !== String(env.ALLOWED_EMAIL || '').toLowerCase()) throw new Error('not allowed');
  return payload;
}

async function hmac(env, msg) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64urlEncode(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg))));
}
async function makeSession(env, email) {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 30;
  const body = `${email}|${exp}`;
  return `${b64urlEncode(new TextEncoder().encode(body))}.${await hmac(env, body)}`;
}
async function readSession(env, cookieHeader) {
  const m = /(?:^|;\s*)ta_sess=([^;]+)/.exec(cookieHeader || '');
  if (!m) return null;
  const [bodyB64, sig] = m[1].split('.');
  if (!bodyB64 || !sig) return null;
  let body;
  try { body = new TextDecoder().decode(b64urlDecode(bodyB64)); } catch { return null; }
  if (await hmac(env, body) !== sig) return null;
  const [email, exp] = body.split('|');
  if (Number(exp) < Date.now()) return null;
  if (email.toLowerCase() !== String(env.ALLOWED_EMAIL || '').toLowerCase()) return null;
  return { email };
}

/* ---------- queries ---------- */

async function listNotifications(env, { cat, state, limit = 200 } = {}) {
  const where = [];
  const args = [];
  if (cat && CAT_TE[cat]) { where.push('category = ?'); args.push(cat); }
  if (state && STATE_TE[state]) { where.push('state = ?'); args.push(state); }
  where.push("status != 'closed'");
  const sql = `SELECT * FROM notifications WHERE ${where.join(' AND ')}
    ORDER BY (deadline IS NULL), deadline ASC, created_at DESC LIMIT ?`;
  args.push(limit);
  const { results } = await env.DB.prepare(sql).bind(...args).all();
  return results || [];
}

async function getNotification(env, id) {
  return await env.DB.prepare('SELECT * FROM notifications WHERE id = ?').bind(id).first();
}

/* ---------- pages ---------- */

function filterBar(activeCat, activeState) {
  const catChip = (key, label) => {
    const on = (activeCat || '') === key;
    const q = new URLSearchParams();
    if (key) q.set('cat', key);
    if (activeState) q.set('state', activeState);
    return `<a class="chip${on ? ' on' : ''}" href="/${q.toString() ? '?' + q.toString() : ''}">${esc(label)}</a>`;
  };
  const stateChip = (key, label) => {
    const on = (activeState || '') === key;
    const q = new URLSearchParams();
    if (activeCat) q.set('cat', activeCat);
    if (key) q.set('state', key);
    return `<a class="chip${on ? ' on' : ''}" href="/${q.toString() ? '?' + q.toString() : ''}">${esc(label)}</a>`;
  };
  return `<div class="filters">
    <div class="frow">${catChip('', 'అన్నీ')}${catChip('job', 'ఉద్యోగాలు')}${catChip('exam', 'పరీక్షలు')}${catChip('result', 'ఫలితాలు')}${catChip('scholarship', 'స్కాలర్‌షిప్‌లు')}</div>
    <div class="frow">${stateChip('', 'అన్ని రాష్ట్రాలు')}${stateChip('AP', 'ఆంధ్రప్రదేశ్')}${stateChip('TS', 'తెలంగాణ')}${stateChip('central', 'కేంద్రం')}</div>
  </div>`;
}

async function renderList(env, url) {
  const cat = url.searchParams.get('cat') || '';
  const state = url.searchParams.get('state') || '';
  const rows = await listNotifications(env, { cat, state });
  const items = rows.map((n) => card(n)).join('');
  const body = `
  <section class="hero">
    <h1>ఏపీ, తెలంగాణ, కేంద్ర ప్రభుత్వ ఉద్యోగ, పరీక్ష, ఫలిత, స్కాలర్‌షిప్ నోటిఫికేషన్లు</h1>
    <p>ప్రతి నోటిఫికేషన్ అధికారిక వెబ్‌సైట్‌లో చూసి ధృవీకరించాకే ఇక్కడ పెడతాము. మూడు లైన్లలో తెలుగులో వివరాలు, గడువు కౌంట్‌డౌన్, అధికారిక లింక్.</p>
  </section>
  ${filterBar(cat, state)}
  ${items || '<p class="empty">ఈ ఫిల్టర్‌కు ఇప్పుడు నోటిఫికేషన్లు లేవు.</p>'}
  <div class="note"><b>గడువు మర్చిపోకుండా:</b> <a href="/deadlines.ics">గడువుల క్యాలెండర్</a> తెరిచి, మీ Google క్యాలెండర్‌లో సబ్‌స్క్రైబ్ చేయండి. ప్రతి గడువుకు రెండు రోజుల ముందు ఫోన్‌లో రిమైండర్ వస్తుంది.</div>`;
  return page({ title: 'తెలుగు అలర్ట్ — ఉద్యోగ, పరీక్ష, ఫలిత, స్కాలర్‌షిప్ నోటిఫికేషన్లు', body });
}

async function renderDetail(env, id) {
  const n = await getNotification(env, id);
  if (!n) return null;
  const cd = displayCd(n);
  const body = `
  <article class="detail">
    <div class="meta"><span class="badge">${esc(CAT_TE[n.category] || n.category)}</span><span class="badge state">${esc(STATE_TE[n.state] || n.state)}</span>${n.status === 'upcoming' ? '<span class="badge state">రాబోతోంది</span>' : ''}</div>
    <h1>${esc(n.title_te)}</h1>
    <p class="org">${esc(n.org)}${n.notice_no ? ' · ' + esc(n.notice_no) : ''}</p>
    ${n.posts ? `<p class="posts">పోస్టుల సంఖ్య: <b>${Number(n.posts).toLocaleString('en-IN')}</b></p>` : ''}
    <div class="deadline"><span class="dl">${n.deadline ? `${deadlineLabel(n)}: <b>${esc(dateTe(n.deadline))}</b>` : (n.category === 'result' ? 'ఫలితం విడుదలైంది' : 'తేదీ ఇంకా ప్రకటించలేదు')}</span><span class="cd ${cd.cls}">${esc(cd.text)}</span></div>
    <div class="sect"><h3>ఎవరు దరఖాస్తు చేయవచ్చు</h3><p>${esc(n.line1_te)}</p></div>
    <div class="sect"><h3>గడువు వివరాలు</h3><p>${esc(n.line2_te)}</p></div>
    <div class="sect"><h3>ఫీజు, పత్రాలు</h3><p>${esc(n.line3_te)}</p></div>
    <div class="sect"><h3>అధికారిక మూలం</h3>
      <p><a href="${esc(n.source_url)}" rel="nofollow noopener" target="_blank">${esc(n.source_name)}</a></p>
      <p class="src">చివరిగా ధృవీకరించిన తేదీ: ${esc(dateEn(n.verified_on))}. దరఖాస్తు చేసే ముందు అధికారిక నోటిఫికేషన్ చదవండి.</p>
    </div>
    <div class="row">
      <a class="btn" href="${esc(n.source_url)}" rel="nofollow noopener" target="_blank">అధికారిక నోటిఫికేషన్ చూడండి</a>
      <a class="btn ghost" href="/deadlines.ics">గడువుల క్యాలెండర్</a>
    </div>
    <p class="src" style="margin-top:16px"><a href="/">← అన్ని నోటిఫికేషన్లు</a></p>
  </article>`;
  return page({ title: `${n.title_te} — తెలుగు అలర్ట్`, body });
}

async function renderAdmin(env, session, url) {
  const rows = await listNotifications(env, { limit: 300 });
  const editId = url.searchParams.get('edit');
  const editing = editId ? await getNotification(env, editId) : null;
  const v = editing || {};
  const opt = (val, cur) => (val === cur ? ' selected' : '');
  const form = `
  <h1 style="font-size:19px">${editing ? 'నోటిఫికేషన్ మార్చండి' : 'కొత్త నోటిఫికేషన్'}</h1>
  <form method="post" action="/admin/save">
    <input type="hidden" name="orig_id" value="${esc(v.id || '')}">
    <label>ID (ఆంగ్ల అక్షరాలు, ఖాళీ లేకుండా)</label>
    <input name="id" required value="${esc(v.id || '')}" placeholder="ap-police-constable-2026">
    <label>శీర్షిక (తెలుగు)</label>
    <input name="title_te" required value="${esc(v.title_te || '')}">
    <div class="f2">
      <div><label>విభాగం</label><select name="category">
        <option value="job"${opt('job', v.category)}>ఉద్యోగాలు</option>
        <option value="exam"${opt('exam', v.category)}>పరీక్షలు</option>
        <option value="result"${opt('result', v.category)}>ఫలితాలు</option>
        <option value="scholarship"${opt('scholarship', v.category)}>స్కాలర్‌షిప్‌లు</option>
      </select></div>
      <div><label>రాష్ట్రం</label><select name="state">
        <option value="AP"${opt('AP', v.state)}>ఆంధ్రప్రదేశ్</option>
        <option value="TS"${opt('TS', v.state)}>తెలంగాణ</option>
        <option value="central"${opt('central', v.state)}>కేంద్రం</option>
      </select></div>
    </div>
    <label>సంస్థ</label><input name="org" required value="${esc(v.org || '')}">
    <div class="f2">
      <div><label>పోస్టుల సంఖ్య (తెలియకపోతే ఖాళీ)</label><input name="posts" inputmode="numeric" value="${v.posts == null ? '' : esc(v.posts)}"></div>
      <div><label>చివరి తేదీ</label><input name="deadline" type="date" value="${esc(v.deadline || '')}"></div>
    </div>
    <label>లైన్ 1 — ఎవరు దరఖాస్తు చేయవచ్చు</label><textarea name="line1_te" rows="2" required>${esc(v.line1_te || '')}</textarea>
    <label>లైన్ 2 — చివరి తేదీ</label><textarea name="line2_te" rows="2" required>${esc(v.line2_te || '')}</textarea>
    <label>లైన్ 3 — ఫీజు, పత్రాలు</label><textarea name="line3_te" rows="2" required>${esc(v.line3_te || '')}</textarea>
    <div class="f2">
      <div><label>స్థితి</label><select name="status">
        <option value="open"${opt('open', v.status)}>ఓపెన్</option>
        <option value="upcoming"${opt('upcoming', v.status)}>రాబోతోంది</option>
        <option value="closed"${opt('closed', v.status)}>ముగిసింది</option>
      </select></div>
      <div><label>నోటిఫికేషన్ నంబర్</label><input name="notice_no" value="${esc(v.notice_no || '')}"></div>
    </div>
    <label>అధికారిక మూలం పేరు</label><input name="source_name" required value="${esc(v.source_name || '')}" placeholder="SLPRB AP">
    <label>అధికారిక లింక్</label><input name="source_url" type="url" required value="${esc(v.source_url || '')}" placeholder="https://...">
    <label>ధృవీకరించిన తేదీ</label><input name="verified_on" type="date" value="${esc(v.verified_on || new Date().toISOString().slice(0, 10))}">
    <div class="row"><button class="btn" type="submit">సేవ్ చేయండి</button>${editing ? `<a class="btn ghost" href="/admin">రద్దు</a>` : ''}</div>
  </form>`;

  const table = rows.map((n) => `<tr>
    <td><a href="/admin?edit=${encodeURIComponent(n.id)}">${esc(n.title_te)}</a><br><span class="src">${esc(CAT_TE[n.category])} · ${esc(STATE_TE[n.state])} · ${esc(n.status)}</span></td>
    <td style="white-space:nowrap">${esc(n.deadline || '—')}</td>
  </tr>`).join('');

  const body = `
  <div class="adminbar"><h1 style="font-size:19px;margin:0">అడ్మిన్</h1><a class="btn ghost" href="/logout">లాగ్ అవుట్</a></div>
  <p class="src">లాగిన్: ${esc(session.email)} · మొత్తం ${rows.length} నోటిఫికేషన్లు</p>
  ${form}
  <h2 style="font-size:17px;margin-top:28px">ఉన్నవి</h2>
  <table><tbody>${table}</tbody></table>`;
  return page({ title: 'అడ్మిన్ — తెలుగు అలర్ట్', body });
}

function renderLogin(env) {
  if (env.GOOGLE_LOGIN_ENABLED !== 'true') {
    const body = `
    <div style="padding:40px 0 10px">
      <h1 style="font-size:19px">అడ్మిన్ లాగిన్</h1>
      <div class="note">Google లాగిన్ ఇంకా ఆన్ లో లేదు. ఈ యాప్ అడ్రస్‌ను Google OAuth క్లయింట్‌లో ఆథరైజ్ చేసిన తర్వాతే లాగిన్ పని చేస్తుంది. అప్పటివరకు నోటిఫికేషన్లు మార్చాలంటే <code>seed.sql</code> లో చేర్చి మళ్లీ డిప్లాయ్ చేయాలి.</div>
      <p class="src"><a href="/">← మొదటి పేజీ</a></p>
    </div>`;
    return page({ title: 'అడ్మిన్ — తెలుగు అలర్ట్', body });
  }
  const body = `
  <div style="padding:40px 0 10px;text-align:center">
    <h1 style="font-size:19px">అడ్మిన్ లాగిన్</h1>
    <p class="src">${esc(env.ALLOWED_EMAIL || '')} ఖాతాతో మాత్రమే.</p>
    <div id="g"></div>
    <p id="msg" class="src"></p>
  </div>
  <script src="https://accounts.google.com/gsi/client" async defer></script>
  <script>
  window.addEventListener('load', function () {
    function boot() {
      if (!window.google || !google.accounts) return setTimeout(boot, 150);
      google.accounts.id.initialize({ client_id: ${JSON.stringify(env.GOOGLE_CLIENT_ID || '')}, callback: async function (res) {
        var r = await fetch('/api/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential: res.credential }) });
        if (r.ok) { location.href = '/admin'; } else { document.getElementById('msg').textContent = 'లాగిన్ కాలేదు: ' + (await r.text()); }
      }});
      google.accounts.id.renderButton(document.getElementById('g'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'en' });
    }
    boot();
  });
  </script>`;
  return page({ title: 'అడ్మిన్ లాగిన్ — తెలుగు అలర్ట్', body });
}

/* ---------- reminders ---------- */

function icsEscape(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

async function renderIcs(env) {
  const rows = await listNotifications(env, { limit: 300 });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const events = rows.filter((n) => n.deadline).map((n) => {
    const d = n.deadline.replace(/-/g, '');
    const next = new Date(Date.parse(n.deadline + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10).replace(/-/g, '');
    const summary = `గడువు: ${n.title_te}`;
    const desc = `${n.org}${n.posts ? ` · ${n.posts} పోస్టులు` : ''}\\n${n.line2_te}\\nఅధికారిక లింక్: ${n.source_url}`;
    return ['BEGIN:VEVENT',
      `UID:${n.id}@telugu-alert`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d}`,
      `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${icsEscape(summary)}`,
      `DESCRIPTION:${icsEscape(desc)}`,
      `URL:${n.source_url}`,
      'BEGIN:VALARM', 'TRIGGER:-P2D', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(summary)}`, 'END:VALARM',
      'END:VEVENT'].join('\r\n');
  }).join('\r\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Telugu Alert//TE', 'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH', 'X-WR-CALNAME:తెలుగు అలర్ట్ — గడువులు', 'X-WR-TIMEZONE:Asia/Kolkata',
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H', events, 'END:VCALENDAR'].join('\r\n');
  return new Response(ics, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'public, max-age=1800' } });
}

/** Channels are swappable: each takes (env, notification, days) and returns true when sent. */
const CHANNELS = {
  telegram: {
    enabled: (env) => Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID),
    async send(env, n, days) {
      const text = `⏰ గడువు దగ్గరపడింది (${days === 0 ? 'ఈరోజే' : days + ' రోజులు'})\n\n*${n.title_te}*\n${n.org}${n.posts ? ` · ${n.posts} పోస్టులు` : ''}\n\n${n.line2_te}\n\n${n.source_url}`;
      const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, parse_mode: 'Markdown', disable_web_page_preview: false }),
      });
      return r.ok;
    },
  },
};

async function runReminders(env) {
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const { results } = await env.DB.prepare(
    `SELECT * FROM notifications WHERE status != 'closed' AND deadline IS NOT NULL
     AND deadline >= date(?) AND deadline <= date(?, '+3 day')`
  ).bind(today, today).all();
  const sent = [];
  for (const n of results || []) {
    const days = daysLeft(n.deadline);
    if (days === null || days > 3 || days < 0) continue;
    for (const [name, ch] of Object.entries(CHANNELS)) {
      if (!ch.enabled(env)) continue;
      const log = await env.DB.prepare('INSERT OR IGNORE INTO reminder_log (notification_id, channel, day) VALUES (?,?,?)')
        .bind(n.id, name, today).run();
      if (!log.meta || !log.meta.changes) continue; // already sent today
      try {
        const ok = await ch.send(env, n, days);
        sent.push({ id: n.id, channel: name, ok });
      } catch (e) {
        sent.push({ id: n.id, channel: name, ok: false, error: String(e) });
      }
    }
  }
  return sent;
}

/* ---------- router ---------- */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/health') {
      try {
        const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM notifications').first();
        return Response.json({ ok: true, notifications: row.n, at: new Date().toISOString() });
      } catch (e) {
        return Response.json({ ok: false, error: String(e) }, { status: 500 });
      }
    }

    if (path === '/api/notifications') {
      const rows = await listNotifications(env, { cat: url.searchParams.get('cat') || '', state: url.searchParams.get('state') || '' });
      return Response.json({ count: rows.length, notifications: rows }, { headers: { 'cache-control': 'public, max-age=300' } });
    }

    if (path === '/api/reminders/run' && request.method === 'POST') {
      const key = request.headers.get('x-cron-key') || '';
      if (!env.CRON_KEY || key !== env.CRON_KEY) return new Response('unauthorized', { status: 401 });
      const sent = await runReminders(env);
      return Response.json({ ok: true, sent });
    }

    if (path === '/deadlines.ics') return renderIcs(env);

    if (path === '/api/session' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return new Response('bad json', { status: 400 }); }
      try {
        const payload = await verifyGoogleIdToken(body.credential, env);
        const cookie = await makeSession(env, payload.email);
        return new Response('ok', {
          headers: {
            'set-cookie': `ta_sess=${cookie}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`,
            'content-type': 'text/plain',
          },
        });
      } catch (e) {
        return new Response(String(e.message || e), { status: 401 });
      }
    }

    if (path === '/logout') {
      return new Response('', { status: 302, headers: { location: '/', 'set-cookie': 'ta_sess=; Path=/; Max-Age=0' } });
    }

    const session = await readSession(env, request.headers.get('cookie'));

    if (path === '/admin') {
      if (!session) return new Response(renderLogin(env), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      return new Response(await renderAdmin(env, session, url), { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }

    if (path === '/admin/save' && request.method === 'POST') {
      if (!session) return new Response('unauthorized', { status: 401 });
      const f = await request.formData();
      const get = (k) => String(f.get(k) || '').trim();
      const id = get('id').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
      if (!id) return new Response('id required', { status: 400 });
      const posts = get('posts') ? Number(get('posts')) : null;
      const vals = [
        get('title_te'), get('org'), get('category'), get('state'),
        Number.isFinite(posts) && posts > 0 ? posts : null,
        get('line1_te'), get('line2_te'), get('line3_te'),
        get('deadline') || null, get('status') || 'open', get('notice_no') || null,
        get('source_name'), get('source_url'), get('verified_on') || new Date().toISOString().slice(0, 10),
      ];
      const origId = get('orig_id') || id;
      if (origId !== id) await env.DB.prepare('DELETE FROM notifications WHERE id = ?').bind(origId).run();
      await env.DB.prepare(`INSERT INTO notifications
        (id,title_te,org,category,state,posts,line1_te,line2_te,line3_te,deadline,status,notice_no,source_name,source_url,verified_on,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))
        ON CONFLICT(id) DO UPDATE SET
          title_te=excluded.title_te, org=excluded.org, category=excluded.category, state=excluded.state,
          posts=excluded.posts, line1_te=excluded.line1_te, line2_te=excluded.line2_te, line3_te=excluded.line3_te,
          deadline=excluded.deadline, status=excluded.status, notice_no=excluded.notice_no,
          source_name=excluded.source_name, source_url=excluded.source_url, verified_on=excluded.verified_on,
          updated_at=datetime('now')`).bind(id, ...vals).run();
      return new Response('', { status: 302, headers: { location: '/admin?saved=' + encodeURIComponent(id) } });
    }

    if (path.startsWith('/n/')) {
      const html = await renderDetail(env, decodeURIComponent(path.slice(3)));
      if (!html) return new Response(page({ title: 'కనబడలేదు', body: '<p class="empty">ఈ నోటిఫికేషన్ కనబడలేదు. <a href="/">అన్నీ చూడండి</a></p>' }), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
      return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600' } });
    }

    if (path === '/' || path === '') {
      return new Response(await renderList(env, url), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
    }

    return new Response(page({ title: 'కనబడలేదు', body: '<p class="empty">పేజీ కనబడలేదు. <a href="/">మొదటి పేజీ</a></p>' }), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(runReminders(env));
  },
};
