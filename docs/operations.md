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

## Good to know

- Public booking is limited to 10 a minute and 50 an hour per address, counted in memory by each
  machine.
- Opening hours, the after-hours window, the 15-minute grid and how far ahead customers can book
  (60 days) are in `backend/app/services/schedule.py`. `frontend/src/lib/hours.ts` and
  `frontend/src/lib/dates.ts` repeat them for display and must match.
- Visitors always see current prices, but the HTML that search engines read is as old as the last
  deploy. Redeploy the site after changing prices.
- When the site moves to its own domain: update `CORS_ORIGINS`, `frontend/public/robots.txt`,
  `siteUrl` in `frontend/src/lib/shop.ts` and the address in `.github/workflows/uptime.yml`.
