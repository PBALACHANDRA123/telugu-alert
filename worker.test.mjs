import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import worker from './worker.js';

function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  db.exec(schema);
  db.exec(schema);
  const insert = db.prepare(`INSERT INTO notifications
    (id,title_te,org,category,state,line1_te,line2_te,line3_te,deadline,status,source_name,source_url,verified_on)
    VALUES (?,?,'Sample',?,?,'అర్హత','వివరాలు','పత్రాలు',?,?,'Bulletin','https://example.org/notice','2027-01-01')`);
  insert.run('ap', 'ఉద్యోగం & అవకాశం', 'job', 'AP', '2027-01-31', 'open');
  insert.run('exam', 'పరీక్ష, తేదీ', 'exam', 'TS', '2027-02-01', 'upcoming');
  insert.run('closed', 'Closed example', 'job', 'AP', '2027-01-31', 'closed');
  insert.run('result', 'ఫలితం', 'result', 'central', null, 'open');
  const DB = {prepare(sql) {
    const stmt = db.prepare(sql);
    const query = (...args) => ({
      all: async () => ({results: stmt.all(...args)}),
      first: async () => stmt.get(...args) ?? null,
      run: async () => ({meta: {changes: stmt.run(...args).changes}})
    });
    return {...query(), bind: query};
  }};
  return path => worker.fetch(new Request('https://example.org' + path), {DB}, {});
}

test('state and category filters combine and closed entries stay out of the feed', async t => {
  const get = fixture(t);
  const rows = await (await get('/api/notifications')).json();
  assert.deepEqual(rows.notifications.map(row => row.id), ['ap','exam','result']);
  assert.equal((await (await get('/api/notifications?state=AP&cat=job')).json()).count, 1);
  assert.equal((await (await get('/api/notifications?state=TS&cat=job')).json()).count, 0);
});

test('rollover occurs at midnight in India, including the last millisecond', async t => {
  const get = fixture(t);
  const clock = t.mock.method(Date, 'now', () => Date.parse('2027-01-31T18:29:59.999Z'));
  const page = await (await get('/')).text();
  assert.match(page, /ఈరోజే చివరి రోజు/);
  assert.match(page, /పరీక్ష రేపే/);
  assert.match(page, /ఫలితం విడుదలైంది/);
  clock.mock.mockImplementation(() => Date.parse('2027-01-31T18:30:00Z'));
  assert.match(await (await get('/n/ap')).text(), /గడువు ముగిసింది/);
  assert.match(await (await get('/n/exam')).text(), /పరీక్ష ఈరోజే/);
});

test('iCalendar includes an exclusive month-end date, escaped titles and a two-day alarm', async t => {
  const get = fixture(t);
  const response = await get('/deadlines.ics');
  assert.match(response.headers.get('content-type'), /text\/calendar/);
  const text = await response.text();
  assert.equal(text.split('BEGIN:VEVENT').length - 1, 2);
  assert.ok(text.includes('DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201'));
  assert.ok(text.includes('పరీక్ష\\, తేదీ'));
  assert.equal(text.split('TRIGGER:-P2D').length - 1, 2);
  assert.doesNotMatch(text, /UID:(closed|result)@/);
});

test('detail view escapes display text and links to the source', async t => {
  const get = fixture(t);
  const text = await (await get('/n/ap')).text();
  assert.match(text, /ఉద్యోగం &amp; అవకాశం/);
  assert.ok(text.includes('href="https://example.org/notice"'));
  assert.equal((await get('/n/missing')).status, 404);
});

test('manifest icons are actual local PNG responses', async t => {
  const get = fixture(t);
  const manifest = await (await get('/manifest.webmanifest')).json();
  assert.equal(manifest.lang, 'te');
  assert.ok(manifest.icons.length >= 2);
  for (const icon of manifest.icons) {
    const response = await get(icon.src);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/png');
    const image = new Uint8Array(await response.arrayBuffer());
    assert.deepEqual([...image.slice(0, 8)], [137,80,78,71,13,10,26,10]);
  }
});

test('health counts rows and unknown pages return 404', async t => {
  const get = fixture(t);
  assert.equal((await (await get('/health')).json()).notifications, 4);
  assert.equal((await get('/missing')).status, 404);
});
