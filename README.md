# AgenticAI Interns — Internship Portal

A small full-stack portal for running an internship program: applicants log in with
credentials you give them, submit their work as `.zip` files, and can see their own
stats. You get an admin console showing every applicant's progress at a glance.

Built with **Node.js + Express**, **MySQL**, and server-rendered **EJS** views (no
frontend framework/build step — just HTML/CSS/JS under the hood, as requested).

---

## What's included

- **Login page** — no self-signup. You create each applicant's account from the
  admin panel; the system generates a password you copy and share with them.
- **Task assignment** — create a task and assign it to one, several, or all
  applicants at once. Each applicant only sees tasks assigned to them.
- **Applicant dashboard** — shows each assigned task with its status (pending /
  submitted / reviewed), a zip upload form per task, and any feedback you've
  left once reviewed.
- **Progress page (applicant-facing)** — attendance percentage, a recent
  attendance strip, task completion count, and their overall rating (auto-
  averaged from the ratings you give per task).
- **Admin dashboard** — a roster of all applicants with submissions, overall
  rating, and attendance % at a glance.
- **Task review** — for each applicant's submission on a task, leave a written
  comment and a 1–5 star rating. This feeds directly into their overall rating.
- **Daily attendance register** — pick a date, mark each applicant present /
  absent / leave, save. Revisit any date to edit past entries.
- **Zip-only submissions** — uploads are validated by extension and MIME type,
  capped at 100MB, and stored outside the public folder (so a submission can only
  be downloaded through an authenticated route, not guessed by URL).

---

## 1. Prerequisites

- [Node.js](https://nodejs.org) v18+ 
- MySQL Server running locally (or reachable) — since you mentioned MySQL Workbench,
  this assumes you already have a MySQL server; Workbench is just the GUI for it.

## Upgrading from an earlier version of this project

If you already set this up before tasks/attendance/reviews existed, **don't**
re-run `db/schema.sql` (it would try to recreate tables you already have).
Instead, run the migration:

```bash
mysql -u root -p agentic_ai_interns < db/migrate_v2.sql
```

Or open `db/migrate_v2.sql` in MySQL Workbench and hit the lightning bolt. It
only adds new tables and columns — your existing applicants and submissions are
untouched. Then just pull in the updated code (routes/views/etc.) and restart
the server; no other setup changes are needed.

If this is a brand-new setup, skip this and follow the steps below as normal.

## 2. Set up the database

Open MySQL Workbench (or any MySQL client) and run the contents of `db/schema.sql`.
It creates the `agentic_ai_interns` database and two tables: `users` and
`submissions`. You can also do this from a terminal:

```bash
mysql -u root -p < db/schema.sql
```

## 3. Configure the app

Copy the example environment file and fill in your own values:

```bash
cp .env.example .env
```

Edit `.env`:

```
PORT=3000
SESSION_SECRET=some_long_random_string          # change this
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=agentic_ai_interns

ADMIN_NAME=Admin
ADMIN_EMAIL=admin@agenticai-interns.com          # your login email as admin
ADMIN_PASSWORD=choose_a_strong_password          # your login password as admin
```

## 4. Install dependencies

```bash
npm install
```

## 5. Create your admin account

This reads `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env` and creates (or updates)
the admin account:

```bash
npm run seed
```

## 6. Run the app

```bash
npm start
```

Visit `http://localhost:3000` and log in with your admin email/password.

For development with auto-restart on file changes:

```bash
npm run dev
```

---

## Adding your 10–15 applicants

1. Log in as admin.
2. Click **+ Add applicant**, enter their name, email, and (optionally) their
   track — e.g. "AI/ML & Data Science" or "Robotics & Embedded Systems".
3. A password is generated automatically and shown **once**, right on the admin
   dashboard, in a callout box. Copy it and send it to the applicant (email,
   WhatsApp, whatever you use) — it isn't stored anywhere you can retrieve later.
4. Repeat for each applicant. There's no bulk-import here since you're an admin
   personally onboarding ~10-15 people, but if you'd like a CSV-based bulk-add
   later, that's a small addition.

Applicants log in at `/login` with the email/password you gave them, and land
straight on their own dashboard.

---

## Using tasks, attendance, and reviews

**Assigning a task:** Admin nav → **Tasks → + New task**. Give it a title,
optional description and due date, then check off which applicants it goes to
(or "Select all"). It shows up on each of their dashboards immediately.

**Reviewing a submission:** Admin nav → **Tasks**, click into the task, and
you'll see every assigned applicant with their submission (if any). Leave a
1–5 star rating and a written comment, then save. The applicant sees this on
their dashboard right away, and it factors into their overall rating average.

**Marking attendance:** Admin nav → **Attendance**. Pick a date (defaults to
today), mark each applicant present/absent/leave, and save. You can revisit
any past date to correct an entry.

**What applicants see:** Their dashboard lists only tasks assigned to them,
with an upload form per task. Their **Progress** page (in their nav) shows
attendance %, a recent-days strip, and their overall rating.

---

## Project structure

```
agentic-ai-interns/
├── config/db.js              # MySQL connection pool
├── db/
│   ├── schema.sql             # fresh install: full schema (run once)
│   ├── migrate_v2.sql          # upgrade path: adds tasks/attendance/reviews
│   └── seed.js                 # creates/updates the admin account
├── middleware/
│   ├── auth.js                 # login/role guards
│   └── flash.js                # tiny session-based flash messages
├── routes/
│   ├── auth.js                  # /login, /logout
│   ├── applicant.js             # /dashboard, /progress, /submit, downloads
│   └── admin.js                  # roster, tasks, reviews, attendance, applicants
├── utils/
│   ├── upload.js               # multer config (zip-only, 100MB cap)
│   └── scripts/generate-white-logos.py  # regenerate white-on-transparent logos
├── public/
│   ├── css/style.css          # all styling
│   └── images/                 # AIST + SoftBank logos (color + white versions)
├── views/                     # EJS templates
├── uploads/                   # submitted zip files land here (gitignored)
└── server.js                  # app entrypoint
```

## Design notes

The look is a quiet "ops console" theme — deep navy panels, a single amber accent
used only for status/signal, monospace type for anything that's data (emails,
timestamps, task counts), and a commit-log-style list for submission history.
It's meant to feel like a tool built for a technical AI internship program rather
than a generic dashboard template.

## Security notes for your own deployment

- Passwords are hashed with `bcryptjs` before being stored — never stored in plain text.
- Sessions use the default in-memory store, which is fine for 10-15 users and a
  single server process. If you ever deploy behind multiple server instances or
  want sessions to survive a server restart, swap in `connect-mysql` or
  `connect-redis` as the session store — ask if you'd like this wired up.
- `.env` holds your DB password and session secret — it's already in `.gitignore`,
  so don't commit it.
- Submitted files are stored outside `public/`, so they can only be reached
  through the authenticated download routes, not by guessing a URL.
