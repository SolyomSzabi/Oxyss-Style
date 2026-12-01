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
uvicorn app.main:app --reload --port 8001
```

API docs are served at <http://localhost:8001/docs>.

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

## Security notes

- All secrets come from environment variables (`fly secrets set` in production).
  The backend refuses to start if a required one is missing.
- No default accounts or passwords are created.
- CORS only allows the origins listed in `CORS_ORIGINS`.
