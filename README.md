# Sweety · personal glucose journal

A small React + Express + PostgreSQL app for recording blood glucose readings in four named daily slots and viewing reports. **Reference implementation generated with Rupert (OpenAI AI assistant) at Jayanth's request.** The implementation and test screenshots contain synthetic data only. It is intended for review and learning; do not present this as independently written work or use it to make clinical decisions.

## Features

- Sign up with name, email and password, or log in. Passwords are hashed with bcrypt (12 rounds); JWTs expire after eight hours.
- Each user can create, view, edit and delete their own readings only. PostgreSQL enforces one reading per user/date/slot, so no more than four per day even with concurrent requests.
- Four slots: Morning (fasting), After breakfast, After lunch, After dinner. Accept only integer values from 40 to 600 mg/dl and no future dates.
- Daily report (selected date, including individual readings), month-to-date (first of selected month through selected date), and previous calendar month (all days). Each report includes highest, lowest, average (one decimal), and number of readings, with empty states.
- Responsive UI, clear validation messages, and a demo account with fictional readings.

## Setup (local development)

Prerequisites: Node.js 22.12+ or 24, npm, and PostgreSQL 16+ (or Docker with Compose).
Clone:

```bash
git clone https://github.com/jayanth0009/sweety-glucose-tracker.git
cd sweety-glucose-tracker
npm ci
cp .env.example .env
```

Edit `.env`. Generate a local JWT secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and replace the example placeholder. Never commit the actual `.env`.

Use the included Docker Compose file to run a development PostgreSQL instance:

```bash
docker compose up -d db
```

Or create a dedicated database and user manually using PostgreSQL's `psql` as an administrator:

```sql
CREATE USER sweety WITH PASSWORD 'choose-your-local-password';
CREATE DATABASE sweety OWNER sweety;
```

Update `DATABASE_URL` in `.env` to match. Wait until PostgreSQL is ready, then run:

```bash
npm run db:init
npm run seed
```

The repeatable seed creates a local demo login: **demo@example.com / demo-sweety-2027**. It uses sample readings relative to the current calendar date. Do not deploy these credentials publicly.

Start the API in one terminal:

```bash
npm run server
```

Start React/Vite in another:

```bash
npm run dev
```

Visit **http://localhost:5173**. Vite proxies `/api` to the server on port 3001. Log in as the demo user or register a new account. `npm run build` produces the production frontend bundle; serving that bundle publicly is outside the scope of this development reference.

## API

All endpoints except signup/login require `Authorization: Bearer <token>`. JSON input and output.

| Method | Path | Behavior |
| --- | --- | --- |
| POST | /api/signup | name, email, password; create user and token |
| POST | /api/login | email, password; issue token |
| GET | /api/readings?date=YYYY-MM-DD | List daily readings |
| POST | /api/readings | date, slot, value; create reading |
| PUT | /api/readings/:id | date, slot, value; replace reading fields |
| DELETE | /api/readings/:id | Delete own reading |
| GET | /api/reports?date=YYYY-MM-DD | Daily, month-to-date, previous-month stats |

Duplicate slots return 409; unauthenticated requests return 401; unauthorized reading IDs return 404 without revealing whether another user's reading exists. All database calls are parameterized. Dates are PostgreSQL DATE values and are compared with today's date in IST (Asia/Kolkata).

## Tests

```bash
npm test
npm run test:integration
npm run build
```

Run integration tests against a **dedicated local development/test database**, not production. They create synthetic test accounts then remove them on completion. Tests cover whole-number boundaries, missing/malformed values, future dates, leap months and January rollover, rounded stats, registration/bcrypt, login, unauthenticated access, cross-user isolation, CRUD, duplicates and concurrent duplicate submissions. The integration suite exercises a real PostgreSQL server.

## Structure

```
server/domain.js   Calendar-day handling, validation and report calculations
server/app.js      Express app factory, API routes and authorization
server/db.js       PostgreSQL pool
server/schema.sql  Tables and constraints
scripts/           Schema init and synthetic demo seed
src/               React UI and responsive CSS
test/              Unit and integration tests
screenshots/       Actual browser screenshots (synthetic sample account)
```

## Screenshots

See the `screenshots/` folder. These images are from a local run using synthetic demo readings.

## Notes

- India Standard Time is the project's calendar boundary assumption; other users may need their local timezone. The 4-reading maximum follows from the four permitted slots and a database uniqueness constraint.
- Month-to-date uses the selected date, not the current actual day; the previous-month report uses the entire previous calendar month, including previous-year boundaries.
- JWTs are stored in sessionStorage for this simple local app. In a production version, prefer secure HttpOnly cookies with CSRF protection, HTTPS, login rate limits, password reset, stronger logging/access controls and encryption/retention designed for sensitive health data. No diagnostic or treatment recommendations are provided.
- Further improvements: structured migrations, accessibility testing, paging and aggregate queries for longer report windows, reusable UI components, and a Docker configuration that runs the app and the database together.
- Authorship: this reference was built and tested by Rupert with AI assistance, not as evidence of Jayanth's independent implementation. Jayanth should run it, review every component, make his own changes, and disclose the assistance before deciding whether it is permissible to submit.
