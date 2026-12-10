# Development

Setup is in the [README](../README.md#run-it). The conventions are in [CLAUDE.md](../CLAUDE.md).

```
backend/app/
  main.py          app factory, middleware, router registration
  config.py        settings from environment variables
  db.py            MongoDB client and indexes
  routers/         HTTP only: parse, authorize, call a service, answer
  services/        the rules: availability, bookings, email, personal data
  models/          what goes in and out, as Pydantic models
  cli/             admin commands
frontend/
  src/pages/       one folder per page
  src/components/  shared parts
  src/lib/         API client, hooks, calendar rules
  src/api/         types generated from the backend
  src/demo/        the in-browser server behind /demo
  src/locales/     texts (ro, hu, en)
  e2e/             browser tests
```

## Tests

```bash
cd backend
export MONGO_TEST_URL=mongodb://localhost:27017      # PowerShell: $env:MONGO_TEST_URL=...
ruff check . && ruff format --check . && pytest
```

Without `MONGO_TEST_URL` the tests that need a database are skipped. Each of the others gets its
own `oxyss_test_<uuid>` database, which is dropped afterwards.

```bash
cd frontend
npm run lint && npm run typecheck && npm test && npm run build
npx playwright install chromium                      # once
npm run test:e2e
```

The browser tests start the API and the site by themselves. They need MongoDB on
`localhost:27017` and use the database `oxyss_e2e`, which is emptied at every start. They use
the Python in `backend/.venv` when there is one.

## API types

```bash
cd backend && python -m app.openapi                  # writes frontend/openapi.json
cd frontend && npm run types                         # writes src/api/schema.d.ts
```

Run both after changing a model or a route, and commit the result. CI fails when either file is
out of date. With `EXPOSE_API_DOCS=true` (the default in `.env.example`) the API also serves its
documentation at <http://localhost:8001/docs>; production keeps that off.

## Python dependencies

Production installs from `requirements.lock`, which pins every package by its hash. After changing
dependencies in `pyproject.toml`, write it again with the Python version of the image:

```bash
cd backend
docker run --rm -v "$PWD:/src" -w /src python:3.13-slim sh -c "
  pip install pip-tools &&
  pip-compile --generate-hashes --strip-extras --allow-unsafe --output-file requirements.lock pyproject.toml
"
```
