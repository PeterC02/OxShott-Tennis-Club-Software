# Technical notes

For developers maintaining or extending the app. Organisers and members don't need this page.

## Stack

| Part | Choice |
|---|---|
| Framework | Next.js 15 (App Router), React 19, TypeScript |
| Database (production) | Postgres via `pg`, normally Neon from Vercel Storage |
| Database (local) | [PGlite](https://pglite.dev), embedded Postgres saved in `./.clubdata`. Zero setup. |
| Hosting | Vercel, auto-deploying from `main` |
| Styling | One hand-written stylesheet (`app/club/club.css`), mobile first, light and dark |
| Voice | Browser Web Speech API (`en-GB`), with a typed fallback through the same parser |

There are no other services, no analytics and no third-party scripts. The only external request is Google Fonts, from the stylesheet.

## Project layout

```
app/
  page.tsx                 "/" → redirects to /club
  club/                    member and organiser pages
    page.tsx               home: today, schedule, "I'm coming", recent results
    s/[id]/page.tsx        a session: Check in · Courts · Who's with who · Leaderboard · Organise
    season/page.tsx        season table
    me/page.tsx            private exclusion
    admin/page.tsx         organiser console: Ladder · Sessions · Exclusions · Schedule & courts
    club.css               all styling
  api/club/                JSON API (route handlers)
    home/                  GET  home payload
    session/[id]/          GET  session payload (draw conflicts stripped for non-organisers)
    season/                GET  season table (?days=30|90|365|0)
    action/                POST public actions: attend, score, exclusion
    admin/                 GET/POST organiser actions (requires organiser cookie)
    admin/login/           GET status · POST log in · DELETE log out
components/club/ui.tsx     shared UI: polling, toasts, name picker, court card, voice entry
lib/club/
  types.ts                 types and DEFAULT_SETTINGS (club name, schedule, courts)
  db.ts                    connection, schema migration, queries, London-time dates
  service.ts               all business rules (who may do what, when)
  draw.ts                  the draw algorithm
  parse.ts                 spoken/typed score parser ("court 3, six four")
  stats.ts                 leaderboard and season standings
  auth.ts                  organiser password and signed cookie
  http.ts                  JSON route wrapper and input validation
```

## Environment variables

| Name | Required | Purpose |
|---|---|---|
| `ADMIN_PASSWORD` | **Yes, on Vercel** | Organiser password. If unset on Vercel, organiser login is disabled. Locally it defaults to `clubadmin`. |
| `ADMIN_SECRET` | No | Extra key for signing the organiser cookie. Changing it logs out all organiser devices. |
| `DATABASE_URL` | Set by Vercel Storage | Postgres connection string. The app uses the first `postgres://` URL it finds among `DATABASE_URL`, `POSTGRES_URL`, `DATABASE_URL_UNPOOLED` and `POSTGRES_URL_NON_POOLING`. |
| `CLUB_PGLITE_DIR` | No | Local only: where PGlite stores data (default `./.clubdata`). |

See `.env.example`. Never commit real values.

## Database

Tables are created automatically on first request (`lib/club/db.ts`, `migrate`), with `create table if not exists`. There is no separate migration step.

| Table | Holds |
|---|---|
| `club_members` | Ladder: name, position, active flag, `avoid_id` (exclusion) |
| `club_settings` | Settings JSON (club name, schedule, default courts, rounds, format) |
| `club_sessions` | One row per session: date, slot, label, start time, status, court layout |
| `club_attendance` | Per session and member: `going` / `here` |
| `club_rounds` | The draw for each round (JSON) |
| `club_scores` | Games per side per court per round, plus who entered it |

Sessions for the weekly schedule are created on demand, `weeksAhead` weeks ahead, unique on `(date, slot)`. All dates are Europe/London.

## Rules enforced on the server (`lib/club/service.ts`)

- **Members** can:
  - mark *coming* for future sessions;
  - check in (*here*) only on the day, or while live;
  - enter scores only while the session is live, as games 0–99;
  - set or clear their own exclusion, but never read one back.
- **The organiser** can do everything, including:
  - correcting scores on finished sessions;
  - swapping players;
  - redrawing or deleting the latest round. Redraw is refused once that round has scores.
- **Public POSTs must be JSON**, which also blocks cross-site form submissions.

## Organiser authentication (`lib/club/auth.ts`)

- **Login:** a single password from `ADMIN_PASSWORD`, compared in constant time. A failed attempt is delayed by 800 ms.
- **Cookie:** on success the server sets `club_admin`, holding `expiry.HMAC-SHA256`, keyed on `ADMIN_SECRET` and the password.
  - It is httpOnly, SameSite=Lax, and Secure in production.
  - It is valid for 30 days.
  - Changing the password invalidates every existing cookie.

## The draw (`lib/club/draw.ts`)

`makeDraw({ players, layout, mode, history, avoid })` returns `{ courts, out, conflicts }`.

1. **Plan courts.** Walk the layout in order; skip `off` courts and any court that can't be filled.
2. **Choose sit-outs.** Sort by most rounds played, then fewest sit-outs, then random.
3. **Search about 900 candidate arrangements.** Ladder mode uses a jittered sort by position; mixed and random modes shuffle. Score each arrangement by:

   | Cost | Weight |
   |---|---|
   | exclusion on the same court | 1000 (effectively forbidden) |
   | repeat partner | 8 |
   | repeat opponent | 3 |
   | doubles pair imbalance | 1.2 × difference of position sums |
   | court grouping for the chosen format | small weights |

   For doubles, all three ways of splitting a four into pairs are tried.
4. **Keep the cheapest arrangement.** Any unavoidable exclusion clashes are reported in `conflicts`, which only the organiser sees.

## Common changes

| Change | Where |
|---|---|
| Default club name, days, times, courts, rounds | `DEFAULT_SETTINGS` in `lib/club/types.ts` (affects new installs only; existing installs use **Schedule & courts** in the console) |
| More than 7 courts | Change `< 7` in `app/club/admin/page.tsx` and `app/club/s/[id]/page.tsx`. The server accepts up to 12. |
| Colours and fonts | Variables at the top of `app/club/club.css` |
| Draw weights | Constants in `lib/club/draw.ts` |
| Words the voice parser understands | `lib/club/parse.ts` |

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000/club   (organiser password: clubadmin)
npm run build      # production build and type check
npm start          # serve the production build
```

To develop against a real Postgres instead of PGlite, put `DATABASE_URL=postgres://…` in `.env.local`.

To start the local data again from scratch, stop the server and delete the `.clubdata` folder.

## Deploying changes

Push or merge to `main` and Vercel deploys automatically. Pull requests get their own preview URL, which uses the same database if the Neon integration is connected to Preview. Avoid destructive testing on previews.
