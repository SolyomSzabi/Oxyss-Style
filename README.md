# Oxyss Barbershop

Website and booking system for the Oxyss barbershop. Customers browse services,
pick a barber and book a time slot; barbers log in to manage their schedule,
breaks and appointments. The site is available in Romanian, Hungarian and English.

## Stack

| Part     | Tech                                                         | Hosting              |
| -------- | ------------------------------------------------------------ | -------------------- |
| Frontend | React 19, Vite, Tailwind CSS 4, React Router, i18next        | Vercel               |
| Backend  | FastAPI, PyMongo (async), Pydantic v2, PyJWT, bcrypt         | Fly.io (`ams`)       |
| Database | MongoDB                                                      | MongoDB Atlas (EU)   |

## Layout

```
backend/
  app/
    main.py        app factory, middleware, router registration
    config.py      settings from environment variables (fails fast if missing)
    db.py          MongoDB client, indexes
    routers/       HTTP endpoints, one module per resource
    models/        Pydantic request/response models
    services/      business logic (availability, booking rules, email)
  tests/
frontend/
  src/
    pages/         one folder per route
    components/    shared UI
    lib/           API client, helpers
    locales/       translations (ro, hu, en)
```

## Running locally

Requirements: Python 3.12+, Node 22 (see `.nvmrc`), a MongoDB instance.

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
cp .env.example .env             # then fill in the values
uvicorn app.main:create_app --factory --reload --port 8001
```

API docs are served at <http://localhost:8001/docs> when `EXPOSE_API_DOCS=true` (the
`.env.example` default for local work; production keeps them off).

Production installs dependencies from the hash-locked `requirements.lock`. After
changing dependencies in `pyproject.toml`, regenerate it on Python 3.13 (the image's
version), for example:

```bash
docker run --rm -v "$PWD:/src" -w /src python:3.13-slim sh -c \n  "pip install pip-tools && pip-compile --generate-hashes --strip-extras --allow-unsafe \n   --output-file requirements.lock pyproject.toml"
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

## Checks

```bash
# backend
cd backend && ruff check . && ruff format --check . && pytest

# frontend
cd frontend && npm run lint && npm run build
```

Tests that need a real database are skipped unless `MONGO_TEST_URL` is set:

```bash
docker run -d --name oxyss-mongo -p 27017:27017 mongo:8
export MONGO_TEST_URL=mongodb://localhost:27017   # PowerShell: $env:MONGO_TEST_URL=...
```

Each test uses a throwaway `oxyss_test_<uuid>` database that is dropped afterwards.

### Managing barbers, services and offers

There are no public write endpoints. Use the CLI (reads the same env/`.env` settings).
Prices are in RON; `--help` on any command lists all options.

```bash
cd backend
python -m app.cli barbers create <slug> --name "Name" [--image-url https://...] [--sort-order N]
python -m app.cli barbers update <slug> [--name ...] [--image-url ...] [--sort-order N] [--active|--no-active]
python -m app.cli barbers deactivate <slug>
python -m app.cli barbers list

python -m app.cli services create <slug> --name-ro ... --name-hu ... --name-en ... \
    --category men|women|children --duration 30 --price 60 [--after-hours-price 120]
python -m app.cli services update <slug> [--price ...] [--duration ...] [--active|--no-active] ...
python -m app.cli services deactivate <slug>
python -m app.cli services list

# which barber offers which service; --price/--duration override the service defaults
python -m app.cli offers set <barber> <service> [--price 70] [--duration 45]
python -m app.cli offers remove <barber> <service>
python -m app.cli offers list <barber>

# breaks within one day, shop local time
python -m app.cli breaks add <barber> --date 2026-12-14 --start 12:00 --end 13:00 [--title Lunch]
python -m app.cli breaks remove <id>
python -m app.cli breaks list <barber>

# close services between two dates (inclusive). With no --barber/--service/--category
# the whole shop is closed; each option narrows the block.
python -m app.cli blocks add --from 2026-12-24 --to 2026-12-26 [--barber <id>] \
    [--service <id> | --category men|women|children] [--reason "..."]
python -m app.cli blocks remove <id>
python -m app.cli blocks list

# bookings (customers book through POST /api/appointments)
python -m app.cli appointments list <barber> [--date 2026-12-14]
python -m app.cli appointments cancel <id>
# erase name, phone, email and note of appointments older than CUSTOMER_DATA_RETENTION_DAYS
python -m app.cli appointments purge [--dry-run]
# a customer asks for their data to be deleted: anonymize all their appointments and
# cancel upcoming ones (phone is matched in any format, email case-insensitively)
python -m app.cli appointments erase --phone "0741 123 456" [--email ...] [--dry-run]
```

Run `appointments purge` regularly. In production a scheduled Fly machine
(`purge-daily` in `oxyss-api`) runs it once a day. It is not part of the app's
process group, so `fly deploy` leaves it on the old image; after a deploy that
changes the purge, point it at the new one:

```bash
fly machine list -a oxyss-api          # the image tag and the purge machine's id
fly machine update <purge-id> -a oxyss-api --image registry.fly.io/oxyss-api:<tag> --yes
```

The retention
period (`CUSTOMER_DATA_RETENTION_DAYS`, default 365, minimum 30) must match the shop's
privacy policy. Optional `SHOP_PHONE` is printed in confirmation emails. Public booking
is rate limited per IP to 10/minute and 50/hour (in memory, per instance).

Opening hours, the after-hours window, the slot step (15 min) and how far ahead
customers can book (60 days) are defined in `backend/app/services/schedule.py`.

When the site moves to its own domain, update `CORS_ORIGINS` and the address written out
in `frontend/public/robots.txt` and `siteUrl` in `frontend/src/lib/shop.ts`.

`npm run build` also writes every public page in every language as finished HTML
(`frontend/scripts/prerender.js`), with services and prices from the live API. Visitors
always get fresh prices; the copy that search engines and AI assistants read is as old as
the last deploy, so redeploy after changing prices.

## Security notes

- All secrets come from environment variables (`fly secrets set` in production).
  The backend refuses to start if a required one is missing.
- No default accounts or passwords are created.
- CORS only allows the origins listed in `CORS_ORIGINS`.
