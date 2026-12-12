# Expense Tracker v2 (three-tier app)

| Tier | Technology | Container |
|---|---|---|
| Presentation | HTML/CSS/JS served by nginx (also a reverse proxy) | `frontend` |
| Logic | Node.js + Express REST API | `backend` |
| Data | PostgreSQL 16 with a persistent volume | `db` |

Only the frontend is public. nginx forwards `/api/*` to the backend, and only the backend can reach the database.

## Features

Add, edit and delete expenses with a note; filter by month, category and text search; totals per category; last-6-months chart; CSV export; amounts stored in rupees (`NUMERIC(12,2)`).

## Engineering

- **Versioned SQL migrations** (`backend/migrations`), applied automatically and tracked in `schema_migrations`. To change the schema, add a new numbered file; never edit an applied one.
- **Integration tests against a real PostgreSQL** in CI (GitHub Actions service container) plus unit tests.
- **Zero-manual-setup deploy:** the pipeline installs Docker and Compose on a fresh server, creates the database password, deploys, and fails the run unless `/api/health` answers.
- Private container images: the server logs in to GHCR with a short-lived job token.
- nginx re-resolves the backend through Docker DNS, so redeploying the backend never causes 502 errors.
- Log rotation, container health checks, non-root backend, input validation, CSV formula-injection protection.

## Run locally

```bash
cp .env.example .env     # Windows: copy .env.example .env, then edit the password
docker compose up --build
# open http://localhost:8080
```

Backend tests (they need a PostgreSQL URL for the integration part):

```bash
cd backend && npm install
DATABASE_URL=postgres://user:pass@localhost:5432/dbname npm test
```

## API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/expenses?month=YYYY-MM&category=&q=` | List (filters optional) |
| POST | `/api/expenses` | `{title, amount, category, date, note?}` |
| PUT | `/api/expenses/:id` | Update |
| DELETE | `/api/expenses/:id` | Delete |
| GET | `/api/summary?month=YYYY-MM` | Totals per category |
| GET | `/api/summary/monthly` | Last 6 months |
| GET | `/api/export.csv` | CSV download (same filters) |
| GET | `/api/categories` | Allowed categories |
| GET | `/api/health` | Health check (tests the database) |

## Deploy (GitHub Actions to EC2)

1. Launch an EC2 instance (Amazon Linux 2023 or Ubuntu), open ports 22 and 80.
2. In the repo: **Settings > Secrets and variables > Actions**, add secrets `SERVER_IP` and `SSH_KEY`
   (and, for Ubuntu, a *variable* `SSH_USER` = `ubuntu`).
3. Push to `main`. Done.


Preview link:-  https://yogesh1519.github.io/expense-tracker/
