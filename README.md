# Oxyss

Website and booking system for a hair salon in Crasna, Romania.

**[Live site](https://oxyss-style.vercel.app/en)** · **[Try the staff panel](https://oxyss-style.vercel.app/demo)** (made-up data, no sign-in, nothing is sent to the server)

Customers pick a stylist, one or more services and a free time, in Romanian, Hungarian or
English, without a phone call. The stylists run their day from a calendar where a booking is
moved by dragging it, on a computer or a phone. It is a new version, written from scratch, of
the salon's earlier site.

![The home page: the logo over a photo of the salon, with the address and opening hours](docs/images/home.jpg)

| The staff calendar | Booking on a phone |
| --- | --- |
| ![Dragging a booking to another stylist: a taken time is refused, a free one is accepted](docs/images/move.gif) | <img src="docs/images/booking-phone.png" width="240" alt="Choosing a day and a time"> |

## How it fits together

```mermaid
flowchart LR
  customer([Customer]) --> site
  staff([Stylist]) --> site
  site["React site<br/>Vercel"] -->|JSON over HTTPS| api["FastAPI<br/>Fly.io, Amsterdam"]
  api --> db[("MongoDB<br/>Atlas, EU")]
  api -->|booking emails| mail[Gmail SMTP]
  google["Google Places"] -->|reviews, kept 6 hours| api
  build["Build on Vercel"] -->|reads services and prices| api
  build -->|finished HTML in 3 languages| site
  purge["Daily job"] -->|erases old contact details| db
```

| Part | Built with |
| --- | --- |
| Frontend | React 19, Vite, Tailwind CSS 4, React Router, i18next. TypeScript for the API calls, the booking page and the demo; the rest is still JavaScript. |
| Backend | Python 3.13, FastAPI, Pydantic 2, the async PyMongo driver |
| Tests | pytest against a real MongoDB, Vitest, Playwright for the whole application together |

## What it does

**For customers:** booking with one or more services, a confirmation email with a calendar event,
and the salon's Google reviews on the home page.

**For the stylists:**

- A day and week calendar, coloured by men, women and children, with past and current bookings marked
  and breaks in red.
- Bookings taken by phone or at the desk, for oneself or for a colleague. Changing or cancelling a
  booking stays with the stylist it belongs to and the admins.
- The day at a glance: bookings, free time and expected takings.
- Bookings of earlier days complete themselves. A customer who did not come can be marked, and a
  mistake taken back. Other bookings of that customer then open with a warning.
- Admins edit stylists, services, prices and closed days, and can block a phone number or email
  address from booking online.

## The hard parts

**Two people must not get the same time.** A unique index on stylist and start time stops two
bookings at 10:00, but not one at 10:00 and one at 10:15 that overlap. So the check and the
insert run under a [short lock per stylist and day](backend/app/services/locks.py), kept in
MongoDB because the API may run on several machines. The
[race test](backend/tests/test_appointments.py) starts five overlapping bookings at once and
expects one winner. A second test runs the same race with the lock taken out and has to fail;
if it ever passes, the race test has stopped proving anything.

**Dragging bookings, with a finger too.** On a touch screen the same movement can mean scrolling
or moving a booking. Holding still for a moment picks the booking up, and from then on the page
stops scrolling under it
([useTimelineDrag](frontend/src/pages/staff/appointments/timeline/useTimelineDrag.js)). While it
moves, the [rules](frontend/src/lib/moveRules.js) show where it may land, and why not elsewhere.
The server checks everything again. The request also says where the booking was last seen, so two
people moving the same one get a conflict instead of overwriting each other.

**Personal data has to go away.** Contact details are never part of a public answer. A daily job
erases them from old appointments, and a customer can ask for it at any time: their
[appointments are anonymized](backend/app/services/customer_data.py), upcoming ones are cancelled,
and the emails about them can be removed from the salon's mailbox as well. Prices and times stay,
so the statistics survive. A block on a phone number or email address ends by itself after a year.

**Readable without JavaScript.** Search engines and AI assistants often do not run scripts. The
build asks the live API for the services and writes
[every public page as finished HTML](frontend/scripts/prerender.js), in three languages, each
with its own address and structured data. The browser then takes over that HTML without drawing
it again, and fetches the current prices.

**A demo that cannot leak.** [`/demo`](https://oxyss-style.vercel.app/demo) is the real site with
the network layer swapped out: a [small server in the browser](frontend/src/demo/server.ts)
answers over made-up people. Every visitor has their own copy, and no request reaches the real
API.

## Quality

- Every push to `main` and every pull request runs the linters, the type checks, the backend tests
  against MongoDB, the frontend tests and four browser tests. One of those has two customers
  confirm the same time at the same moment.
- API types in the frontend are generated from the backend. Rename a field in Python without
  updating the site, and CI fails.
- Failed requests are logged as JSON with an id that the visitor also receives. An hourly check
  asks the live API, its database and the site whether they still work.
- No secrets or default accounts in the code. Sign-in and booking are rate limited, tokens are
  short-lived, and oversized requests are refused.

## Run it

You need Python 3.12 or newer, Node 22 and Docker (for MongoDB).

```bash
docker run -d --name oxyss-mongo -p 27017:27017 mongo:8

cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
cp .env.example .env                                # then set JWT_SECRET
uvicorn app.main:create_app --factory --reload --port 8001
```

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev                                         # http://localhost:5173
```

The database starts empty. `http://localhost:5173/demo` works without the backend.

More: [development](docs/development.md) (tests, generated types, dependencies) ·
[running it in production](docs/operations.md) · [admin commands](docs/cli.md)

## Built with AI

I built this with Claude Code, and the commits say so: Claude is named as co-author. Most of the
code was written by it, under my direction.

My part was deciding what to build and whether it was good enough: what the salon needs, the look
of the site, and the rules of the booking as the salon's owner wants them. I tried the results and
sent back what was wrong. The [project rules](CLAUDE.md) that the AI had to follow, such as how
personal data is handled, are in the repository.

## Licence

The code is under the [MIT licence](LICENSE). The Oxyss name and logo, the photos, the portraits
and the texts about the salon are not: they belong to their owners and may not be reused.
