# Running it in production

| Part | Where | How it is deployed |
| --- | --- | --- |
| Site | Vercel | by itself, on every push to `main` |
| API | Fly.io, app `oxyss-api` (`ams`) | `fly deploy` in `backend/` |
| Database | MongoDB Atlas (EU) | |

Secrets are set with `fly secrets set`; the API refuses to start when a required one is missing.
`backend/.env.example` lists them all.

## When something breaks

- `.github/workflows/uptime.yml` checks the API, its database and the site every hour. GitHub
  emails the repository owner when it fails. GitHub turns scheduled runs off after 60 days
  without a commit; switch them on again on the Actions page.
- Failed requests are one JSON line each in `fly logs -a oxyss-api`. The `request_id` is the one
  the visitor got in the `X-Request-ID` header. Addresses, query strings and bodies are not
  logged, because they can hold personal data.

## Old contact details

Run `appointments purge` regularly (see [cli.md](cli.md)). In production a scheduled Fly machine,
`purge-daily`, does it once a day. It is not part of the app's process group, so `fly deploy`
leaves it on the old image. After a deploy that changes the purge, point it at the new one:

```bash
fly machine list -a oxyss-api          # the image tag and the purge machine's id
fly machine update <purge-id> -a oxyss-api --image registry.fly.io/oxyss-api:<tag> --yes
```

The retention period (`CUSTOMER_DATA_RETENTION_DAYS`, default 365, minimum 30) must match the
salon's privacy policy.

## Past bookings

Confirmed bookings of earlier days become "completed" when staff first open the calendar on a new
day (`complete_past_days`); staff can still change a completed one to a no-show, and a
mistaken no-show back to completed. Bookings completed this way carry `auto_completed_at` in the
database.

Staff see how often a customer did not come, counted by phone number or email address over the
bookings whose contact details have not been purged yet. From the first time on, admins are offered
to block the customer's phone number and email address. A block ends by itself after 12 months
(`BLOCK_LIFETIME`), which must match the privacy policy. Taking a no-show back does
not lift the block; an admin does that in the staff panel.

## Emails

Booking emails go out through Gmail once `EMAIL_USERNAME`, `EMAIL_PASSWORD` (an app password) and
`EMAIL_FROM` are set. At most `EMAIL_DAILY_LIMIT` are sent a day (300, in `backend/fly.toml`), of
which `EMAIL_STAFF_RESERVE` are kept for changes made by staff. Past the limit the email is skipped
and the booking still succeeds.

## Google reviews

The home page shows the salon's Google reviews once `GOOGLE_API_KEY` and `GOOGLE_PLACE_ID` are
set. Without them the section is simply not shown.

1. In Google Cloud, create a project with billing and enable **Places API (New)**. The legacy
   Places API cannot be enabled on new projects, and the code no longer uses it.
2. Create an API key and restrict it to Places API (New). It is only used by the server, so it
   needs no website restriction.
3. Under Places API (New) → Quotas, cap the daily Place Details requests (for example at 30), and
   set a budget alert. Reviews are billed at the Enterprise + Atmosphere rate, with 1,000 free
   requests a month.
4. `fly secrets set GOOGLE_API_KEY=...` (and `GOOGLE_PLACE_ID`, if it is not set yet).

A result is kept for 6 hours per language in MongoDB (`reviews_cache`), so there are at most 4
requests a day per language, also when the machine stops and starts. If Google fails, the last
result is shown for up to 3 days.

## Good to know

- Public booking is limited to 10 a minute and 40 a day per address, counted in memory by each
  machine, so the count starts again when the machine has been asleep. Addresses are not stored,
  as the privacy policy says.
- Request bodies over 64 KB are refused (`backend/app/hardening.py`).
- Opening hours, the after-hours window, the 15-minute grid and how far ahead customers can book
  (60 days) are in `backend/app/services/schedule.py`. `frontend/src/lib/hours.ts` and
  `frontend/src/lib/dates.ts` repeat them for display and must match.
- Visitors always see current prices, but the HTML that search engines read is as old as the last
  deploy. Redeploy the site after changing prices.
- When the site moves to its own domain: update `CORS_ORIGINS`, `frontend/public/robots.txt`,
  `siteUrl` in `frontend/src/lib/shop.ts` and the address in `.github/workflows/uptime.yml`.
