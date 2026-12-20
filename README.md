# తెలుగు అలర్ట్ — Telugu Alert

Verified Andhra Pradesh, Telangana and central government **job, exam, result and
scholarship** notifications, in Telugu, with a deadline countdown and a reminder
channel that needs no signup.

Live: <https://telugu-alert.pbalachandra002.workers.dev>

## Why it exists

Aggregator sites are stale, duplicated and full of dead links. Every notification
here is opened on the official source first, then written in Telugu in three lines:

1. ఎవరు దరఖాస్తు చేయవచ్చు — who can apply
2. చివరి తేదీ — the last date
3. ఫీజు, పత్రాలు — fee and documents

The official link and the date it was verified sit on every card and detail page.
Nothing is added that has not been checked.

## Stack (free plan only)

- Cloudflare Worker, single file, no framework, no build step, no npm dependencies
- Cloudflare D1 for notifications and reminder bookkeeping
- Server-rendered HTML, one inline stylesheet, no images, no webfonts — built for a
  cheap phone on a slow connection
- Reminders: a live iCalendar feed (`/deadlines.ics`) with a two-day alarm on every
  deadline. Telegram is written as a second channel and switches on when
  `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` exist as Worker secrets.

## Routes

| Route | What it does |
| --- | --- |
| `/` | list, filter by `?cat=job\|exam\|result\|scholarship` and `?state=AP\|TS\|central` |
| `/n/<id>` | detail page |
| `/admin` | Google sign-in (one allowed account), add and edit notifications in Telugu |
| `/deadlines.ics` | calendar feed of every open deadline |
| `/api/notifications` | JSON of the same list |
| `/health` | liveness plus notification count |

## Deploy

```bash
ACC=<cloudflare account id> ./deploy.sh
```

`deploy.sh` creates the D1 database if it is missing, applies `schema.sql` and
`seed.sql`, uploads `worker.js` with its bindings, and sets the six-hourly cron.
Secrets: `SESSION_SECRET` is generated once into `.session_secret` (gitignored);
`GOOGLE_CLIENT_ID` and `ALLOWED_EMAIL` are plain Worker variables.

## Adding a notification

Use `/admin` (Telugu form, no deploy needed) or append a row to `seed.sql` and
re-run `deploy.sh`. Re-running never wipes admin edits: `schema.sql` is idempotent
and the seed only replaces rows with the same id.

## Reminders

- **Today, free, no signup:** subscribe to `/deadlines.ics` in Google Calendar
  (Other calendars → From URL). Every deadline becomes an all-day event with an
  alarm two days before.
- **Telegram, ready to switch on:** create a bot with @BotFather, then
  `wrangler secret put TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`. The cron calls
  `runReminders()`, which walks a channel registry and logs every send in
  `reminder_log` so nothing is sent twice in a day.
