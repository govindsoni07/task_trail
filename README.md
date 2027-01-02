# Task Trail

**Task assignment with photo-proof approval for field teams.**

Task Trail is a web app (installable as a Progressive Web App) where managers assign tasks to field workers, and workers prove the work is done with a live photo taken inside the app. Each photo is stamped with GPS location, date and time, and device details. A supervisor reviews the proof first and a manager gives the final approval. Rejected work goes back to the worker with a reason.

> **Status:** In development. The home page, registration with team invites, login and roles, tasks, photo proof with the in-app camera, and both review stages work (see [Roadmap](#roadmap)).

---

## Table of contents

- [The problem](#the-problem)
- [Features](#features)
- [User roles](#user-roles)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Running tests](#running-tests)
- [Contributing](#contributing)
- [Roadmap](#roadmap)
- [Team](#team)

---

## The problem

Organisations with field staff (maintenance, cleaning, inspections, construction, municipal services) usually track work through WhatsApp photos, calls and spreadsheets. Photos can be old or taken somewhere else, approvals aren't recorded, workers lose connection in the field, and managers get no reports.

Task Trail makes proof of work **genuine**, approvals **structured**, and every action **traceable**.

## Features

**Core**
- Anyone can register a workspace, then invite supervisors and workers with a link
- Secure login with four roles and team-scoped data
- Task creation with checklists, priority, deadlines and dependencies (a task unlocks only when the one before it is approved)
- In-app camera only (no gallery uploads), with GPS, timestamp and device stamp on every photo
- Offline support: submissions are saved on the phone and synced automatically when back online
- Two-step review: supervisor review, then manager final approval
- Rejection with a mandatory reason, resubmission with attempt history
- Escalation and reminder when a review is overdue
- Role-based dashboards with PDF and Excel export

**Stretch**
- Duplicate photo detection (perceptual hashing) and blur check
- Email notifications
- Admin screens for users, teams and approval workflows
- Audit log of every important action
- Rate limiting and request filtering

## User roles

| Role | What they do |
| --- | --- |
| **Admin** | Sets up users, teams, roles and approval workflows; views the audit log |
| **Manager** | Creates and assigns tasks, gives final approval, views dashboards and reports |
| **Supervisor** | Reviews worker submissions and approves or rejects them with a reason |
| **Worker** | Views assigned tasks, captures photo proof, submits and resubmits work |

## How it works

```
Admin sets up users and teams
        |
Manager creates and assigns a task
        |
Worker takes a photo in the app (GPS + time stamped)
        |
Proof uploads (saved offline, synced when online)
        |
Supervisor reviews --- reject (with reason) ---> worker retakes photo
        | approve
Manager final approval --- reject (with reason) ---> worker retakes photo
        | approve
Task approved: dependent tasks unlock, dashboard updates
```

## Tech stack

| Layer | Technology | Why |
| --- | --- | --- |
| Frontend | React + TypeScript (Vite) | Component-based UI with type safety and fast builds |
| UI | Tailwind CSS + shadcn/ui | Consistent styling and ready-made accessible components |
| App shell | PWA (service worker, IndexedDB) | Installable on phones, camera and GPS access, offline queue |
| Backend | Django + Django REST Framework | Secure by default, built-in ORM, migrations and admin |
| App server | Gunicorn behind Nginx | Multiple workers for production; Nginx handles HTTPS, rate and upload limits |
| Background jobs | Celery + Redis (Upstash) | Emails, photo checks and escalation without slowing requests |
| Database | Supabase Postgres | Managed PostgreSQL for relational data |
| Auth | Supabase Auth (JWT) | Tested login service; Django verifies the token on every request |
| Storage | Supabase Storage | Private bucket for photos, served through short-lived signed URLs |
| Testing | pytest, Vitest, Playwright | Backend, frontend and end-to-end tests |
| CI | GitHub Actions | Lint, tests and build on every pull request |
| Deployment | Docker, Render, Vercel | Backend containers on Render, frontend on Vercel |
| Design | Figma, FigJam | UI design and planning diagrams |

## Architecture

```
 Worker phone (PWA)        Manager / Supervisor / Admin (browser)
   camera + GPS                React + Tailwind + shadcn
   IndexedDB offline queue          |
        |                           |
        +------- HTTPS + JWT -------+
                    |
                  Nginx  (rate + upload limits)
                    |
           Gunicorn + Django REST API  ----->  Supabase Postgres
            (roles, tasks, workflow)   ----->  Supabase Storage (private photos)
                    |
               Redis queue
                    |
             Celery worker  (emails, image hashing, escalation)

 Supabase Auth issues the JWT at login; Django verifies it on every request.
```

## Project structure

```
task_trail/
  backend/
    config/              Django settings, URLs, WSGI/ASGI
    accounts/            profiles, roles, teams, Supabase JWT auth
    tasks/               tasks, checklists, dependencies
    proofs/              photo submissions and storage
    reviews/             approval chain and escalation
    analytics/           dashboards and exports
    manage.py
    requirements.txt
    pytest.ini
    .env.example
  frontend/
    src/
      auth/              login session and role checks
      components/        shared parts (ui/ holds the shadcn components)
      hooks/             camera and GPS
      lib/               API calls and helpers
      pages/             one file per screen
      App.tsx            routes
      main.tsx
    components.json      shadcn config
    vite.config.ts
    .env.example
  .github/
    workflows/ci.yml     backend and frontend checks
    pull_request_template.md
  README.md
```

All five backend apps are created and registered; their features are built module by module.

## Getting started

### Prerequisites

- Python 3.14
- Node.js 22
- Git
- A Supabase project (database URL, project URL, anon key and JWT secret)

### 1. Clone the repository

```bash
git clone https://github.com/govindsoni07/task_trail.git
cd task_trail
```

### 2. Backend setup

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # then fill in the values
python manage.py migrate
python manage.py runserver
```

The API runs at `http://127.0.0.1:8000`.

- Health check: `http://127.0.0.1:8000/api/health/`
- API docs (Swagger): `http://127.0.0.1:8000/api/docs/`
- Django admin: `http://127.0.0.1:8000/admin/`

### 3. Frontend setup

Open a second terminal:

```bash
cd frontend
npm install
cp .env.example .env.local       # then fill in the values
npm run dev
```

The app runs at `http://localhost:5173`.

### Environment variables

Copy the `.env.example` files and fill them in. Get the values from the Supabase dashboard or from a teammate, privately.

**`backend/.env`**

| Variable | What it is |
| --- | --- |
| `SECRET_KEY` | Django secret key |
| `DEBUG` | `True` locally, `False` in production |
| `ALLOWED_HOSTS` | Hosts Django will serve, e.g. `localhost,127.0.0.1` |
| `DATABASE_URL` | Supabase Postgres connection string (transaction pooler, port 6543) |
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_JWT_SECRET` | Used by Django to verify login tokens |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for storage uploads. **Backend only** |
| `REDIS_URL` | Redis connection for Celery (needed from Module 5) |
| `CORS_ALLOWED_ORIGINS` | Frontend URL allowed to call the API, e.g. `http://localhost:5173` |

**`frontend/.env.local`**

| Variable | What it is |
| --- | --- |
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon (public) key |
| `VITE_API_URL` | Backend URL, e.g. `http://localhost:8000` |

> **Never commit `.env` or `.env.local`.** Never put the Supabase service role key in any `VITE_` variable: everything in `VITE_` variables is visible in the browser.

## Running tests

```bash
# Backend
cd backend
pytest

# Frontend
cd frontend
npm run lint
npx vitest run
npm run build
```

CI runs the same checks on every pull request, and both the `backend` and `frontend` jobs must pass before merging.

## Contributing

1. Pick or create a GitHub issue.
2. Create a branch from `main`:
   - `feat/<short-name>` for features, for example `feat/login-page`
   - `fix/<short-name>` for bug fixes
   - `chore/<short-name>` for setup and tooling
   - `test/<short-name>` for tests
3. Commit small, clear changes.
4. Push and open a pull request. Fill in the PR template.
5. Get **1 approval** and **green CI**, then **squash and merge**.

`main` is protected: no direct pushes and no force pushes.

## Roadmap

| Module | Description | Priority | Status |
| --- | --- | --- | --- |
| Setup | Repo rules, project skeleton, CI, planning board | Core | Done |
| M1 | Auth and roles | Core | Done |
| M2 | Tasks, checklists and dependencies | Core | Done |
| M3 | Photo proof: camera, GPS stamp, upload | Core | Done |
| M3 | Offline sync | Core | Planned |
| M4 | Review workflow and escalation | Core | In progress |
| M6 | Dashboards and reports | Core | Planned |
| M5 | Verification (duplicate and blur checks) and alerts | Stretch | Planned |
| M7 | Admin, audit log, security hardening and deployment | Stretch | Planned |

## Team

| Member | Responsibilities |
| --- | --- |
| **Raunak** | Core backend logic, auth and permissions, camera, GPS and offline sync, approval workflow, background jobs, deployment |
| **Govind** | Frontend screens, task and review APIs, dashboards and reports, testing (pytest, Playwright, device tests) |

---

Built as a college capstone project.
