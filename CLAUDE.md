# CLAUDE.md

Rebuild of the Oxyss barbershop site (booking system for a barbershop). The old
codebase lives in `../Oxyss` and is a **read-only reference**: never modify it or
its git remote, and never copy its data dumps (`database_backup/`, `db_export/`,
`json_export/`, `oxys_db_export/`, `database_export.json`) or build leftovers here.

## Stack

- Backend: FastAPI, PyMongo async API (`AsyncMongoClient`, not `motor`), Pydantic v2
  with `pydantic-settings`, PyJWT (not `python-jose`), `bcrypt` (not `passlib`).
- Frontend: React 19 + Vite + Tailwind CSS 4, React Router 7, i18next (ro, hu, en).
- Hosting: Fly.io backend (`ams`), Vercel frontend, MongoDB Atlas (EU).

## Commands

```bash
# backend (from backend/, with the venv active)
pip install -e ".[dev]"
uvicorn app.main:create_app --factory --reload --port 8001
ruff check . && ruff format --check . && pytest

# frontend (from frontend/)
npm install
npm run dev
npm run lint && npm run typecheck && npm test && npm run build
```

## Backend conventions

- `app/routers/<resource>.py`: HTTP layer only (parse, authorize, call a service, return).
- `app/services/`: business rules (availability, double-booking checks, email).
- `app/models/`: Pydantic models. Separate `Create`/`Update` input models from
  public output models so internal fields never leak.
- All routes live under `/api`. Register new routers in `app/main.py`.
- Settings come only from `app/config.py`. Required secrets have no defaults;
  the app must fail on startup when one is missing.
- Indexes are declared in `app/db.py` (`ensure_indexes`), including the unique
  index on barber + appointment start time.

## Security rules (non-negotiable)

- No secrets, default passwords or seed accounts in code.
- Customer contact details (phone, email) are never returned by public endpoints;
  only authenticated barbers see them.
- Every write endpoint validates input with a Pydantic model (bounded strings,
  `EmailStr`, enums for statuses).
- Login is rate-limited. JWTs are short-lived and signed with `JWT_SECRET`.
- CORS origins come from `CORS_ORIGINS`; never `*`.

## Frontend conventions

- New files are TypeScript (strict). Files still in JavaScript are converted when they are
  touched for something else. API types are generated, never written by hand: after changing
  a backend model run `python -m app.openapi`, then `npm run types`, and commit both.
- One folder per page under `src/pages/`; split pages over ~300 lines into components.
- All user-facing text goes through i18next (`src/locales/{ro,hu,en}`).
- API calls go through `src/lib/api.ts`, which reads `VITE_API_URL`.

## Git

- Conventional commits: `feat:`, `fix:`, `refactor:`, `docs:`, `chore:`, `test:`, `ci:`.
- Small, focused commits with clear messages. Run the checks above before committing.
